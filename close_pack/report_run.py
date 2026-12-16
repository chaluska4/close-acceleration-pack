"""
Report run service: one validated input -> the full set of reports.

    parsed = inputs.parse_upload(name, bytes)
    result = report_run.run_report(parsed, source="Uploaded file")

Each call is self-contained and leaves nothing behind:
  * an isolated temporary SQLite database and output directory, removed on
    success, error and cancellation alike;
  * parameterized inserts only (values are never formatted into SQL);
  * the same loaders, KPI, variance and controls code the packaged demo
    uses, with controls in "run" mode (evidence-aware) and a fresh
    not-started close checklist;
  * the same three `excel_export.build_*_workbook` functions;
  * an independent, exact-cents recomputation of the Operating Income
    bridge. A real mismatch raises `ReportIntegrityError` and NOTHING is
    published - the difference is never plugged.

It never touches `data/close_pack.db`, `output/`, `deliverables/` or
anything tracked by git, so it is safe to call from a web request.
"""

import secrets
import sqlite3
import tempfile
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Dict, Optional

from close_pack import controls, excel_export, kpi, payloads, variance
from close_pack.context import RunContext
from close_pack.inputs import ParsedInput

WORKBOOK_NAMES = ("kpi_dashboard.xlsx", "variance_analysis.xlsx", "close_checklist.xlsx")

# matplotlib's pyplot keeps process-global state (current figure, rcParams
# via _mpl_style()), so chart rendering inside a process is serialized.
# Two requests with different inputs still get fully separate databases,
# directories and DataFrames; only the drawing step takes this lock.
_RENDER_LOCK = threading.Lock()


class ReportIntegrityError(Exception):
    """A built-in reconciliation failed; the run must not be published."""


@dataclass
class RunResult:
    run_id: str
    generated_at: str
    context: RunContext
    payload: dict
    workbooks: Dict[str, bytes]
    timings_ms: Dict[str, float] = field(default_factory=dict)


_SCHEMA = """
CREATE TABLE actuals   (month TEXT NOT NULL, line_item TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (month, line_item));
CREATE TABLE budgets   (month TEXT NOT NULL, line_item TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (month, line_item));
CREATE TABLE forecasts (month TEXT NOT NULL, line_item TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (month, line_item));
CREATE TABLE units     (month TEXT NOT NULL PRIMARY KEY, units_sold INTEGER NOT NULL);
"""
_TABLES = {"actual": "actuals", "budget": "budgets", "forecast": "forecasts"}


def new_run_id() -> str:
    return "CP-" + secrets.token_hex(3).upper()


def load_into_db(parsed: ParsedInput, db_path: Path) -> None:
    conn = sqlite3.connect(db_path)
    try:
        conn.executescript(_SCHEMA)
        for scenario, table in _TABLES.items():
            rows = [(period, line, float(v)) for (s, period, line), v in sorted(parsed.amounts.items())
                    if s == scenario]
            # Table names come from the fixed mapping above, never from input.
            conn.executemany(f"INSERT INTO {table} (month, line_item, amount) VALUES (?, ?, ?)", rows)
        conn.executemany("INSERT INTO units (month, units_sold) VALUES (?, ?)", sorted(parsed.units.items()))
        conn.commit()
    finally:
        conn.close()


