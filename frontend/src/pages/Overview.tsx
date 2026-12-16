import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Drivers } from "../components/overview/Drivers";
import { PerformanceChart } from "../components/overview/PerformanceChart";
import { RunStatus } from "../components/run/RunStatus";
import { Icon } from "../design/icons";
import { T } from "../design/tokens";
import { Arrow, Expand, Segmented } from "../design/ui";
import { btn } from "../design/styles";
import { useChanged } from "../design/hooks";
import { formatCurrency } from "../lib/format";
import { chartTitle, closeState, exceptionSummary, headline, insights, metrics, reportList, secondaryKpis, type Metric, type MetricKey } from "../lib/insights";
import type { Report } from "../lib/report";
import { useReport } from "../lib/useReport";

// The last generated run whose heading received focus, so revisiting the
// Overview later does not move focus again.
let lastFocusedRun: string | null = null;

export function Overview() {
  const { report } = useReport();
  // Highlight figures a new run changed; the page below remounts per run so
  // selections never carry over from a different report.
  const changed = useChanged(report.runId);
  return <OverviewPage key={report.runId ?? "sample"} report={report} changed={changed} />;
}

function OverviewPage({ report, changed }: { report: Report; changed: boolean }) {
  const [metric, setMetric] = useState<MetricKey>("revenue");
  const [selected, setSelected] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // A newly generated report: focus its figure (once per run).
  useEffect(() => {
    if (report.mode !== "generated" || report.runId === lastFocusedRun) return;
    lastFocusedRun = report.runId;
    heading.current?.focus();
  }, [report]);

  return (
    <>
      <ExecutiveSummary report={report} selected={selected} onSelect={setSelected} changed={changed} headingRef={heading} />
      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        <MetricBand report={report} metric={metric} onSelect={setMetric} changed={changed} />
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <section aria-labelledby="chart-heading" className="card min-w-0 p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 id="chart-heading" className="text-[17px] font-semibold tracking-[-0.01em]">{chartTitle(report, metric).title}</h2>
                <p className="mt-0.5 text-[13px] text-ink-3">{chartTitle(report, metric).sub}</p>
              </div>
              <div className="hidden sm:block">
                <Segmented label="Chart metric" value={metric} onChange={setMetric}
                  options={metrics(report).map((m) => ({ key: m.key, label: m.label }))} />
              </div>
            </div>
            <PerformanceChart report={report} metric={metric} />
            <PlanAccuracy report={report} />
          </section>
          <Insights report={report} />
        </div>
        <Lower report={report} />
      </div>
    </>
  );
}

