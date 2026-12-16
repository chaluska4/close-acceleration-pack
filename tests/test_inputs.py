"""
Input contract v1 (close_pack/inputs.py): what is accepted, what is
rejected, and that rejections are actionable without echoing the file.
"""

import io
import json
import sys
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _support as S  # noqa: E402

import openpyxl  # noqa: E402

from close_pack import inputs, templates  # noqa: E402
from close_pack.inputs import InputValidationError  # noqa: E402


def codes(exc):
    return [i.code for i in exc.issues]


class TestContract(unittest.TestCase):
    def test_exactly_23_unique_fields_in_the_specified_order(self):
        self.assertEqual(len(inputs.COLUMNS), 23)
        self.assertEqual(inputs.COLUMNS[:3], ["period", "units_sold", "actual_revenue"])
        self.assertEqual(inputs.COLUMNS[9:11], ["budget_revenue", "budget_cogs"])
        self.assertEqual(inputs.COLUMNS[-1], "forecast_other")
        self.assertEqual(S.csv_rows(S.baseline())[0], inputs.COLUMNS)

    def test_maps_to_84_records_per_scenario_and_12_unit_records(self):
        p = S.baseline()
        for scenario in inputs.SCENARIOS:
            self.assertEqual(sum(1 for k in p.amounts if k[0] == scenario), 84)
        self.assertEqual(len(p.units), 12)

    def test_csv_and_xlsx_round_trip_to_identical_normalized_records(self):
        base = S.baseline()
        from_csv = inputs.parse_upload("a.csv", templates.render_csv(base))
        from_xlsx = inputs.parse_upload("a.xlsx", templates.render_xlsx(base))
        self.assertEqual(from_csv.normalized_records(), from_xlsx.normalized_records())
        self.assertEqual(from_csv.normalized_records(), base.normalized_records())
        self.assertEqual((from_csv.source_format, from_xlsx.source_format), ("csv", "xlsx"))

    def test_template_workbook_follows_its_own_spec(self):
        wb = openpyxl.load_workbook(io.BytesIO(templates.render_xlsx(S.baseline())))
        self.assertEqual(wb.sheetnames, ["Data"])
        ws = wb["Data"]
        self.assertEqual(ws.sheet_state, "visible")
        self.assertEqual([c.value for c in ws[1]], inputs.COLUMNS)
        self.assertEqual(ws.freeze_panes, "B2")
        fills = {ws.cell(row=1, column=c).fill.fgColor.rgb for c in (3, 10, 17)}
        self.assertEqual(len(fills), 3, "actual/budget/forecast headers need distinct colors")
        self.assertFalse(any(c.data_type == "f" for row in ws.iter_rows() for c in row))
        self.assertIsInstance(ws["A2"].value, str)  # period is text

    def test_bom_crlf_reordered_columns_and_rows_are_accepted_and_sorted(self):
        rows = S.csv_rows(S.baseline())
        header, body = rows[0], rows[1:]
        order = list(reversed(range(len(header))))
        shuffled = [[header[i] for i in order]] + [[r[i] for i in order] for r in reversed(body)]
        parsed = inputs.parse_upload("x.csv", S.rows_to_csv(shuffled, bom=True, newline="\r\n"))
        self.assertEqual(parsed.periods[0], "2025-01")
        self.assertEqual(parsed.normalized_records(), S.baseline().normalized_records())

    def test_identical_scenarios_are_valid(self):
        base = S.baseline()
        amounts = {(s, p, l): base.amounts[("actual", p, l)] for (s, p, l) in base.amounts}
        same = inputs.ParsedInput(base.year, base.periods, amounts, base.units, "csv")
        parsed = inputs.parse_upload("x.csv", templates.render_csv(same))
        self.assertEqual(parsed.row_count, 12)

    def test_losses_are_permitted(self):
        # costs far above revenue: negative operating income is legitimate.
        base = S.baseline()
        loss = templates.with_changed_amount(base, "actual", "2025-03", "Salaries", 5_000_000)
        inputs.parse_upload("x.csv", templates.render_csv(loss))

    def test_a_different_calendar_year_is_accepted(self):
        shifted = templates.shifted_to_year(S.baseline(), 2031)
        parsed = inputs.parse_upload("x.csv", templates.render_csv(shifted))
        self.assertEqual((parsed.year, parsed.periods[0], parsed.periods[-1]), (2031, "2031-01", "2031-12"))


