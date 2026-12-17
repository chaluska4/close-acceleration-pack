import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { RunStatus } from "../components/run/RunStatus";
import { Icon } from "../design/icons";
import { PageBand, Pill } from "../design/ui";
import { btn } from "../design/styles";
import { MAX_FILE_BYTES } from "../lib/api";
import { formatCurrency } from "../lib/format";
import { headline } from "../lib/insights";
import { useReport, type FileStatus } from "../lib/useReport";

const BASE = import.meta.env.BASE_URL;
const DISCLOSURE = "Use fictional data only. Checking sends the file to a server for processing; it is not saved. Do not upload confidential information.";

function formatBytes(n: number): string {
  if (n >= 1024 * 1024 && n % (1024 * 1024) === 0) return `${n / (1024 * 1024)} MiB`;
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
}

/** What is known about the selected file. Only "selected" claims "not sent". */
const FILE_STATUS: Record<FileStatus, { text: string; tone: "neutral" | "pos" | "neg" | "brand" | "warn" }> = {
  selected: { text: "Selected · not sent", tone: "neutral" },
  checking: { text: "Checking…", tone: "brand" },
  checked: { text: "Checked · ready", tone: "pos" },
  rejected: { text: "Needs changes", tone: "neg" },
  check_failed: { text: "Check did not complete", tone: "warn" },
  cancelled: { text: "Check cancelled", tone: "warn" },
  generating: { text: "Generating…", tone: "brand" },
  generated: { text: "Reports generated", tone: "pos" },
  generate_failed: { text: "Generation did not complete", tone: "warn" },
};
const CAN_CHECK = new Set<FileStatus>(["selected", "check_failed", "cancelled"]);

type StepState = "todo" | "active" | "busy" | "done" | "error";
function stepStates(s: FileStatus | null): [StepState, StepState, StepState] {
  switch (s) {
    case null: return ["active", "todo", "todo"];
    case "selected": case "cancelled": case "check_failed": return ["done", "active", "todo"];
    case "checking": return ["done", "busy", "todo"];
    case "rejected": return ["done", "error", "todo"];
    case "checked": case "generate_failed": return ["done", "done", "active"];
    case "generating": return ["done", "done", "busy"];
    case "generated": return ["done", "done", "done"];
  }
}

