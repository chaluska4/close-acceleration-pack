"""
Input templates: render a validated `ParsedInput` as CSV or Excel files that
follow the input contract (close_pack/inputs.py), and derive variants of it.

One generator serves both formats, so the CSV and the workbook for the same
data always parse to identical records. Used to produce the downloadable
templates, the one-cell example, and the regression fixtures in the tests.
"""

import csv
import io
from decimal import Decimal
from typing import Dict, Tuple

from close_pack.inputs import (
    COLUMNS, LINE_SUFFIXES, SCENARIOS, SUFFIX_TO_LINE, ParsedInput,
)

SCENARIO_FILL = {"actual": "DCE6F1", "budget": "E7E6E6", "forecast": "FFF2CC"}
HEADER_FILL = "1F3864"


def _row_values(parsed: ParsedInput, period: str) -> list:
    row = [period, parsed.units[period]]
    for scenario in SCENARIOS:
        for suffix in LINE_SUFFIXES:
            row.append(parsed.amounts[(scenario, period, SUFFIX_TO_LINE[suffix])])
    return row


def render_csv(parsed: ParsedInput) -> bytes:
    """UTF-8 (no BOM), comma separated, header in the contract order."""
    buf = io.StringIO(newline="")
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(COLUMNS)
    for period in parsed.periods:
        w.writerow([f"{v:.2f}" if isinstance(v, Decimal) else v for v in _row_values(parsed, period)])
    return buf.getvalue().encode("utf-8")


def render_xlsx(parsed: ParsedInput) -> bytes:
    """One visible sheet named Data, header on row 1, frozen header row and
    period column, a distinct fill per scenario, values only (no formulas)."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = "Data"
    ws.append(COLUMNS)
    for period in parsed.periods:
        ws.append([float(v) if isinstance(v, Decimal) else v for v in _row_values(parsed, period)])

    for c, name in enumerate(COLUMNS, start=1):
        scenario = next((s for s in SCENARIOS if name.startswith(s + "_")), None)
        head = ws.cell(row=1, column=c)
        if scenario is None:
            head.fill = PatternFill("solid", fgColor=HEADER_FILL)
            head.font = Font(bold=True, color="FFFFFF")
        else:
            head.fill = PatternFill("solid", fgColor=SCENARIO_FILL[scenario])
            head.font = Font(bold=True, color="1F3864")
        head.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(c)].width = 12 if c <= 2 else 16
        for r in range(2, ws.max_row + 1):
            cell = ws.cell(row=r, column=c)
            if c == 1:
                cell.number_format = "@"
            elif c == 2:
                cell.number_format = "#,##0"
            else:
                cell.number_format = "#,##0.00"
                if scenario:
                    cell.fill = PatternFill("solid", fgColor=SCENARIO_FILL[scenario])
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = "B2"  # header row and the period column stay in view
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def from_series(year: int, series: Dict[str, Dict[str, list]], units_sold: list) -> ParsedInput:
    """Build a ParsedInput from the synthetic generator's output shape:
    series[scenario][line_item] -> 12 monthly floats, plus 12 unit counts.
    Values are rounded to whole cents."""
    periods = tuple(f"{year}-{m:02d}" for m in range(1, 13))
    amounts: Dict[Tuple[str, str, str], Decimal] = {}
    for scenario in SCENARIOS:
        for line, values in series[scenario].items():
            for period, v in zip(periods, values):
                amounts[(scenario, period, line)] = Decimal(repr(round(float(v), 2))).quantize(Decimal("0.01"))
    units = {p: int(u) for p, u in zip(periods, units_sold)}
    return ParsedInput(year=year, periods=periods, amounts=amounts, units=units, source_format="generated")


def with_changed_amount(parsed: ParsedInput, scenario: str, period: str, line_item: str,
                        delta: Decimal) -> ParsedInput:
    """The one-cell example: a copy of `parsed` with `delta` added to ONE
    scenario/month/line cell, everything else untouched."""
    amounts = dict(parsed.amounts)
    key = (scenario, period, line_item)
    amounts[key] = (amounts[key] + Decimal(delta)).quantize(Decimal("0.01"))
    return ParsedInput(parsed.year, parsed.periods, amounts, dict(parsed.units), parsed.source_format)


def with_amount_set(parsed: ParsedInput, scenario: str, period: str, line_item: str,
                    value: Decimal) -> ParsedInput:
    amounts = dict(parsed.amounts)
    amounts[(scenario, period, line_item)] = Decimal(value).quantize(Decimal("0.01"))
    return ParsedInput(parsed.year, parsed.periods, amounts, dict(parsed.units), parsed.source_format)


def shifted_to_year(parsed: ParsedInput, year: int) -> ParsedInput:
    """The same numbers relabelled to another calendar year (regression
    fixture: nothing may depend on the sample's 2025)."""
    def remap(p: str) -> str:
        return f"{year}-{p[5:]}"
    return ParsedInput(
        year=year,
        periods=tuple(remap(p) for p in parsed.periods),
        amounts={(s, remap(p), l): v for (s, p, l), v in parsed.amounts.items()},
        units={remap(p): u for p, u in parsed.units.items()},
        source_format=parsed.source_format,
    )
