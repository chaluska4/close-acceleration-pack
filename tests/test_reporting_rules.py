"""
FP&A-reviewer checks on the finance contract: exact materiality boundaries,
losses, sign flips, zero and identical scenarios, the derived management
note, and the ACC-03 threshold - at, just above and just below each line.
"""

import json
import sys
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _support as S  # noqa: E402

import pandas as pd  # noqa: E402

from close_pack import commentary, kpi, payloads, report_run, templates, variance  # noqa: E402

LINES = ["Revenue", "COGS", "Salaries", "Marketing", "Facilities", "Professional Services", "Other"]
BASE = {"Revenue": 1_000_000.0, "COGS": 500_000.0, "Salaries": 100_000.0, "Marketing": 50_000.0,
        "Facilities": 30_000.0, "Professional Services": 20_000.0, "Other": 10_000.0}


def one_month(actual=None, budget=None, forecast=None, month="2025-12"):
    sc = {"actual": dict(BASE, **(actual or {})), "budget": dict(BASE, **(budget or {})),
          "forecast": dict(BASE, **(forecast or {}))}
    rows = [{"month": month, "line_item": l, "actual": sc["actual"][l], "budget": sc["budget"][l],
             "forecast": sc["forecast"][l]} for l in LINES]
    return variance.compute_variance(variance.add_subtotals(pd.DataFrame(rows)))


def row(df, line):
    return df[df["line_item"] == line].iloc[0]


class TestMaterialityBoundaries(unittest.TestCase):
    def marketing(self, actual, budget):
        return row(one_month({"Marketing": actual}, {"Marketing": budget}), "Marketing")

    def test_exactly_10000_dollars_is_flagged_just_below_is_not(self):
        # Large base so the percent rule cannot be the reason.
        for actual, budget, expected in [
            (1_010_000.00, 1_000_000.00, True),    # exactly $10,000.00
            (1_009_999.99, 1_000_000.00, False),   # $9,999.99
            (1_010_000.01, 1_000_000.00, True),
            (25_000.33 + 975_000.00, 15_000.33 + 975_000.00, True),  # cent-noise case: float gives 10000.000000000116
        ]:
            with self.subTest(actual=actual, budget=budget):
                self.assertEqual(bool(self.marketing(actual, budget)["flag_vs_budget"]), expected)

    def test_negative_10000_dollars_is_also_flagged(self):
        self.assertTrue(self.marketing(990_000.00, 1_000_000.00)["flag_vs_budget"])
        self.assertFalse(self.marketing(990_000.01, 1_000_000.00)["flag_vs_budget"])

    def test_exactly_5_percent_is_flagged_just_below_is_not(self):
        for actual, budget, expected in [
            (21_000.00, 20_000.00, True),            # 5.000%
            (20_999.99, 20_000.00, False),           # 4.99995%
            (25_925.76, 24_691.20, True),            # 5% on awkward cents
            (25_925.75, 24_691.20, False),
            (19_000.00, 20_000.00, True),            # -5.000%
            (19_000.01, 20_000.00, False),
            (1_050.00, 1_000.00, True),              # exactly at the $1,000 floor, 5%
            (1_049.99, 1_000.00, False),
        ]:
            with self.subTest(actual=actual, budget=budget):
                self.assertEqual(bool(self.marketing(actual, budget)["flag_vs_budget"]), expected)

    def test_percent_is_not_meaningful_below_1000_denominator(self):
        at_floor = self.marketing(1_500.00, 1_000.00)
        self.assertAlmostEqual(at_floor["variance_pct_vs_budget"], 0.5)
        below = self.marketing(1_500.00, 999.99)
        self.assertTrue(pd.isna(below["variance_pct_vs_budget"]))
        self.assertFalse(below["flag_vs_budget"], "$500.01 on a sub-$1,000 base: percent unusable, under $10k")
        self.assertTrue(self.marketing(11_000.00, 999.99)["flag_vs_budget"], "the dollar rule still applies")
        zero = self.marketing(5_000.00, 0.0)
        self.assertTrue(pd.isna(zero["variance_pct_vs_budget"]))
        self.assertFalse(zero["flag_vs_budget"])

    def test_divides_by_the_signed_comparison(self):
        df = one_month({"Revenue": 600_000, "COGS": 700_000}, {"Revenue": 600_000, "COGS": 800_000})
        oi = row(df, "Operating Income")
        # budget OI = 600k-800k-210k = -410k ; actual = 600k-700k-210k = -310k
        self.assertEqual(oi["variance_vs_budget"], 100_000.0)
        self.assertAlmostEqual(oi["variance_pct_vs_budget"], 100_000 / -410_000)
        self.assertGreater(oi["favorable_variance_vs_budget"], 0, "a smaller loss is favorable")


