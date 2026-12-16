import { useEffect, useRef } from "react";
import { Icon } from "../../design/icons";
import { issueParts } from "../../lib/insights";
import { btn } from "../../design/styles";
import { useReport } from "../../lib/useReport";

const MAX_ISSUES_SHOWN = 10;

/** Progress (with Cancel) and failures for the operations a page owns.
 * Progress is announced politely; failures are alerts; never color-only.
 * The report on screen is never cleared by a failure. */
export function RunStatus({ origin, dark = false }: { origin?: "file" | "example"; dark?: boolean }) {
  const { state, actions, busy, report } = useReport();
  const mine = origin === undefined || state.origin === origin;
  const { failure, progress } = state;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const showing = busy && mine;

  // Focus follows the run: the trigger is disabled while busy, so Cancel takes
  // focus (only if focus would otherwise be lost); afterwards it returns to the
  // page's run trigger.
  useEffect(() => {
    if (!showing) return;
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body || (a as HTMLButtonElement).disabled) cancelRef.current?.focus({ preventScroll: true });
    return () => {
      requestAnimationFrame(() => {
        const now = document.activeElement;
        if (now && now !== document.body) return;
        document.querySelector<HTMLElement>("[data-run-trigger]:not([disabled])")?.focus({ preventScroll: true });
      });
    };
  }, [showing]);

  return (
    <>
      <div aria-live="polite" role="status" className="empty:hidden">
        {showing ? (
          <span className={`fade inline-flex flex-wrap items-center gap-x-4 gap-y-2 text-[14.5px] ${dark ? "text-on-dark-2" : "text-ink-2"}`}>
            <span className="inline-flex items-center gap-2.5">
              <span className={`h-4 w-4 animate-spin rounded-full border-2 ${dark ? "border-white/20 border-t-gold" : "border-line border-t-brand"}`} aria-hidden="true" />
              {progress}
            </span>
            <button ref={cancelRef} type="button" className={dark ? btn.ghostDark : btn.secondary} onClick={actions.cancel}>Cancel</button>
          </span>
        ) : null}
      </div>

      {failure && mine ? (
        <div role="alert" className="fade rounded-xl border border-neg-line bg-neg-bg p-4 text-[14.5px] text-ink">
          <p className="flex items-center gap-2 font-semibold text-neg">
            <Icon name="alert" size={18} />{failure.title}
          </p>
          <p className="mt-1">{failure.message}</p>
          {failure.issues.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {failure.issues.slice(0, MAX_ISSUES_SHOWN).map((issue, i) => {
                const { where, msg } = issueParts(issue);
                return (
                  <li key={`${issue.code}-${issue.row}-${issue.field}-${i}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    {where ? <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[12.5px] text-ink-2 ring-1 ring-inset ring-neg-line">{where}</span> : null}
                    <span>{msg}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {failure.issues.length > MAX_ISSUES_SHOWN || failure.truncated ? (
            <p className="mt-2 text-[13px] text-ink-2">More problems may remain; fix these and check the file again.</p>
          ) : null}
          <p className="mt-3 text-[13px] text-ink-2">
            {report.mode === "generated" ? "The report on screen is unchanged." : "The prebuilt sample is still showing."}
            {failure.reference ? <> Reference <span className="font-mono">{failure.reference}</span>.</> : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {failure.retryable ? (
              <button type="button" className={btn.primary} onClick={actions.retry} disabled={busy}>Retry</button>
            ) : null}
            <button type="button" className={btn.secondary} onClick={actions.dismissFailure}>Dismiss</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