def verify_bridge_in_cents(parsed: ParsedInput, var_df, period: str) -> dict:
    """Recompute Gross Profit, Operating Income and the OI bridge from the
    submitted values with `Decimal` cents arithmetic and require the
    pandas-based engine to agree to the cent. Returns the exact figures."""
    def amt(scenario, line):
        return parsed.amounts[(scenario, period, line)]

    def oi(scenario):
        gp = amt(scenario, "Revenue") - amt(scenario, "COGS")
        return gp, gp - sum((amt(scenario, l) for l in variance.OPEX_LINES), Decimal("0"))

    gp_a, oi_a = oi("actual")
    gp_b, oi_b = oi("budget")

    month_df = var_df[var_df["month"] == period].set_index("line_item")

    def cents(x) -> Decimal:
        return Decimal(str(round(float(x), 2))).quantize(Decimal("0.01"))

    checks = [
        ("actual gross profit", cents(month_df.loc["Gross Profit", "actual"]), gp_a),
        ("actual operating income", cents(month_df.loc["Operating Income", "actual"]), oi_a),
        ("budget operating income", cents(month_df.loc["Operating Income", "budget"]), oi_b),
    ]
    for name, engine, exact in checks:
        if engine != exact:
            raise ReportIntegrityError(f"{name} does not match the exact recomputation")

    contributions = [cents(c) for _, c in variance.waterfall_components(var_df, period)]
    residual = sum(contributions, Decimal("0")) - (oi_a - oi_b)
    if residual != 0:
        raise ReportIntegrityError("the Operating Income bridge does not reconcile")
    return {
        "gross_profit": gp_a, "actual_oi": oi_a, "budget_oi": oi_b,
        "oi_variance": oi_a - oi_b, "bridge_residual": residual,
    }


def run_report(parsed: ParsedInput, source: str = "Uploaded file", run_id: Optional[str] = None,
               now: Optional[datetime] = None) -> RunResult:
    t0 = time.perf_counter()
    timings: Dict[str, float] = {}
    run_id = run_id or new_run_id()
    generated_at = (now or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat(timespec="seconds")

    with tempfile.TemporaryDirectory(prefix="close_pack_run_") as tmp:
        tmp_dir = Path(tmp)
        db_path = tmp_dir / "run.db"
        load_into_db(parsed, db_path)

        pnl = variance.load_pnl(db_path)
        var_df = variance.compute_variance(pnl)
        kpi_inputs = kpi.load_kpi_inputs(db_path)
        period = max(var_df["month"])
        ctx = RunContext(
            mode="generated", period=period, period_label=variance.month_label(period),
            entity="Uploaded synthetic data", source=source, run_id=run_id, generated_at=generated_at,
        )
        exact = verify_bridge_in_cents(parsed, var_df, period)

        controls_df = controls.evaluate_controls(str(db_path), mode="run")
        acc01 = controls_df.loc[controls_df["control_id"] == "ACC-01", "status"].iloc[0]
        if acc01 != "Effective":
            raise ReportIntegrityError("ACC-01: the Operating Income bridge does not reconcile")
        calendar_df = controls.close_calendar_fresh()
        timings["compute"] = (time.perf_counter() - t0) * 1000

        t1 = time.perf_counter()
        with _RENDER_LOCK:
            excel_export.build_kpi_workbook(kpi_inputs, period, tmp_dir / "kpi_dashboard.xlsx", ctx)
            excel_export.build_variance_workbook(var_df, period, tmp_dir / "variance_analysis.xlsx", ctx)
            excel_export.build_close_workbook(calendar_df, controls_df, tmp_dir / "close_checklist.xlsx", ctx)
        timings["workbooks"] = (time.perf_counter() - t1) * 1000
        workbooks = {name: (tmp_dir / name).read_bytes() for name in WORKBOOK_NAMES}

        cards_raw = kpi.compute_executive_kpis(kpi_inputs, period)
        payload = {
            "meta": payloads.build_meta(ctx),
            "kpis": payloads.build_kpis(kpi_inputs, period),
            "variance": payloads.build_variance(var_df, period),
            "management_insights": payloads.build_management_insights(var_df, cards_raw, period, include_note=True),
            "close": payloads.build_close(ctx.period_label, calendar_df, controls_df, mode="generated"),
            "exact": {k: str(v) for k, v in exact.items()},
        }
    timings["total"] = (time.perf_counter() - t0) * 1000
    return RunResult(run_id=run_id, generated_at=generated_at, context=ctx, payload=payload,
                     workbooks=workbooks, timings_ms=timings)
