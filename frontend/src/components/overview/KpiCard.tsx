import { formatCurrency, formatPercent } from "../../lib/format";
import { ragStyle } from "../../lib/status";
import type { KpiCard as KpiCardData } from "../../lib/types";

function formatValue(value: number, fmt: KpiCardData["fmt"]): string {
  return fmt === "currency" ? formatCurrency(value) : formatPercent(value);
}

/** The benchmark comparison the card is judged on, in words and with a sign:
 * the only colored line on the card. */
function comparisonText(card: KpiCardData): string {
  const benchmark = card.target_kind === "budget" ? "budget" : "KPI target";
  const gap = card.value - card.target;
  const onTarget = card.target === 0 ? gap === 0 : Math.abs(gap / card.target) < 0.005;
  if (onTarget) return `On ${benchmark}`;
  const amount =
    card.fmt === "currency" ? formatCurrency(Math.abs(gap)) : `${(Math.abs(gap) * 100).toFixed(1)} pts`;
  return `${gap > 0 ? "▲" : "▼"} ${amount} ${gap > 0 ? "above" : "below"} ${benchmark}`;
}

/** Month over month, deliberately neutral: a direction, not a judgment. */
function momText(card: KpiCardData, priorMonth: string): string {
  const { trend } = card;
  if (trend.delta === null) return "No prior month";
  if (card.fmt === "pct") {
    const pts = trend.delta * 100;
    if (Math.abs(pts) < 0.05) return `Flat vs. ${priorMonth}`;
    return `${pts > 0 ? "Up" : "Down"} ${Math.abs(pts).toFixed(1)} pts vs. ${priorMonth}`;
  }
  if (trend.pct_change === null) return `vs. ${priorMonth}: N/M`;
  const p = trend.pct_change * 100;
  if (Math.abs(p) < 0.05) return `Flat vs. ${priorMonth}`;
  return `${p > 0 ? "Up" : "Down"} ${Math.abs(p).toFixed(1)}% vs. ${priorMonth}`;
}

export function KpiCard({ card, priorMonth, size = "primary" }: { card: KpiCardData; priorMonth: string; size?: "primary" | "secondary" }) {
  const style = ragStyle(card.rag);
  const benchmarkLabel = card.target_kind === "budget" ? "Budget" : "KPI target";
  const primary = size === "primary";

  return (
    <div className={`rounded-xl border border-[var(--color-border)] bg-white ${primary ? "p-4 sm:p-5" : "px-4 py-3"}`}>
      <p className="text-sm font-medium text-[var(--color-ink-secondary)]">{card.label}</p>
      <p className={`mt-1 font-semibold tabular-nums text-[var(--color-navy)] ${primary ? "text-[28px] leading-tight" : "text-xl"}`}>
        {formatValue(card.value, card.fmt)}
      </p>
      <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
        {benchmarkLabel} <span className="tabular-nums">{formatValue(card.target, card.fmt)}</span>
      </p>
      <p className={`mt-1 text-sm font-semibold ${style.textClass}`}>{comparisonText(card)}</p>
      <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{momText(card, priorMonth)}</p>
    </div>
  );
}
