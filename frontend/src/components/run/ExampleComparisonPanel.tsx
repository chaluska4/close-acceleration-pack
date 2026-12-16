import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { diffExact, formatDifference, formatExactDollars, formatExactWholeDollars, formatCurrency } from "../../lib/format";
import type { Report } from "../../lib/report";
import { useReport } from "../../lib/useReport";
import { buttonPrimary } from "./buttons";

let lastFocusedPair: string | null = null;

function marketing(r: Report): number | null {
  return r.variance.comparisons.budget.rows.find((x) => x.line_item === "Marketing")?.actual ?? null;
}

/** The revised example leads the Overview: what the extra invoice did, then
 * original vs. revised from the two runs of this pair. */
export function ExampleComparisonPanel() {
  const { state } = useReport();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cmp = state.comparison;
  const pairKey = cmp ? `${cmp.original.runId}/${cmp.revised.runId}` : null;

  useEffect(() => {
    if (pairKey === null || pairKey === lastFocusedPair) return;
    lastFocusedPair = pairKey;
    headingRef.current?.focus();
  }, [pairKey]);

  if (!cmp || !cmp.original.exact || !cmp.revised.exact) return null;
  const a = cmp.original.exact;
  const b = cmp.revised.exact;
  const mA = marketing(cmp.original);
  const mB = marketing(cmp.revised);
  const mChange = mA !== null && mB !== null ? mB - mA : null;
  const oiChange = diffExact(b.actual_oi, a.actual_oi);
  const oiDown = oiChange.startsWith("-");
  const grossUnchanged = a.gross_profit === b.gross_profit;

  const headline =
    mChange !== null
      ? `An extra ${formatCurrency(mChange)} in marketing ${oiDown ? "lowers" : "raises"} operating income by ${formatExactWholeDollars(oiChange).replace("-", "")}.`
      : `Operating income changes by ${formatExactDollars(oiChange)}.`;

  const rows = [
    { label: "December marketing", original: formatDifference(mA), revised: formatDifference(mB), change: mChange === null ? "N/M" : formatDifference(mChange), strong: false },
    { label: "Operating income", original: formatExactDollars(a.actual_oi), revised: formatExactDollars(b.actual_oi), change: formatExactDollars(oiChange), strong: true },
    { label: "Operating income vs. budget", original: formatExactDollars(a.oi_variance), revised: formatExactDollars(b.oi_variance), change: formatExactDollars(diffExact(b.oi_variance, a.oi_variance)), strong: false },
  ];

  return (
    <section aria-labelledby="compare-heading" className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm sm:p-6">
      <p className="text-sm font-medium text-[var(--color-ink-secondary)]">
        {cmp.revised.meta.current_period_label} · Simulated $1,000 marketing invoice · Beacon example
      </p>
      <h2
        id="compare-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-[var(--color-navy)] outline-none sm:text-[34px]"
      >
        {headline}
      </h2>

      {/* Wide screens: a table. Phones: one labeled block per measure. */}
      <table className="mt-4 hidden w-full text-[15px] sm:table">
        <caption className="sr-only">Original and revised run, exact dollars, with the change</caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-left text-sm text-[var(--color-ink-muted)]">
            <th scope="col" className="py-2 pr-4 font-medium">Measure</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Original</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">Revised</th>
            <th scope="col" className="py-2 text-right font-medium">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className={`border-b border-[var(--color-border)] last:border-0 ${r.strong ? "bg-[var(--color-accent-light)] font-semibold" : ""}`}>
              <th scope="row" className="py-2 pl-2 pr-4 text-left font-medium text-[var(--color-navy)]">{r.label}</th>
              <td className="py-2 pr-4 text-right tabular-nums">{r.original}</td>
              <td className="py-2 pr-4 text-right tabular-nums">{r.revised}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{r.change}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-4 flex flex-col gap-3 sm:hidden">
        {rows.map((r) => (
          <div key={r.label} className={`rounded-lg border border-[var(--color-border)] p-3 ${r.strong ? "bg-[var(--color-accent-light)]" : ""}`}>
            <dt className="font-semibold text-[var(--color-navy)]">{r.label}</dt>
            <dd className="mt-1 grid grid-cols-3 gap-2 text-sm">
              <span><span className="block text-[var(--color-ink-muted)]">Original</span><span className="tabular-nums">{r.original}</span></span>
              <span><span className="block text-[var(--color-ink-muted)]">Revised</span><span className="tabular-nums">{r.revised}</span></span>
              <span><span className="block text-[var(--color-ink-muted)]">Change</span><span className="font-semibold tabular-nums">{r.change}</span></span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link to="/outputs" className={buttonPrimary}>
          View revised reports <span aria-hidden="true">→</span>
        </Link>
        <p className="text-[15px] text-[var(--color-ink-secondary)]">
          {grossUnchanged
            ? `Gross profit is unchanged at ${formatExactDollars(b.gross_profit)}: marketing sits below gross profit.`
            : `Gross profit moved from ${formatExactDollars(a.gross_profit)} to ${formatExactDollars(b.gross_profit)}.`}
        </p>
      </div>

      <details className="mt-4 border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-ink-secondary)]">
        <summary className="font-medium text-[var(--color-navy)]">
          <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Run references and reconciliation
        </summary>
        <p className="mt-2">
          Both runs were calculated just now from the same built-in file, differing only by the $1,000 invoice: original{" "}
          <span className="font-mono">{cmp.original.runId}</span>, revised <span className="font-mono">{cmp.revised.runId}</span>. Bridge
          difference: {formatExactDollars(a.bridge_residual)} (original), {formatExactDollars(b.bridge_residual)} (revised). Every tab and download now
          shows the revised run.
        </p>
      </details>
    </section>
  );
}
