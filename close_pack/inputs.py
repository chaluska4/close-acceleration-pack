"""
Input contract v1: one wide table, one row per calendar month.

A regenerated report starts from a CSV or Excel file with exactly 23 named
columns (see `COLUMNS`): `period`, `units_sold`, then seven P&L lines for
each of the actual, budget and forecast scenarios. This module is the only
place that file is read. It returns either a `ParsedInput` of exact,
validated values or raises `InputValidationError` carrying bounded,
actionable issues. There is no partial result: a file with any problem
produces no financial output at all.

Rules enforced here (the spreadsheet is untrusted input):
  * columns are matched BY NAME - reordered columns and rows are fine;
    missing, extra or duplicate columns are rejected;
  * exactly twelve calendar months of ONE year, no duplicate periods;
  * amounts are plain finite decimals with at most two decimal places, at
    most $1 billion, never blank; revenue strictly positive, costs
    non-negative (entered as positive spend); losses are permitted;
  * units_sold is a whole number from 1 to 100,000,000;
  * nothing is guessed: no sign inference, no currency symbols, thousands
    separators, parentheses, percentages or scientific notation, and no
    silent zero-fill;
  * Excel files may not contain formulas (even with cached values),
    macros, external links, encrypted packages, or XML DTDs/entities, and
    are bounded in size, ZIP members and expanded bytes BEFORE they are
    parsed in earnest;
  * error messages name the row and field but never echo cell contents.

Amounts are held as `Decimal` cents-precision values, so downstream checks
can be exact.
"""

import csv
import io
import re
import zipfile
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from typing import Dict, List, Optional, Tuple

SCHEMA_VERSION = "close-pack-input/v1"

SCENARIOS = ("actual", "budget", "forecast")
LINE_SUFFIXES = ("revenue", "cogs", "salaries", "marketing", "facilities", "professional_services", "other")
SUFFIX_TO_LINE = {
    "revenue": "Revenue",
    "cogs": "COGS",
    "salaries": "Salaries",
    "marketing": "Marketing",
    "facilities": "Facilities",
    "professional_services": "Professional Services",
    "other": "Other",
}
COLUMNS = ["period", "units_sold"] + [f"{s}_{x}" for s in SCENARIOS for x in LINE_SUFFIXES]
assert len(COLUMNS) == 23 and len(set(COLUMNS)) == 23

REVENUE_SUFFIX = "revenue"
EXPECTED_ROWS = 12

# Limits. Enforced by this module (not only at the HTTP edge) so the
# parser is safe to call from anywhere.
MAX_FILE_BYTES = 1 * 1024 * 1024            # 1 MiB upload
MAX_EXPANDED_BYTES = 8 * 1024 * 1024        # 8 MiB uncompressed workbook
MAX_ZIP_MEMBERS = 100
MAX_SCAN_ROWS = 60                          # rows ever read (contract needs 13)
MAX_SCAN_COLS = 40                          # columns ever read (contract needs 23)
MAX_ISSUES = 25                             # issues returned to the caller
MAX_AMOUNT = Decimal("1000000000")          # $1 billion per field
MAX_UNITS = 100_000_000

_PERIOD_RE = re.compile(r"^(\d{4})-(0[1-9]|1[0-2])$")
# A plain decimal: optional minus (so a negative is reported as negative,
# not as "not a number"), digits, optional fraction. No spaces, commas,
# currency symbols, exponents or parentheses.
_DECIMAL_RE = re.compile(r"^-?\d+(\.\d+)?$")
_INT_RE = re.compile(r"^\d+$")


@dataclass(frozen=True)
class Issue:
    """One actionable problem. `row` is the spreadsheet row number as the
    user sees it (header = row 1); None for file- or column-level issues."""
    code: str
    message: str
    row: Optional[int] = None
    field: Optional[str] = None

    def to_dict(self) -> dict:
        return {"code": self.code, "row": self.row, "field": self.field, "message": self.message}


class InputValidationError(Exception):
    """The file broke the input contract. `issues` is bounded to MAX_ISSUES;
    `total_issues` is the full count found."""

    def __init__(self, issues: List[Issue], total_issues: Optional[int] = None, status: int = 422):
        self.issues = issues[:MAX_ISSUES]
        self.total_issues = total_issues if total_issues is not None else len(issues)
        self.status = status  # 413 / 415 / 422, for the HTTP layer
        first = self.issues[0].message if self.issues else "invalid input"
        super().__init__(first)

    @property
    def truncated(self) -> bool:
        return self.total_issues > len(self.issues)


