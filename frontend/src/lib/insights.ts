// Presentation logic for the Executive Finance UI.
//
// Every function here reads a Report (the packaged sample, a generated
// example, the revised example or an upload) and only selects, groups, labels
// and orders the engine's own figures. Nothing is recalculated: amounts,
// variances, favorability, materiality and ratios all come from the payload.
// Pure and framework-free so it runs under `node --test`.

import { displayLine } from "./finding.ts";
import { formatCurrency, formatPercent } from "./format.ts";
import type { Report } from "./report";
import type { CalendarTask, Comparison, ControlRow, KpiCard, KpiSeriesPoint, VarianceRow, Waterfall } from "./types";

const money = (n: number) => formatCurrency(Math.abs(n));
const pct1 = (ratio: number) => `${(Math.abs(ratio) * 100).toFixed(1)}%`;
const HALF_CENT = 0.005;

export type Dir = "up" | "down" | "flat";
export const dirOf = (n: number | null): Dir => (n === null || Math.abs(n) < HALF_CENT ? "flat" : n > 0 ? "up" : "down");

export function rowOf(r: Report, basis: Comparison, line: string): VarianceRow | undefined {
  return r.variance.comparisons[basis].rows.find((x) => x.line_item === line);
}
function card(r: Report, key: string): KpiCard | undefined {
  return r.kpis.cards.find((c) => c.key === key);
}

// ── Executive summary ────────────────────────────────────────────────────

export interface Headline {
  month: string;
  actual: number;
  budget: number;
  gap: number;
  gapPct: number | null;
  favorable: boolean;
  dir: Dir;
}

/** Operating income against budget, from the budget comparison and bridge. */
export function headline(r: Report): Headline {
  const oi = rowOf(r, "budget", "Operating Income");
  const gap = r.exact ? Number(r.exact.oi_variance) : r.variance.waterfall.reconciliation.oi_variance ?? oi?.variance ?? 0;
  return {
    month: r.meta.current_period_label,
    actual: r.exact ? Number(r.exact.actual_oi) : oi?.actual ?? r.variance.waterfall.actual_oi ?? 0,
    budget: r.exact ? Number(r.exact.budget_oi) : oi?.comparison ?? r.variance.waterfall.budget_oi ?? 0,
    gap,
    gapPct: oi?.variance_pct ?? null,
    favorable: gap >= -HALF_CENT,
    dir: dirOf(gap),
  };
}

export interface DriverLine {
  line: string;
  label: string;
  actual: number | null;
  budget: number | null;
  variance: number | null;
  variancePct: number | null;
  favorable: boolean | null;
  material: boolean;
  isRevenue: boolean;
}
export interface Driver {
  key: string;
  label: string;
  /** Effect on operating income vs. budget (the bridge contribution). */
  impact: number;
  lines: DriverLine[];
}
export interface Bridge {
  drivers: Driver[];
  /** Every bridge component, largest effect first (ungrouped). */
  all: Driver[];
  lineCount: number;
  total: number;
  difference: number | null;
  actualOi: number | null;
  budgetOi: number | null;
  /** Largest absolute effect: the scale for proportional bars. */
  max: number;
}

function driverLine(r: Report, line: string): DriverLine {
  const row = rowOf(r, "budget", line);
  return {
    line,
    label: displayLine(line),
    actual: row?.actual ?? null,
    budget: row?.comparison ?? null,
    variance: row?.variance ?? null,
    variancePct: row?.variance_pct ?? null,
    favorable: row?.favorable ?? null,
    material: row?.material ?? false,
    isRevenue: line === "Revenue",
  };
}

/** Budget bridge components, largest first. The smallest are grouped (in
 * ledger order) so the list always accounts for the whole difference. */