export function Import() {
  const { state, actions, busy, liveEnabled, report } = useReport();
  const { file, fileStatus, preview } = state;
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const steps = stepStates(fileStatus);

  // After generation, focus the results heading.
  const prev = useRef(fileStatus);
  useEffect(() => {
    if (fileStatus === "generated" && prev.current === "generating") results.current?.focus();
    prev.current = fileStatus;
  }, [fileStatus]);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (busy || !liveEnabled) return;
    const dropped = e.dataTransfer.files[0];
    if (dropped) actions.selectFile(dropped);
  };
  const choose = () => input.current?.click();

  return (
    <>
      <PageBand
        titleId="import-heading"
        eyebrow="Import data"
        title="Generate reports from your own file"
        aside={
          <div role="note" id={`${uid}-note`} className="rounded-xl border border-gold/35 bg-gold/[0.07] p-4 text-[14px] leading-relaxed text-on-dark-2 lg:mt-7">
            <p className="flex items-center gap-2 font-semibold text-white"><Icon name="alert" size={17} className="text-gold" />Synthetic data only</p>
            <p className="mt-1.5">{DISCLOSURE}</p>
          </div>
        }
      >
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-on-dark-2">
          Twelve months of actual, budget and forecast P&amp;L in the template layout. The file is checked first; reports are generated only from a file that passes.
        </p>
        <ol className="mt-6 flex flex-wrap gap-2" aria-label="Steps">
          {(["Select", "Check", "Generate"] as const).map((label, i) => (
            <Step key={label} n={i + 1} label={label} state={steps[i]} />
          ))}
        </ol>
      </PageBand>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        <div className="relative z-10 -mt-12 grid grid-cols-1 gap-6 sm:-mt-14 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section aria-labelledby="file-heading" className="card p-5 sm:p-6">
            <h2 id="file-heading" className="text-[17px] font-semibold tracking-[-0.01em]">
              {fileStatus === "generated" ? "File used" : file ? "Your file" : "1 · Select a file"}
            </h2>

            <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Choose a CSV or Excel file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; if (f) actions.selectFile(f); }} />

            {!liveEnabled ? (
              <p className="mt-4 rounded-xl border border-line bg-canvas p-4 text-[14.5px] leading-relaxed text-ink-2">
                This deployment shows the prebuilt sample only: checking and generating need the report service, which isn't connected here.
                The templates and file requirements are still available.
              </p>
            ) : file === null ? (
              <div onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}
                className={`mt-4 flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-5 py-10 text-center transition-colors duration-150 ${dragging ? "border-gold bg-surface-sel" : "border-[#D5DAE2] bg-surface-2"}`}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand shadow-sm"><Icon name="upload" size={22} /></span>
                <p className="text-[15px] text-ink">Drag a .csv or .xlsx file here</p>
                <button type="button" className={btn.secondary} onClick={choose} disabled={busy}>Choose a file</button>
                <p className="text-[13px] text-ink-3">Choosing a file does not send it. Up to {formatBytes(MAX_FILE_BYTES)}.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}
                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-150 ${dragging ? "border-gold bg-surface-sel" : "border-line"}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#F0F2F6] text-brand"><Icon name="file" size={19} /></span>
                  <p className="min-w-0 flex-1 text-[14.5px]">
                    <span className="block truncate font-medium text-ink" title={file.name}>{file.name}</span>
                    <span className="block text-[13px] text-ink-3">{formatBytes(file.size)}</span>
                  </p>
                  {fileStatus ? <Pill tone={FILE_STATUS[fileStatus].tone}>{FILE_STATUS[fileStatus].text}</Pill> : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  {fileStatus && CAN_CHECK.has(fileStatus) ? (
                    <button type="button" className={btn.primary} data-run-trigger onClick={actions.check} disabled={busy} aria-describedby={`${uid}-note`}>
                      <Icon name="check" size={17} />Check file
                    </button>
                  ) : null}
                  <button type="button" className={btn.secondary} onClick={choose} disabled={busy}>Change file</button>
                  <button type="button" className={btn.secondary} onClick={() => actions.selectFile(null)} disabled={busy}>Remove</button>
                </div>

                <RunStatus origin="file" />

                {preview ? (
                  <div className="fade rounded-xl border border-pos/30 bg-pos-bg/50 p-4">
                    <p className="flex items-center gap-2 text-[14.5px] font-semibold text-pos"><Icon name="check" size={17} />2 · File checked. No issues found.</p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[14px] sm:grid-cols-[minmax(max-content,1.6fr)_1fr_1fr_1fr]">
                      <div className="col-span-2 sm:col-span-1"><dt className="text-ink-3">Period</dt><dd className="whitespace-nowrap font-medium tabular-nums">{preview.period_span}</dd></div>
                      <div><dt className="text-ink-3">Rows</dt><dd className="font-medium tabular-nums">{preview.row_count}</dd></div>
                      <div><dt className="text-ink-3">Currency</dt><dd className="font-medium">{preview.currency}</dd></div>
                      <div><dt className="text-ink-3">Format</dt><dd className="font-medium">{preview.source_format.toUpperCase()}</dd></div>
                    </dl>
                    {preview.warnings.length > 0 ? (
                      <ul className="mt-3 space-y-1 text-[13.5px] text-ink-2">
                        {preview.warnings.map((w) => <li key={w.code} className="flex gap-2"><Icon name="info" size={16} className="mt-0.5 shrink-0 text-ink-3" />{w.message}</li>)}
                      </ul>
                    ) : null}
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button type="button" className={btn.primary} data-run-trigger onClick={actions.generate} disabled={busy} aria-describedby={`${uid}-note`}>
                        <Icon name="play" size={16} strokeWidth={2} />3 · Generate reports
                      </button>
                      <span className="text-[13px] text-ink-3">Replaces the report on every page with one calculated from this file.</span>
                    </div>
                  </div>
                ) : null}

                {fileStatus === "generated" && report.kind === "upload" ? (
                  <div className="fade rounded-xl border border-line bg-surface-2 p-4">
                    <h3 ref={results} tabIndex={-1} className="flex items-center gap-2 text-[16px] font-semibold outline-none">
                      <Icon name="check" size={18} className="text-pos" />Reports generated from your file
                    </h3>
                    <p className="mt-1.5 text-[14px] text-ink-2">
                      {report.meta.current_period_label} · run <span className="font-mono">{report.runId}</span> · operating income {formatCurrency(headline(report).actual)}.
                      Every page now shows this report.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link to="/" className={btn.primary}>View overview<Icon name="arrow" size={16} /></Link>
                      <Link to="/scenarios" className={btn.secondary}>Model a scenario</Link>
                      <Link to="/outputs" className={btn.secondary}>Download reports</Link>
                      <button type="button" className={btn.secondary} onClick={() => actions.selectFile(null)}>Import another file</button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
            {liveEnabled && file === null ? <div className="mt-4"><RunStatus origin="file" /></div> : null}
          </section>

          <aside aria-label="Templates and file rules" className="space-y-6">
            <section aria-labelledby="templates-heading" className="card p-5 sm:p-6">
              <h2 id="templates-heading" className="text-[15px] font-semibold">Templates</h2>
              <p className="mt-1 text-[13.5px] text-ink-2">Start from the Beacon sample layout and replace the numbers.</p>
              <ul className="mt-3 space-y-2">
                {[["beacon-baseline.xlsx", "Excel template (.xlsx)"], ["beacon-baseline.csv", "CSV template (.csv)"]].map(([f, label]) => (
                  <li key={f}>
                    <a href={`${BASE}templates/${f}`} download className="group flex min-h-11 items-center gap-3 rounded-[10px] border border-line px-3 py-2 text-[14px] font-medium text-ink transition-colors duration-150 hover:bg-canvas">
                      <Icon name="file" size={18} className="text-ink-3" /><span className="flex-1">{label}</span><Icon name="download" size={17} className="text-ink-3 group-hover:text-brand" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="rules-heading" className="card p-5 sm:p-6">
              <h2 id="rules-heading" className="text-[15px] font-semibold">What the file must look like</h2>
              <ul className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-ink-2">
                <li>One row per month, January to December of one year, in US dollars.</li>
                <li>23 columns matched by name: <code>period</code> (YYYY-MM), <code>units_sold</code>, then <code>actual_</code>, <code>budget_</code> and <code>forecast_</code> for revenue, cogs, salaries, marketing, facilities, professional_services and other.</li>
                <li>Plain numbers, up to two decimals; costs as positive spend; revenue above zero.</li>
                <li>Excel: one visible sheet named <code>Data</code>, headers in row 1. CSV: UTF-8, comma separated.</li>
                <li>Nothing is guessed or filled in: each problem is reported with its row and column.</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}

function Step({ n, label, state }: { n: number; label: string; state: StepState }) {
  const circle = {
    todo: "border border-white/25 text-on-dark-3",
    active: "bg-gold text-[#17120A]",
    busy: "border-2 border-gold text-gold",
    done: "bg-pos-dark text-[#062217]",
    error: "bg-neg-dark text-[#2A0A0D]",
  }[state];
  const words = { todo: "not started", active: "current step", busy: "in progress", done: "done", error: "needs changes" }[state];
  return (
    <li className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3.5 text-[13.5px]" aria-current={state === "active" || state === "busy" ? "step" : undefined}>
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[12.5px] font-semibold ${circle}`} aria-hidden="true">
        {state === "done" ? <Icon name="check" size={15} strokeWidth={2.4} /> : state === "error" ? "!" : n}
      </span>
      <span className={state === "todo" ? "text-on-dark-3" : "text-white"}>{label}</span>
      <span className="sr-only">: {words}</span>
    </li>
  );
}
