import { Link } from "react-router-dom";
import { HowItWorks } from "../components/outputs/HowItWorks";
import { describeReport } from "../lib/report";
import { formatGeneratedAt } from "../lib/format";
import { useReport } from "../lib/useReport";

// Variance Analysis first: it is the workbook a reviewer opens to check a number.
const WORKBOOKS = [
  {
    title: "Variance Analysis",
    file: "variance_analysis.xlsx",
    purpose: "Actual vs. budget and forecast for every P&L line, the drivers, and the operating income bridge.",
  },
  {
    title: "KPI Dashboard",
    file: "kpi_dashboard.xlsx",
    purpose: "The month's key figures, trends and management insights, formatted for circulation.",
  },
  {
    title: "Close Checklist",
    file: "close_checklist.xlsx",
    purpose: "Day 1–5 close tasks with owners and dependencies, plus the 12-control log.",
  },
];

export function Outputs() {
  const { report, state, liveEnabled } = useReport();
  const id = describeReport(report);
  const generated = report.mode === "generated";

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-labelledby="outputs-heading" className="rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
        <div className="border-b border-[var(--color-border)] px-5 py-4 sm:px-6">
          <h2 id="outputs-heading" className="text-2xl font-semibold tracking-tight text-[var(--color-navy)]">
            Reports
          </h2>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[15px] text-[var(--color-ink-secondary)]">
            <div className="flex gap-1.5"><dt>Period</dt><dd className="font-medium text-[var(--color-navy)]">{id.period}</dd></div>
            <div className="flex gap-1.5"><dt>Status</dt><dd className="font-medium text-[var(--color-navy)]">{id.status}</dd></div>
            {generated ? (
              <div className="flex gap-1.5"><dt>Run</dt><dd className="font-mono font-medium text-[var(--color-navy)]">{report.runId}</dd></div>
            ) : null}
            <div className="flex gap-1.5">
              <dt>{generated ? "Generated" : "Prepared"}</dt>
              <dd>{formatGeneratedAt(report.generatedAt)}</dd>
            </div>
          </dl>
          {report.kind === "revised" && state.comparison ? (
            <p className="mt-2 text-[15px] text-[var(--color-ink-secondary)]">
              These are the revised run's workbooks (with the $1,000 marketing invoice). Original run{" "}
              <span className="font-mono">{state.comparison.original.runId}</span> is shown for reference on the Overview.
            </p>
          ) : null}
        </div>

        <ul className="divide-y divide-[var(--color-border)]">
          {WORKBOOKS.map((wb) => {
            const download = report.downloads.find((d) => d.name === wb.file);
            if (!download) return null; // never fall back to a static file for a generated run
            return (
              <li key={wb.file} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
                <div className="w-full min-w-0 sm:flex-1">
                  <p className="text-base font-semibold text-[var(--color-navy)]">{wb.title}</p>
                  <p className="mt-0.5 text-[15px] text-[var(--color-ink-secondary)]">{wb.purpose}</p>
                  <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
                    <span className="font-mono">{download.name}</span>
                    {download.bytes ? ` · ${Math.round(download.bytes / 1024)} KB` : null}
                    {generated ? ` · run ${report.runId}` : " · prebuilt sample"}
                  </p>
                </div>
                <a
                  href={download.href}
                  download={download.name}
                  className="inline-flex w-full shrink-0 items-center justify-center rounded-md bg-[var(--color-navy)] px-4 py-2 sm:w-auto text-[15px] font-medium text-white hover:bg-[var(--color-navy-light)]"
                >
                  Download {wb.title} (.xlsx)
                </a>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-[var(--color-border)] px-5 py-3 text-sm text-[var(--color-ink-muted)] sm:px-6">
          {generated
            ? "These files were created for this run and exist only in this browser tab; refreshing the page returns to the sample."
            : "Prebuilt from the synthetic sample. "}
          {!generated && liveEnabled ? (
            <Link to="/" className="text-[var(--color-accent)] underline">
              Generate a new report on the Overview
            </Link>
          ) : null}
        </p>
      </section>

      <details className="rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
        <summary className="px-5 py-4 text-base font-semibold text-[var(--color-navy)] sm:px-6">
          <span className="disclosure-marker mr-1" aria-hidden="true">›</span>How these reports are produced
        </summary>
        <HowItWorks generatedAt={report.generatedAt} mode={report.mode} />
      </details>
    </div>
  );
}