export function bridge(r: Report, shown = 5): Bridge {
  const ledger = r.variance.waterfall.components.map((c) => c.line_item);
  const comps = r.variance.waterfall.components
    .filter((c): c is typeof c & { contribution: number } => c.contribution !== null)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const one = (c: { line_item: string; contribution: number }): Driver => ({
    key: c.line_item, label: displayLine(c.line_item), impact: c.contribution, lines: [driverLine(r, c.line_item)],
  });
  const drivers = comps.slice(0, shown).map(one);
  const rest = comps.slice(shown).sort((a, b) => ledger.indexOf(a.line_item) - ledger.indexOf(b.line_item));
  if (rest.length === 1) drivers.push(one(rest[0]));
  else if (rest.length > 1) {
    const names = rest.map((c) => displayLine(c.line_item));
    drivers.push({
      key: "rest",
      label: rest.length === 2 ? `${names[0]} and ${names[1].toLowerCase()}` : `Other lines (${rest.length})`,
      impact: rest.reduce((s, c) => s + c.contribution, 0),
      lines: rest.map((c) => driverLine(r, c.line_item)),
    });
  }
  const rec = r.variance.waterfall.reconciliation;
  return {
    drivers,
    all: comps.map(one),
    lineCount: comps.length,
    total: rec.oi_variance ?? 0,
    difference: rec.difference,
    actualOi: r.variance.waterfall.actual_oi,
    budgetOi: r.variance.waterfall.budget_oi,
    max: Math.max(...comps.map((c) => Math.abs(c.contribution)), 0),
  };
}

/** Bar length as a share of one half of a diverging track, strictly
 * proportional to the largest effect (never padded up). */
export function barShare(impact: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(1, Math.abs(impact) / max);
}

/** One plain sentence describing a line's result vs. budget. */
export function lineResult(l: DriverLine): string {
  if (l.actual === null || l.budget === null || l.variance === null) return `${l.label}: not reported`;
  if (Math.abs(l.variance) < HALF_CENT) return `${l.label} matched budget`;
  const pct = l.variancePct !== null ? ` (${pct1(l.variancePct)})` : "";
  if (l.isRevenue) return `${l.label} ${l.variance < 0 ? "below" : "above"} budget by ${money(l.variance)}${pct}`;
  return `${l.label} spend ${l.variance > 0 ? "over" : "under"} budget by ${money(l.variance)}${pct}`;
}

// ── Supporting metrics ───────────────────────────────────────────────────

export type MetricKey = "revenue" | "gross_profit" | "gross_margin" | "operating_margin";
export interface Metric {
  key: MetricKey;
  label: string;
  value: string;
  raw: number;
  /** Full, medium and compact wordings for the same comparison. */
  delta: { dir: Dir; text: string; medium: string; short: string; favorable: boolean };
  comparison: string;
  /** A 12-month sparkline, only where the series is this exact metric. */
  spark?: number[];
  /** Otherwise a budget attainment meter (values over 100% extend the scale). */
  meter?: { ratio: number; label: string };
}

function dollarMetric(r: Report, key: MetricKey, label: string, line: string): Metric | null {
  const row = rowOf(r, "budget", line);
  if (!row || row.actual === null) return null;
  const v = row.variance ?? 0;
  const pct = row.variance_pct !== null ? ` (${pct1(row.variance_pct)})` : "";
  const word = Math.abs(v) < HALF_CENT ? "in line with" : v < 0 ? "below" : "above";
  return {
    key, label, value: formatCurrency(row.actual), raw: row.actual,
    delta: {
      dir: dirOf(v),
      text: Math.abs(v) < HALF_CENT ? "In line with budget" : `${money(v)}${pct} ${word} budget`,
      medium: Math.abs(v) < HALF_CENT ? "In line with budget" : `${money(v)} ${word} budget`,
      short: Math.abs(v) < HALF_CENT ? "On budget" : `${v < 0 ? "−" : "+"}${money(v)}${pct}`,
      favorable: row.favorable ?? v >= 0,
    },
    comparison: `Budget ${formatCurrency(row.comparison)}`,
  };
}
function ratioMetric(r: Report, key: MetricKey, label: string, cardKey: string, spark: number[]): Metric | null {
  const c = card(r, cardKey);
  if (!c) return null;
  const pts = (c.value - c.target) * 100;
  const flat = Math.abs(pts) < 0.05;
  const better = c.direction === "higher_is_better" ? pts >= 0 : pts <= 0;
  return {
    key, label, value: formatPercent(c.value), raw: c.value,
    delta: {
      dir: dirOf(flat ? 0 : pts),
      text: flat ? "On KPI target" : `${Math.abs(pts).toFixed(1)} pts ${pts < 0 ? "below" : "above"} KPI target`,
      medium: flat ? "On KPI target" : `${Math.abs(pts).toFixed(1)} pts ${pts < 0 ? "below" : "above"} KPI target`,
      short: flat ? "On target" : `${pts < 0 ? "−" : "+"}${Math.abs(pts).toFixed(1)} pts vs. target`,
      favorable: better,
    },
    comparison: `KPI target ${formatPercent(c.target)}`,
    spark,
  };
}

