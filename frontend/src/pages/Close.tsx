import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Icon } from "../design/icons";
import { T } from "../design/tokens";
import { Expand, PageBand, Pill, Segmented, Sheet } from "../design/ui";
import { closeState, exceptionSummary, filterControls, prerequisites, type ControlFilter } from "../lib/insights";
import { useReport } from "../lib/useReport";
import type { CalendarTask, ControlRow, TaskStatus } from "../lib/types";

const TASK_TONE: Record<TaskStatus, "pos" | "neg" | "neutral" | "brand" | "warn"> = {
  Complete: "pos", "In Progress": "brand", Exception: "neg", Blocked: "neg", "Not Started": "neutral",
};
const PIP: Record<TaskStatus, string> = { Complete: T.brand, "In Progress": T.budget, Exception: T.neg, Blocked: "#E08A93", "Not Started": T.pending };
const CONTROL_TONE: Record<ControlRow["status"], "pos" | "neg" | "neutral"> = { Effective: "pos", Exception: "neg", "Not assessed": "neutral" };

export function Close() {
  const { report } = useReport();
  const close = report.close;
  const C = closeState(report);
  const location = useLocation();
  const deepControl = (location.state as { control?: string } | null)?.control ?? null;
  const [view, setView] = useState<"tasks" | "controls">(deepControl ? "controls" : "tasks");
  const [openControl, setOpenControl] = useState<string | null>(deepControl);
  const [task, setTask] = useState<CalendarTask | null>(null);
  const [jump, setJump] = useState(deepControl ? 1 : 0);
  const cs = close.controls_summary;
  const exc = C.exceptions[0];
  const taskIssues = close.calendar.filter((t) => t.status === "Exception");

  const showControl = (id: string) => {
    setView("controls");
    setOpenControl(id);
    setJump((j) => j + 1);
  };
  useEffect(() => {
    if (!jump || !openControl) return;
    const el = document.getElementById(`control-${openControl}`);
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    el.classList.remove("jump-target");
    void el.offsetWidth;
    el.classList.add("jump-target");
  }, [jump]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = cs.controls_exception > 0
    ? `${cs.controls_exception} control exception${cs.controls_exception === 1 ? " needs" : "s need"} attention`
    : "No control exceptions";
  const sub = C.simulated
    ? `Simulated close story: Day ${C.current} of ${C.days.length}, ${C.summary.tasks_complete} of ${C.summary.tasks_total} tasks complete${C.statusCounts.blocked ? `, ${C.statusCounts.blocked} blocked` : ""}.`
    : `A recommended plan for a fresh run: ${C.summary.tasks_total} tasks, all not started. Nothing here claims work was done or approved.`;

  return (
    <>
      <PageBand
        titleId="close-heading"
        eyebrow={`${close.period_label} · Close management`}
        title={title}
        aside={
          <dl className="grid grid-cols-2 gap-3 lg:mt-7">
            <Stat label="Tasks complete" value={`${C.summary.tasks_complete} / ${C.summary.tasks_total}`} bar={C.summary.tasks_total ? C.summary.tasks_complete / C.summary.tasks_total : 0} />
            <Stat label="Controls effective" value={`${cs.controls_effective} / ${cs.controls_total}`} bar={cs.controls_total ? cs.controls_effective / cs.controls_total : 0} />
            <Stat label="Control exceptions" value={String(cs.controls_exception)} tone={cs.controls_exception ? "neg" : undefined} />
            <Stat label="Not assessed" value={String(cs.controls_not_assessed)} />
          </dl>
        }
      >
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-on-dark-2">{sub}</p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-[13px] text-on-dark-2">
          <span className={`h-1.5 w-1.5 rounded-full ${C.simulated ? "bg-gold" : "bg-pos-dark"}`} aria-hidden="true" />
          {C.simulated ? "Simulated Day 4 · illustrative statuses, not real records" : "Generated run · fresh plan, controls tested on the data supplied"}
        </p>
      </PageBand>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        {exc ? (
          <section aria-labelledby="lead-exception" className="card relative z-10 -mt-12 overflow-hidden sm:-mt-14">
            <div className="flex flex-col gap-5 border-l-4 border-l-neg p-5 sm:p-6 md:flex-row md:items-start">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-neg">
                  <Icon name="alert" size={16} />Most important exception
                </p>
                <h2 id="lead-exception" className="mt-2 text-[20px] font-semibold tracking-[-0.01em]">{exc.control_id} · {exc.process_area}</h2>
                <p className="mt-2 text-[16.5px] leading-relaxed text-ink">{exceptionSummary(report, exc)}</p>
                {exc.exception_remediation ? <p className="mt-3 leading-relaxed text-ink-2"><span className="font-semibold text-ink">Next step · </span>{exc.exception_remediation}</p> : null}
                <details className="mt-3 text-[14px] text-ink-2">
                  <summary className="inline-flex min-h-11 items-center gap-1 font-medium text-ink sm:min-h-8">
                    <span className="disclosure-marker" aria-hidden="true">›</span>Full calculation and evidence
                  </summary>
                  <div className="mt-2 space-y-2 rounded-lg bg-canvas px-3.5 py-3 leading-relaxed">
                    <p><span className="font-medium text-ink">Result · </span>{exc.detail}</p>
                    <p><span className="font-medium text-ink">Control · </span>{exc.control_activity}</p>
                    {exc.evidence_ref && !exc.evidence_ref.includes(exc.detail) ? <p><span className="font-medium text-ink">Evidence · </span>{exc.evidence_ref}</p> : null}
                  </div>
                </details>
              </div>
              <div className="flex shrink-0 flex-col gap-2 text-[13.5px] md:w-64">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ink-2">
                  <dt>Owner</dt><dd className="text-ink">{exc.owner}</dd>
                  <dt>Reviewer</dt><dd className="text-ink">{exc.reviewer}</dd>
                  <dt>Category</dt><dd className="text-ink">{exc.category}</dd>
                </dl>
                <button type="button" onClick={() => showControl(exc.control_id)} className="mt-1 inline-flex min-h-11 items-center gap-1 self-start font-medium text-brand underline-offset-4 hover:underline sm:min-h-0">
                  View {exc.control_id} in the controls log<Icon name="arrow" size={15} />
                </button>
              </div>
            </div>
            {taskIssues.length > 0 ? (
              <div className="border-t border-line-2 bg-surface-2 px-5 py-3 text-[13.5px] sm:px-6">
                {taskIssues.map((t) => (
                  <p key={t.task_id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-ink">Also: Day {t.day} · {t.task}</span>
                    <Pill tone="neg">{t.status}</Pill>
                    <button type="button" onClick={() => { setView("tasks"); setTask(t); }} className="inline-flex min-h-11 items-center font-medium text-brand hover:underline sm:min-h-0">Details</button>
                  </p>
                ))}
              </div>
            ) : null}
          </section>
        ) : <div className="relative z-10 -mt-12 sm:-mt-14" />}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Close view" value={view} onChange={setView}
            options={[{ key: "tasks", label: "Tasks", count: C.summary.tasks_total }, { key: "controls", label: "Controls", count: cs.controls_total }]} />
          <p className="text-[13px] text-ink-3">Read-only: statuses come from the report, not from edits here.</p>
        </div>

        {view === "tasks" ? (
          <Timeline days={C.days} current={C.simulated ? C.current : 0} all={close.calendar} onOpen={setTask} counts={C.statusCounts} />
        ) : (
          <Controls controls={close.controls} openId={openControl} onToggle={(id) => setOpenControl((o) => (o === id ? null : id))} notAssessed={cs.controls_not_assessed} />
        )}
      </div>

      <TaskSheet task={task} all={close.calendar} onClose={() => setTask(null)} onOpen={setTask} />
    </>
  );
}

function Stat({ label, value, bar, tone }: { label: string; value: string; bar?: number; tone?: "neg" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
      <dt className="text-[12.5px] text-on-dark-3">{label}</dt>
      <dd className={`mt-1 text-[22px] font-semibold tabular-nums ${tone === "neg" ? "text-neg-dark" : "text-white"}`}>{value}</dd>
      {bar !== undefined ? (
        <dd aria-hidden="true" className="mt-2 h-1 rounded-full bg-white/10"><span className="block h-1 rounded-full bg-gold" style={{ width: `${bar * 100}%` }} /></dd>
      ) : null}
    </div>
  );
}

// ── Tasks: the five-day timeline ─────────────────────────────────────────
function Timeline({ days, current, all, onOpen, counts }: {
  days: ReturnType<typeof closeState>["days"]; current: number; all: CalendarTask[]; onOpen: (t: CalendarTask) => void;
  counts: ReturnType<typeof closeState>["statusCounts"];
}) {
  const [hover, setHover] = useState<string | null>(null);
  const hovered = all.find((t) => t.task_id === hover);
  const related = new Set(hovered ? [hovered.task_id, ...hovered.depends_on] : []);
  const legend: [TaskStatus, number][] = [["Complete", counts.complete], ["In Progress", counts.inProgress], ["Exception", counts.exception], ["Blocked", counts.blocked], ["Not Started", counts.notStarted]];
  return (
    <section aria-labelledby="timeline-heading" className="card mt-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="timeline-heading" className="text-[17px] font-semibold tracking-[-0.01em]">Day 1–5 close timeline</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-2" aria-label="Task status counts">
          {legend.filter(([, n]) => n > 0).map(([s, n]) => (
            <li key={s} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: PIP[s] }} aria-hidden="true" />{s} <span className="tabular-nums text-ink">{n}</span></li>
          ))}
        </ul>
      </div>
      <p className="mt-1 text-[13px] text-ink-3">Hover or focus a task to trace what it waits on; select it for owners, evidence and notes.</p>
      <ol className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
        {days.map((d) => {
          const now = d.day === current;
          const done = d.tasks.filter((t) => t.status === "Complete").length;
          return (
            <li key={d.day} className={`rounded-xl border p-3 ${now ? "border-gold bg-surface-sel shadow-[0_0_0_1px_#D4AF6A]" : "border-line bg-surface-2"}`}>
              <p className="flex items-baseline justify-between gap-2">
                <span className="text-[14px] font-semibold">Day {d.day}</span>
                <span className="flex items-center gap-1.5 text-[12px] text-ink-3">
                  {now ? <span className="rounded bg-brand px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-white">Now</span> : null}
                  <span className="tabular-nums">{done}/{d.tasks.length}</span>
                </span>
              </p>
              <ul className="mt-2.5 space-y-2">
                {d.tasks.map((t) => {
                  const on = related.has(t.task_id);
                  const isPrereq = hovered && hovered.task_id !== t.task_id && on;
                  const deps = prerequisites(all, t);
                  return (
                    <li key={t.task_id}>
                      <button type="button" onClick={() => onOpen(t)}
                        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(t.task_id)} onPointerLeave={() => setHover(null)}
                        onFocus={() => setHover(t.task_id)} onBlur={() => setHover(null)}
                        className={`w-full rounded-lg border bg-white px-3 py-2.5 text-left transition-[border-color,box-shadow,opacity] duration-150 ${
                          on ? "border-brand shadow-[0_0_0_1px_#14213D]" : "border-line hover:border-[#C9D0DA]"
                        } ${hover && !on ? "opacity-55" : ""}`}>
                        <span className="flex items-start gap-2">
                          <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: PIP[t.status] }} aria-hidden="true" />
                          <span className="min-w-0 flex-1 text-[13.5px] font-medium leading-snug text-ink">{t.task}</span>
                        </span>
                        <span className="mt-1.5 block pl-4 text-[12px] text-ink-3">{t.owner}</span>
                        <span className={`mt-0.5 block pl-4 text-[12px] ${t.status === "Exception" || t.status === "Blocked" ? "font-medium text-neg" : t.status === "Complete" ? "font-medium text-pos" : "text-ink-2"}`}>{t.status}</span>
                        {deps.length > 0 ? <span className="mt-0.5 block pl-4 text-[12px] text-ink-3">Waits on {deps.map((p) => p.task_id).join(", ")}</span> : null}
                        {isPrereq ? <span className="mt-1 block pl-4 text-[11.5px] font-semibold uppercase tracking-wide text-gold-ink">Prerequisite</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TaskSheet({ task, all, onClose, onOpen }: { task: CalendarTask | null; all: CalendarTask[]; onClose: () => void; onOpen: (t: CalendarTask) => void }) {
  const deps = task ? prerequisites(all, task) : [];
  const next = task ? all.filter((t) => t.depends_on.includes(task.task_id)) : [];
  return (
    <Sheet open={task !== null} onClose={onClose} labelId="task-sheet-heading"
      title={task ? <>{task.task}<span className="mt-0.5 block text-[13px] font-normal text-ink-3">{task.task_id} · Day {task.day}</span></> : ""}>
      {task ? (
        <div className="space-y-5 text-[14.5px]">
          <Pill tone={TASK_TONE[task.status]}>{task.status}</Pill>
          <dl className="divide-y divide-line-2 rounded-xl border border-line">
            {[["Owner", task.owner], ["Reviewer", task.reviewer], ["Dependency", task.dependency], ["Evidence", task.evidence_ref]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[96px_1fr] gap-3 px-4 py-2.5"><dt className="text-ink-2">{k}</dt><dd className="text-ink">{v}</dd></div>
            ))}
          </dl>
          {task.exception_notes ? (
            <div className="rounded-xl border border-neg-line bg-neg-bg p-4">
              <p className="font-semibold text-neg">Exception notes</p>
              <p className="mt-1 leading-relaxed text-ink">{task.exception_notes}</p>
              {task.approved_workaround ? <p className="mt-2 leading-relaxed text-ink"><span className="font-semibold">Approved workaround · </span>{task.approved_workaround}</p> : null}
            </div>
          ) : null}
          {deps.length > 0 || next.length > 0 ? (
            <div>
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-3">Dependencies</h3>
              <ul className="mt-2 space-y-1.5">
                {deps.map((d) => <DepRow key={d.task_id} t={d} rel="Waits on" onOpen={onOpen} />)}
                {next.map((d) => <DepRow key={d.task_id} t={d} rel="Needed by" onOpen={onOpen} />)}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

function DepRow({ t, rel, onOpen }: { t: CalendarTask; rel: string; onOpen: (t: CalendarTask) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(t)} className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-line px-3 py-2 text-left hover:bg-canvas">
        <span className="w-20 shrink-0 text-[12.5px] text-ink-3">{rel}</span>
        <span className="min-w-0 flex-1 text-[13.5px]">{t.task_id} · {t.task}</span>
        <Pill tone={TASK_TONE[t.status]}>{t.status}</Pill>
      </button>
    </li>
  );
}

// ── Controls ─────────────────────────────────────────────────────────────
function Controls({ controls, openId, onToggle, notAssessed }: { controls: ControlRow[]; openId: string | null; onToggle: (id: string) => void; notAssessed: number }) {
  const [status, setStatus] = useState<ControlFilter>("all");
  const shown = filterControls(controls, status, "");
  const count = (s: ControlRow["status"]) => controls.filter((c) => c.status === s).length;
  return (
    <section aria-labelledby="controls-heading" className="card mt-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="controls-heading" className="text-[17px] font-semibold tracking-[-0.01em]">Controls log</h2>
        <Segmented label="Filter controls by status" value={status} onChange={setStatus} className="overflow-x-auto"
          options={[
            { key: "all", label: "All", count: controls.length },
            { key: "Exception", label: "Exception", count: count("Exception") },
            { key: "Effective", label: "Effective", count: count("Effective") },
            { key: "Not assessed", label: "Not assessed", count: count("Not assessed") },
          ]} />
      </div>
      {notAssessed > 0 ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-canvas px-3.5 py-2.5 text-[13.5px] text-ink-2">
          <Icon name="info" size={17} className="mt-px text-ink-3" />
          Not assessed means the data holds no evidence to test that control. It is not a failure, and it is never counted as passed.
        </p>
      ) : null}
      <ul className="mt-4 divide-y divide-line-2 border-y border-line-2" aria-live="polite">
        {shown.map((c) => {
          const open = openId === c.control_id;
          return (
            <li key={c.control_id} id={`control-${c.control_id}`} className="scroll-mt-24 rounded-md">
              <button type="button" aria-expanded={open} onClick={() => onToggle(c.control_id)}
                className="flex min-h-14 w-full items-center gap-3 py-3 text-left hover:bg-surface-2 sm:px-2">
                <span className="w-16 shrink-0 font-mono text-[13px] font-semibold text-ink">{c.control_id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] text-ink">{c.process_area}</span>
                  <span className="block text-[12.5px] text-ink-3">{c.category} · {c.frequency}</span>
                </span>
                <Pill tone={CONTROL_TONE[c.status]}>{c.status}</Pill>
                <Icon name="chevron" size={16} className={`shrink-0 text-ink-3 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
              </button>
              <Expand open={open}>
                <div className="grid gap-4 pb-4 text-[13.5px] leading-relaxed sm:grid-cols-2 sm:px-2 sm:pl-[88px]">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3">Control</p>
                    <p className="mt-1 text-ink">{c.control_activity}</p>
                    <p className="mt-2 text-ink-2"><span className="font-medium text-ink">Risk · </span>{c.risk}</p>
                    <p className="mt-2 text-ink-2">Owner {c.owner} · Reviewer {c.reviewer}</p>
                  </div>
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3">Evidence and result</p>
                    {c.detail && !c.evidence_ref.includes(c.detail) ? <p className="mt-1 text-ink">{c.detail}</p> : null}
                    <p className="mt-1 text-ink-2"><span className="font-medium text-ink">Evidence · </span>{c.evidence_ref}</p>
                    {c.exception_remediation ? <p className="mt-2 text-ink"><span className="font-semibold">Next step · </span>{c.exception_remediation}</p> : null}
                  </div>
                </div>
              </Expand>
            </li>
          );
        })}
        {shown.length === 0 ? <li className="py-6 text-center text-[14px] text-ink-2">No controls have this status.</li> : null}
      </ul>
    </section>
  );
}
