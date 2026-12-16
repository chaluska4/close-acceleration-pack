import { formatCurrency, formatSignedCurrency, formatSignedPercent } from "../../lib/format";
import { favorableTextClass } from "../../lib/status";
import type { VarianceComparison } from "../../lib/types";

function FullTable({ comparison }: { comparison: VarianceComparison }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="P&L variance table (scrolls sideways on small screens)">
      <table className="w-full min-w-[640px] text-[15px]">
        <caption className="sr-only">
          P&amp;L variance table, Actual vs. {comparison.label}, with variance amount, variance percent, and
          materiality flag per line item
        </caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-left text-sm text-[var(--color-ink-muted)]">
            <th scope="col" className="py-2 pr-4 font-semibold">
              Line Item
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-semibold">
              Actual
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-semibold">
              {comparison.label}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-semibold">
              Variance $
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-semibold">
              Variance %
            </th>
            <th scope="col" className="py-2 pl-2 text-center font-semibold">
              Material
            </th>
          </tr>
        </thead>
        <tbody>
          {comparison.rows.map((row) => (
            <tr
              key={row.line_item}
              className={`border-b border-[var(--color-border)] last:border-0 ${
                row.is_subtotal ? "bg-[var(--color-surface-muted)] font-semibold" : ""
              }`}
            >
              <th scope="row" className="py-2 pr-4 text-left font-medium text-[var(--color-navy)]">
                {row.line_item}
              </th>
              <td className="py-2 pr-4 text-right tabular-nums text-[var(--color-ink)]">
                {formatCurrency(row.actual)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums text-[var(--color-ink-secondary)]">
                {formatCurrency(row.comparison)}
              </td>
              <td className={`py-2 pr-4 text-right tabular-nums font-medium ${favorableTextClass(row.favorable)}`}>
                {formatSignedCurrency(row.variance)}
              </td>
              <td className={`py-2 pr-4 text-right tabular-nums ${favorableTextClass(row.favorable)}`}>
                {row.variance_pct === null ? "N/M" : formatSignedPercent(row.variance_pct)}
              </td>
              <td className="py-2 pl-2 text-center">
                {row.material ? (
                  <span
                    className="inline-block rounded-full bg-[var(--color-warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--color-warning)]"
                    title="More than 5% or more than $10,000"
                  >
                    Material
                  </span>
                ) : (
                  <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Phones: line, variance and flag by default; the complete table one tap away. */
function CompactList({ comparison }: { comparison: VarianceComparison }) {
  return (
    <div>
      <ul className="divide-y divide-[var(--color-border)]">
        {comparison.rows.map((row) => (
          <li key={row.line_item} className={`flex items-baseline justify-between gap-3 py-2 ${row.is_subtotal ? "font-semibold" : ""}`}>
            <span className="min-w-0 text-[var(--color-navy)]">
              {row.line_item}
              {row.material ? (
                <span className="ml-2 rounded-full bg-[var(--color-warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--color-warning)]">Material</span>
              ) : null}
            </span>
            <span className={`shrink-0 text-right tabular-nums ${favorableTextClass(row.favorable)}`}>
              {formatSignedCurrency(row.variance)}
              <span className="block text-sm">{row.variance_pct === null ? "N/M" : formatSignedPercent(row.variance_pct)}</span>
            </span>
          </li>
        ))}
      </ul>
      <details className="mt-3">
        <summary className="text-[15px] font-medium text-[var(--color-accent)]">
          <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Full table with actual and {comparison.label.toLowerCase()}
        </summary>
        <div className="mt-2">
          <FullTable comparison={comparison} />
        </div>
      </details>
    </div>
  );
}

export function PnlVarianceTable({ comparison }: { comparison: VarianceComparison }) {
  return (
    <>
      <div className="hidden md:block">
        <FullTable comparison={comparison} />
      </div>
      <div className="md:hidden">
        <CompactList comparison={comparison} />
      </div>
    </>
  );
}
