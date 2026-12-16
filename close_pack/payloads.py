"""
JSON payload builders for the frontend.

These are the pure, shared builders behind BOTH the packaged demo (written
to frontend/src/data/*.json by scripts/export_frontend_data.py) and a
regenerated run (returned by the API). They contain no financial logic of
their own - they pick fields, format for JSON, and mirror the variance
engine's own sort/filter for the Actual-vs-Forecast view. Everything traces
back to close_pack.variance / kpi / controls / commentary.

Nothing here reads implicit sample state: the reporting period, labels,
source and run reference arrive through a `RunContext` argument.
"""

import math
from datetime import datetime, timezone
from typing import Optional

import pandas as pd

from close_pack import commentary, controls, kpi, variance
from close_pack.context import GENERATED_DISCLOSURE, RunContext

GITHUB_URL = "https://github.com/chaluska4/close-acceleration-pack"

PNL_DISPLAY_ORDER = [
    "Revenue", "COGS", "Gross Profit",
    "Salaries", "Marketing", "Facilities", "Professional Services", "Other",
    "Operating Income",
]
SUBTOTAL_LINES = {"Gross Profit", "Operating Income"}

SAMPLE_DISCLOSURE = (
    "All company names, financial figures, and operational data in this "
    "application are synthetic and fictional, generated for portfolio "
    "demonstration purposes. This is not real company reporting."
)


def num(x) -> Optional[float]:
    """None for NaN (JSON has no NaN) - rendered 'N/M' by the frontend."""
    if x is None:
        return None
    if isinstance(x, float) and math.isnan(x):
        return None
    return float(x)


def _favorable(value) -> Optional[bool]:
    """True/False for a nonzero favorability-signed variance; None (neutral)
    for exactly zero or missing - a zero change is neither good nor bad."""
    if value is None or pd.isna(value) or value == 0:
        return None
    return bool(value > 0)


def sample_context(period: str) -> RunContext:
    return RunContext(mode="sample", period=period, period_label=variance.month_label(period))


def build_meta(ctx: RunContext, generated_at: Optional[str] = None) -> dict:
    generated = ctx.mode == "generated"
    return {
        "product_name": "Close Acceleration Pack",
        "company_name": "Uploaded synthetic data" if generated else "Beacon Outdoor Goods",
        "company_name_full": ("Visitor-supplied synthetic data (fictional)" if generated
                              else "Beacon Outdoor Goods (fictional — synthetic data)"),
        "current_period": ctx.period,
        "current_period_label": ctx.period_label,
        "data_disclosure": GENERATED_DISCLOSURE if generated else SAMPLE_DISCLOSURE,
        "github_url": GITHUB_URL,
        # Sample: when the export last ran. Generated: when this run finished.
        "generated_at": generated_at or ctx.generated_at or datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mode": ctx.mode,
        "source": ctx.source,
        "run_id": ctx.run_id,
    }


def build_kpis(kpi_inputs, current_period: str) -> dict:
    cards = kpi.compute_executive_kpis(kpi_inputs, current_period)
    card_payload = []
    for card in cards:
        t = kpi.trend(card["value"], card["prior"], card["direction"])
        card_payload.append({
            "key": card["key"], "label": card["label"],
            "value": num(card["value"]), "target": num(card["target"]),
            "target_kind": card["target_kind"], "direction": card["direction"],
            "fmt": card["fmt"], "rag": card["rag"], "prior": num(card["prior"]),
            "trend": {"delta": num(t["delta"]), "pct_change": num(t["pct_change"]), "favorable": t["favorable"]},
        })

    pnl = kpi_inputs.pnl
    months = sorted(pnl["month"].unique())
    w_actual = pnl.pivot(index="month", columns="line_item", values="actual")
    w_budget = pnl.pivot(index="month", columns="line_item", values="budget")
    w_forecast = pnl.pivot(index="month", columns="line_item", values="forecast")
    gross_margin = kpi.gross_margin_pct(kpi_inputs)
    operating_margin = kpi.operating_margin_pct(kpi_inputs)
    revenue_per_unit = kpi.revenue_per_unit(kpi_inputs)
    total_cost_per_unit = kpi.total_cost_per_unit(kpi_inputs)

    series = [{
        "month": m,
        "month_label": variance.month_label(m),
        "revenue_actual": num(w_actual.loc[m, "Revenue"]),
        "revenue_budget": num(w_budget.loc[m, "Revenue"]),
        "revenue_forecast": num(w_forecast.loc[m, "Revenue"]),
        "gross_margin_pct": num(gross_margin.loc[m]),
        "operating_margin_pct": num(operating_margin.loc[m]),
        "revenue_per_unit": num(revenue_per_unit.loc[m]),
        "total_cost_per_unit": num(total_cost_per_unit.loc[m]),
    } for m in months]
    return {"cards": card_payload, "series": series}


