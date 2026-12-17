import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LineDrawer } from "../components/variance/LineDrawer";
import { PnlTable } from "../components/variance/PnlTable";
import { WaterfallChart, WaterfallList } from "../components/variance/Waterfall";
import { Icon } from "../design/icons";
import { PageBand, Segmented } from "../design/ui";
import { displayLine, varianceLead } from "../lib/finding";
import { formatCurrency, formatDifference, formatExactDollars, formatSignedPercent } from "../lib/format";
import { barShare, rowOf, budgetCommentary } from "../lib/insights";
import { useReport } from "../lib/useReport";
import type { Comparison } from "../lib/types";

export function Variance() {
  const { report } = useReport();
  const v = report.variance;
  const location = useLocation();
  const nav = (location.state as { focus?: string; line?: string | null } | null) ?? null;
  const [basis, setBasis] = useState<Comparison>("budget");
  const [line, setLine] = useState<string | null>(nav?.focus === "bridge" ? nav.line ?? null : null);
  const bridgeCard = useRef<HTMLElement>(null);
  const bridgeHeading = useRef<HTMLHeadingElement>(null);
  // A one-shot request to land on the bridge (from "Explain variance" or
  // "View budget bridge"); switching comparator alone never scrolls.
  const jumpPending = useRef(nav?.focus === "bridge");
  const [jump, setJump] = useState(0);
  const active = v.comparisons[basis];
  const lead = varianceLead(report, basis);
  const commentary = basis === "budget" ? budgetCommentary(report) : lead.slice(1);
  const oi = rowOf(report, basis, "Operating Income");

  // "Explain variance" and "View budget bridge" land on the budget bridge.
  useEffect(() => {
    if (!jumpPending.current || basis !== "budget") return;
    jumpPending.current = false;
    const card = bridgeCard.current;
    card?.scrollIntoView({ block: "start" });
    bridgeHeading.current?.focus({ preventScroll: true });
    card?.classList.remove("jump-target");
    void card?.offsetWidth;
    card?.classList.add("jump-target");
  }, [jump, basis]);

  const e = report.exact;
  const rec = v.waterfall.reconciliation;
  const reconciles = e ? e.bridge_residual === "0.00" : rec.difference !== null && Math.abs(rec.difference) < 0.005;
  const residual = e ? formatExactDollars(e.bridge_residual) : formatDifference(rec.difference);

  return (
    <>
      <PageBand
        titleId="variance-heading"
        eyebrow={`${v.month_label} · Variance analysis`}
        title={lead[0] ?? `Actual vs. ${active.label.toLowerCase()}`}
        aside={
          oi ? (
            <dl className="grid grid-cols-3 gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[13px] sm:p-5 lg:mt-7">
              <div><dt className="text-on-dark-3">Actual OI</dt><dd className="mt-1 text-[18px] font-semibold tabular-nums sm:text-[22px]">{formatCurrency(oi.actual)}</dd></div>
              <div><dt className="text-on-dark-3">{active.label} OI</dt><dd className="mt-1 text-[18px] font-semibold tabular-nums sm:text-[22px]">{formatCurrency(oi.comparison)}</dd></div>
              <div>
                <dt className="text-on-dark-3">Variance</dt>
                <dd className={`mt-1 text-[18px] font-semibold tabular-nums sm:text-[22px] ${oi.favorable ? "text-pos-dark" : "text-neg-dark"}`}>
                  {(oi.variance ?? 0) > 0 ? "+" : "−"}{formatCurrency(Math.abs(oi.variance ?? 0))}
                </dd>
                <dd className="text-on-dark-3 tabular-nums">{oi.variance_pct === null ? "N/M" : formatSignedPercent(oi.variance_pct)}</dd>
              </div>
            </dl>
          ) : null
        }
      >
        {commentary.length > 0 ? <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-on-dark-2">{commentary.join(" ")}</p> : null}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Segmented dark label="Compare actual with" value={basis} onChange={(b) => { setBasis(b); setLine(null); }}
            options={[{ key: "budget", label: "Budget" }, { key: "forecast", label: "Forecast" }]} />
          <Link to="/scenarios" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-gold hover:underline"><Icon name="scenarios" size={17} />Model a scenario</Link>
        </div>
      </PageBand>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        {basis === "budget" ? (
          <section ref={bridgeCard} id="bridge" aria-labelledby="bridge-heading" className="card relative z-10 -mt-12 scroll-mt-20 p-5 sm:-mt-14 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="bridge-heading" ref={bridgeHeading} tabIndex={-1} className="text-[17px] font-semibold tracking-[-0.01em] outline-none">Operating income bridge</h2>
                <p className="mt-0.5 text-[13px] text-ink-3">Budget to actual, {v.month_label}. Each step is a line's impact on operating income. <span className="hidden md:inline">Select a step for details.</span></p>
              </div>
              <p className="flex items-center gap-4 text-[12.5px] text-ink-2" aria-hidden="true">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-brand" />Total</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-pos" />Raised profit</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-neg" />Lowered profit</span>
              </p>
            </div>
            <div className="mt-5 hidden md:block">
              <WaterfallChart data={v.waterfall} selected={line} onSelect={setLine} />
              <details className="mt-2">
                <summary className="inline-flex min-h-9 items-center gap-1 text-[13.5px] font-medium text-ink-2 hover:text-ink">
                  <span className="disclosure-marker" aria-hidden="true">›</span>Exact amounts for every step
                </summary>
                <WaterfallList data={v.waterfall} onSelect={setLine} className="mt-2 max-w-xl" />
              </details>
            </div>
            <WaterfallList data={v.waterfall} onSelect={setLine} className="mt-4 md:hidden" />
            <p className={`mt-4 flex items-center gap-2 border-t border-line-2 pt-4 text-[14px] ${reconciles ? "text-ink-2" : "font-semibold text-neg"}`} role={reconciles ? undefined : "alert"}>
              <Icon name={reconciles ? "check" : "alert"} size={17} className={reconciles ? "text-pos" : ""} />
              {reconciles
                ? <>Budget variance reconciled · Difference <span className="tabular-nums">{residual}</span></>
                : <>The bridge does not reconcile: difference <span className="tabular-nums">{residual}</span>. Do not rely on it until explained.</>}
            </p>
          </section>
        ) : (
          <ForecastEffects onOpen={setLine} onBridge={() => { jumpPending.current = true; setBasis("budget"); setJump((j) => j + 1); }} />
        )}

        <section aria-labelledby="pnl-heading" className="card mt-6 p-5 sm:p-6">
          <h2 id="pnl-heading" className="text-[17px] font-semibold tracking-[-0.01em]">P&amp;L variance</h2>
          <p className="mt-0.5 mb-4 text-[13px] text-ink-3">{v.month_label}. Variance is actual minus {active.label.toLowerCase()}; for cost lines, a positive variance is an overspend. Select a line for details.</p>
          <PnlTable key={basis} comparison={active} onOpen={setLine} />
          <p className="mt-4 text-[13px] leading-relaxed text-ink-3">
            Material: more than {(v.threshold_pct * 100).toFixed(0)}% or more than {formatCurrency(v.threshold_abs)} (model assumptions). N/M replaces a percent
            that would mislead, for example when profit changes sign. Filters never change totals or the reconciliation.
          </p>
        </section>
      </div>

      <LineDrawer report={report} line={line} basis={basis} onClose={() => setLine(null)} />
    </>
  );
}

/** Against forecast there is no bridge: the engine's largest material effects
 * on operating income are shown instead, labelled as such. */
function ForecastEffects({ onOpen, onBridge }: { onOpen: (line: string) => void; onBridge: () => void }) {
  const { report } = useReport();
  const f = report.variance.comparisons.forecast;
  const items = [...f.top_unfavorable, ...f.top_favorable]
    .filter((d): d is typeof d & { contribution: number } => d.contribution !== null)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const max = Math.max(...items.map((d) => Math.abs(d.contribution)), 0);
  return (
    <section aria-labelledby="forecast-effects-heading" className="card relative z-10 -mt-12 p-5 sm:-mt-14 sm:p-6">
      <h2 id="forecast-effects-heading" className="text-[17px] font-semibold tracking-[-0.01em]">Largest effects vs. forecast</h2>
      <p className="mt-0.5 text-[13px] text-ink-3">Material effects on operating income against the latest forecast. This is a ranked list, not a bridge.</p>
      {items.length > 0 ? (
        <ul className="mt-5 space-y-1">
          {items.map((d) => {
            const neg = d.contribution < 0;
            return (
              <li key={d.line_item}>
                <button type="button" onClick={() => onOpen(d.line_item)}
                  className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-lg px-3 py-2 text-left transition-colors duration-150 hover:bg-canvas sm:grid-cols-[180px_minmax(0,1fr)_100px]">
                  <span className="text-[14.5px] text-ink">{displayLine(d.line_item)}</span>
                  <span className="relative col-span-2 row-start-2 flex h-2.5 sm:col-span-1 sm:row-start-auto" aria-hidden="true">
                    <span className="absolute -inset-y-1 left-1/2 w-px bg-ink/20" />
                    <span className="flex w-1/2 justify-end">{neg ? <span className="h-full rounded-l-[3px] bg-neg" style={{ width: `${barShare(d.contribution, max) * 100}%` }} /> : null}</span>
                    <span className="flex w-1/2">{!neg ? <span className="h-full rounded-r-[3px] bg-pos" style={{ width: `${barShare(d.contribution, max) * 100}%` }} /> : null}</span>
                  </span>
                  <span className={`text-right text-[14.5px] font-semibold tabular-nums sm:col-start-3 sm:row-start-1 ${neg ? "text-neg" : "text-pos"}`}>
                    {neg ? "−" : "+"}{formatCurrency(Math.abs(d.contribution))}
                    <span className="sr-only">{neg ? " lowered" : " raised"} operating income vs. forecast</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-[14px] text-ink-2">No line moved operating income materially against the forecast.</p>
      )}
      <p className="mt-4 flex flex-wrap items-center gap-x-2 border-t border-line-2 pt-4 text-[14px] text-ink-2">
        The operating income bridge explains the gap to budget only.
        <button type="button" onClick={onBridge} className="inline-flex min-h-11 items-center gap-1 font-medium text-brand underline-offset-4 hover:underline sm:min-h-0">
          View budget bridge<Icon name="arrow" size={15} />
        </button>
      </p>
    </section>
  );
}
