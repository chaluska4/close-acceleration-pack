"""Faithful HTML render of the REAL downloaded workbook (no Excel needed).

Reads public/capture/ (or $CAPTURE_OUT) variance_analysis_revised.xlsx with openpyxl and renders
the 'Variance Detail' sheet's header rows plus every December 2025 row using
each cell's own value, number format, font weight/colour, fill and alignment.
Nothing is typed in by hand: if the workbook changes, the render changes.

Also verifies the workbook belongs to the revised run and that December
operating income is 107,859.17; exits non-zero if not.

    ../.venv/bin/python scripts/workbook_to_html.py
"""
import html
import json
import os
import sys
from pathlib import Path

import openpyxl
from openpyxl.utils import get_column_letter

HERE = Path(__file__).resolve().parent.parent
CAP = Path(os.environ["CAPTURE_OUT"]) if os.environ.get("CAPTURE_OUT") else HERE / "public" / "capture"
WB = CAP / "variance_analysis_revised.xlsx"
manifest = json.loads((CAP / "manifest.json").read_text())
revised_run = manifest["facts"]["revisedRunId"]

wb = openpyxl.load_workbook(WB)
assert revised_run in (wb.properties.subject or ""), f"workbook is not from revised run {revised_run}"
ws = wb["Variance Detail"]

MONTH = "2025-12"
rows = [r for r in range(4, ws.max_row + 1) if ws.cell(r, 1).value == MONTH]
oi_row = next(r for r in rows if ws.cell(r, 2).value == "Operating Income")
mk_row = next(r for r in rows if ws.cell(r, 2).value == "Marketing")
oi_value = ws.cell(oi_row, 3).value
assert round(oi_value, 2) == 107859.17, f"December operating income is {oi_value}, expected 107859.17"


def fmt(value, number_format):
    """The two number formats this sheet uses, applied the way Excel does."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    nf = number_format or "General"
    if nf.startswith("$#,##0;"):
        r = round(value)
        return "-" if r == 0 else (f"${r:,.0f}" if r > 0 else f"(${-r:,.0f})")
    if nf.startswith("0.0%"):
        p = round(value * 100, 1)
        return "-" if p == 0 else (f"{p:.1f}%" if p > 0 else f"({-p:.1f}%)")
    return str(value)


def color(c):
    if c is None or c.type != "rgb" or not isinstance(c.rgb, str):
        return None
    return "#" + c.rgb[-6:]


def cell_style(cell):
    s = []
    f = cell.font
    if f is not None:
        if f.b:
            s.append("font-weight:600")
        col = color(f.color)
        if col:
            s.append(f"color:{col}")
    if cell.fill is not None and cell.fill.fill_type == "solid":
        bg = color(cell.fill.fgColor)
        if bg and bg.lower() != "#000000":
            s.append(f"background:{bg}")
    h = cell.alignment.horizontal if cell.alignment else None
    if h in ("right", "center"):
        s.append(f"text-align:{h}")
    elif isinstance(cell.value, (int, float)):
        s.append("text-align:right")
    return ";".join(s)


ncols = 11
widths = [max(8.0, ws.column_dimensions[get_column_letter(c)].width or 10) for c in range(1, ncols + 1)]
header_rows = [2, 3]
show = header_rows + rows

out = []
out.append("<colgroup><col style='width:46px'>" + "".join(f"<col style='width:{w * 7.4:.0f}px'>" for w in widths) + "</colgroup>")
out.append("<tr class='letters'><th></th>" + "".join(f"<th>{get_column_letter(c)}</th>" for c in range(1, ncols + 1)) + "</tr>")
merged = {m.min_row: m for m in ws.merged_cells.ranges}
for r in show:
    cls = " class='oi'" if r == oi_row else (" class='mk'" if r == mk_row else "")
    tds = []
    c = 1
    while c <= ncols:
        cell = ws.cell(r, c)
        span = 1
        for m in ws.merged_cells.ranges:
            if m.min_row <= r <= m.max_row and m.min_col == c:
                span = m.max_col - m.min_col + 1
        tds.append(f"<td colspan='{span}' style='{cell_style(cell)}'>{html.escape(fmt(cell.value, cell.number_format))}</td>")
        c += span
    out.append(f"<tr data-row='{r}'{cls}><th>{r}</th>{''.join(tds)}</tr>")
    if r == header_rows[-1]:
        out.append("<tr class='gap'><th>⋮</th><td colspan='11'></td></tr>")
# The rows after the last December row are genuinely empty in the sheet.
for r in range(rows[-1] + 1, rows[-1] + 7):
    out.append(f"<tr><th>{r}</th>" + "<td></td>" * ncols + "</tr>")

tabs = "".join(f"<span class='tab{' on' if s.title == ws.title else ''}'>{html.escape(s.title)}</span>" for s in wb)
doc = f"""<!doctype html><html><head><meta charset='utf-8'><style>
html,body{{margin:0;background:#fff;font-family:Calibri,'Inter',Arial,sans-serif;color:#1f2937}}
.bar{{display:flex;align-items:center;gap:14px;height:44px;padding:0 16px;background:#f3f4f6;border-bottom:1px solid #d1d5db;font-size:15px}}
.file{{font-weight:600;color:#111c2d}} .meta{{color:#6b7280}}
.fx{{display:flex;align-items:center;height:36px;border-bottom:1px solid #d1d5db;font-size:15px}}
.fx .name{{width:90px;padding-left:12px;border-right:1px solid #d1d5db;color:#374151}}
.fx .f{{padding-left:12px;color:#6b7280;font-style:italic}} .fx .v{{padding-left:10px;font-variant-numeric:tabular-nums}}
table{{border-collapse:collapse;table-layout:fixed;font-size:15px;font-variant-numeric:tabular-nums}}
th{{background:#f3f4f6;color:#6b7280;font-weight:400;border:1px solid #e5e7eb;font-size:13px}}
td{{border:1px solid #e5e7eb;height:30px;padding:0 8px;white-space:nowrap;overflow:hidden}}
tr.letters th{{height:24px}} tr.gap td,tr.gap th{{height:18px;color:#9ca3af}}
.tabs{{position:fixed;left:0;right:0;bottom:0;display:flex;gap:2px;padding:0 12px;border-top:1px solid #d1d5db;background:#f3f4f6;height:34px;align-items:flex-end;font-size:14px}}
.tab{{padding:6px 16px;color:#4b5563}} .tab.on{{background:#fff;color:#0b6b3a;font-weight:600;border-bottom:2px solid #0b6b3a}}
</style></head><body>
<div class='bar'><span class='file'>{html.escape(manifest['facts']['downloadName'])}</span>
<span class='meta'>{html.escape(wb.properties.subject or '')}</span></div>
<div class='fx'><span class='name'>C{oi_row}</span><span class='f'>fx</span><span class='v'>{oi_value:.2f}</span></div>
<table>{''.join(out)}</table>
<div class='tabs'>{tabs}</div>
</body></html>"""
(CAP / "workbook.html").write_text(doc)
(CAP / "workbook.json").write_text(json.dumps({
    "run": revised_run, "subject": wb.properties.subject, "oiRow": oi_row, "mkRow": mk_row,
    "oiValue": oi_value, "marketingValue": ws.cell(mk_row, 3).value, "sheet": ws.title,
}, indent=2))
print(f"ok: run {revised_run}, Variance Detail C{oi_row} = {oi_value:.2f}, marketing C{mk_row} = {ws.cell(mk_row, 3).value}")
