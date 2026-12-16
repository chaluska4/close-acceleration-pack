import { describeReport } from "../../lib/report";
import { formatGeneratedAt } from "../../lib/format";
import { useReport } from "../../lib/useReport";

/** One compact line saying which report is on screen, derived from the active
 * result only (never from a file that is merely selected). Reference, time and
 * provenance sit in "Report details". It holds the app's single way back to
 * the sample; that action is omitted when the sample is already showing. */
export function ReportBanner() {
  const { report, state, actions, liveEnabled } = useReport();
  const id = describeReport(report);
  const cmp = state.comparison;
  const generated = report.mode === "generated";

  return (
    <div className="border-b border-[var(--color-border)] bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-4 py-1.5 text-[13px] sm:py-2 sm:text-sm sm:px-6">
        <p role="status" className="min-w-0 text-[var(--color-ink-secondary)]">
          <span className="font-semibold text-[var(--color-navy)]">{id.subject}</span>
          <span aria-hidden="true"> · </span>
          <span>{id.period}</span>
          <span aria-hidden="true"> · </span>
          <span className="font-medium text-[var(--color-navy)]">{id.status}</span>
          <span aria-hidden="true"> · </span>
          <span>Synthetic data</span>
          {state.failure ? (
            <span className="text-[var(--color-ink-muted)]"> · last attempt did not change this report</span>
          ) : null}
        </p>
        <div className="flex items-center gap-3">
          <details className="group relative">
            <summary className="rounded-md px-1 py-1 text-sm font-medium text-[var(--color-accent)] hover:underline">
              <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Report details
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-[var(--color-border)] bg-white p-4 text-sm shadow-lg">
              <p className="text-[var(--color-ink)]">{id.about}</p>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[var(--color-ink-secondary)]">
                {generated && cmp ? (
                  <>
                    <dt>Original run</dt>
                    <dd className="font-mono text-[var(--color-navy)]">{cmp.original.runId}</dd>
                    <dt>Revised run</dt>
                    <dd className="font-mono text-[var(--color-navy)]">{cmp.revised.runId}</dd>
                  </>
                ) : generated ? (
                  <>
                    <dt>Run reference</dt>
                    <dd className="font-mono text-[var(--color-navy)]">{report.runId}</dd>
                  </>
                ) : null}
                <dt>{generated ? "Generated" : "Prepared"}</dt>
                <dd>{formatGeneratedAt(report.generatedAt)}</dd>
              </dl>
            </div>
          </details>
          {generated && liveEnabled ? (
            <button
              type="button"
              onClick={actions.reset}
              className="rounded-md border border-[var(--color-border)] bg-white px-3 py-1 text-sm font-medium text-[var(--color-navy)] hover:border-[var(--color-navy)]"
            >
              View sample
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