class TestLossesSignFlipsAndDegenerateCases(unittest.TestCase):
    def test_improvement_to_a_smaller_loss_is_favorable_not_adverse(self):
        df = one_month({"Revenue": 700_000}, {"Revenue": 600_000, "COGS": 700_000})
        oi = row(df, "Operating Income")
        self.assertLess(oi["actual"], 0)
        self.assertLess(oi["budget"], 0)
        self.assertGreater(oi["favorable_variance_vs_budget"], 0)
        rows = payloads._pnl_rows(df, "2025-12", "budget")
        self.assertTrue(next(r for r in rows if r["line_item"] == "Operating Income")["favorable"])

    def test_sign_flip_is_not_meaningful_but_the_dollar_rule_applies(self):
        # profit budget, loss actual
        df = one_month({"COGS": 900_000}, {})
        oi = row(df, "Operating Income")
        self.assertLess(oi["actual"], 0)
        self.assertGreater(oi["budget"], 0)
        self.assertTrue(pd.isna(oi["variance_pct_vs_budget"]))
        self.assertTrue(oi["flag_vs_budget"])
        gp_df = one_month({"COGS": 1_200_000}, {})
        gp = row(gp_df, "Gross Profit")
        self.assertTrue(pd.isna(gp["variance_pct_vs_budget"]))
        # cost lines never use the sign-flip rule (a cost cannot be negative)
        self.assertFalse(pd.isna(row(df, "COGS")["variance_pct_vs_budget"]))

    def test_identical_scenarios_have_zero_variance_everywhere_and_nothing_is_flagged(self):
        df = one_month()
        for compare in ("budget", "forecast"):
            self.assertTrue((df[f"variance_vs_{compare}"] == 0).all())
            self.assertFalse(df[f"flag_vs_{compare}"].any())
        rows = payloads._pnl_rows(df, "2025-12", "budget")
        self.assertTrue(all(r["favorable"] is None for r in rows), "zero change is neutral, not favorable")
        note = commentary.management_note(df, "2025-12")
        self.assertIn("matched budget", note["headline"])
        self.assertIn("No line item cleared the materiality threshold", note["text"])

    def test_zero_costs_never_produce_nan_or_infinity(self):
        zeros = {l: 0.0 for l in LINES if l not in ("Revenue", "COGS")}
        df = one_month(dict(zeros, COGS=0.0), dict(zeros, COGS=0.0))
        blob = json.dumps({"v": payloads.build_variance(df, "2025-12")}, allow_nan=False)  # raises on NaN/inf
        self.assertNotIn("Infinity", blob)
        self.assertTrue(pd.isna(row(df, "Marketing")["variance_pct_vs_budget"]))

    def test_rag_band_points_the_right_way_for_a_negative_target(self):
        # budgeted loss of -100k: -97k beats target (Green); -102k is 2% worse (Amber); -110k is Red
        self.assertEqual(kpi.rag_status(-97_000, -100_000, "higher_is_better"), "Green")
        self.assertEqual(kpi.rag_status(-102_000, -100_000, "higher_is_better"), "Amber")
        self.assertEqual(kpi.rag_status(-110_000, -100_000, "higher_is_better"), "Red")
        # unchanged for positive targets
        self.assertEqual(kpi.rag_status(96, 100, "higher_is_better"), "Amber")
        self.assertEqual(kpi.rag_status(94, 100, "higher_is_better"), "Red")
        self.assertEqual(kpi.rag_status(104, 100, "lower_is_better"), "Amber")


