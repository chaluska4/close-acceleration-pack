"""
The report run service end to end: the one-cell proof from the V2 plan,
workbook contents checked against the computed results, a fresh close
checklist and evidence-aware controls, isolation, cleanup and concurrency.
"""

import glob
import io
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _support as S  # noqa: E402

import openpyxl  # noqa: E402
import pandas as pd  # noqa: E402

from close_pack import controls, excel_export, report_run, templates, variance  # noqa: E402

REPO = S.REPO_ROOT
D = Decimal


def wb_of(result, name):
    return openpyxl.load_workbook(io.BytesIO(result.workbooks[name]), data_only=True)


def detail_value(result, period, line, column):
    """A number from the Variance Detail sheet (columns: C actual, D budget, E $ var vs budget)."""
    ws = wb_of(result, "variance_analysis.xlsx")["Variance Detail"]
    for r in ws.iter_rows(min_row=4):
        if r[0].value == period and r[1].value == line:
            return r[column].value
    raise AssertionError(f"{period}/{line} not found")


def cell_text(result, name):
    out = []
    for ws in wb_of(result, name):
        for row in ws.iter_rows():
            out.extend(str(c.value) for c in row if c.value is not None)
    return "\n".join(out)


class TestOneCellProof(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.before = report_run.run_report(S.baseline())
        cls.after = report_run.run_report(S.marketing_plus_1000())

    def exact(self, r):
        return {k: D(v) for k, v in r.payload["exact"].items()}

    def test_independent_cents_table(self):
        b, a = self.exact(self.before), self.exact(self.after)
        base = S.baseline()
        self.assertEqual(base.amounts[("actual", "2025-12", "Marketing")], D("70404.13"))
        self.assertEqual(S.marketing_plus_1000().amounts[("actual", "2025-12", "Marketing")], D("71404.13"))
        self.assertEqual(base.amounts[("actual", "2025-12", "Revenue")], D("775349.93"))
        self.assertEqual((b["gross_profit"], a["gross_profit"]), (D("326365.86"), D("326365.86")))
        self.assertEqual((b["budget_oi"], a["budget_oi"]), (D("167380.43"), D("167380.43")))
        self.assertEqual((b["actual_oi"], a["actual_oi"]), (D("108859.17"), D("107859.17")))
        self.assertEqual((b["oi_variance"], a["oi_variance"]), (D("-58521.26"), D("-59521.26")))
        self.assertEqual((b["bridge_residual"], a["bridge_residual"]), (D("0.00"), D("0.00")))

    def test_every_tab_agrees_with_the_proof(self):
        for result, oi, var in ((self.before, 108859.17, -58521.26), (self.after, 107859.17, -59521.26)):
            p = result.payload
            cards = {c["key"]: c for c in p["kpis"]["cards"]}                      # Overview
            self.assertAlmostEqual(cards["operating_income"]["value"], oi, 2)
            self.assertAlmostEqual(cards["operating_income"]["target"], 167380.43, 2)
            wf = p["variance"]["waterfall"]                                           # bridge
            self.assertAlmostEqual(wf["actual_oi"], oi, 2)
            self.assertAlmostEqual(wf["reconciliation"]["oi_variance"], var, 2)
            self.assertEqual(wf["reconciliation"]["difference"], 0)
            self.assertAlmostEqual(sum(c["contribution"] for c in wf["components"]), var, 2)
            rows = {r["line_item"]: r for r in p["variance"]["comparisons"]["budget"]["rows"]}  # P&L
            self.assertAlmostEqual(rows["Operating Income"]["actual"], oi, 2)
            self.assertAlmostEqual(rows["Operating Income"]["variance"], var, 2)
            self.assertAlmostEqual(rows["Gross Profit"]["actual"], 326365.86, 2)

    def test_only_marketing_moves_in_the_data(self):
        b = {(r["line_item"]): r for r in self.before.payload["variance"]["comparisons"]["budget"]["rows"]}
        a = {(r["line_item"]): r for r in self.after.payload["variance"]["comparisons"]["budget"]["rows"]}
        for line in b:
            if line in ("Marketing", "Operating Income"):
                continue
            self.assertEqual(b[line]["actual"], a[line]["actual"], line)
        self.assertAlmostEqual(a["Marketing"]["actual"] - b["Marketing"]["actual"], 1000.0, 2)
        self.assertEqual(self.before.payload["kpis"]["cards"][0]["value"], self.after.payload["kpis"]["cards"][0]["value"])

    def test_variance_workbook_holds_the_exact_values(self):
        self.assertAlmostEqual(detail_value(self.before, "2025-12", "Marketing", 2), 70404.13, 2)
        self.assertAlmostEqual(detail_value(self.after, "2025-12", "Marketing", 2), 71404.13, 2)
        self.assertAlmostEqual(detail_value(self.before, "2025-12", "Operating Income", 4), -58521.26, 2)
        self.assertAlmostEqual(detail_value(self.after, "2025-12", "Operating Income", 4), -59521.26, 2)
        wf = wb_of(self.after, "variance_analysis.xlsx")["Waterfall"]
        found = {wf.cell(row=r, column=1).value: wf.cell(row=r, column=2).value for r in range(28, 45)}
        self.assertAlmostEqual(found["Sum of leaf-level driver impacts"], -59521.26, 2)
        self.assertAlmostEqual(found["Operating Income variance"], -59521.26, 2)
        self.assertEqual(found["Difference"], 0)
        self.assertAlmostEqual(found["Marketing"], -5499.39, 2)

    def test_kpi_workbook_detail_matches(self):
        ws = wb_of(self.after, "kpi_dashboard.xlsx")["KPI Detail"]
        rows = {ws.cell(row=r, column=1).value: ws.cell(row=r, column=2).value for r in range(5, 11)}
        self.assertAlmostEqual(rows["Operating Income"], 107859.17, 2)
        self.assertAlmostEqual(rows["Revenue"], 775349.93, 2)

    def test_checklist_has_a_new_run_id_but_unchanged_control_findings(self):
        self.assertNotEqual(self.before.run_id, self.after.run_id)
        for r in (self.before, self.after):
            self.assertIn(r.run_id, cell_text(r, "close_checklist.xlsx"))
        key = lambda r: [(c["control_id"], c["status"]) for c in r.payload["close"]["controls"]]
        self.assertEqual(key(self.before), key(self.after))
        self.assertEqual(self.before.payload["close"]["controls_summary"], self.after.payload["close"]["controls_summary"])

    def test_the_run_reference_and_period_are_on_all_three_workbooks(self):
        for r in (self.before, self.after):
            for name in report_run.WORKBOOK_NAMES:
                wb = wb_of(r, name)
                self.assertIn(r.run_id, wb.properties.subject, name)
                self.assertIn("December 2025", wb.properties.subject, name)
                text = cell_text(r, name)
                self.assertIn(r.run_id, text, name)
                self.assertIn("December 2025", text, name)

    def test_lowering_december_cogs_clears_acc03_and_the_control_log_changes(self):
        cleared = report_run.run_report(templates.with_amount_set(
            S.baseline(), "actual", "2025-12", "COGS", D("420000")))
        def acc03(r):
            return {c["control_id"]: c for c in r.payload["close"]["controls"]}["ACC-03"]
        self.assertEqual(acc03(self.before)["status"], "Exception")
        self.assertEqual(acc03(cleared)["status"], "Effective")
        self.assertIn("below Budget", acc03(cleared)["detail"])
        self.assertIn("below Forecast", acc03(cleared)["detail"])
        self.assertEqual(cleared.payload["close"]["controls_summary"]["controls_exception"], 0)
        self.assertEqual(cleared.payload["close"]["controls_summary"]["controls_effective"], 6)
        ws = wb_of(cleared, "close_checklist.xlsx")["Controls Log"]
        status = {ws.cell(row=r, column=1).value: ws.cell(row=r, column=10).value for r in range(6, 18)}
        self.assertEqual(status["ACC-03"], "Effective")
        ws0 = wb_of(self.before, "close_checklist.xlsx")["Controls Log"]
        status0 = {ws0.cell(row=r, column=1).value: ws0.cell(row=r, column=10).value for r in range(6, 18)}
        self.assertEqual(status0["ACC-03"], "Exception")


class TestControlsAndChecklistForARun(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.result = report_run.run_report(S.baseline())
        cls.close = cls.result.payload["close"]

    def test_baseline_summary_is_5_effective_1_exception_6_not_assessed(self):
        s = self.close["controls_summary"]
        self.assertEqual((s["controls_effective"], s["controls_exception"], s["controls_not_assessed"],
                          s["controls_total"]), (5, 1, 6, 12))
        by_id = {c["control_id"]: c["status"] for c in self.close["controls"]}
        for cid in ("COMP-01", "COMP-02", "COMP-03", "COMP-04", "ACC-01"):
            self.assertEqual(by_id[cid], "Effective")
        self.assertEqual(by_id["ACC-03"], "Exception")
        for cid in ("ACC-02", "ACC-04", "AUTH-01", "AUTH-02", "AUTH-03", "AUTH-04"):
            self.assertEqual(by_id[cid], "Not assessed", cid)

    def test_not_assessed_controls_say_what_evidence_is_needed_and_never_default_to_effective(self):
        for c in self.close["controls"]:
            if c["status"] == "Not assessed":
                self.assertIn("Evidence needed", c["detail"])
                self.assertIn("Evidence needed", c["exception_remediation"])
        self.assertNotIn("CAP-2025", cell_text(self.result, "close_checklist.xlsx"))

    def test_checklist_is_fresh_ten_tasks_not_started_without_invented_evidence(self):
        cal = self.close["calendar"]
        self.assertEqual(len(cal), 10)
        for t in cal:
            self.assertEqual(t["status"], "Not Started")
            self.assertEqual(t["exception_notes"], "")
            self.assertEqual(t["approved_workaround"], "")
            self.assertTrue(t["evidence_ref"].startswith("Expected evidence:"))
            self.assertNotRegex(t["evidence_ref"], r"\d{4}-\d{2}")
        sample = {t["task_id"]: t for t in controls.close_calendar().to_dict("records")}
        for t in cal:  # roles and dependencies are the recommended ones
            self.assertEqual((t["owner"], t["reviewer"], t["depends_on"]),
                             (sample[t["task_id"]]["owner"], sample[t["task_id"]]["reviewer"], sample[t["task_id"]]["depends_on"]))
        s = self.close["summary"]
        self.assertEqual((s["tasks_complete"], s["tasks_open"], s["current_close_day"],
                          s["exception_tasks"], s["blocked_tasks"]), (0, 10, 0, 0, 0))
        text = cell_text(self.result, "close_checklist.xlsx")
        self.assertNotIn("1,240", text)
        self.assertNotIn("Day 5", text.replace("Day 1-5", ""))
        self.assertIn("not started", text.lower())

    def test_packaged_sample_calendar_still_tells_its_simulated_story(self):
        cal = controls.close_calendar()
        s = controls.close_calendar_summary()
        self.assertEqual(s["tasks_total"], 10)
        self.assertEqual(s, controls.close_calendar_summary(cal))
        self.assertGreater(s["tasks_complete"], 0)
        self.assertGreater(s["current_close_day"], 0)
        self.assertIn("Exception", set(cal["status"]))
        db = REPO / "data" / "close_pack.db"
        if db.exists():
            sample = controls.controls_summary(controls.evaluate_controls(str(db)))
            self.assertEqual(sample["controls_not_assessed"], 0)


class TestNoSampleLeakage(unittest.TestCase):
    def test_a_different_year_is_labelled_from_the_data_everywhere(self):
        r = report_run.run_report(templates.shifted_to_year(S.baseline(), 2031))
        self.assertEqual(r.payload["meta"]["current_period"], "2031-12")
        for name in report_run.WORKBOOK_NAMES:
            text = cell_text(r, name)
            self.assertNotIn("2025", text, name)
            self.assertNotIn("Beacon", text, name)
        import re
        self.assertIsNone(re.search(r"(?<![\d.])2025(?![\d])", str(r.payload)), "a 2025 year token leaked")
        wb = wb_of(r, "kpi_dashboard.xlsx")
        self.assertIn("2031", wb["Dashboard"]["B2"].value)
        # the chart title is rendered into an image, so check the source function
        png = excel_export.render_revenue_trend_png(["2031-01", "2031-02"], [1, 2], [1, 2], [1, 2])
        self.assertGreater(len(png.getvalue()), 1000)

    def test_generated_meta_says_so_and_carries_the_run_reference(self):
        r = report_run.run_report(S.baseline(), source="Example: Beacon baseline (synthetic)")
        m = r.payload["meta"]
        self.assertEqual((m["mode"], m["run_id"], m["source"]), ("generated", r.run_id, "Example: Beacon baseline (synthetic)"))
        self.assertEqual(m["generated_at"], r.generated_at)
        self.assertTrue(m["generated_at"].endswith("+00:00"))
        self.assertNotIn("Beacon", m["company_name"])


class TestIsolationCleanupConcurrency(unittest.TestCase):
    def leftovers(self):
        return set(glob.glob(os.path.join(tempfile.gettempdir(), "close_pack_run_*")))

    def test_a_run_leaves_tracked_files_the_demo_db_and_temp_dirs_untouched(self):
        before_status = subprocess.run(["git", "status", "--porcelain", "--", "data", "output", "deliverables",
                                        "frontend/src/data", "frontend/public"],
                                       cwd=REPO, capture_output=True, text=True).stdout
        db = REPO / "data" / "close_pack.db"
        before_db = (db.stat().st_mtime_ns, db.stat().st_size) if db.exists() else None
        out_before = sorted(p.name for p in (REPO / "output").glob("*")) if (REPO / "output").exists() else None
        temp_before = self.leftovers()
        report_run.run_report(S.baseline())
        self.assertEqual(self.leftovers(), temp_before)
        self.assertEqual((db.stat().st_mtime_ns, db.stat().st_size) if db.exists() else None, before_db)
        self.assertEqual(sorted(p.name for p in (REPO / "output").glob("*")) if (REPO / "output").exists() else None, out_before)
        after_status = subprocess.run(["git", "status", "--porcelain", "--", "data", "output", "deliverables",
                                       "frontend/src/data", "frontend/public"],
                                      cwd=REPO, capture_output=True, text=True).stdout
        self.assertEqual(before_status, after_status)

    def test_temp_dir_is_removed_when_a_run_fails_midway(self):
        before = self.leftovers()
        with mock.patch.object(excel_export, "build_variance_workbook", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                report_run.run_report(S.baseline())
        self.assertEqual(self.leftovers(), before)

    def test_a_reconciliation_break_publishes_nothing(self):
        before = self.leftovers()
        with mock.patch.object(report_run, "verify_bridge_in_cents",
                               side_effect=report_run.ReportIntegrityError("bridge does not reconcile")):
            with self.assertRaises(report_run.ReportIntegrityError):
                report_run.run_report(S.baseline())
        self.assertEqual(self.leftovers(), before)

    def test_an_engine_disagreeing_with_the_exact_recomputation_is_caught(self):
        parsed = S.baseline()
        db_dir = tempfile.mkdtemp()
        try:
            db = Path(db_dir) / "x.db"
            report_run.load_into_db(parsed, db)
            var_df = variance.compute_variance(variance.load_pnl(db))
            var_df.loc[(var_df["month"] == "2025-12") & (var_df["line_item"] == "Operating Income"), "actual"] += 0.01
            with self.assertRaises(report_run.ReportIntegrityError):
                report_run.verify_bridge_in_cents(parsed, var_df, "2025-12")
        finally:
            import shutil
            shutil.rmtree(db_dir, ignore_errors=True)

    def test_parallel_runs_with_different_inputs_do_not_cross_contaminate(self):
        variants = [templates.with_changed_amount(S.baseline(), "actual", "2025-12", "Marketing", D(i * 1000))
                    for i in range(6)]
        with ThreadPoolExecutor(max_workers=6) as ex:
            results = list(ex.map(report_run.run_report, variants))
        self.assertEqual(len({r.run_id for r in results}), 6)
        for i, r in enumerate(results):
            expected = D("108859.17") - D(i * 1000)
            self.assertEqual(D(r.payload["exact"]["actual_oi"]), expected, i)
            ws = wb_of(r, "variance_analysis.xlsx")["Variance Detail"]
            self.assertAlmostEqual(detail_value(r, "2025-12", "Operating Income", 2), float(expected), 2)
            self.assertIn(r.run_id, cell_text(r, "close_checklist.xlsx"))

    def test_workbooks_reopen_and_every_workbook_is_a_valid_xlsx(self):
        r = report_run.run_report(S.baseline())
        for name, blob in r.workbooks.items():
            self.assertEqual(blob[:2], b"PK")
            self.assertGreater(len(blob), 5000)
            wb = openpyxl.load_workbook(io.BytesIO(blob))
            self.assertGreaterEqual(len(wb.sheetnames), 1)

    def test_load_pnl_checks_the_whole_key_set_before_merging(self):
        import sqlite3
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "x.db"
            report_run.load_into_db(S.baseline(), db)
            conn = sqlite3.connect(db)
            conn.execute("DELETE FROM budgets WHERE month='2025-07' AND line_item='Other'")
            conn.commit()
            conn.close()
            with self.assertRaisesRegex(ValueError, "do not cover the same"):
                variance.load_pnl(db)


class TestPackagedSamplePathUnchanged(unittest.TestCase):
    """The instant sample must be unaffected by the V2 changes."""

    def test_sample_controls_and_cards_are_what_the_checked_in_json_says(self):
        import json
        db = REPO / "data" / "close_pack.db"
        if not db.exists():
            self.skipTest("demo database not generated")
        from close_pack import kpi, payloads
        var_df = variance.compute_variance(variance.load_pnl(db))
        inputs = kpi.load_kpi_inputs(db)
        period = max(var_df["month"])
        built = payloads.build_kpis(inputs, period)
        checked_in = json.loads((REPO / "frontend/src/data/kpis.json").read_text())
        for a, b in zip(built["cards"], checked_in["cards"]):
            self.assertEqual(a["key"], b["key"])
            self.assertAlmostEqual(a["value"], b["value"], 4)
            self.assertEqual(a["rag"], b["rag"])
        v = payloads.build_variance(var_df, period)
        v0 = json.loads((REPO / "frontend/src/data/variance.json").read_text())
        self.assertEqual(v["narrative"], v0["narrative"])
        self.assertEqual(v["waterfall"]["reconciliation"]["difference"], 0)
        controls_df = controls.evaluate_controls(str(db), mode="sample")
        c0 = json.loads((REPO / "frontend/src/data/close.json").read_text())
        self.assertEqual([c["status"] for c in controls_df.to_dict("records")], [c["status"] for c in c0["controls"]])
        self.assertEqual(controls.close_calendar().to_dict("records"), c0["calendar"])


if __name__ == "__main__":
    unittest.main()