/** The month's operating margin, as the engine reported it on the KPI card. */
export function operatingMargin(r: Report): number | null {
  return card(r, "operating_margin_pct")?.value ?? null;
}

export function metrics(r: Report): Metric[] {
  const s = r.kpis.series;
  const out: (Metric | null)[] = [];
  const revenue = dollarMetric(r, "revenue", "Revenue", "Revenue");
  if (revenue) revenue.spark = s.map((p) => p.revenue_actual);
  out.push(revenue);
  const gp = dollarMetric(r, "gross_profit", "Gross profit", "Gross Profit");
  const gpRow = rowOf(r, "budget", "Gross Profit");
  if (gp && gpRow && gpRow.actual !== null && gpRow.comparison) {
    gp.meter = { ratio: gpRow.actual / gpRow.comparison, label: `${formatPercent(gpRow.actual / gpRow.comparison)} of budget` };
  }
  out.push(gp);
  out.push(ratioMetric(r, "gross_margin", "Gross margin", "gross_margin_pct", s.map((p) => p.gross_margin_pct)));
  out.push(ratioMetric(r, "operating_margin", "Operating margin", "operating_margin_pct", s.map((p) => p.operating_margin_pct)));
  return out.filter((m): m is Metric => m !== null);
}

// ── Chart data ───────────────────────────────────────────────────────────

export type ChartKey = MetricKey | "unit_economics";
export interface Pt { month: string; label: string; actual: number; budget?: number; forecast?: number; target?: number; cost?: number }

export function series(r: Report, key: Exclude<ChartKey, "gross_profit">): Pt[] {
  const base = (p: KpiSeriesPoint) => ({ month: p.month_label.slice(0, 3), label: p.month_label });
  if (key === "revenue") return r.kpis.series.map((p) => ({ ...base(p), actual: p.revenue_actual, budget: p.revenue_budget, forecast: p.revenue_forecast }));
  if (key === "unit_economics") return r.kpis.series.map((p) => ({ ...base(p), actual: p.revenue_per_unit, cost: p.total_cost_per_unit }));
  const k = key === "gross_margin" ? "gross_margin_pct" : "operating_margin_pct";
  const t = card(r, k)?.target;
  return r.kpis.series.map((p) => ({ ...base(p), actual: p[k], target: t }));
}

/** December gross profit against budget and forecast (no monthly series exists). */
export function grossProfitMonth(r: Report): { name: "Actual" | "Budget" | "Forecast"; value: number; diff?: number | null }[] {
  const b = rowOf(r, "budget", "Gross Profit");
  const f = rowOf(r, "forecast", "Gross Profit");
  if (!b || b.actual === null) return [];
  return [
    { name: "Actual", value: b.actual },
    ...(b.comparison !== null ? [{ name: "Budget" as const, value: b.comparison, diff: b.variance }] : []),
    ...(f && f.comparison !== null ? [{ name: "Forecast" as const, value: f.comparison, diff: f.variance }] : []),
  ];
}