@dataclass(frozen=True)
class ParsedInput:
    """Validated, normalized input: chronological, exact cents."""
    year: int
    periods: Tuple[str, ...]                                 # 12 x 'YYYY-MM', sorted
    amounts: Dict[Tuple[str, str, str], Decimal]             # (scenario, period, line_item) -> USD
    units: Dict[str, int]                                    # period -> units_sold
    source_format: str                                       # "csv" | "xlsx"

    @property
    def row_count(self) -> int:
        return len(self.periods)

    @property
    def period_span(self) -> str:
        return f"{self.periods[0]} to {self.periods[-1]}"

    def normalized_records(self) -> list:
        """Format-independent representation: used to prove that the CSV and
        Excel renderings of the same data parse to identical records."""
        return sorted((k[0], k[1], k[2], str(v)) for k, v in self.amounts.items()) + \
            sorted(("units", p, "units_sold", str(u)) for p, u in self.units.items())


# --------------------------------------------------------------------------
# Public entry points
# --------------------------------------------------------------------------

def parse_upload(filename: str, data: bytes) -> ParsedInput:
    """Parse an uploaded CSV or XLSX. The file TYPE is decided from the
    content (a ZIP/OOXML package vs. text), never from the name alone; the
    name is only a hint used for the error message and is never echoed."""
    if len(data) == 0:
        raise InputValidationError([Issue("empty_file", "The file is empty.")], status=422)
    if len(data) > MAX_FILE_BYTES:
        raise InputValidationError(
            [Issue("file_too_large", f"The file is larger than the {MAX_FILE_BYTES // 1024 // 1024} MiB limit.")],
            status=413)
    if data[:4] == b"PK\x03\x04":
        return parse_xlsx(data)
    if data[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        raise InputValidationError(
            [Issue("unsupported_file", "Encrypted or legacy Office files are not supported. "
                                       "Upload the CSV or .xlsx template.")], status=415)
    if b"\x00" in data[:4096]:
        raise InputValidationError(
            [Issue("unsupported_file", "This is not a CSV or .xlsx file. Upload the CSV or .xlsx template.")],
            status=415)
    return parse_csv(data)


def parse_csv(data: bytes) -> ParsedInput:
    try:
        text = data.decode("utf-8-sig")  # UTF-8, optional BOM
    except UnicodeDecodeError:
        raise InputValidationError(
            [Issue("bad_encoding", "The CSV must be UTF-8 encoded. Re-save it as CSV UTF-8.")], status=415)
    # Sniffing is deliberately NOT used: comma separated per the contract.
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=",", strict=True)
    rows: List[List[object]] = []
    try:
        for i, rec in enumerate(reader):
            if i >= MAX_SCAN_ROWS:
                rows.append(["__extra__"])
                break
            rows.append([c for c in rec])
    except csv.Error:
        raise InputValidationError(
            [Issue("bad_csv", "The file could not be read as comma-separated values.")])
    return _parse_table(rows, "csv")


def parse_xlsx(data: bytes) -> ParsedInput:
    _inspect_package(data)
    # Imported here so a CSV-only caller doesn't pay for openpyxl.
    import openpyxl

    try:
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
    except Exception as exc:  # noqa: BLE001 - any parser failure on untrusted bytes is "unreadable"
        raise InputValidationError(
            [Issue("unreadable_workbook", "The Excel file could not be opened. Re-save it from the template.")]
        ) from exc
    try:
        sheets = wb.worksheets
        if len(sheets) != 1 or sheets[0].title != "Data":
            raise InputValidationError(
                [Issue("bad_sheets", "The workbook must contain exactly one visible worksheet named Data.")])
        ws = sheets[0]
        if ws.sheet_state != "visible":
            raise InputValidationError(
                [Issue("bad_sheets", "The workbook must contain exactly one visible worksheet named Data.")])
        rows: List[List[object]] = []
        formula_rows: List[int] = []
        for r_idx, row in enumerate(ws.iter_rows(min_row=1, max_row=MAX_SCAN_ROWS + 1,
                                                  max_col=MAX_SCAN_COLS + 1), start=1):
            if r_idx > MAX_SCAN_ROWS:
                if any(c.value not in (None, "") for c in row):
                    rows.append(["__extra__"])
                break
            vals: List[object] = []
            for c in row:
                if getattr(c, "data_type", None) == "f":
                    formula_rows.append(r_idx)
                    vals.append(None)
                else:
                    vals.append(c.value)
            rows.append(vals)
        if formula_rows:
            raise InputValidationError([
                Issue("formula_not_allowed", "Formulas are not allowed. Paste values only.", row=r)
                for r in sorted(set(formula_rows))])
    finally:
        wb.close()
    return _parse_table(rows, "xlsx")


