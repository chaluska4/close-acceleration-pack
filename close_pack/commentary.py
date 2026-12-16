"""
Management note: a short, quantified, grounded read of the reporting month.

Every figure and every clause is derived from the variance table; nothing
is hard-coded. The note ranks only MATERIAL leaf lines (the same flag the
variance engine uses: >= 5% or >= $10,000 vs. budget) and quotes at most the
two largest by dollar impact on Operating Income. The closing sentence is a
question to investigate, never a stated cause: the input is a P&L, so it
cannot establish a supplier, mix or volume problem - only point at where to
look.

Like variance.py and kpi.py, this module never touches Excel.
"""

import calendar
from fractions import Fraction
from typing import Optional

import pandas as pd

from close_pack import variance

COGS_RATIO_THRESHOLD_BPS = 200  # model threshold (see controls.ACC-03); not a user-approved policy
MAX_NAMED_DRIVERS = 2


def format_k1(amount: float) -> str:
    """$58,521.26 -> '$58.5K'. Under $1,000 the exact whole-dollar amount is
    clearer than '$0.4K'."""
    magnitude = abs(amount)
    if magnitude < 1_000:
        return f"${magnitude:,.0f}"
    return f"${magnitude / 1000:,.1f}K"


def _cents(x: float) -> int:
    return int(round(float(x) * 100))


def cogs_ratio_evidence(month_df: pd.DataFrame, threshold_bps: int = COGS_RATIO_THRESHOLD_BPS) -> dict:
    """COGS as a share of revenue by scenario, the gap in basis points, and
    whether either gap is MORE than the threshold - decided on exact
    rational arithmetic over whole cents (a gap of exactly 200 bps is not
    'more than')."""
    def ratio(scenario: str) -> Fraction:
        return Fraction(_cents(month_df.loc["COGS", scenario]), _cents(month_df.loc["Revenue", scenario]))

    actual, budget, forecast = ratio("actual"), ratio("budget"), ratio("forecast")
    limit = Fraction(threshold_bps, 10_000)
    return {
        "actual_pct": float(actual), "budget_pct": float(budget), "forecast_pct": float(forecast),
        "vs_budget_bps": float((actual - budget) * 10_000),
        "vs_forecast_bps": float((actual - forecast) * 10_000),
        "threshold_bps": threshold_bps,
        "budget_triggered": (actual - budget) > limit,
        "forecast_triggered": (actual - forecast) > limit,
        "triggered": (actual - budget) > limit or (actual - forecast) > limit,
    }


_OPEX_NEXT_STEP = ("Review {line} commitments with the budget owner to confirm whether the variance is "
                   "timing or run-rate.")


def _next_step(line: Optional[str], ratio: dict) -> str:
    if ratio["triggered"]:
        return "Review product mix and unit costs with Procurement before revising the forecast."
    if line is None:
        return "No unfavorable material driver this period; this data does not point to a follow-up."
    if line == "Revenue":
        return "Review volume and pricing by channel before revising the forecast."
    if line == "COGS":
        return "Review unit costs and product mix with Procurement before revising the forecast."
    return _OPEX_NEXT_STEP.format(line=line)


def management_note(var_df: pd.DataFrame, month: str) -> dict:
    """Return {'text', 'headline', 'sentences', 'next_step', 'drivers',
    'cogs_ratio', 'oi_variance'} for `month` vs. budget."""
    month_df = var_df[var_df["month"] == month].set_index("line_item")
    month_name = calendar.month_name[int(month.split("-")[1])]

    oi_var = float(month_df.loc["Operating Income", "variance_vs_budget"])
    if oi_var == 0:
        headline = f"{month_name} operating income matched budget."
    else:
        verb = "beat" if oi_var > 0 else "missed"
        headline = f"{month_name} operating income {verb} budget by {format_k1(oi_var)}."

    ratio = cogs_ratio_evidence(month_df)

    components = variance.waterfall_components(var_df, month)
    material = [(line, c) for line, c in components if bool(month_df.loc[line, "flag_vs_budget"])]
    material.sort(key=lambda lc: abs(lc[1]), reverse=True)
    named = material[:MAX_NAMED_DRIVERS]

    sentences = []
    for line, contribution in named:
        raw = float(month_df.loc[line, "variance_vs_budget"])  # actual - budget, in dollars
        above = raw > 0
        if line == "Revenue":
            sentences.append(f"Revenue was {format_k1(raw)} {'above' if above else 'below'} plan.")
        elif line == "COGS":
            dollars_clause = f"COGS was {format_k1(raw)} {'above' if above else 'below'} budget in dollars"
            contrast = (not above and ratio["actual_pct"] > ratio["budget_pct"]) or \
                       (above and ratio["actual_pct"] < ratio["budget_pct"])
            sentences.append(
                f"{dollars_clause}, {'but' if contrast else 'and'} consumed {ratio['actual_pct']:.2%} of sales "
                f"versus {ratio['budget_pct']:.2%} planned.")
        else:
            sentences.append(f"{line} spend was {format_k1(raw)} {'above' if above else 'below'} budget.")

    # If COGS tripped the model threshold but is not among the two largest
    # drivers, the ratio still has to be visible next to the next step.
    if ratio["triggered"] and not any(line == "COGS" for line, _ in named):
        sentences.append(f"COGS consumed {ratio['actual_pct']:.2%} of sales versus "
                         f"{ratio['budget_pct']:.2%} planned.")

    if not material:
        sentences.append("No line item cleared the materiality threshold (5% or $10,000), so no single "
                         "driver is highlighted.")
        next_step = ""
    else:
        worst = next((line for line, c in sorted(material, key=lambda lc: lc[1]) if c < 0), None)
        next_step = _next_step(worst, ratio)

    text = " ".join([headline] + sentences + ([next_step] if next_step else []))
    return {
        "text": text,
        "headline": headline,
        "sentences": sentences,
        "next_step": next_step,
        "drivers": [
            {"line_item": line, "contribution": float(c), "contribution_label": variance.format_k(c)}
            for line, c in named
        ],
        "cogs_ratio": ratio,
        "oi_variance": oi_var,
    }