/** Round-number axis ticks covering the data. A domain that crosses zero
 * includes zero as a tick. */
export function niceScale(values: number[], kind: "pct" | "money" | "unit"): { domain: [number, number]; ticks: number[] } {
  const finite = values.filter((v) => Number.isFinite(v));
  const min = Math.min(...finite), max = Math.max(...finite);
  const span = max - min || Math.abs(max) || 1;
  let step: number;
  if (kind === "pct") step = span > 0.3 ? 0.1 : span > 0.12 ? 0.05 : 0.02;
  else if (kind === "unit") step = span > 20 ? 10 : 5;
  else step = span > 600_000 ? 200_000 : span > 250_000 ? 100_000 : 50_000;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { domain: [lo, hi], ticks };
}

// ── Operating income bridge steps ─────────────────────────────────────

export interface Step {
  key: string;
  /** Line item for drivers; null for the two totals. */
  line: string | null;
  name: string;
  short: string;
  value: number;
  from: number;
  to: number;
  total: boolean;
}

const SHORT: Record<string, string> = { COGS: "Cost of goods", "Professional Services": "Prof. services" };

/** Budget OI → each bridge component (ledger order) → actual OI, using the
 * engine's contributions as given. */
export function waterfallSteps(w: Waterfall): Step[] {
  const budget = w.budget_oi ?? 0;
  const out: Step[] = [{ key: "budget", line: null, name: "Budget operating income", short: "Budget OI", value: budget, from: 0, to: budget, total: true }];
  let run = budget;
  for (const c of w.components) {
    const v = c.contribution ?? 0;
    out.push({ key: c.line_item, line: c.line_item, name: displayLine(c.line_item), short: SHORT[c.line_item] ?? c.line_item, value: v, from: run, to: run + v, total: false });
    run += v;
  }
  const actual = w.actual_oi ?? run;
  out.push({ key: "actual", line: null, name: "Actual operating income", short: "Actual OI", value: actual, from: 0, to: actual, total: true });
  return out;
}


export function chartTitle(r: Report, metric: MetricKey): { title: string; sub: string } {
  const year = r.meta.current_period.slice(0, 4);
  const month = r.meta.current_period_label.split(" ")[0];
  return {
    revenue: { title: "Revenue", sub: `Actual, budget and forecast · ${year}` },
    gross_profit: { title: "Gross profit", sub: `${month} vs. budget and forecast` },
    gross_margin: { title: "Gross margin", sub: `Actual vs. KPI target · ${year}` },
    operating_margin: { title: "Operating margin", sub: `Actual vs. KPI target · ${year}` },
  }[metric];
}


// ── Management insights (engine-sourced wording) ─────────────────────────

export interface Insight { key: string; label: string; text: string; detail?: string; tone: "bad" | "good" | "neutral" }

export function insights(r: Report): Insight[] {
  const out: Insight[] = [];
  const { all } = bridge(r);
  const top = all[0];
  if (top) {
    const l = top.lines[0];
    if (l.variance !== null && Math.abs(l.variance) >= HALF_CENT) {
      const text = l.isRevenue
        ? `Revenue finished ${money(l.variance)} ${l.variance < 0 ? "below" : "above"} budget.`
        : `${varianceClause(top.key, l.variance, "budget")}.`;
      out.push({ key: "driver", label: "Primary driver", text, detail: "The largest single effect on operating income this month.", tone: top.impact < 0 ? "bad" : "good" });
    }
  }
  const note = r.insights.management_note;
  const ratio = note?.cogs_ratio;
  const pc = productCostRatio(r);
  if (pc) out.push({ key: "margin", label: pc.pressure ? "Margin pressure" : "Margin support", text: pc.text, detail: pc.detail, tone: pc.pressure ? "bad" : "good" });
  const oiF = rowOf(r, "forecast", "Operating Income");
  if (oiF && oiF.variance !== null && Math.abs(oiF.variance) >= 0.5) {
    const above = oiF.variance > 0;
    out.push({
      key: "forecast",
      label: "Against forecast",
      text: `Operating income finished ${money(oiF.variance)} ${above ? "above" : "below"} the latest forecast.`,
      detail: ratio && Math.abs(ratio.actual_pct - ratio.forecast_pct) >= 0.0005
        ? `Product costs were ${pct1(ratio.actual_pct)} of revenue, ${ratio.actual_pct < ratio.forecast_pct ? "below" : "above"} the ${pct1(ratio.forecast_pct)} the forecast assumed.`
        : undefined,
      tone: above ? "good" : "bad",
    });
  }
  const action = note?.next_step || r.insights.risk_action;
  if (action) out.push({ key: "action", label: "Recommended action", text: action, tone: "neutral" });
  return out;
}