# --------------------------------------------------------------------------
# Package inspection (before any real parsing)
# --------------------------------------------------------------------------

def _inspect_package(data: bytes) -> None:
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise InputValidationError(
            [Issue("unsupported_file", "This is not a valid .xlsx file. Upload the CSV or .xlsx template.")],
            status=415)
    with zf:
        infos = zf.infolist()
        if len(infos) > MAX_ZIP_MEMBERS:
            raise InputValidationError(
                [Issue("too_many_members", "The workbook contains too many internal parts.")], status=413)
        total = sum(i.file_size for i in infos)
        if total > MAX_EXPANDED_BYTES:
            raise InputValidationError(
                [Issue("expanded_too_large", "The workbook expands to more than the 8 MiB limit.")], status=413)
        names = [i.filename for i in infos]
        if "[Content_Types].xml" not in names or "xl/workbook.xml" not in names:
            raise InputValidationError(
                [Issue("unsupported_file", "This is not a valid .xlsx file. Upload the CSV or .xlsx template.")],
                status=415)
        lowered = [n.lower() for n in names]
        for n in lowered:
            if n.startswith("/") or ".." in n.split("/") or "\\" in n:
                raise InputValidationError([Issue("unsafe_package", "The workbook contains an unsafe path.")],
                                           status=415)
            if "vbaproject" in n or (n.endswith(".bin") and n.startswith("xl/")):
                raise InputValidationError([Issue("macros_not_allowed", "Macros are not allowed.")], status=415)
            if n.startswith("xl/externallinks/"):
                raise InputValidationError([Issue("external_links", "External links are not allowed.")],
                                           status=415)
            if n.startswith("xl/embeddings/") or "encryptioninfo" in n or "encryptedpackage" in n:
                raise InputValidationError(
                    [Issue("unsupported_file", "Embedded objects and encrypted workbooks are not supported.")],
                    status=415)
        # Bounded read of every XML part to refuse DTDs / entity declarations
        # (billion-laughs, external entities) and macro-enabled content types,
        # independent of whichever XML library later parses the sheet.
        for info in infos:
            if not info.filename.lower().endswith((".xml", ".rels")):
                continue
            if info.file_size > MAX_EXPANDED_BYTES:
                raise InputValidationError([Issue("expanded_too_large", "A workbook part is too large.")],
                                           status=413)
            with zf.open(info) as fh:
                blob = fh.read(MAX_EXPANDED_BYTES + 1)
            if len(blob) > MAX_EXPANDED_BYTES:
                raise InputValidationError([Issue("expanded_too_large", "A workbook part is too large.")],
                                           status=413)
            head = blob.lower()
            if b"<!doctype" in head or b"<!entity" in head:
                raise InputValidationError(
                    [Issue("unsafe_xml", "The workbook contains unsupported XML declarations.")], status=415)
            if info.filename == "[Content_Types].xml" and b"macroenabled" in head:
                raise InputValidationError([Issue("macros_not_allowed", "Macros are not allowed.")], status=415)
            if info.filename.lower().startswith("xl/worksheets/") and (b"<f>" in head or b"<f " in head):
                # A formula element anywhere in a sheet part (cached values
                # included) is a hard stop, even before cell-level checks.
                raise InputValidationError(
                    [Issue("formula_not_allowed", "Formulas are not allowed. Paste values only.")])


# --------------------------------------------------------------------------
# Table validation (shared by CSV and XLSX)
# --------------------------------------------------------------------------

def _blank(v: object) -> bool:
    return v is None or (isinstance(v, str) and v.strip() == "")


