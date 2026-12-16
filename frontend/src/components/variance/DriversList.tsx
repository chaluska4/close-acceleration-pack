import { displayLine } from "../../lib/finding";
import { formatSignedCurrency } from "../../lib/format";
import type { DriverEntry } from "../../lib/types";
import { EmptyState } from "../ui/EmptyState";

interface DriversListProps {
  drivers: DriverEntry[];
  tone: "favorable" | "unfavorable";
}

/** Drivers by their effect on operating income (not the raw expense change). */
export function DriversList({ drivers, tone }: DriversListProps) {
  const toneClass = tone === "favorable" ? "text-[var(--color-good)]" : "text-[var(--color-critical)]";

  if (drivers.length === 0) return <EmptyState message="No material drivers this period." />;
  return (
    <ul className="flex flex-col divide-y divide-[var(--color-border)]">
      {drivers.map((driver) => (
        <li key={driver.line_item} className="flex items-center justify-between gap-3 py-2 text-[15px]">
          <span className="text-[var(--color-ink)]">{displayLine(driver.line_item)}</span>
          <span className={`font-semibold tabular-nums ${toneClass}`}>{formatSignedCurrency(driver.contribution)}</span>
        </li>
      ))}
    </ul>
  );
}
