import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../../design/icons";
import { Expand } from "../../design/ui";
import { formatCurrency, formatDifference, formatExactDollars } from "../../lib/format";
import { barShare, bridge, lineResult } from "../../lib/insights";
import type { Report } from "../../lib/report";

const MOBILE_SHOWN = 3;
const abs = (n: number) => formatCurrency(Math.abs(n));
const signed = (n: number) => (Math.abs(n) < 0.5 ? "$0" : `${n > 0 ? "+" : "−"}${abs(n)}`);

/** What moved operating income vs. budget: a diverging bar per bridge line
 * (largest first), on the dark executive band. Bars are strictly proportional
 * to the largest effect; the total always covers every line. */
export function Drivers({ report, selected, onSelect }: { report: Report; selected: string | null; onSelect: (k: string | null) => void }) {
  const B = bridge(report);
  const [hover, setHover] = useState<string | null>(null);
  const [exact, setExact] = useState(false);
  const [all, setAll] = useState(false);
  const listId = useId();
  const focus = hover ?? selected;
  const sel = B.drivers.find((d) => d.key === selected);
  const hidden = Math.max(0, B.drivers.length - MOBILE_SHOWN);
  const month = report.meta.current_period_label;
  const e = report.exact;
  const reconciles = e ? e.bridge_residual === "0.00" : B.difference !== null && Math.abs(B.difference) < 0.005;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-[15px] font-semibold text-white">What moved operating income</h2>
          <p className="mt-0.5 text-[13px] text-on-dark-3">
            <span className="lg:hidden">{hidden > 0 && !all ? `The ${MOBILE_SHOWN} largest drivers vs. budget, ${month}` : `Impact on operating income vs. budget, ${month}`}</span>
            <span className="hidden lg:inline">Impact on operating income vs. budget, {month}</span>
          </p>
        </div>
        <p className="flex items-center gap-3 text-[12.5px] text-on-dark-3" aria-hidden="true">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-neg-dark" />Reduced</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px] bg-pos-dark" />Increased</span>
        </p>
      </div>

      <div className="relative mt-5">
        {/* Zero axis: one continuous line through the bar column (sm+). */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-1 hidden w-px bg-white/25 sm:block" style={{ left: "calc(50% + 28px)" }} />
        <ul id={listId} onMouseLeave={() => setHover(null)}>
          {B.drivers.map((d, i) => {
            const neg = d.impact < 0;
            const w = `${barShare(d.impact, B.max) * 100}%`;
            const on = selected === d.key;
            const dim = focus !== null && focus !== d.key && !on;
            return (
              <li key={d.key} className={i >= MOBILE_SHOWN && !all ? "hidden lg:block" : ""}>
                <button
                  type="button"
                  data-driver={d.key}
                  onPointerEnter={(ev) => ev.pointerType === "mouse" && setHover(d.key)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={(ev) => ev.currentTarget.matches(":focus-visible") && setHover(d.key)}
                  onBlur={() => setHover(null)}
                  onClick={() => onSelect(on ? null : d.key)}
                  aria-pressed={on}
                  aria-label={`${d.label}: ${neg ? "reduced" : "increased"} operating income by ${abs(d.impact)}. ${on ? "Hide" : "Show"} line breakdown`}
                  className={`relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-lg px-3 py-2.5 text-left transition-[background-color,opacity] duration-150 sm:grid-cols-[148px_minmax(0,1fr)_92px] sm:py-2 ${
                    on ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"
                  } ${dim ? "opacity-50" : ""}`}
                >
                  {on ? <span className="absolute -left-0.5 top-2 bottom-2 w-[3px] rounded-full bg-gold" aria-hidden="true" /> : null}
                  <span className={`truncate text-[14.5px] ${on ? "font-medium text-white" : "text-on-dark-2"}`}>{d.label}</span>
                  <span className="relative col-span-2 row-start-2 flex h-2.5 sm:col-span-1 sm:row-start-auto" aria-hidden="true">
                    {/* Phones: the axis is drawn per row (rows wrap their label above the bar). */}
                    <span className="absolute -inset-y-1 left-1/2 w-px bg-white/25 sm:hidden" />
                    <span className="flex w-1/2 justify-end">{neg ? <span className="h-full rounded-l-[3px] bg-neg-dark transition-[width] duration-200" style={{ width: w }} /> : null}</span>
                    <span className="flex w-1/2">{!neg ? <span className="h-full rounded-r-[3px] bg-pos-dark transition-[width] duration-200" style={{ width: w }} /> : null}</span>
                  </span>
                  <span className={`text-right text-[14.5px] font-semibold tabular-nums sm:col-start-3 sm:row-start-1 ${neg ? "text-neg-dark" : "text-pos-dark"}`}>{signed(d.impact)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {hidden > 0 ? (
        <button type="button" aria-expanded={all} aria-controls={listId} onClick={() => setAll((a) => !a)}
          className="mx-3 mt-1 inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-[#D9C08C] hover:text-gold lg:hidden">
          {all ? "Show the 3 largest only" : `View all drivers (${B.drivers.length})`}
          <Icon name="chevron" size={14} className={`transition-transform duration-200 ${all ? "-rotate-90" : "rotate-90"}`} />
        </button>
      ) : null}

      <div className="mx-3 mt-2 flex items-baseline justify-between gap-3 border-t border-white/20 pt-3">
        <span className="text-[14.5px] font-semibold text-white">
          Operating income vs. budget
          <span className="block text-[12.5px] font-normal text-on-dark-3">Total of all {B.lineCount} P&amp;L lines</span>
        </span>
        <span className={`text-[16px] font-semibold tabular-nums ${B.total < 0 ? "text-neg-dark" : "text-pos-dark"}`}>{signed(B.total)}</span>
      </div>

      <Expand open={!!sel}>
        {sel ? (
          <div className="mx-3 mt-3 rounded-lg bg-white/[0.06] px-3.5 py-3 text-[13.5px] text-on-dark-2" aria-live="polite">
            {sel.lines.map((l) => (
              <p key={l.line} className="tabular-nums [&+p]:mt-1">
                <span className="text-white">{lineResult(l)}.</span>{" "}
                <span className="text-on-dark-3">Actual {formatCurrency(l.actual)} · Budget {formatCurrency(l.budget)}</span>
              </p>
            ))}
            <Link to="/variance" state={{ focus: "bridge", line: sel.lines.length === 1 ? sel.lines[0].line : null }}
              className="mt-2 inline-flex min-h-11 items-center gap-1 font-medium text-[#D9C08C] hover:text-gold sm:min-h-0">
              Investigate in variance analysis<Icon name="arrow" size={15} />
            </Link>
          </div>
        ) : <span />}
      </Expand>

      <div className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-on-dark-3">
        <span>
          {reconciles ? `All ${B.lineCount} P&L lines included · bridge difference ${e ? formatExactDollars(e.bridge_residual) : formatDifference(B.difference)}` : "The bridge does not reconcile; see variance analysis."}
        </span>
        <button type="button" onClick={() => setExact((x) => !x)} aria-expanded={exact}
          className="inline-flex min-h-11 items-center gap-1 rounded px-1 text-[#D9C08C] transition-colors duration-150 hover:text-gold sm:min-h-8">
          Exact amounts<Icon name="chevron" size={14} className={`transition-transform duration-200 ${exact ? "rotate-90" : ""}`} />
        </button>
      </div>
      <Expand open={exact}>
        <dl className="mx-3 mt-2 grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-white/[0.05] px-3.5 py-3 text-[13.5px] tabular-nums sm:grid-cols-4">
          {[
            ["Actual", e ? formatExactDollars(e.actual_oi) : formatDifference(B.actualOi)],
            ["Budget", e ? formatExactDollars(e.budget_oi) : formatDifference(B.budgetOi)],
            ["Difference", e ? formatExactDollars(e.oi_variance) : formatDifference(B.total)],
            ["Bridge residual", e ? formatExactDollars(e.bridge_residual) : formatDifference(B.difference)],
          ].map(([k, v]) => (
            <div key={k}><dt className="text-[12px] text-on-dark-3">{k}</dt><dd className="text-white">{v}</dd></div>
          ))}
        </dl>
      </Expand>
    </div>
  );
}