class TestRejections(unittest.TestCase):
    def setUp(self):
        self.rows = S.csv_rows(S.baseline())
        self.h = {n: i for i, n in enumerate(self.rows[0])}

    def edit(self, row, col, value):
        rows = [list(r) for r in self.rows]
        rows[row - 1][self.h[col]] = value
        return S.rows_to_csv(rows)

    def reject(self, data):
        with self.assertRaises(InputValidationError) as cm:
            inputs.parse_upload("x.csv", data)
        return cm.exception

    def test_actionable_row_and_field_message(self):
        exc = self.reject(self.edit(8, "actual_cogs", "-5"))
        issue = exc.issues[0]
        self.assertEqual((issue.row, issue.field, issue.code), (8, "actual_cogs", "negative_amount"))
        self.assertTrue(issue.message.startswith("Row 8 · actual_cogs: enter a nonnegative amount in dollars"))

    def test_amount_rules(self):
        cases = {
            "negative cost": ("actual_cogs", "-0.01", "negative_amount"),
            "zero revenue": ("budget_revenue", "0", "not_positive"),
            "negative revenue": ("forecast_revenue", "-1", "not_positive"),
            "blank": ("actual_other", "", "blank_value"),
            "whitespace": ("actual_other", "   ", "blank_value"),
            "thousands separator": ("actual_marketing", "1,234.50", "not_numeric"),
            "currency symbol": ("actual_marketing", "$100", "not_numeric"),
            "parentheses": ("actual_marketing", "(100)", "not_numeric"),
            "percent": ("actual_marketing", "5%", "not_numeric"),
            "exponent": ("actual_marketing", "1e3", "not_numeric"),
            "nan": ("actual_marketing", "NaN", "not_numeric"),
            "infinity": ("actual_marketing", "Infinity", "not_numeric"),
            "formula text": ("actual_marketing", "=1+1", "not_numeric"),
            "three decimals": ("actual_marketing", "10.123", "too_many_decimals"),
            "over a billion": ("actual_marketing", "1000000000.01", "amount_too_large"),
        }
        for label, (col, value, code) in cases.items():
            with self.subTest(label):
                self.assertIn(code, codes(self.reject(self.edit(5, col, value))))

    def test_amount_boundaries_are_accepted(self):
        for value in ("0", "0.00", "1000000000", "1000000000.00", "12.30", "12.3", "00012.30"):
            with self.subTest(value):
                inputs.parse_upload("x.csv", self.edit(5, "actual_marketing", value))
        inputs.parse_upload("x.csv", self.edit(5, "actual_revenue", "0.01"))

    def test_units_rules(self):
        for value in ("0", "-5", "1.5", "abc", "", "100000001", "1e3"):
            with self.subTest(value):
                self.reject(self.edit(4, "units_sold", value))
        for value in ("1", "100000000"):
            with self.subTest(value):
                inputs.parse_upload("x.csv", self.edit(4, "units_sold", value))

    def test_period_rules(self):
        for value in ("2025-13", "2025-00", "25-01", "Jan 2025", "2025/01", "2025-1", ""):
            with self.subTest(value):
                self.reject(self.edit(3, "period", value))

    def test_duplicate_missing_and_mixed_periods(self):
        exc = self.reject(self.edit(4, "period", "2025-01"))
        self.assertIn("duplicate_period", codes(exc))
        self.assertIn("missing_period", codes(exc))
        exc = self.reject(self.edit(4, "period", "2024-03"))
        self.assertIn("mixed_years", codes(exc))

    def test_row_count(self):
        eleven = [list(r) for r in self.rows[:-1]]
        self.assertIn("wrong_row_count", codes(self.reject(S.rows_to_csv(eleven))))
        thirteen = [list(r) for r in self.rows] + [list(self.rows[-1])]
        self.assertIn("wrong_row_count", codes(self.reject(S.rows_to_csv(thirteen))))
        self.assertIn("empty_file", codes(self.reject(b"")))
        self.assertIn("wrong_row_count", codes(self.reject(S.rows_to_csv(self.rows[:1]))))

    def test_columns_missing_extra_duplicate(self):
        rows = [list(r) for r in self.rows]
        missing = [r[:-1] for r in rows]
        exc = self.reject(S.rows_to_csv(missing))
        self.assertEqual(codes(exc), ["missing_column"])
        self.assertEqual(exc.issues[0].field, "forecast_other")
        extra = [r + ["x"] for r in rows]
        self.assertIn("unexpected_column", codes(self.reject(S.rows_to_csv(extra))))
        dup = [r + [r[0]] for r in rows]
        dup[0][-1] = "period"
        self.assertIn("duplicate_column", codes(self.reject(S.rows_to_csv(dup))))
        renamed = [list(r) for r in rows]
        renamed[0][2] = "Actual Revenue"
        found = codes(self.reject(S.rows_to_csv(renamed)))
        self.assertIn("missing_column", found)
        self.assertIn("unexpected_column", found)

    def test_errors_never_echo_cell_contents(self):
        secrets = ["SECRET-ACCT-9911", "Zebra Corp payroll"]
        rows = [list(r) for r in self.rows]
        rows[2][self.h["actual_marketing"]] = secrets[0]
        rows[3][self.h["period"]] = secrets[1]
        rows[0].append("SECRETCOLUMN")
        rows[1].append("SECRETEXTRA")
        for variant in (rows, [r[:-1] for r in rows]):
            exc = self.reject(S.rows_to_csv(variant))
            blob = json.dumps([i.to_dict() for i in exc.issues]) + str(exc)
            for s in secrets + ["SECRETCOLUMN", "SECRETEXTRA"]:
                self.assertNotIn(s, blob)

    def test_issue_list_is_bounded(self):
        rows = [list(r) for r in self.rows]
        for r in rows[1:]:
            for c in range(2, len(r)):
                r[c] = "bad"
        exc = self.reject(S.rows_to_csv(rows))
        self.assertEqual(len(exc.issues), inputs.MAX_ISSUES)
        self.assertGreater(exc.total_issues, inputs.MAX_ISSUES)
        self.assertTrue(exc.truncated)

    def test_non_utf8_and_binary_and_oversize(self):
        self.assertEqual(self.reject(b"\xff\xfe\x00bad").status, 415)
        self.assertEqual(self.reject(b"\x89PNG\r\n\x1a\n\x00\x00\x00").status, 415)
        self.assertEqual(self.reject(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 100).status, 415)
        self.assertEqual(self.reject(b"a" * (inputs.MAX_FILE_BYTES + 1)).status, 413)

    def test_no_partial_result_on_failure(self):
        with self.assertRaises(InputValidationError):
            inputs.parse_upload("x.csv", self.edit(12, "actual_cogs", "oops"))


