import { useEffect, useRef, useState } from "react";
import { Planning } from "./Planning";
import { Link, useSearchParams } from "react-router-dom";
import { RunStatus } from "../components/run/RunStatus";
import { Icon } from "../design/icons";
import { PageBand, Pill } from "../design/ui";
import { btn } from "../design/styles";
import { useChanged } from "../design/hooks";
import { diffExact, formatCurrency, formatDifference, formatExactDollars, formatExactWholeDollars, formatPercent } from "../lib/format";
import { operatingMargin, reportList, rowOf } from "../lib/insights";
import type { Report } from "../lib/report";
import { useReport } from "../lib/useReport";

let lastFocusedPair: string | null = null;
/** Engine ratios shown to two decimals; the change is their difference in points. */
const pct2 = (v: number) => `${(v * 100).toFixed(2)}%`;
const pts2 = (d: number) => `${d < 0 ? "-" : "+"}${Math.abs(d * 100).toFixed(2)} pts`;
const marketing = (r: Report) => rowOf(r, "budget", "Marketing")?.actual ?? null;

export function Scenarios() {
  const [query] = useSearchParams();
  return query.get("example") === "invoice" ? <Invoice /> : <Planning />;
}

function Invoice() {
  const { report, state, actions, busy, liveEnabled } = useReport();
  const [confirm, setConfirm] = useState(false);
  const cmp = state.comparison && report.kind === "revised" ? state.comparison : null;
  const run = () => { setConfirm(false); actions.runExample("marketing"); };
  const start = () => (report.kind === "upload" ? setConfirm(true) : run());

  const a = cmp?.original.exact, b = cmp?.revised.exact;
  const mA = cmp ? marketing(cmp.original) : null, mB = cmp ? marketing(cmp.revised) : null;
  const mChange = mA !== null && mB !== null ? mB - mA : null;
  const oiChange = a && b ? diffExact(b.actual_oi, a.actual_oi) : null;
  const title = cmp && oiChange && mChange !== null
    ? "One adjustment. Three financial reports automatically updated."
    : "What does one more marketing invoice do to the month?";
  const omA = cmp ? operatingMargin(cmp.original) : null, omB = cmp ? operatingMargin(cmp.revised) : null;
  const lede = cmp && a && b && oiChange && mChange !== null
    ? `A simulated ${formatCurrency(mChange)} marketing invoice ${oiChange.startsWith("-") ? "lowered" : "raised"} operating income from ${formatExactWholeDollars(a.actual_oi)} to ${formatExactWholeDollars(b.actual_oi)}` +
      (omA !== null && omB !== null ? ` and operating margin from ${formatPercent(omA)} to ${formatPercent(omB)}` : "") +
      ". The KPI dashboard, variance analysis and close checklist were regenerated automatically from the revised run."
    : "Both versions are calculated fresh by the same engine, then compared line by line. All three reports are regenerated automatically from the revised run.";

  return (
    <>
      <PageBand
        titleId="scenario-heading"
        eyebrow={`${report.meta.current_period_label} · Scenario analysis`}
        title={title}
        aside={
          <div className={`rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 lg:mt-7 ${cmp ? "hidden lg:block" : ""}`}>
            <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-gold"><Icon name="scenarios" size={16} />Preset scenario</p>
            <p className="mt-2 text-[17px] font-semibold">December marketing +$1,000</p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-on-dark-2">
              One cell changes in the built-in Beacon file: December actual marketing rises by $1,000, as if one more invoice were booked. Everything else is identical.
            </p>
          </div>
        }
      >
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-on-dark-2">
          {lede}
        </p>
        <Link to="/scenarios" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-gold underline">Open scenario model</Link>
        {liveEnabled ? (
          <div className="mt-6 space-y-3">
            {!busy ? (
              <div className="flex flex-wrap gap-3">
                <button type="button" className={cmp ? btn.ghostDark : btn.gold} data-run-trigger onClick={start} aria-expanded={report.kind === "upload" ? confirm : undefined}>
                  <Icon name={cmp ? "reset" : "play"} size={16} strokeWidth={2} />{cmp ? "Run the scenario again" : "Simulate a $1,000 marketing invoice"}
                </button>
                {cmp ? <Link to="/outputs" className={btn.gold}>View revised reports<Icon name="arrow" size={16} /></Link> : null}
              </div>
            ) : null}
            {confirm && !busy ? (
              <div className="fade max-w-xl rounded-xl border border-white/15 bg-white/[0.05] p-4 text-[14.5px] text-on-dark-2">
                <p>The simulation uses the built-in Beacon example, not your uploaded file. Your report will be replaced on every page; your file is not changed.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btn.gold} onClick={run}>Switch to the Beacon example</button>
                  <button type="button" className={btn.ghostDark} onClick={() => setConfirm(false)}>Keep my report</button>
                </div>
              </div>
            ) : null}
            <RunStatus origin="example" dark />
          </div>
        ) : (
          <p className="mt-6 max-w-xl rounded-xl border border-white/10 bg-white/[0.04] p-4 text-[14px] text-on-dark-2">
            Running the scenario needs the report service, which isn't connected in this sample-only deployment.
          </p>
        )}
      </PageBand>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        {cmp && a && b ? <Comparison /> : <HowItWorks />}
      </div>
    </>
  );
}

