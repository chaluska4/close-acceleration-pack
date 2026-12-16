import { Badge } from "../ui/Badge";
import { controlStatusStyle } from "../../lib/status";
import type { ControlRow } from "../../lib/types";

const CATEGORY_CLASS: Record<ControlRow["category"], string> = {
  Completeness: "bg-slate-100 text-slate-600",
  Accuracy: "bg-[var(--color-accent-light)] text-[var(--color-accent)]",
  Authorization: "bg-amber-50 text-amber-700",
};

function FullTable({ controls }: { controls: ControlRow[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Controls log table (scrolls sideways on small screens)">
      <table className="w-full min-w-[780px] text-sm">
        <caption className="sr-only">
          Controls log with category, process area, status, evidence retained, and follow-up action
        </caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-left text-sm text-[var(--color-ink-muted)]">
            <th scope="col" className="py-2 pr-4 font-semibold">
              Control
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Category
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Process Area
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Status
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Evidence Retained
            </th>
            <th scope="col" className="py-2 pl-0 font-semibold">
              Follow-up Action
            </th>
          </tr>
        </thead>
        <tbody>
          {controls.map((control) => {
            const style = controlStatusStyle(control.status);
            return (
              <tr key={control.control_id} id={`control-${control.control_id}`} tabIndex={-1} className="scroll-mt-24 outline-none border-b border-[var(--color-border)] align-top last:border-0">
                <th scope="row" className="py-3 pr-4 text-left font-medium text-[var(--color-navy)]">
                  {control.control_id}
                </th>
                <td className="py-3 pr-4">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${CATEGORY_CLASS[control.category]}`}>
                    {control.category}
                  </span>
                </td>
                <td className="py-3 pr-4 text-[var(--color-ink-secondary)]">{control.process_area}</td>
                <td className="py-3 pr-4">
                  <Badge className={style.badgeClass} dotClassName={style.dotClass}>
                    {style.label}
                  </Badge>
                </td>
                <td className="max-w-xs py-3 pr-4 text-sm text-[var(--color-ink-secondary)]">{control.evidence_ref}</td>
                <td className="max-w-xs py-3 pl-0 text-sm text-[var(--color-ink-secondary)]">
                  {control.exception_remediation}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Phones: control, area, status and follow-up by default (no sideways scrolling). */
function CompactList({ controls }: { controls: ControlRow[] }) {
  return (
    <ul className="flex flex-col divide-y divide-[var(--color-border)]">
      {controls.map((control) => {
        const style = controlStatusStyle(control.status);
        return (
          <li key={control.control_id} id={`control-${control.control_id}-m`} tabIndex={-1} className="scroll-mt-24 py-3 outline-none">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0">
                <span className="font-semibold text-[var(--color-navy)]">{control.control_id}</span>{" "}
                <span className="text-[var(--color-ink-secondary)]">· {control.process_area}</span>
              </p>
              <Badge className={style.badgeClass} dotClassName={style.dotClass}>{style.label}</Badge>
            </div>
            <details className="mt-1 text-sm text-[var(--color-ink-secondary)]">
              <summary className="font-medium text-[var(--color-accent)]">
                <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Evidence and follow-up
              </summary>
              <p className="mt-1">{control.evidence_ref}</p>
              <p className="mt-1"><strong className="font-semibold">Follow-up:</strong> {control.exception_remediation}</p>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export function ControlsTable({ controls }: { controls: ControlRow[] }) {
  return (
    <>
      <div className="hidden md:block">
        <FullTable controls={controls} />
      </div>
      <div className="md:hidden">
        <CompactList controls={controls} />
      </div>
    </>
  );
}
