import { useState } from "react";
import { Icon } from "../../design/icons";
import { displayLine } from "../../lib/finding";
import { formatCurrency, formatSignedCurrency, formatSignedPercent } from "../../lib/format";
import { filterRows, NO_FILTER, type PnlFilter } from "../../lib/insights";
import type { VarianceComparison, VarianceRow } from "../../lib/types";

const tone = (f: boolean | null) => (f === null ? "text-ink-2" : f ? "text-pos" : "text-neg");
const pct = (r: VarianceRow) => (r.variance_pct === null ? "N/M" : formatSignedPercent(r.variance_pct));

/** The P&L against the selected comparator, with combinable filters. Filters
 * hide line items only: subtotals and the reconciliation never change. */
export function PnlTable({ comparison, onOpen }: { comparison: VarianceComparison; onOpen: (line: string) => void }) {
  const [f, setF] = useState<PnlFilter>(NO_FILTER);
  const { rows, shownLines, totalLines } = filterRows(comparison.rows, f);
  const active = f.material || f.favorable || f.unfavorable;
  const chip = (key: keyof PnlFilter, label: string) => (
    <button type="button" aria-pressed={f[key]} onClick={() => setF((x) => ({ ...x, [key]: !x[key] }))}
      className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition-[background-color,border-color,color,transform] duration-150 sm:min-h-9 ${
        f[key] ? "border-brand bg-brand text-white" : "border-line bg-white text-ink-2 hover:border-[#C9D0DA] hover:text-ink"
      }`}>
      {f[key] ? <Icon name="check" size={14} strokeWidth={2.2} /> : null}{label}
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-[13px] text-ink-3"><Icon name="filter" size={16} />Filter</span>
        {chip("material", "Material")}
        {chip("favorable", "Favorable")}
        {chip("unfavorable", "Unfavorable")}
        {active ? (
          <button type="button" onClick={() => setF(NO_FILTER)} className="inline-flex min-h-11 items-center px-2 text-[13.5px] font-medium text-brand underline-offset-4 hover:underline sm:min-h-9">
            Clear filters
          </button>
        ) : null}
        <p className="ml-auto text-[13px] tabular-nums text-ink-3" aria-live="polite">
          Showing {shownLines} of {totalLines} line items{active ? " · subtotals always shown" : ""}
        </p>
      </div>

      {/* Wide screens: a table with a sticky header. */}
      <table className="mt-4 hidden w-full text-[14.5px] md:table">
        <caption className="sr-only">P&amp;L, actual vs. {comparison.label.toLowerCase()}, with variance, variance percent, direction and materiality. Select a line for details.</caption>
        <thead className="sticky top-0 z-10 bg-white">
          <tr className="border-b border-line text-right text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-3">
            <th scope="col" className="py-2.5 pr-4 text-left font-medium">Line item</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Actual</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">{comparison.label}</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Variance</th>
            <th scope="col" className="py-2.5 pr-4 font-medium">Var. %</th>
            <th scope="col" className="py-2.5 text-left font-medium">Assessment</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.line_item} className={`group border-b border-line-2 transition-colors duration-150 hover:bg-surface-2 ${r.is_subtotal ? "bg-[#F7F8FA] font-semibold" : ""} ${r.line_item === "Operating Income" ? "border-t-2 border-t-ink/15" : ""}`}>
              <th scope="row" className={`py-0 pr-4 text-left ${r.is_subtotal ? "font-semibold" : "font-normal"}`}>
                <button type="button" onClick={() => onOpen(r.line_item)} className="flex min-h-11 w-full items-center gap-2 text-left text-ink underline-offset-4 hover:underline">
                  <span className={r.is_subtotal ? "" : "pl-3"}>{displayLine(r.line_item)}</span>
                  <Icon name="chevron" size={14} className="text-ink-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                </button>
              </th>
              <td className="py-2 pr-4 text-right tabular-nums text-ink">{formatCurrency(r.actual)}</td>
              <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{formatCurrency(r.comparison)}</td>
              <td className={`py-2 pr-4 text-right font-medium tabular-nums ${tone(r.favorable)}`}>{formatSignedCurrency(r.variance)}</td>
              <td className={`py-2 pr-4 text-right tabular-nums ${tone(r.favorable)}`}>{pct(r)}</td>
              <td className="py-2 text-[13px] font-normal">
                <span className="inline-flex flex-wrap gap-1.5">
                  {r.favorable !== null ? <span className={tone(r.favorable)}>{r.favorable ? "Favorable" : "Unfavorable"}</span> : null}
                  {r.material ? <span className="rounded-full bg-warn-bg px-2 text-[12px] font-medium leading-5 text-warn">Material</span> : null}
                </span>
              </td>
            </tr>
          ))}
          {shownLines === 0 ? (
            <tr><td colSpan={6} className="py-6 text-center text-[14px] text-ink-2">
              No line items match these filters. <button type="button" onClick={() => setF(NO_FILTER)} className="font-medium text-brand underline">Clear filters</button>
            </td></tr>
          ) : null}
        </tbody>
      </table>

      {/* Phones: one row per line, no sideways scrolling; each opens details. */}
      <ul className="mt-3 divide-y divide-line-2 md:hidden">
        {rows.map((r) => (
          <li key={r.line_item}>
            <button type="button" onClick={() => onOpen(r.line_item)} className={`flex min-h-14 w-full items-center justify-between gap-3 py-2.5 text-left ${r.is_subtotal ? "font-semibold" : ""}`}>
              <span className="min-w-0">
                <span className="block text-ink">{displayLine(r.line_item)}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-2 text-[12.5px] font-normal text-ink-3">
                  <span className="tabular-nums">Actual {formatCurrency(r.actual)}</span>
                  {r.material ? <span className="font-medium text-warn">Material</span> : null}
                </span>
              </span>
              <span className={`shrink-0 text-right tabular-nums ${tone(r.favorable)}`}>
                <span className="block font-medium">{formatSignedCurrency(r.variance)}</span>
                <span className="block text-[12.5px]">{pct(r)}</span>
              </span>
            </button>
          </li>
        ))}
        {shownLines === 0 ? <li className="py-5 text-center text-[14px] text-ink-2">No line items match these filters.</li> : null}
      </ul>
    </div>
  );
}