// ── Management commentary ────────────────────────────────────────────────
//
// Sentences are worded from the engine's figures only. P&L variance is
// actual minus the benchmark; "impact" is the bridge contribution to
// operating income. For cost lines the two have opposite signs.

/** Prose name for a ledger line ("Product costs" rather than "COGS"). */
function proseName(line: string): string {
  if (line === "Revenue") return "Revenue";
  if (line === "COGS") return "Product costs";
  if (line === "Professional Services") return "Professional services spend";
  return `${line} spend`;
}

/** What a driver's effect is called when another line offsets it. */
function effectNoun(line: string, variance: number): string {
  if (line === "Revenue") return variance < 0 ? "the revenue shortfall" : "the stronger revenue";
  const name = line === "COGS" ? "product cost" : line === "Professional Services" ? "professional services" : line.toLowerCase();
  return variance > 0 ? `the ${name} overrun` : `the ${name} savings`;
}

/** "Revenue finished $83,268 below budget" / "Product costs were $27,549 under budget". */
function varianceClause(line: string, variance: number, bench: string): string {
  if (line === "Revenue") return `Revenue finished ${money(variance)} ${variance < 0 ? "below" : "above"} ${bench}`;
  return `${proseName(line)} ${line === "COGS" ? "were" : "was"} ${money(variance)} ${variance > 0 ? "over" : "under"} ${bench}`;
}

/** Management commentary for the budget bridge: the largest driver, then the
 *  largest opposing driver, which by construction offsets it only in part. */
export function budgetCommentary(r: Report): string[] {
  const comps = r.variance.waterfall.components
    .filter((c): c is typeof c & { contribution: number } => c.contribution !== null && Math.abs(c.contribution) >= HALF_CENT)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const first = comps[0];
  if (!first) return ["Every line finished in line with budget."];
  const v1 = rowOf(r, "budget", first.line_item)?.variance;
  if (v1 === null || v1 === undefined) return [];
  const out = [`${varianceClause(first.line_item, v1, "budget")}.`];
  const second = comps.find((c) => Math.sign(c.contribution) !== Math.sign(first.contribution));
  const v2 = second ? rowOf(r, "budget", second.line_item)?.variance : null;
  if (second && v2 !== null && v2 !== undefined) {
    out.push(`${varianceClause(second.line_item, v2, "budget")}, partially offsetting ${effectNoun(first.line_item, v1)}.`);
  }
  return out;
}

/** The cost-of-sales ratio in words. Lower product-cost dollars are never
 *  presented as efficiency when the ratio to revenue rose. */
