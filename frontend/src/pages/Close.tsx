import { CalendarTimeline } from "../components/close/CalendarTimeline";
import { CloseSummaryBar } from "../components/close/CloseSummaryBar";
import { ControlsTable } from "../components/close/ControlsTable";
import { Card, CardHeader } from "../components/ui/Card";
import { useReport } from "../lib/useReport";

/** Scroll to and focus whichever copy of the row is on screen (table on wide
 * screens, list on phones). */
function jumpTo(id: string) {
  const el = [id, `${id}-m`].map((x) => document.getElementById(x)).find((x) => x !== null && x.offsetParent !== null);
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
  el.classList.remove("jump-target");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("jump-target");
}

export function Close() {
  const { report } = useReport();
  const close = report.close;
  const generated = report.mode === "generated";
  const cs = close.controls_summary;
  const controlExceptions = close.controls.filter((c) => c.status === "Exception");
  const taskProblems = close.calendar.filter((t) => t.status === "Exception" || t.status === "Blocked");
  const counts = [
    `${cs.controls_effective} effective`,
    `${cs.controls_exception} exception${cs.controls_exception === 1 ? "" : "s"}`,
    ...(cs.controls_not_assessed > 0 ? [`${cs.controls_not_assessed} not assessed`] : []),
  ].join(" · ");

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-labelledby="close-lead-heading" className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-medium text-[var(--color-ink-secondary)]">
          {close.period_label} · {generated ? "Recommended close plan" : "Simulated close story (Day 1–5)"}
        </p>
        <h2 id="close-lead-heading" className="mt-1 text-[24px] font-semibold leading-tight tracking-tight text-[var(--color-navy)] sm:text-[30px]">
          {cs.controls_exception > 0
            ? `${cs.controls_exception} control${cs.controls_exception === 1 ? " needs" : "s need"} attention`
            : "No control exceptions"}
          {!generated && taskProblems.length > 0 ? `, and the close is held up on Day ${close.summary.current_close_day}` : ""}
        </h2>
        <p className="mt-2 text-base text-[var(--color-ink)]">
          Controls: {counts}.{" "}
          {generated
            ? `Tasks: ${close.summary.tasks_complete} of ${close.summary.tasks_total} complete; every task starts not started.`
            : `Tasks: ${close.summary.tasks_complete} of ${close.summary.tasks_total} complete.`}
        </p>
        {cs.controls_not_assessed > 0 ? (
          <p className="mt-1 text-[15px] text-[var(--color-ink-secondary)]">
            Not assessed means the file holds no evidence to test that control. It is not a failure, and it is never counted as passed.
          </p>
        ) : null}

        {controlExceptions.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-3">
            {controlExceptions.map((c) => (
              <li key={c.control_id} className="rounded-lg border-l-4 border-l-[var(--color-critical)] bg-[var(--color-critical-bg)] px-4 py-3 text-[15px]">
                <p className="font-semibold text-[var(--color-critical)]">
                  {c.control_id} · {c.process_area} · Exception
                </p>
                <p className="mt-1 text-[var(--color-ink)]">{c.detail}</p>
                <p className="mt-1 text-[var(--color-ink)]">
                  <strong className="font-semibold">Action:</strong> {c.exception_remediation}
                </p>
                <button
                  type="button"
                  onClick={() => jumpTo(`control-${c.control_id}`)}
                  className="mt-2 font-medium text-[var(--color-accent)] underline"
                >
                  View {c.control_id} in the controls log
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {!generated && taskProblems.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-2 text-[15px]">
            {taskProblems.map((t) => (
              <li key={t.task_id} className="rounded-lg border border-[var(--color-border)] px-4 py-2">
                <span className="font-semibold text-[var(--color-navy)]">Day {t.day} · {t.task}</span>{" "}
                <span className="font-medium text-[var(--color-critical)]">({t.status})</span>
                {t.status === "Exception" && t.exception_notes ? (
                  <span className="block text-[var(--color-ink)]">{t.exception_notes}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
          {generated
            ? "A recommended plan, not a record: nothing here claims work was done, approved or signed off."
            : "Simulated for the demo: the statuses, the bank reconciliation exception and the approvals are illustrative, not events from real records."}
        </p>
      </section>

      <CloseSummaryBar summary={close.summary} controlsSummary={cs} />

      <Card as="section" aria-labelledby="controls-log-heading">
        <CardHeader
          title={<span id="controls-log-heading">Controls log</span>}
          subtitle={
            generated
              ? "Effective, exception and not assessed are counted separately; a control with no evidence is never shown as passed."
              : "Completeness, accuracy and authorization controls, evaluated against the dataset where a data trail exists."
          }
        />
        <div className="p-4 sm:p-5">
          <ControlsTable controls={close.controls} />
        </div>
      </Card>

      <Card as="section" aria-labelledby="close-calendar-heading">
        <CardHeader
          title={<span id="close-calendar-heading">Month-end close calendar</span>}
          subtitle={
            generated
              ? `Day 1–5 · ${close.period_label} · recommended owners, reviewers and dependencies`
              : `Day 1–5 · ${close.period_label} · simulated · a task can't stay complete while a prerequisite is unresolved; it becomes blocked`
          }
        />
        <div className="p-4 sm:p-5">
          <CalendarTimeline tasks={close.calendar} currentDay={close.summary.current_close_day} />
        </div>
      </Card>
    </div>
  );
}
