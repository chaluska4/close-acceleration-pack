"""Shared helpers for the V2 tests: the synthetic baseline input, its
variants, and builders for hostile files. Not a test module."""

import io
import sys
import zipfile
from decimal import Decimal
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "data"))

import generate_data  # noqa: E402

from close_pack import templates  # noqa: E402

_BASELINE = None


def baseline():
    """The packaged synthetic dataset (Beacon, 2025) as a ParsedInput."""
    global _BASELINE
    if _BASELINE is None:
        d = generate_data.generate()
        _BASELINE = templates.from_series(
            2025, {k: d[k] for k in ("actual", "budget", "forecast")}, d["units_sold"])
    return _BASELINE


def marketing_plus_1000():
    return templates.with_changed_amount(baseline(), "actual", "2025-12", "Marketing", Decimal("1000"))


def csv_rows(parsed):
    """CSV text -> list of rows (header first) for editing in tests."""
    import csv
    return list(csv.reader(io.StringIO(templates.render_csv(parsed).decode("utf-8"))))


def rows_to_csv(rows, bom=False, newline="\n"):
    import csv
    buf = io.StringIO(newline="")
    csv.writer(buf, lineterminator=newline).writerows(rows)
    data = buf.getvalue().encode("utf-8")
    return (b"\xef\xbb\xbf" + data) if bom else data


def xlsx_with_members(base_bytes, extra=None, replace=None):
    """Copy an .xlsx package, optionally adding or replacing members."""
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(base_bytes)) as src, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            data = (replace or {}).get(info.filename)
            dst.writestr(info.filename, data if data is not None else src.read(info.filename))
        for name, data in (extra or {}).items():
            dst.writestr(name, data)
    return out.getvalue()