// ── Executive summary (dark band) ────────────────────────────────────────
function ExecutiveSummary({ report, selected, onSelect, changed, headingRef }: {
  report: Report; selected: string | null; onSelect: (k: string | null) => void; changed: boolean; headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const H = headline(report);
  return (
    <section aria-labelledby="finding-heading" className="on-dark bg-exec text-white">
      <div className="mx-auto grid max-w-[1240px] gap-8 px-5 pb-[72px] pt-6 sm:gap-10 sm:px-8 sm:pb-24 sm:pt-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-12">
        <div className="flex min-w-0 flex-col">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-gold">{H.month}</p>
          <h1 id="finding-heading" ref={headingRef} tabIndex={-1} className="mt-2 text-[17px] font-medium text-on-dark-2 outline-none">Operating income</h1>
          <p className={`mt-2 -mx-2 rounded-lg px-2 text-[52px] font-semibold leading-[0.95] tracking-[-0.035em] tabular-nums sm:text-[64px] xl:text-[76px] ${changed ? "changed" : ""}`}>
            {formatCurrency(H.actual)}
          </p>
          <p className={`mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] font-medium tabular-nums ${H.favorable ? "text-pos-dark" : "text-neg-dark"}`}>
            <Arrow dir={H.dir} />
            <span>{H.dir === "flat" ? "In line with budget" : `${formatCurrency(Math.abs(H.gap))} ${H.gap < 0 ? "below" : "above"} budget`}</span>
            {H.gapPct !== null && H.dir !== "flat" ? (
              <><span className="text-on-dark-4" aria-hidden="true">·</span><span>{(Math.abs(H.gapPct) * 100).toFixed(1)}% {H.favorable ? "favorable" : "unfavorable"}</span></>
            ) : null}
          </p>
          <p className="mt-1.5 text-[14px] tabular-nums text-on-dark-3">Budget {formatCurrency(H.budget)}</p>
          {report.kind === "revised" ? (
            <p className="mt-4 inline-flex w-fit items-center gap-2 rounded-full border border-gold/40 px-3 py-1 text-[13px] text-[#E6CF9F]">
              <Icon name="scenarios" size={15} />Includes the simulated $1,000 marketing invoice
            </p>
          ) : null}
          <PrimaryActions report={report} />
        </div>
        <div className="min-w-0">
          <Drivers report={report} selected={selected} onSelect={onSelect} />
        </div>
      </div>
    </section>
  );
}

/** One primary action per report state; live actions only when the report
 * service is configured. */
function PrimaryActions({ report }: { report: Report }) {
  const { actions, busy, liveEnabled } = useReport();
  const navigate = useNavigate();
  const explain = (
    <Link to="/variance" state={{ focus: "bridge" }} className={btn.ghostDark}>Explain variance</Link>
  );
  const quiet = "inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-on-dark-2 hover:text-white sm:min-h-10";

  let primary: React.ReactNode;
  let support: string | null = null;
  let extra: React.ReactNode = null;
  if (!liveEnabled) {
    primary = <Link to="/variance" state={{ focus: "bridge" }} className={btn.gold}>Explain variance<Icon name="arrow" size={16} /></Link>;
    extra = <Link to="/outputs" className={btn.ghostDark}>View reports</Link>;
    support = "Prebuilt from the synthetic Beacon sample. Report generation runs where the report service is available.";
  } else if (report.kind === "sample") {
    primary = (
      <button type="button" className={btn.gold} data-run-trigger onClick={() => actions.runExample("baseline")} disabled={busy} aria-describedby="primary-support">
        <Icon name="play" size={16} strokeWidth={2} />Generate example reports
      </button>
    );
    support = "Automatically generate a KPI dashboard, variance analysis and close checklist.";
    extra = explain;
  } else if (report.kind === "example") {
    primary = (
      <button type="button" className={btn.gold} data-run-trigger disabled={busy} onClick={() => { actions.runExample("marketing"); navigate("/scenarios"); }}>
        <Icon name="scenarios" size={16} />Simulate a $1,000 marketing invoice
      </button>
    );
    support = "Re-runs the Beacon example with one extra December invoice and compares the results.";
    extra = explain;
  } else if (report.kind === "revised") {
    primary = <Link to="/outputs" className={btn.gold}>View revised reports<Icon name="arrow" size={16} /></Link>;
    extra = <Link to="/scenarios" className={btn.ghostDark}>Compare original and revised</Link>;
  } else {
    primary = <Link to="/outputs" className={btn.gold}>View reports<Icon name="arrow" size={16} /></Link>;
    extra = explain;
  }

  return (
    <div className="mt-6 sm:mt-8 lg:mt-10">
      <div className="grid grid-cols-1 gap-3 min-[420px]:flex min-[420px]:flex-wrap">
        {primary}
        {extra}
      </div>
      {support ? <p id="primary-support" className="mt-3 max-w-md text-[13.5px] leading-snug text-on-dark-3">{support}</p> : null}
      {liveEnabled ? (
        <p className="mt-2 flex flex-wrap gap-x-5">
          <Link to="/import" className={quiet}><Icon name="import" size={16} />Import data</Link>
          {report.kind === "upload" ? <Link to="/variance" className={quiet}>Variance analysis</Link> : null}
        </p>
      ) : null}
      <div className="mt-3"><RunStatus origin="example" dark /></div>
    </div>
  );
}

// ── Metric band (overlaps the dark band) ─────────────────────────────────
function MetricBand({ report, metric, onSelect, changed }: { report: Report; metric: MetricKey; onSelect: (m: MetricKey) => void; changed: boolean }) {
  const M = metrics(report);
  return (
    <section aria-label="Key figures" className={`card relative z-10 -mt-12 grid grid-cols-2 overflow-hidden sm:-mt-14 lg:grid-cols-4 ${changed ? "changed" : ""}`}>
      {M.map((m, i) => (
        <MetricTile key={m.key} m={m} on={m.key === metric} onClick={() => onSelect(m.key)}
          className={`${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`} />
      ))}
      <p className="col-span-2 border-t border-line-2 py-2 text-center text-[12.5px] text-ink-3 sm:hidden">Tap a figure to chart it</p>
    </section>
  );
}

function MetricTile({ m, on, onClick, className }: { m: Metric; on: boolean; onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={`${m.label} ${m.value}, ${m.delta.text}. ${m.comparison}. Show in chart`}
      className={`group relative flex flex-col justify-start border-line-2 px-4 pb-4 pt-5 text-left transition-colors duration-150 sm:px-6 ${on ? "bg-surface-sel" : "hover:bg-surface-2"} ${className}`}>
      <span className={`absolute inset-x-0 top-0 h-[3px] bg-gold transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`} aria-hidden="true" />
      <span className="flex items-center justify-between text-[13px] font-medium text-ink-2">
        {m.label}
        <span className={`text-[11.5px] transition-opacity duration-150 ${on ? "text-gold-ink opacity-100" : "text-ink-3 opacity-0 group-hover:opacity-100"}`} aria-hidden="true">{on ? "In chart" : "Chart"}</span>
      </span>
      <span className="mt-1.5 block text-[24px] font-semibold leading-tight tracking-[-0.025em] tabular-nums sm:text-[30px]">{m.value}</span>
      <span className={`mt-1.5 flex items-start gap-1.5 text-[12.5px] font-medium leading-snug tabular-nums sm:text-[13px] ${m.delta.favorable ? "text-pos" : "text-neg"}`}>
        <Arrow dir={m.delta.dir} className="mt-[3px]" />
        <span className="sm:hidden">{m.delta.short}</span>
        <span className="hidden sm:max-[1359px]:inline">{m.delta.medium}</span>
        <span className="hidden min-[1360px]:inline">{m.delta.text}</span>
      </span>
      <span className="mt-0.5 block text-[12.5px] tabular-nums text-ink-3">{m.comparison}</span>
      <span className="mt-auto box-content block h-8 pt-3" aria-hidden="true">
        {m.spark ? <Spark values={m.spark} on={on} /> : m.meter ? <Meter ratio={m.meter.ratio} label={m.meter.label} /> : null}
      </span>
    </button>
  );
}

function Spark({ values, on }: { values: number[]; on: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), w = 120, h = 26;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / (max - min || 1)) * (h - 4)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`-2 0 ${w + 4} ${h}`} preserveAspectRatio="none" className="h-[26px] w-full overflow-visible">
      <path d={d} fill="none" stroke={on ? T.brand : "#A3ADBD"} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" className="transition-[stroke] duration-200" />
      <circle cx={lx} cy={ly} r="2.2" fill={on ? T.gold : "#8A94A6"} />
    </svg>
  );
}