def _parse_table(rows: List[List[object]], fmt: str) -> ParsedInput:
    issues: List[Issue] = []
    if not rows:
        raise InputValidationError([Issue("empty_file", "The file is empty.")])

    header = [("" if c is None else (c if isinstance(c, str) else str(c))).strip() for c in rows[0]]
    # Trailing blank header cells are padding, not columns.
    while header and header[-1] == "":
        header.pop()

    if rows[-1] == ["__extra__"]:
        rows = rows[:-1]
        issues.append(Issue("too_many_rows", f"The file has more rows than the {EXPECTED_ROWS} months allowed."))

    # ---- columns -------------------------------------------------------
    col_index: Dict[str, int] = {}
    for i, name in enumerate(header):
        if name == "":
            issues.append(Issue("blank_column_name", f"Column {i + 1} has no header name.", row=1))
        elif name in col_index:
            issues.append(Issue("duplicate_column", f"Column {i + 1} repeats a column name.", row=1))
        elif name in COLUMNS:
            col_index[name] = i
        else:
            # The offending name is user content: report the position only.
            issues.append(Issue("unexpected_column", f"Column {i + 1} is not part of the template. Remove it.",
                                row=1))
    for name in COLUMNS:
        if name not in col_index and not any(i.code == "duplicate_column" for i in issues):
            issues.append(Issue("missing_column", f"Add the required column '{name}'.", row=1, field=name))
    if any(i.code in ("missing_column", "unexpected_column", "duplicate_column", "blank_column_name")
           for i in issues):
        # Row-level checks are meaningless on the wrong columns.
        raise InputValidationError(issues, total_issues=len(issues))

    # ---- rows ----------------------------------------------------------
    data_rows: List[Tuple[int, List[object]]] = []
    for offset, rec in enumerate(rows[1:], start=2):  # spreadsheet row numbers
        if all(_blank(c) for c in rec):
            continue  # fully blank row (e.g. trailing) carries no data
        if len(rec) > len(header) and any(not _blank(c) for c in rec[len(header):]):
            issues.append(Issue("unexpected_column", f"Row {offset} has values beyond the last template column.",
                                row=offset))
        data_rows.append((offset, rec))

    if len(data_rows) != EXPECTED_ROWS:
        issues.append(Issue(
            "wrong_row_count",
            f"Expected exactly {EXPECTED_ROWS} monthly rows (one per month, January to December of one year); "
            f"found {len(data_rows)}."))

    amounts: Dict[Tuple[str, str, str], Decimal] = {}
    units: Dict[str, int] = {}
    seen_periods: Dict[str, int] = {}
    parsed_periods: List[str] = []

    def cell(rec: List[object], name: str) -> object:
        idx = col_index[name]
        return rec[idx] if idx < len(rec) else None

    for row_no, rec in data_rows:
        period = _parse_period(cell(rec, "period"), row_no, issues)
        if period is not None:
            if period in seen_periods:
                issues.append(Issue("duplicate_period", f"Row {row_no} · period: this month appears more than "
                                    f"once (first on row {seen_periods[period]}).", row=row_no, field="period"))
                period = None
            else:
                seen_periods[period] = row_no
                parsed_periods.append(period)

        u = _parse_units(cell(rec, "units_sold"), row_no, issues)

        row_amounts: Dict[Tuple[str, str], Decimal] = {}
        for scenario in SCENARIOS:
            for suffix in LINE_SUFFIXES:
                name = f"{scenario}_{suffix}"
                v = _parse_amount(cell(rec, name), name, suffix == REVENUE_SUFFIX, row_no, issues)
                if v is not None:
                    row_amounts[(scenario, SUFFIX_TO_LINE[suffix])] = v
        if period is not None:
            if u is not None:
                units[period] = u
            for (scenario, line), v in row_amounts.items():
                amounts[(scenario, period, line)] = v

    # ---- periods: one calendar year, all twelve months -----------------
    if parsed_periods:
        years = sorted({int(p[:4]) for p in parsed_periods})
        if len(years) > 1:
            issues.append(Issue("mixed_years", "All rows must be months of a single calendar year."))
        else:
            expected = {f"{years[0]}-{m:02d}" for m in range(1, 13)}
            for missing in sorted(expected - set(parsed_periods)):
                issues.append(Issue("missing_period", f"No row for {missing}. Provide January to December.",
                                    field="period"))

    if issues:
        raise InputValidationError(issues, total_issues=len(issues))

    periods = tuple(sorted(parsed_periods))
    return ParsedInput(
        year=int(periods[0][:4]),
        periods=periods,
        amounts=amounts,
        units=units,
        source_format=fmt,
    )


