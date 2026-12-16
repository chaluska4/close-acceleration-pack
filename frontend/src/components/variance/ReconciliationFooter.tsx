import { formatDifference, formatExactDollars, isZeroToTheCent } from "../../lib/format";
import type { WaterfallReconciliation } from "../../lib/types";

/** One line when the engine's check passed; a prominent warning otherwise.
 * A generated run is judged on the engine's exact residual; the prebuilt
 * sample on its stored difference, to the cent. */
export function ReconciliationFooter({
  reconciliation,
  exactResidual,
}: {
  reconciliation: WaterfallReconciliation;
  exactResidual?: string | null;
}) {
  const reconciles = exactResidual ? exactResidual === "0.00" : isZeroToTheCent(reconciliation.difference);
  const difference = exactResidual ? formatExactDollars(exactResidual) : formatDifference(reconciliation.difference);

  if (reconciles) {
    return (
      <p className="text-[15px] text-[var(--color-ink-secondary)]">
        <span className="font-medium text-[var(--color-good)]" aria-hidden="true">✓ </span>
        All changes accounted for · Difference <span className="tabular-nums">{difference}</span>
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-md border border-[var(--color-critical)]/40 bg-[var(--color-critical-bg)] px-3 py-2 text-[15px] font-semibold text-[var(--color-critical)]">
      The bridge does not reconcile: difference <span className="tabular-nums">{difference}</span>. Do not rely on this bridge until it is explained.
    </p>
  );
}