/** Budget attainment; a value over 100% extends the scale and marks budget. */
function Meter({ ratio, label }: { ratio: number; label: string }) {
  const scale = Math.max(1, ratio);
  return (
    <span className="block pt-1">
      <span className="relative block h-1.5 rounded-full bg-line-2">
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${(Math.max(0, ratio) / scale) * 100}%` }} />
        <span className="absolute -top-1 -bottom-1 w-px bg-[#9A7A3E]" style={{ left: `${(1 / scale) * 100}%` }} />
      </span>
      <span className="mt-1.5 block text-[12px] tabular-nums text-ink-3">{label}</span>
    </span>
  );
}

function PlanAccuracy({ report }: { report: Report }) {
  return (
    <div className="mt-6 grid gap-x-8 gap-y-4 border-t border-line-2 pt-5 sm:grid-cols-2">
      {secondaryKpis(report).map((k) => {
        const scale = Math.max(1, k.value, k.target);
        return (
          <div key={k.key}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="text-ink-2">{k.label}</span>
              <span className="text-[15px] font-semibold tabular-nums text-ink">{k.valueText}</span>
            </div>
            <span className="relative mt-2 block h-1.5 rounded-full bg-line-2" aria-hidden="true">
              <span className={`absolute inset-y-0 left-0 rounded-full ${k.met ? "bg-brand" : "bg-neg"}`} style={{ width: `${(Math.max(0, k.value) / scale) * 100}%` }} />
              <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-[#9A7A3E]" style={{ left: `calc(${(k.target / scale) * 100}% - 1px)` }} />
            </span>
            <span className="mt-1.5 flex justify-between text-[12.5px]">
              <span className={`font-medium ${k.met ? "text-pos" : "text-neg"}`}>{k.met ? "Meets KPI target" : "Below KPI target"}</span>
              <span className="tabular-nums text-ink-3">KPI target {k.targetText}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Management insights ──────────────────────────────────────────────────
function Insights({ report }: { report: Report }) {
  const dot = { bad: "bg-neg", good: "bg-pos", neutral: "bg-[#9A7A3E]" } as const;
  return (
    <section aria-labelledby="insights-heading" className="card flex flex-col p-5 sm:p-6">
      <div className="flex items-baseline justify-between">
        <h2 id="insights-heading" className="text-[17px] font-semibold tracking-[-0.01em]">Management insights</h2>
        <span className="text-[12.5px] text-ink-3">{report.meta.current_period_label}</span>
      </div>
      <ol className="mt-4 flex-1 divide-y divide-line-2">
        {insights(report).map((ins) => (
          <li key={ins.key} className="py-4 first:pt-1">
            <p className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-ink-3">
              <span className={`h-1.5 w-1.5 rounded-full ${dot[ins.tone]}`} aria-hidden="true" />{ins.label}
            </p>
            <p className="mt-1.5 text-[15.5px] font-medium leading-snug text-ink">{ins.text}</p>
            {ins.detail ? <p className="mt-1 text-[13.5px] leading-snug text-ink-2">{ins.detail}</p> : null}
          </li>
        ))}
      </ol>
      <Link to="/variance" className="group mt-2 inline-flex min-h-11 items-center gap-1.5 self-start text-[14px] font-medium text-brand sm:min-h-0">
        Open variance analysis<Icon name="arrow" size={16} className="transition-transform duration-150 group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}

// ── Lower dashboard: close, controls, reports ────────────────────────────
const PIP: Record<string, string> = { Complete: T.brand, "In Progress": T.budget, Exception: T.neg, Blocked: "#E08A93", "Not Started": T.pending };
const STATUS_TEXT: Record<string, string> = { Complete: "text-pos", Exception: "text-neg", Blocked: "text-neg", "In Progress": "text-brand", "Not Started": "text-ink-3" };

function Lower({ report }: { report: Report }) {
  const CLOSE = closeState(report);
  const [day, setDay] = useState(CLOSE.current || CLOSE.days[0]?.day || 1);
  const [openExc, setOpenExc] = useState(false);
  const tasks = CLOSE.days.find((d) => d.day === day)?.tasks ?? [];
  const exc = CLOSE.exceptions[0];
  const c = CLOSE.controls;
  const files = reportList(report);
  const started = CLOSE.current > 0;

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
      <section aria-labelledby="close-snapshot" className="card grid min-w-0 grid-cols-1 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:divide-x md:divide-line-2">
        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="close-snapshot" className="text-[15px] font-semibold">Close progress</h2>
            <span className="text-[12px] text-ink-3">{CLOSE.simulated ? "Simulated close story" : "Recommended plan"}</span>
          </div>
          <p className="mt-2 text-[26px] font-semibold tracking-[-0.02em] tabular-nums">
            {started ? <>Day {CLOSE.current}<span className="text-[15px] font-medium text-ink-3"> of {CLOSE.days.length}</span></> : <>Not started</>}
          </p>
          <p className="text-[13px] tabular-nums text-ink-2">
            {CLOSE.summary.tasks_complete} of {CLOSE.summary.tasks_total} tasks complete
            {CLOSE.statusCounts.blocked ? ` · ${CLOSE.statusCounts.blocked} blocked` : ""}
            {CLOSE.statusCounts.exception ? ` · ${CLOSE.statusCounts.exception} exception` : ""}
          </p>
          <ol className="mt-4 grid grid-cols-5 gap-1.5" aria-label="Close days">
            {CLOSE.days.map((d) => {
              const on = day === d.day;
              const now = started && d.day === CLOSE.current;
              return (
                <li key={d.day}>
                  <button type="button" onClick={() => setDay(d.day)} aria-pressed={on}
                    aria-label={`Day ${d.day}${now ? ", current day" : ""}: ${d.tasks.map((t) => `${t.task}, ${t.status}`).join("; ")}`}
                    className={`press relative flex h-12 w-full flex-col items-center justify-center gap-1.5 rounded-[9px] border text-[12px] font-semibold transition-[border-color,background-color,box-shadow,transform] duration-150 ${on ? "border-gold bg-surface-sel shadow-[0_0_0_1px_#D4AF6A]" : "border-line bg-white hover:border-[#C9D0DA]"} ${now ? "text-ink" : "text-ink-2"}`}>
                    <span>Day {d.day}</span>
                    <span className="flex gap-1" aria-hidden="true">
                      {d.tasks.map((t) => <span key={t.task_id} className="h-1.5 w-3 rounded-full" style={{ background: PIP[t.status] ?? T.pending }} />)}
                    </span>
                    {now ? <span className="absolute -top-1.5 right-1.5 rounded bg-brand px-1 text-[9px] font-semibold uppercase leading-[14px] tracking-wide text-white" aria-hidden="true">Now</span> : null}
                  </button>
                </li>
              );
            })}
          </ol>
          <ul key={day} className="fade mt-4 space-y-2.5" aria-label={`Day ${day} tasks`}>
            {tasks.map((t) => (
              <li key={t.task_id} className="flex items-start gap-2.5 text-[13.5px]">
                <span className="mt-[6px] h-2 w-2 shrink-0 rounded-full" style={{ background: PIP[t.status] ?? T.pending }} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-ink">{t.task}<span className="block text-[12.5px] text-ink-3">{t.owner}</span></span>
                <span className={`shrink-0 font-medium ${STATUS_TEXT[t.status] ?? ""}`}>{t.status}</span>
              </li>
            ))}
          </ul>
          <Link to="/close" className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-brand hover:underline sm:min-h-0">
            Open close management<Icon name="arrow" size={15} />
          </Link>
        </div>

        <div className="min-w-0 border-t border-line-2 p-5 sm:p-6 md:border-t-0">
          <h3 className="text-[15px] font-semibold">Controls</h3>
          <p className="mt-2 text-[26px] font-semibold tracking-[-0.02em] tabular-nums">{c.controls_effective}<span className="text-[15px] font-medium text-ink-3"> of {c.controls_total} effective</span></p>
          <div className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
            <span className="bg-brand" style={{ flex: c.controls_effective }} />
            <span className="bg-neg" style={{ flex: c.controls_exception }} />
            <span className="bg-[#D5DAE2]" style={{ flex: c.controls_not_assessed }} />
          </div>
          <p className="mt-2 text-[13px] tabular-nums text-ink-2">
            {c.controls_exception} exception{c.controls_exception === 1 ? "" : "s"} · {c.controls_not_assessed} not assessed
          </p>
          {c.controls_not_assessed > 0 ? <p className="mt-1 text-[12.5px] text-ink-3">Not assessed means no evidence in the file; it is not a failure.</p> : null}
          {exc ? (
            <div className="mt-5 rounded-[10px] border border-neg-line bg-neg-bg">
              <button type="button" onClick={() => setOpenExc((o) => !o)} aria-expanded={openExc} className="flex min-h-11 w-full items-start gap-2.5 px-3.5 py-3 text-left">
                <Icon name="alert" size={18} className="mt-px text-neg" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold text-ink">{exc.control_id} · {exc.process_area}</span>
                  <span className="block text-[12.5px] text-[#8A3A44]">Exception · action required</span>
                </span>
                <Icon name="chevron" size={16} className={`mt-0.5 text-ink-3 transition-transform duration-200 ${openExc ? "rotate-90" : ""}`} />
              </button>
              <Expand open={openExc}>
                <div className="space-y-2 px-3.5 pb-3.5 text-[13px] leading-relaxed text-ink-2">
                  <p>{exceptionSummary(report, exc)}</p>
                  {exc.exception_remediation ? <p><span className="font-semibold text-ink">Next step · </span>{exc.exception_remediation}</p> : null}
                  <Link to="/close" state={{ control: exc.control_id }} className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline sm:min-h-0">
                    View {exc.control_id} in the controls log<Icon name="arrow" size={14} />
                  </Link>
                </div>
              </Expand>
            </div>
          ) : (
            <p className="mt-5 flex items-center gap-2 text-[13.5px] font-medium text-pos"><Icon name="check" size={16} />No control exceptions.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="reports-snapshot" className="card min-w-0 p-5 sm:p-6">
        <div className="flex items-baseline justify-between">
          <h2 id="reports-snapshot" className="text-[15px] font-semibold">Reports</h2>
          <span className="text-[12px] text-ink-3">Excel · {report.meta.current_period_label}</span>
        </div>
        <ul className="-mx-2 mt-3">
          {files.map((f) => (
            <li key={f.name}>
              <a href={f.href} download={f.name} className="group flex min-h-11 items-center gap-3 rounded-[10px] px-2 py-3 transition-colors duration-150 hover:bg-canvas">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#F0F2F6] text-brand transition-colors duration-150 group-hover:bg-brand group-hover:text-gold"><Icon name="reports" size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-ink">{f.title}</span>
                  <span className="block text-[12.5px] leading-snug text-ink-3">{f.purpose}</span>
                </span>
                <Icon name="download" size={18} className="text-ink-3 transition-colors duration-150 group-hover:text-brand" />
                <span className="sr-only">Download {f.title} (.xlsx)</span>
              </a>
            </li>
          ))}
        </ul>
        <Link to="/outputs" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-brand hover:underline sm:min-h-0">
          All reports and previews<Icon name="arrow" size={15} />
        </Link>
      </section>
    </div>
  );
}