def _parse_period(raw: object, row: int, issues: List[Issue]) -> Optional[str]:
    if _blank(raw):
        issues.append(Issue("blank_value", f"Row {row} · period: enter the month as text, YYYY-MM.",
                            row=row, field="period"))
        return None
    if not isinstance(raw, str) or not _PERIOD_RE.match(raw.strip()):
        issues.append(Issue("bad_period", f"Row {row} · period: use text in the form YYYY-MM (for example 2025-03).",
                            row=row, field="period"))
        return None
    return raw.strip()


def _parse_units(raw: object, row: int, issues: List[Issue]) -> Optional[int]:
    msg = f"Row {row} · units_sold: enter a whole number of units from 1 to {MAX_UNITS:,}."
    if _blank(raw) or isinstance(raw, bool):
        issues.append(Issue("blank_value" if _blank(raw) else "bad_units", msg, row=row, field="units_sold"))
        return None
    if isinstance(raw, int):
        n = raw
    elif isinstance(raw, float):
        if raw != raw or raw in (float("inf"), float("-inf")) or raw != int(raw):
            issues.append(Issue("bad_units", msg, row=row, field="units_sold"))
            return None
        n = int(raw)
    elif isinstance(raw, str) and _INT_RE.match(raw.strip()):
        n = int(raw.strip())
    else:
        issues.append(Issue("bad_units", msg, row=row, field="units_sold"))
        return None
    if not (1 <= n <= MAX_UNITS):
        issues.append(Issue("bad_units", msg, row=row, field="units_sold"))
        return None
    return n


def _parse_amount(raw: object, name: str, is_revenue: bool, row: int, issues: List[Issue]) -> Optional[Decimal]:
    if is_revenue:
        rule = "enter a positive amount in dollars"
    else:
        rule = "enter a nonnegative amount in dollars"
    base = f"Row {row} · {name}: "
    if _blank(raw):
        issues.append(Issue("blank_value", base + f"this value is blank; {rule}.", row=row, field=name))
        return None
    if isinstance(raw, bool):
        issues.append(Issue("not_numeric", base + f"{rule}, as a plain number.", row=row, field=name))
        return None
    if isinstance(raw, (int, float)):
        if isinstance(raw, float) and (raw != raw or raw in (float("inf"), float("-inf"))):
            issues.append(Issue("not_finite", base + f"{rule}, as a finite number.", row=row, field=name))
            return None
        text = repr(raw)
    elif isinstance(raw, str):
        text = raw.strip()
    else:
        issues.append(Issue("not_numeric", base + f"{rule}, as a plain number.", row=row, field=name))
        return None
    if not _DECIMAL_RE.match(text):
        issues.append(Issue("not_numeric", base + f"{rule}, as a plain number "
                            "(no currency symbols, commas, parentheses, percentages or exponents).",
                            row=row, field=name))
        return None
    try:
        value = Decimal(text)
    except InvalidOperation:  # pragma: no cover - guarded by the regex
        issues.append(Issue("not_numeric", base + f"{rule}, as a plain number.", row=row, field=name))
        return None
    if value.as_tuple().exponent < -2 and value != value.quantize(Decimal("0.01")):
        issues.append(Issue("too_many_decimals", base + "use at most two decimal places (whole cents).",
                            row=row, field=name))
        return None
    value = value.quantize(Decimal("0.01"))
    if is_revenue and value <= 0:
        issues.append(Issue("not_positive", base + "revenue must be greater than zero; " + rule + ".",
                            row=row, field=name))
        return None
    if (not is_revenue) and value < 0:
        issues.append(Issue("negative_amount", base + rule + " (enter costs as positive spend).",
                            row=row, field=name))
        return None
    if value > MAX_AMOUNT:
        issues.append(Issue("amount_too_large", base + "the amount exceeds the $1,000,000,000 limit.",
                            row=row, field=name))
        return None
    return value