function HowItWorks() {
  const points = [
    ["Why gross profit stays put", "Marketing is an operating expense. It sits below gross profit, so revenue, cost of goods sold and gross profit are unchanged."],
    ["What moves", "Marketing and total operating expenses rise by the invoice. Operating income falls by the same amount, and operating margin dips with it."],
    ["What you get", "The comparison below, plus a fresh KPI dashboard, variance analysis and close checklist from the revised run. The checklist is regenerated as a new plan, not marked complete."],
  ];
  return (
    <section aria-labelledby="scenario-explain" className="card relative z-10 -mt-12 p-5 sm:-mt-14 sm:p-6">
      <h2 id="scenario-explain" className="text-[17px] font-semibold tracking-[-0.01em]">What the simulation will show</h2>
      <ol className="mt-4 grid gap-5 md:grid-cols-3">
        {points.map(([h, t], i) => (
          <li key={h} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F0F2F6] text-[13px] font-semibold text-brand" aria-hidden="true">{i + 1}</span>
            <span><span className="block text-[14.5px] font-semibold">{h}</span><span className="mt-1 block text-[14px] leading-relaxed text-ink-2">{t}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Original vs. revised from the two runs of this pair, in exact dollars. */
function Comparison() {
  const { state, report } = useReport();
  const cmp = state.comparison!;
  const a = cmp.original.exact!, b = cmp.revised.exact!;
  const heading = useRef<HTMLHeadingElement>(null);
  const pair = `${cmp.original.runId}/${cmp.revised.runId}`;
  const changed = useChanged(pair);
  useEffect(() => {
    if (pair === lastFocusedPair) return;
    lastFocusedPair = pair;
    heading.current?.focus();
  }, [pair]);

  const mA = marketing(cmp.original), mB = marketing(cmp.revised);
  const mChange = mA !== null && mB !== null ? mB - mA : null;
  const oiChange = diffExact(b.actual_oi, a.actual_oi);
  const gpUnchanged = a.gross_profit === b.gross_profit;
  const omA = operatingMargin(cmp.original), omB = operatingMargin(cmp.revised);
  const rows = [
    { label: "December marketing", o: formatDifference(mA), r: formatDifference(mB), c: mChange === null ? "N/M" : `${mChange > 0 ? "+" : ""}${formatDifference(mChange)}`, moved: mChange !== null && Math.abs(mChange) >= 0.005, strong: false },
    { label: "Gross profit", o: formatExactDollars(a.gross_profit), r: formatExactDollars(b.gross_profit), c: gpUnchanged ? "Unchanged" : formatExactDollars(diffExact(b.gross_profit, a.gross_profit)), moved: !gpUnchanged, strong: false },
    { label: "Operating income", o: formatExactDollars(a.actual_oi), r: formatExactDollars(b.actual_oi), c: formatExactDollars(oiChange), moved: oiChange !== "0.00", strong: true },
    ...(omA !== null && omB !== null ? [{ label: "Operating margin", o: pct2(omA), r: pct2(omB), c: pts2(omB - omA), moved: Math.abs(omB - omA) >= 0.00005, strong: false }] : []),
    { label: "Operating income vs. budget", o: formatExactDollars(a.oi_variance), r: formatExactDollars(b.oi_variance), c: formatExactDollars(diffExact(b.oi_variance, a.oi_variance)), moved: true, strong: false },
  ];
  const files = reportList(report);

  return (
    <>
      <section aria-labelledby="compare-heading" className="card relative z-10 -mt-12 p-5 sm:-mt-14 sm:p-6">
        <p className="text-[13px] text-ink-3">{cmp.revised.meta.current_period_label} · Simulated $1,000 marketing invoice · Beacon example</p>
        <h2 id="compare-heading" ref={heading} tabIndex={-1} className="mt-1 text-[20px] font-semibold tracking-[-0.01em] outline-none">Original vs. revised</h2>

        <table className="mt-4 hidden w-full text-[15px] sm:table">
          <caption className="sr-only">Original and revised run, exact dollars, with the change</caption>
          <thead>
            <tr className="border-b border-line text-right text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-3">
              <th scope="col" className="py-2.5 pr-4 text-left font-medium">Measure</th>
              <th scope="col" className="py-2.5 pr-4 font-medium">Original</th>
              <th scope="col" className="py-2.5 pr-4 font-medium">Revised</th>
              <th scope="col" className="py-2.5 font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className={`border-b border-line-2 last:border-0 ${r.strong ? "bg-surface-sel font-semibold" : ""}`}>
                <th scope="row" className="py-3 pl-2 pr-4 text-left font-medium">{r.label}</th>
                <td className="py-3 pr-4 text-right tabular-nums text-ink-2">{r.o}</td>
                <td className={`py-3 pr-4 text-right tabular-nums ${r.moved && changed ? "changed" : ""}`}>{r.r}</td>
                <td className="py-3 pr-2 text-right tabular-nums">{r.moved ? r.c : <Pill tone="neutral">Unchanged</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-4 space-y-3 sm:hidden">
          {rows.map((r) => (
            <div key={r.label} className={`rounded-xl border border-line p-3.5 ${r.strong ? "bg-surface-sel" : ""}`}>
              <dt className="flex items-center justify-between gap-2 font-semibold">{r.label}{r.moved ? null : <Pill tone="neutral">Unchanged</Pill>}</dt>
              <dd className="mt-1.5 grid grid-cols-3 gap-2 text-[13.5px]">
                <span><span className="block text-ink-3">Original</span><span className="tabular-nums">{r.o}</span></span>
                <span><span className="block text-ink-3">Revised</span><span className="tabular-nums">{r.r}</span></span>
                <span><span className="block text-ink-3">Change</span><span className="font-semibold tabular-nums">{r.moved ? r.c : "$0.00"}</span></span>
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-4 flex items-start gap-2 rounded-lg bg-canvas px-3.5 py-3 text-[14px] leading-relaxed text-ink-2">
          <Icon name="info" size={17} className="mt-0.5 shrink-0 text-ink-3" />
          {gpUnchanged
            ? `Gross profit is unchanged at ${formatExactDollars(b.gross_profit)} because marketing is an operating expense, recorded below gross profit. Operating expenses, operating income and operating margin all move.`
            : `Gross profit moved from ${formatExactDollars(a.gross_profit)} to ${formatExactDollars(b.gross_profit)}.`}
        </p>

        <details className="mt-4 border-t border-line-2 pt-3 text-[13.5px] text-ink-2">
          <summary className="inline-flex min-h-11 items-center gap-1 font-medium text-ink sm:min-h-8">
            <span className="disclosure-marker" aria-hidden="true">›</span>Run references and reconciliation
          </summary>
          <p className="mt-2 leading-relaxed">
            Both runs were calculated just now from the same built-in file, differing only by the $1,000 invoice: original{" "}
            <span className="font-mono">{cmp.original.runId}</span>, revised <span className="font-mono">{cmp.revised.runId}</span>. Bridge difference:{" "}
            {formatExactDollars(a.bridge_residual)} (original), {formatExactDollars(b.bridge_residual)} (revised). Every page and download now shows the revised run.
          </p>
        </details>
      </section>

      <section aria-labelledby="regenerated-heading" className="card mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="regenerated-heading" className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em]">
            <Icon name="check" size={18} className="text-pos" />Reports regenerated
          </h2>
        </div>
        <p className="mt-1 text-[14px] text-ink-2">All three workbooks were rebuilt from the revised run. The close checklist is regenerated as a fresh plan, not completed.</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {files.map((f) => (
            <li key={f.name}>
              <a href={f.href} download={f.name} className="group flex min-h-14 items-center gap-3 rounded-[12px] border border-line px-3.5 py-3 transition-colors duration-150 hover:bg-canvas">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#F0F2F6] text-brand transition-colors duration-150 group-hover:bg-brand group-hover:text-gold"><Icon name="reports" size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold">{f.title}</span>
                  <span className="block font-mono text-[12px] text-ink-3">{f.name}</span>
                </span>
                <Icon name="download" size={18} className="text-ink-3 group-hover:text-brand" />
                <span className="sr-only">Download revised {f.title} (.xlsx)</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
