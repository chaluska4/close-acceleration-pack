// Planning only. Never mutate actuals, post adjustments, or replace the close.
// Convert validated engine line amounts to integer cents once. Round half up
// on revenue, then on product cost. Ratios from the report stay unrounded.
import type { Report } from "./report";

export const expenses = ["Marketing", "Salaries", "Facilities", "Professional Services", "Other"] as const;
type Expense = (typeof expenses)[number];
export type Driver = Expense | "growth" | "margin";
export type Draft = Record<Driver, string> & { budgetRevenue: boolean; budgetMargin: boolean };
export const fresh = (): Draft => ({
  growth: "0",
  margin: "",
  Marketing: "0",
  Salaries: "0",
  Facilities: "0",
  "Professional Services": "0",
  Other: "0",
  budgetRevenue: false,
  budgetMargin: false,
});

const max = 100_000_000_000; // contract: $1bn per line
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
function divide(a: number, b: number, c: number) {
  // a, b >= 0; c > 0. Intermediate products can exceed MAX_SAFE_INTEGER.
  return Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
}
function parse(value: string) {
  if (!/^[+-]?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value.trim())) return NaN;
  const n = Math.round(Number(value) * 100);
  return Number.isSafeInteger(n) ? n : NaN;
}
function pnl(rev: number, cost: number, spend: number[]) {
  const gross = rev - cost,
    opex = sum(spend),
    oi = gross - opex;
  return { rev, cost, spend, gross, opex, oi, gm: gross / rev, om: oi / rev };
}
export function source(r: Report) {
  function read(side: "actual" | "budget" | "forecast") {
    const rows = r.variance.comparisons[side === "forecast" ? "forecast" : "budget"].rows;
    function amount(label: string) {
      const values = rows.filter((x) => x.line_item === label);
      const n = values[0]?.[side === "actual" ? "actual" : "comparison"];
      if (values.length !== 1 || n == null || !Number.isFinite(n)) throw new Error("Missing line: " + label);
      const cents = Math.round(n * 100);
      if (!Number.isSafeInteger(cents) || Math.abs(n * 100 - cents) > 0.001) throw new Error("Invalid amount");
      return cents;
    }
    const rev = amount("Revenue"),
      cost = amount("COGS"),
      spend = expenses.map(amount);
    if (rev <= 0 || [rev, cost, ...spend].some((n) => n < 0 || n > max)) throw new Error("Invalid P&L");
    const result = pnl(rev, cost, spend);
    if (result.oi !== amount("Operating Income") || result.gross !== amount("Gross Profit"))
      throw new Error("P&L does not reconcile");
    return result;
  }
  const actual = read("actual"),
    budget = read("budget"),
    forecast = read("forecast");
  if (
    r.exact &&
    (parse(r.exact.actual_oi) !== actual.oi ||
      parse(r.exact.budget_oi) !== budget.oi ||
      parse(r.exact.gross_profit) !== actual.gross ||
      parse(r.exact.oi_variance) !== actual.oi - budget.oi ||
      parse(r.exact.bridge_residual) !== 0)
  )
    throw new Error("Close totals do not match");
  return { actual, budget, forecast };
}
export type Source = ReturnType<typeof source>;
export function model({ actual: a, budget: b, forecast: f }: Source, d: Draft) {
  const errors: Partial<Record<Driver, string>> = {};
  const g = parse(d.growth);
  const rev = d.budgetRevenue ? b.rev : Number.isFinite(g) && g > -10000 ? divide(a.rev, 10000 + g, 10000) : 0;
  if (rev <= 0 || rev > max || (!d.budgetRevenue && g > 100000))
    errors.growth = "Enter −99.99 to 1,000% with up to two decimals. Revenue must be $0.01–$1bn.";
  const margin = parse(d.margin);
  const ratio = d.budgetMargin ? b : d.margin === "" ? a : null;
  const invalid = !ratio && (!Number.isFinite(margin) || margin > 10000 || margin < -100000);
  if (invalid) errors.margin = "Enter −1,000 to 100% with up to two decimals, or clear for actual.";
  const cost =
    invalid || errors.growth ? 0 : ratio ? divide(rev, ratio.cost, ratio.rev) : divide(rev, 10000 - margin, 10000);
  if (cost > max) errors.margin = "Product costs exceed $1bn. Lower revenue or raise the margin.";
  const spend = expenses.map((line, i) => {
    const n = a.spend[i] + parse(d[line]);
    if (!Number.isFinite(n) || n < 0 || n > max)
      errors[line] = "Use a dollar change with up to two decimals. Spend must stay between $0 and $1bn.";
    return n;
  });
  if (Object.keys(errors).length) return { errors, value: null };
  const scenario = pnl(rev, cost, spend);
  const atPriorMargin = rev - divide(rev, a.cost, a.rev);
  const effect = {
    revenue: atPriorMargin - a.gross,
    margin: scenario.gross - atPriorMargin,
    expenses: a.opex - scenario.opex,
  };
  const change = scenario.oi - a.oi,
    gap = scenario.oi - b.oi,
    miss = b.oi - a.oi;
  const over = expenses
    .map((line, i) => ({ line, excess: spend[i] - b.spend[i] }))
    .filter((v) => v.excess > 0)
    .sort((x, y) => y.excess - x.excess);
  // Minimum additional whole dollars required, gross margin held at the
  // selected rate and operating expenses flat. Never promise this is feasible.
  const num = ratio ? ratio.gross : margin,
    den = ratio ? ratio.rev : 10000;
  let extra: number | null = null;
  if (gap < 0 && num > 0) {
    const target = BigInt(b.oi + scenario.opex);
    const threshold = ((2n * target - 1n) * BigInt(den)) / (2n * BigInt(num)) + 1n;
    const dollars = Number((threshold - BigInt(rev) + 99n) / 100n);
    if (rev + dollars * 100 <= max) extra = dollars;
  }
  return {
    errors,
    value: {
      scenario,
      effect,
      change,
      gap,
      over,
      extra,
      vsForecast: scenario.oi - f.oi,
      recovered: miss > 0 ? change / miss : null,
    },
  };
}
export type Result = NonNullable<ReturnType<typeof model>["value"]>;
