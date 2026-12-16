import { Pill, Sheet } from "../../design/ui";
import { displayLine } from "../../lib/finding";
import { formatCurrency, formatDifference, formatSignedPercent } from "../../lib/format";
import { implication, rowOf } from "../../lib/insights";
import type { Report } from "../../lib/report";
import type { Comparison } from "../../lib/types";

/** One P&L line in detail: actual, comparator, $ and % variance, direction,
 * materiality and, against budget, its step in the operating income bridge. */
export function LineDrawer({ report, line, basis, onClose }: { report: Report; line: string | null; basis: Comparison; onClose: () => void }) {
  const row = line ? rowOf(report, basis, line) : undefined;
  const other = line ? rowOf(report, basis === "budget" ? "forecast" : "budget", line) : undefined;
  const step = line && basis === "budget" ? report.variance.waterfall.components.find((c) => c.line_item === line) : undefined;
  const bench = basis === "budget" ? "Budget" : "Forecast";
  const v = report.variance;

  return (
    <Sheet open={line !== null && row !== undefined} onClose={onClose} labelId="line-drawer-heading"
      title={row ? <>{displayLine(row.line_item)}<span className="mt-0.5 block text-[13px] font-normal text-ink-3">{v.month_label} · Actual vs. {bench.toLowerCase()}</span></> : ""}>
      {row ? (
        <div className="text-[14.5px]">
          <p className={`text-[32px] font-semibold leading-none tracking-[-0.02em] tabular-nums ${row.favorable === null ? "text-ink" : row.favorable ? "text-pos" : "text-neg"}`}>
            {row.variance === null ? "N/M" : `${row.variance > 0 ? "+" : ""}${formatDifference(row.variance)}`}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span className="tabular-nums text-ink-2">{row.variance_pct === null ? "Percent not meaningful" : `${formatSignedPercent(row.variance_pct)} vs. ${bench.toLowerCase()}`}</span>
            {row.favorable !== null ? <Pill tone={row.favorable ? "pos" : "neg"}>{row.favorable ? "Favorable" : "Unfavorable"}</Pill> : null}
            {row.material ? <Pill tone="warn">Material</Pill> : <Pill tone="neutral">Below materiality</Pill>}
          </p>
          <p className="mt-4 leading-relaxed text-ink">{implication(row, basis)}</p>

          <dl className="mt-5 divide-y divide-line-2 rounded-xl border border-line">
            {[
              ["Actual", formatDifference(row.actual)],
              [bench, formatDifference(row.comparison)],
              ["Variance", row.variance === null ? "N/M" : `${row.variance > 0 ? "+" : ""}${formatDifference(row.variance)}`],
              ["Variance %", row.variance_pct === null ? "N/M" : formatSignedPercent(row.variance_pct)],
              ...(step && step.contribution !== null
                ? [["Impact on operating income", `${step.contribution > 0 ? "+" : ""}${formatDifference(step.contribution)}`]]
                : []),
            ].map(([k, val]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
                <dt className="text-ink-2">{k}</dt>
                <dd className="font-medium tabular-nums text-ink">{val}</dd>
              </div>
            ))}
          </dl>

          {other && other.variance !== null ? (
            <p className="mt-4 rounded-lg bg-canvas px-3.5 py-3 text-[13.5px] leading-relaxed text-ink-2">
              Against {basis === "budget" ? "the latest forecast" : "budget"}: {other.variance > 0 ? "+" : ""}{formatCurrency(other.variance)}
              {other.variance_pct !== null ? ` (${formatSignedPercent(other.variance_pct)})` : ""}, {other.favorable === null ? "neutral" : other.favorable ? "favorable" : "unfavorable"}.
            </p>
          ) : null}

          <p className="mt-4 text-[13px] leading-relaxed text-ink-3">
            Material means more than {(v.threshold_pct * 100).toFixed(0)}% or more than {formatCurrency(v.threshold_abs)} (a model assumption).
            {" "}Variance is actual minus {bench.toLowerCase()}; for a cost line, a positive variance is an overspend.
          </p>
        </div>
      ) : null}
    </Sheet>
  );
}
