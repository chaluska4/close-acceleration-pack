import type { CalendarTask } from "../../lib/types";
import { TaskRow } from "./TaskRow";

function groupByDay(tasks: CalendarTask[]): Map<number, CalendarTask[]> {
  const groups = new Map<number, CalendarTask[]>();
  for (const task of tasks) {
    const group = groups.get(task.day) ?? [];
    group.push(task);
    groups.set(task.day, group);
  }
  return groups;
}

export function CalendarTimeline({ tasks, currentDay }: { tasks: CalendarTask[]; currentDay: number }) {
  const days = Array.from(groupByDay(tasks).entries()).sort(([a], [b]) => a - b);
  const firstDay = days[0]?.[0];

  return (
    <ol className="flex flex-col gap-3">
      {days.map(([day, dayTasks]) => {
        const flagged = dayTasks.filter((t) => t.status === "Exception" || t.status === "Blocked").length;
        const done = dayTasks.filter((t) => t.status === "Complete").length;
        const open = flagged > 0 || day === currentDay || (currentDay === 0 && day === firstDay);
        return (
          <li key={day}>
            <details open={open} className="rounded-lg border border-[var(--color-border)]">
              <summary className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="disclosure-marker text-[var(--color-ink-muted)]" aria-hidden="true">›</span>
                <span className="text-[15px] font-semibold text-[var(--color-navy)]">
                  Day {day}
                  {day === currentDay ? <span className="ml-2 text-sm font-normal text-[var(--color-accent)]">current</span> : null}
                </span>
                <span className="text-sm text-[var(--color-ink-secondary)]">
                  {dayTasks.length} task{dayTasks.length === 1 ? "" : "s"} · {done} complete
                  {flagged > 0 ? ` · ${flagged} need${flagged === 1 ? "s" : ""} attention` : ""}
                </span>
              </summary>
              <ul className="flex flex-col gap-3 border-t border-[var(--color-border)] p-3 sm:p-4">
                {dayTasks.map((task) => (
                  <TaskRow key={task.task_id} task={task} />
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