def build_management_insights(var_df, cards_raw, current_period: str, include_note: bool = False) -> dict:
    insights = dict(kpi.management_insights(var_df, cards_raw, current_period))
    if include_note:
        insights["management_note"] = commentary.management_note(var_df, current_period)
    return insights


def _material_top_drivers(var_df: pd.DataFrame, month: str, compare: str, n: int = 3):
    """Same algorithm as variance.material_top_drivers(), parameterized for
    the forecast columns compute_variance() already produces."""
    month_df = var_df[var_df["month"] == month].set_index("line_item")
    components = [(line, float(month_df.loc[line, f"favorable_variance_vs_{compare}"]))
                  for line in variance.BRIDGE_ORDER]
    material = [(line, c) for line, c in components if bool(month_df.loc[line, f"flag_vs_{compare}"])]
    favorable = sorted((c for c in material if c[1] > 0), key=lambda c: c[1], reverse=True)[:n]
    unfavorable = sorted((c for c in material if c[1] < 0), key=lambda c: c[1])[:n]
    return favorable, unfavorable


def _driver_entries(drivers):
    return [{"line_item": line, "contribution": num(c), "contribution_label": variance.format_k(c)}
            for line, c in drivers]


def _pnl_rows(var_df: pd.DataFrame, month: str, compare: str):
    month_df = var_df[var_df["month"] == month].set_index("line_item")
    rows = []
    for line in PNL_DISPLAY_ORDER:
        r = month_df.loc[line]
        rows.append({
            "line_item": line,
            "is_subtotal": line in SUBTOTAL_LINES,
            "actual": num(r["actual"]),
            "comparison": num(r[compare]),
            "variance": num(r[f"variance_vs_{compare}"]),
            "variance_pct": num(r[f"variance_pct_vs_{compare}"]),
            "favorable": _favorable(r[f"favorable_variance_vs_{compare}"]),
            "material": bool(r[f"flag_vs_{compare}"]),
        })
    return rows


def build_variance(var_df: pd.DataFrame, current_period: str) -> dict:
    narrative = variance.narrative(var_df, current_period, n=3)
    recon = variance.waterfall_reconciliation(var_df, current_period)
    components = variance.waterfall_components(var_df, current_period)

    comparisons = {}
    for compare, label in (("budget", "Budget"), ("forecast", "Forecast")):
        favorable, unfavorable = _material_top_drivers(var_df, current_period, compare, n=3)
        comparisons[compare] = {
            "label": label,
            "rows": _pnl_rows(var_df, current_period, compare),
            "top_favorable": _driver_entries(favorable),
            "top_unfavorable": _driver_entries(unfavorable),
        }

    return {
        "month": current_period,
        "month_label": variance.month_label(current_period),
        "threshold_pct": variance.DEFAULT_THRESHOLD_PCT,
        "threshold_abs": variance.DEFAULT_THRESHOLD_ABS,
        "convention_note": variance.VARIANCE_CONVENTION_NOTE,
        "narrative": {"headline": narrative["headline"], "management_summary": narrative["management_summary"]},
        "waterfall": {
            # Always vs. Budget, whichever comparison the table is showing.
            "components": [{"line_item": line, "contribution": num(c), "contribution_label": variance.format_k(c)}
                           for line, c in components],
            "reconciliation": {
                "sum_components": num(recon["sum_components"]),
                "oi_variance": num(recon["oi_variance"]),
                "difference": num(recon["difference"]),
            },
            "budget_oi": num(narrative["budget_oi"]),
            "actual_oi": num(narrative["actual_oi"]),
        },
        "comparisons": comparisons,
    }


def build_close(period_label: str, calendar_df: pd.DataFrame, controls_df: pd.DataFrame,
                mode: str = "sample") -> dict:
    """The Close tab payload. The calendar summary is computed from the
    calendar actually supplied - a regenerated run's fresh, not-started
    checklist is never summarized as the sample's Day-5 story."""
    return {
        "mode": mode,
        "period_label": period_label,
        "summary": controls.close_calendar_summary(calendar_df),
        "calendar": calendar_df.to_dict(orient="records"),
        "controls_summary": controls.controls_summary(controls_df),
        "controls": controls_df.to_dict(orient="records"),
    }
