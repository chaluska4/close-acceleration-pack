import { useReport } from "../../lib/useReport";
import { buttonPrimary, buttonSecondary } from "./buttons";

const MAX_ISSUES_SHOWN = 10;

/** Progress (with Cancel) and failures for whatever was last attempted.
 * Announced politely; never color-only. */
export function RunStatus() {
  const { state, actions, busy, report } = useReport();
  const { failure, progress } = state;

  return (
    <>
      <div aria-live="polite" role="status" className="text-[15px] text-[var(--color-ink-secondary)] empty:hidden">
        {busy ? (
          <span className="inline-flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-navy)]"
                aria-hidden="true"
              />
              {progress}
            </span>
            <button type="button" className={buttonSecondary} onClick={actions.cancel}>
              Cancel
            </button>
          </span>
        ) : null}
      </div>

      {failure ? (
        <div role="alert" className="rounded-lg border border-[var(--color-critical)]/30 bg-[var(--color-critical-bg)] p-4 text-[15px]">
          <p className="font-semibold text-[var(--color-critical)]">{failure.title}</p>
          <p className="mt-1 text-[var(--color-ink)]">{failure.message}</p>
          {failure.issues.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--color-ink)]">
              {failure.issues.slice(0, MAX_ISSUES_SHOWN).map((issue, i) => (
                <li key={`${issue.code}-${issue.row}-${issue.field}-${i}`}>{issue.message}</li>
              ))}
            </ul>
          ) : null}
          {failure.issues.length > MAX_ISSUES_SHOWN || failure.truncated ? (
            <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">More problems may remain; fix these and check the file again.</p>
          ) : null}
          <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">
            {report.mode === "generated" ? "The report on screen is unchanged." : "The prebuilt sample is still showing."}
            {failure.reference ? (
              <> Reference <span className="font-mono">{failure.reference}</span>.</>
            ) : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {failure.retryable ? (
              <button type="button" className={buttonPrimary} onClick={actions.retry} disabled={busy}>
                Retry
              </button>
            ) : null}
            <button type="button" className={buttonSecondary} onClick={actions.dismissFailure}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
