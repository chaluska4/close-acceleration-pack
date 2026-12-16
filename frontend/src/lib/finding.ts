// Plain-language findings, worded from figures the engine already computed.
//
// Nothing here decides anything financial: which drivers are named, whether
// a variance is material, whether the cost-of-sales ratio tripped its
// threshold and what to check next all come from the engine's management
// note and variance payload. This module only phrases them in whole dollars,
// so the headline, the cards and the tables use one convention.

import { formatCurrency, formatExactWholeDollars } from "./format.ts";
import type { Report } from "./report";
import type { Comparison, VarianceComparison, VarianceRow, WaterfallComponent } from "./types";

/** Reader-facing names for ledger line items (the tables keep the ledger names). */
export function displayLine(line: string): string {
  switch (line) {
    case "Revenue":
      return "Revenue";
    case "COGS":
      return "Cost of goods sold";
    case "Professional Services":
      return "Professional services";
    default:
      return line;
  }
}

export interface Finding {
  headline: string;
  sentences: string[];
  nextStep: string;
}

function monthName(report: Report): string {
  return report.meta.current_period_label.split(" ")[0] ?? report.meta.current_period_label;
}

function row(comparison: VarianceComparison, line: string): VarianceRow | undefined {
  return comparison.rows.find((r) => r.line_item === line);
}

/** Actual minus comparison, in dollars, from the variance payload. */
function rawVariance(comparison: VarianceComparison, line: string): number | null {
  const r = row(comparison, line);
  if (!r || r.actual === null || r.comparison === null) return null;
  return r.actual - r.comparison;
}

function pct(ratio: number): string {
  return `${(ratio * 100).toFixed(2)}%`;
}

/** Operating income vs. budget in whole dollars, from the exact engine figure
 * when the run has one. */
function oiVsBudget(report: Report): { amount: number; text: string } {
  const note = report.insights.management_note;
  const amount =
    report.exact !== null
      ? Number(report.exact.oi_variance)
      : note?.oi_variance ?? report.variance.waterfall.reconciliation.oi_variance ?? 0;
  const text =
    report.exact !== null
      ? formatExactWholeDollars(report.exact.oi_variance).replace("-", "")
      : formatCurrency(Math.abs(amount));
  return { amount, text };
}

export function buildFinding(report: Report): Finding {
  const month = monthName(report);
  const oi = oiVsBudget(report);
  const headline =
    Math.abs(oi.amount) < 0.005
      ? `${month} operating income matched budget.`
      : `${month} operating income was ${oi.text} ${oi.amount < 0 ? "below" : "above"} budget.`;

  const note = report.insights.management_note;
  if (!note) {
    // Engine note not available: a truthful, shorter finding.
    return { headline, sentences: [], nextStep: "" };
  }

  const budget = report.variance.comparisons.budget;
  const ratio = note.cogs_ratio;
  const sentences: string[] = [];
  for (const driver of note.drivers) {
    const raw = rawVariance(budget, driver.line_item);
    if (raw === null) continue;
    const amount = formatCurrency(Math.abs(raw));
    const above = raw > 0;
    if (driver.line_item === "Revenue") {
      sentences.push(`Revenue was ${amount} ${above ? "above" : "below"} plan.`);
    } else if (driver.line_item === "COGS") {
      const contrast = (!above && ratio.actual_pct > ratio.budget_pct) || (above && ratio.actual_pct < ratio.budget_pct);
      sentences.push(
        `Product costs were ${amount} ${above ? "above" : "below"} budget in dollars ${contrast ? "but" : "and"} took ` +
          `${pct(ratio.actual_pct)} of sales, versus ${pct(ratio.budget_pct)} planned.`,
      );
    } else {
      sentences.push(`${displayLine(driver.line_item)} spend was ${amount} ${above ? "above" : "below"} budget.`);
    }
  }
  if (ratio.triggered && !note.drivers.some((d) => d.line_item === "COGS")) {
    sentences.push(`Product costs took ${pct(ratio.actual_pct)} of sales, versus ${pct(ratio.budget_pct)} planned.`);
  }
  if (note.drivers.length === 0) {
    // The engine's own wording for "nothing cleared materiality".
    sentences.push(...note.sentences);
  }
  return { headline, sentences, nextStep: note.next_step };
}

// ---- Variance tab ----------------------------------------------------------

function oiRow(comparison: VarianceComparison): VarianceRow | undefined {
  return row(comparison, "Operating Income");
}

function aboveBelow(amount: number, benchmark: string): string {
  if (Math.abs(amount) < 0.005) return `in line with ${benchmark}`;
  return `${formatCurrency(Math.abs(amount))} ${amount < 0 ? "below" : "above"} ${benchmark}`;
}

/** Profit impact of one bridge step, e.g. "Revenue reduced operating income by $83,268". */
export function impactPhrase(component: WaterfallComponent): string {
  const c = component.contribution ?? 0;
  const name = displayLine(component.line_item);
  if (Math.abs(c) < 0.005) return `${name} had no effect on operating income`;
  return `${name} ${c < 0 ? "reduced" : "added to"} operating income ${c < 0 ? "by " : ""}${formatCurrency(Math.abs(c))}`;
}

/** One or two sentences that lead the Variance tab for the selected benchmark. */
export function varianceLead(report: Report, basis: Comparison): string[] {
  const { comparisons, waterfall } = report.variance;
  const budgetOi = oiRow(comparisons.budget);
  const forecastOi = oiRow(comparisons.forecast);
  const budgetVar = budgetOi?.variance ?? null;
  const forecastVar = forecastOi?.variance ?? null;

  if (basis === "budget") {
    const lines: string[] = [];
    if (budgetVar !== null) lines.push(`Operating income was ${aboveBelow(budgetVar, "budget")}.`);
    const parts = [...waterfall.components]
      .filter((c) => c.contribution !== null && Math.abs(c.contribution) >= 0.005)
      .sort((a, b) => Math.abs(b.contribution ?? 0) - Math.abs(a.contribution ?? 0));
    const down = parts.find((c) => (c.contribution ?? 0) < 0);
    const up = parts.find((c) => (c.contribution ?? 0) > 0);
    const phrases = [down, up].filter((c): c is WaterfallComponent => c !== undefined).map(impactPhrase);
    if (phrases.length > 0) lines.push(`${phrases.join("; ")}.`);
    return lines;
  }

  const lines: string[] = [];
  if (forecastVar !== null) lines.push(`Operating income was ${aboveBelow(forecastVar, "the latest forecast")}.`);
  if (forecastVar !== null && budgetVar !== null && forecastVar > 0.005 && budgetVar < -0.005) {
    lines.push(`Profit beat the forecast even though it missed budget by ${formatCurrency(Math.abs(budgetVar))}.`);
  } else if (forecastVar !== null && budgetVar !== null && forecastVar < -0.005 && budgetVar > 0.005) {
    lines.push(`Profit fell short of the forecast even though it beat budget by ${formatCurrency(budgetVar)}.`);
  }
  return lines;
}