class TestWorkbookHardening(unittest.TestCase):
    def setUp(self):
        self.good = templates.render_xlsx(S.baseline())

    def reject(self, data, status=422):
        with self.assertRaises(InputValidationError) as cm:
            inputs.parse_upload("x.xlsx", data)
        self.assertEqual(cm.exception.status, status)
        return cm.exception

    def workbook(self, mutate):
        wb = openpyxl.load_workbook(io.BytesIO(self.good))
        mutate(wb)
        out = io.BytesIO()
        wb.save(out)
        return out.getvalue()

    def test_formulas_are_rejected_even_with_a_literal_result(self):
        def m(wb):
            wb["Data"]["C5"] = "=1000+2"
        exc = self.reject(self.workbook(m), status=415 if False else 422)
        self.assertEqual(codes(exc)[0], "formula_not_allowed")

    def test_extra_or_misnamed_sheet_is_rejected(self):
        self.assertIn("bad_sheets", codes(self.reject(self.workbook(lambda wb: wb.create_sheet("Notes")))))
        self.assertIn("bad_sheets", codes(self.reject(self.workbook(lambda wb: setattr(wb["Data"], "title", "Sheet1")))))

    def test_text_in_a_numeric_cell_and_dates_in_period_are_rejected(self):
        def m(wb):
            wb["Data"]["C4"] = "ten thousand"
            wb["Data"]["A5"] = __import__("datetime").datetime(2025, 3, 1)
        found = codes(self.reject(self.workbook(m)))
        self.assertIn("not_numeric", found)
        self.assertIn("bad_period", found)

    def test_macros_external_links_embeddings_and_dtds_are_rejected(self):
        for label, extra, replace in [
            ("macro", {"xl/vbaProject.bin": b"x"}, None),
            ("external link", {"xl/externalLinks/externalLink1.xml": b"<x/>"}, None),
            ("embedding", {"xl/embeddings/oleObject1.bin": b"x"}, None),
            ("dtd", None, {"xl/workbook.xml": b'<!DOCTYPE x [<!ENTITY a "b">]>' + zipfile.ZipFile(io.BytesIO(self.good)).read("xl/workbook.xml")}),
        ]:
            with self.subTest(label):
                self.reject(S.xlsx_with_members(self.good, extra, replace), status=415)

    def test_zip_bomb_and_member_limits(self):
        bomb = S.xlsx_with_members(self.good, {"xl/media/zeros.xml": b"\0" * (inputs.MAX_EXPANDED_BYTES + 1024)})
        self.assertLess(len(bomb), inputs.MAX_FILE_BYTES)
        self.assertIn("expanded_too_large", codes(self.reject(bomb, status=413)))
        many = S.xlsx_with_members(self.good, {f"xl/x{i}.txt": b"." for i in range(inputs.MAX_ZIP_MEMBERS + 1)})
        self.assertIn("too_many_members", codes(self.reject(many, status=413)))

    def test_not_a_real_package(self):
        self.reject(b"PK\x03\x04" + b"junk" * 50, status=415)
        notxl = io.BytesIO()
        with zipfile.ZipFile(notxl, "w") as z:
            z.writestr("hello.txt", "hi")
        self.reject(notxl.getvalue(), status=415)

    def test_extra_cells_beyond_the_contract_are_rejected(self):
        def m(wb):
            wb["Data"].cell(row=3, column=30, value="stray")
        self.assertIn("unexpected_column", codes(self.reject(self.workbook(m))))
        def m2(wb):
            wb["Data"].cell(row=40, column=1, value="stray")
        self.reject(self.workbook(m2))



class CheckedInTemplatesAreCurrent(unittest.TestCase):
    """The static templates the browser serves must match the generator, and
    the xlsx must stay parseable by the production parser."""

    def test_files_match_generator(self):
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
        import generate_input_templates as g
        for name, data in g.render_all().items():
            on_disk = (g.OUT_DIR / name).read_bytes()
            if name.endswith(".csv"):
                self.assertEqual(on_disk, data, f"{name} is stale: run make templates")
            else:  # xlsx bytes embed timestamps; compare parsed content instead
                a = inputs.parse_upload(name, on_disk)
                b = inputs.parse_upload(name, data)
                self.assertEqual(a.normalized_records(), b.normalized_records(), f"{name} is stale: run make templates")

if __name__ == "__main__":
    unittest.main()