export function productCostRatio(r: Report): { text: string; detail?: string; pressure: boolean } | null {
  const ratio = r.insights.management_note?.cogs_ratio;
  if (!ratio || Math.abs(ratio.actual_pct - ratio.budget_pct) < 0.0005) return null;
  const pressure = ratio.actual_pct > ratio.budget_pct;
  const text = `Product costs were ${pct1(ratio.actual_pct)} of revenue, ${pressure ? "above" : "below"} the ${pct1(ratio.budget_pct)} planned.`;
  const cogs = rowOf(r, "budget", "COGS");
  let detail: string | undefined;
  if (cogs?.variance && Math.abs(cogs.variance) >= 0.5) {
    const under = cogs.variance < 0;
    detail = pressure && under
      ? `They were ${money(cogs.variance)} under budget in dollars, but each dollar of revenue carried more product cost than planned.`
      : !pressure && !under
        ? `They were ${money(cogs.variance)} over budget in dollars, but each dollar of revenue carried less product cost than planned.`
        : `In dollars, they were ${money(cogs.variance)} ${under ? "under" : "over"} budget.`;
  }
  return { text, detail, pressure };
}

/** A control exception in one plain sentence. The cost-of-sales control is
 *  worded from the engine's ratio evidence; any other control keeps the
 *  engine's own result text. */
export function exceptionSummary(r: Report, c: ControlRow): string {
  const ratio = r.insights.management_note?.cogs_ratio;
  if (ratio && ratio.triggered && /cost of goods/i.test(c.process_area)) {
    const pts = (bps: number) => `${(Math.abs(bps) / 100).toFixed(1)} points`;
    const limit = `${(ratio.threshold_bps / 100).toFixed(1)}-point review threshold`;
    if (ratio.vs_budget_bps > ratio.threshold_bps) {
      return `Product costs were ${pct1(ratio.actual_pct)} of revenue, ${pts(ratio.vs_budget_bps)} above the ${pct1(ratio.budget_pct)} budget and beyond the ${limit}.`;
    }
    if (ratio.vs_forecast_bps > ratio.threshold_bps) {
      return `Product costs were ${pct1(ratio.actual_pct)} of revenue, ${pts(ratio.vs_forecast_bps)} above the ${pct1(ratio.forecast_pct)} forecast and beyond the ${limit}.`;
    }
  }
  return c.detail;
}

// ── Variance analysis ────────────────────────────────────────────────────

export interface PnlFilter { material: boolean; favorable: boolean; unfavorable: boolean }
export const NO_FILTER: PnlFilter = { material: false, favorable: false, unfavorable: false };

/** Filters line items only; subtotals always stay so totals never appear to change. */
export function filterRows(rows: VarianceRow[], f: PnlFilter): { rows: VarianceRow[]; shownLines: number; totalLines: number } {
  const direction = f.favorable !== f.unfavorable;
  const keep = (row: VarianceRow) => {
    if (row.is_subtotal) return true;
    if (f.material && !row.material) return false;
    if (direction && row.favorable !== f.favorable) return false;
    return true;
  };
  const kept = rows.filter(keep);
  const lines = rows.filter((x) => !x.is_subtotal);
  return { rows: kept, shownLines: kept.filter((x) => !x.is_subtotal).length, totalLines: lines.length };
}

/** What a variance means for profit, in the engine's own terms. */
export function implication(row: VarianceRow, basis: Comparison): string {
  const bench = basis === "budget" ? "budget" : "the forecast";
  if (row.variance === null || Math.abs(row.variance) < HALF_CENT) return `In line with ${bench}.`;
  const name = displayLine(row.line_item);
  const above = row.variance > 0;
  const fav = row.favorable === true ? "favorable" : row.favorable === false ? "unfavorable" : "neutral";
  if (row.line_item === "Revenue") return `${name} ${above ? "above" : "below"} ${bench} is ${fav}: it ${above ? "raises" : "lowers"} profit.`;
  if (row.is_subtotal) return `${name} ${above ? "above" : "below"} ${bench} is ${fav}.`;
  return `Spending ${above ? "more" : "less"} than ${bench} is ${fav}: a ${above ? "positive" : "negative"} cost variance ${above ? "lowers" : "raises"} operating income.`;
}

// ── Close and controls ───────────────────────────────────────────────────