class TestBridge(unittest.TestCase):
    def test_bridge_sums_to_the_oi_variance_to_the_cent_for_many_inputs(self):
        import random
        rng = random.Random(7)
        base = S.baseline()
        for trial in range(12):
            p = base
            for _ in range(6):
                scenario = rng.choice(["actual", "budget"])
                line = rng.choice(LINES)
                period = f"2025-{rng.randint(1, 12):02d}"
                delta = Decimal(rng.randint(-5_000_00, 5_000_00)) / 100
                new = max(p.amounts[(scenario, period, line)] + delta, Decimal("1"))
                p = templates.with_amount_set(p, scenario, period, line, new)
            result = report_run.run_report(p)
            self.assertEqual(result.payload["exact"]["bridge_residual"], "0.00", trial)
            recon = result.payload["variance"]["waterfall"]["reconciliation"]
            self.assertEqual(recon["difference"], 0)

    def test_bridge_has_all_seven_leaf_contributions_and_no_subtotals(self):
        df = variance.compute_variance(variance.add_subtotals(pd.DataFrame(
            [{"month": "2025-12", "line_item": l, "actual": BASE[l], "budget": BASE[l], "forecast": BASE[l]}
             for l in LINES])))
        names = [l for l, _ in variance.waterfall_components(df, "2025-12")]
        self.assertEqual(names, ["Revenue", "COGS", "Salaries", "Marketing", "Facilities",
                                 "Professional Services", "Other"])


class TestManagementNote(unittest.TestCase):
    def note_for(self, parsed):
        return report_run.run_report(parsed).payload["management_insights"]["management_note"]

    def test_baseline_note_is_derived_and_matches_the_reference_example(self):
        text = self.note_for(S.baseline())["text"]
        self.assertEqual(text, (
            "December operating income missed budget by $58.5K. Revenue was $83.3K below plan. "
            "COGS was $27.5K below budget in dollars, but consumed 57.91% of sales versus 55.50% planned. "
            "Review product mix and unit costs with Procurement before revising the forecast."))

    def test_note_follows_the_data_not_a_template(self):
        # Clear the COGS-ratio problem: no procurement step, a different closing line.
        p = templates.with_amount_set(S.baseline(), "actual", "2025-12", "COGS", Decimal("420000"))
        note = self.note_for(p)
        self.assertNotIn("Procurement", note["text"])
        self.assertIn("COGS was $56.5K below budget", note["text"])
        self.assertFalse(note["cogs_ratio"]["triggered"])
        # A different year and month label come from the data.
        shifted = templates.shifted_to_year(S.baseline(), 2031)
        self.assertTrue(self.note_for(shifted)["text"].startswith("December operating income"))

    def test_next_step_is_a_question_to_investigate_not_a_cause(self):
        note = self.note_for(S.baseline())
        for banned in ("because", "caused by", "due to", "supplier", "volume problem"):
            self.assertNotIn(banned, note["text"].lower())
        self.assertTrue(note["next_step"].startswith("Review"))

    def test_a_beat_and_an_exact_match(self):
        p = templates.with_changed_amount(S.baseline(), "actual", "2025-12", "Revenue", Decimal("200000"))
        self.assertIn("beat budget by", self.note_for(p)["headline"])


class TestACC03Threshold(unittest.TestCase):
    def controls_for(self, actual_cogs):
        base = S.baseline()
        p = base
        for s in ("actual", "budget", "forecast"):
            p = templates.with_amount_set(p, s, "2025-12", "Revenue", Decimal("1000000"))
        p = templates.with_amount_set(p, "budget", "2025-12", "COGS", Decimal("555000"))
        p = templates.with_amount_set(p, "forecast", "2025-12", "COGS", Decimal("555000"))
        p = templates.with_amount_set(p, "actual", "2025-12", "COGS", Decimal(actual_cogs))
        result = report_run.run_report(p)
        return {c["control_id"]: c for c in result.payload["close"]["controls"]}["ACC-03"]

    def test_exactly_200_bps_is_effective_one_cent_more_is_an_exception(self):
        self.assertEqual(self.controls_for("574999.99")["status"], "Effective")
        self.assertEqual(self.controls_for("575000.00")["status"], "Effective")      # exactly +200 bps: not "more than"
        exc = self.controls_for("575000.01")
        self.assertEqual(exc["status"], "Exception")
        self.assertIn("triggered the exception", exc["detail"])

    def test_evidence_states_both_gaps_and_which_comparison_triggered(self):
        c = self.controls_for("590000.00")
        self.assertIn("Budget", c["detail"])
        self.assertIn("Forecast", c["detail"])
        self.assertIn("bps", c["detail"])


if __name__ == "__main__":
    unittest.main()