export type DayState = "done" | "issue" | "current" | "open" | "upcoming";
export function closeState(r: Report) {
  const days = [...new Set(r.close.calendar.map((t) => t.day))].sort((a, b) => a - b);
  const current = r.close.summary.current_close_day;
  const byDay = days.map((day) => {
    const tasks = r.close.calendar.filter((t) => t.day === day);
    const issue = tasks.some((t) => t.status === "Exception" || t.status === "Blocked");
    const done = tasks.every((t) => t.status === "Complete");
    const state: DayState = done ? "done" : issue ? "issue" : day === current ? "current" : current > 0 && day < current ? "open" : "upcoming";
    return { day, tasks, state };
  });
  const count = (s: CalendarTask["status"]) => r.close.calendar.filter((t) => t.status === s).length;
  return {
    summary: r.close.summary,
    controls: r.close.controls_summary,
    exceptions: r.close.controls.filter((c) => c.status === "Exception"),
    days: byDay,
    current,
    statusCounts: { complete: count("Complete"), inProgress: count("In Progress"), exception: count("Exception"), blocked: count("Blocked"), notStarted: count("Not Started") },
    simulated: r.mode === "sample",
  };
}

/** The task names a task waits on, from its declared dependencies. */
export function prerequisites(tasks: CalendarTask[], task: CalendarTask): CalendarTask[] {
  return task.depends_on.map((id) => tasks.find((t) => t.task_id === id)).filter((t): t is CalendarTask => t !== undefined);
}

export type ControlFilter = "all" | ControlRow["status"];
export function filterControls(controls: ControlRow[], status: ControlFilter, query: string): ControlRow[] {
  const q = query.trim().toLowerCase();
  return controls.filter((c) =>
    (status === "all" || c.status === status) &&
    (q === "" || [c.control_id, c.process_area, c.category, c.control_activity, c.owner].some((f) => f.toLowerCase().includes(q))));
}

export function secondaryKpis(r: Report) {
  return ["budget_attainment_pct", "forecast_accuracy_pct"].flatMap((k) => {
    const c = card(r, k);
    if (!c) return [];
    const met = c.direction === "higher_is_better" ? c.value >= c.target : c.value <= c.target;
    const plain = c.label.replace(" %", "");
    return [{ key: k, label: plain.charAt(0) + plain.slice(1).toLowerCase(), value: c.value, target: c.target, met, valueText: formatPercent(c.value), targetText: formatPercent(c.target) }];
  });
}

// ── Reports ──────────────────────────────────────────────────────────────

export const REPORT_INFO: Record<string, { title: string; purpose: string; order: number }> = {
  "variance_analysis.xlsx": { title: "Variance Analysis", purpose: "Actual vs. budget and forecast for every P&L line, the drivers, and the operating income bridge.", order: 0 },
  "kpi_dashboard.xlsx": { title: "KPI Dashboard", purpose: "The month's key figures, trends and management insights, formatted for circulation.", order: 1 },
  "close_checklist.xlsx": { title: "Close Checklist", purpose: "Day 1–5 close tasks with owners and dependencies, plus the 12-control log.", order: 2 },
};
export function reportList(r: Report) {
  return r.downloads
    .filter((d) => d.name in REPORT_INFO)
    .map((d) => ({ ...d, ...REPORT_INFO[d.name] }))
    .sort((a, b) => a.order - b.order);
}

export function zipName(r: Report): string {
  const period = r.meta.current_period || "report";
  return r.runId ? `close-pack-${period}-${r.runId}.zip` : `close-pack-${period}-sample.zip`;
}

/** Splits a validation issue into a location tag and its message, without
 *  repeating the location when the engine's message already starts with it. */
export function issueParts(issue: { row: number | null; field: string | null; message: string }): { where: string; msg: string } {
  const where = [issue.row !== null ? `Row ${issue.row}` : null, issue.field].filter(Boolean).join(" · ");
  let msg = where && issue.message.startsWith(where) ? issue.message.slice(where.length).replace(/^[:\s·-]+/, "") : issue.message;
  msg = msg.charAt(0).toUpperCase() + msg.slice(1);
  return { where, msg };
}
