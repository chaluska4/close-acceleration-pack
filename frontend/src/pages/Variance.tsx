import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Card, CardHeader } from "../components/ui/Card";
import { ComparisonToggle } from "../components/variance/ComparisonToggle";
import { DriversList } from "../components/variance/DriversList";
import { PnlVarianceTable } from "../components/variance/PnlVarianceTable";
import { ReconciliationFooter } from "../components/variance/ReconciliationFooter";
import { WaterfallChart, WaterfallList } from "../components/variance/WaterfallChart";
import { varianceLead } from "../lib/finding";
import { formatCurrency } from "../lib/format";
import { useReport } from "../lib/useReport";
import type { Comparison } from "../lib/types";

export function Variance() {
  const { report } = useReport();
  const variance = report.variance;
  const location = useLocation();
  const jumpToBridge = (location.state as { focus?: string } | null)?.focus === "bridge";
  // "Explain the gap" always opens the budget view, at the bridge.
  const [comparison, setComparison] = useState<Comparison>("budget");
  const bridgeHeading = useRef<HTMLHeadingElement>(null);
  const bridgeCard = useRef<HTMLDivElement>(null);
  const jumpPending = useRef(jumpToBridge);
  const [jumpTick, setJumpTick] = useState(0);
  const active = variance.comparisons[comparison];
  const lead = varianceLead(report, comparison);

  useEffect(() => {
    if (!jumpPending.current || comparison !== "budget") return;
    jumpPending.current = false;
    const card = bridgeCard.current;
    card?.scrollIntoView({ block: "start" });
    bridgeHeading.current?.focus({ preventScroll: true });
    card?.classList.remove("jump-target");
    void card?.offsetWidth; // restart the highlight
    card?.classList.add("jump-target");
  }, [comparison, jumpTick]);

  const showBridge = () => {
    jumpPending.current = true;
    setComparison("budget");
    setJumpTick((t) => t + 1);
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-labelledby="variance-lead-heading" className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-[var(--color-ink-secondary)]">
            {variance.month_label} · Actual vs. {active.label.toLowerCase()}
          </p>
          <ComparisonToggle value={comparison} onChange={setComparison} />
        </div>
        <h2 id="variance-lead-heading" className="mt-2 text-[24px] font-semibold leading-tight tracking-tight text-[var(--color-navy)] sm:text-[30px]">
          {lead[0] ?? `Actual vs. ${active.label}`}
        </h2>
        {lead.slice(1).map((line) => (
          <p key={line} className="mt-2 text-base text-[var(--color-ink)]">{line}</p>
        ))}
        {comparison === "forecast" ? (
          <p className="mt-3 text-[15px] text-[var(--color-ink-secondary)]">
            The bridge explains the gap to budget only.{" "}
            <button type="button" onClick={showBridge} className="font-medium text-[var(--color-accent)] underline">
              View budget bridge
            </button>
          </p>
        ) : null}
      </section>

      {comparison === "budget" ? (
        <div ref={bridgeCard} id="bridge" className="scroll-mt-4 rounded-xl">
          <Card as="section" aria-labelledby="waterfall-heading">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
              <div className="min-w-0">
                <h3 id="waterfall-heading" ref={bridgeHeading} tabIndex={-1} className="text-base font-semibold text-[var(--color-navy)] outline-none">
                  How sales and expenses changed operating income
                </h3>
                <p className="mt-0.5 text-sm text-[var(--color-ink-secondary)]">
                  From budget to actual, {variance.month_label}. Each step is the impact on profit: green raises it, red lowers it.
                  <span className="hidden md:inline"> Axis in thousands of dollars.</span>
                </p>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="hidden md:block" inert>
                <WaterfallChart waterfall={variance.waterfall} />
              </div>
              {/* Phones get the list instead of a crowded chart; on wide screens the
                  same list is the chart's text equivalent, one click away. */}
              <WaterfallList waterfall={variance.waterfall} className="md:hidden" />
              <details className="mt-1 hidden md:block">
                <summary className="text-[15px] font-medium text-[var(--color-accent)]">
                  <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Exact amounts for every step
                </summary>
                <WaterfallList waterfall={variance.waterfall} className="mt-2 max-w-xl" />
              </details>
              <div className="mt-3">
                <ReconciliationFooter
                  reconciliation={variance.waterfall.reconciliation}
                  exactResidual={report.exact?.bridge_residual ?? null}
                />
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      <Card as="section" aria-labelledby="pnl-variance-heading">
        <CardHeader
          title={<span id="pnl-variance-heading">P&amp;L variance</span>}
          subtitle={`Actual vs. ${active.label.toLowerCase()}, ${variance.month_label}`}
        />
        <div className="p-4 sm:p-5">
          <PnlVarianceTable comparison={active} />
          <p className="mt-3 text-sm text-[var(--color-ink-secondary)]">
            A line is marked <strong className="font-semibold">Material</strong> when it is off by more than{" "}
            {(variance.threshold_pct * 100).toFixed(0)}% or more than {formatCurrency(variance.threshold_abs)}. N/M (not meaningful)
            replaces a percent that would mislead, for example when profit changes sign. These thresholds are model assumptions.
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="favorable-drivers-heading">
          <CardHeader
            title={<span id="favorable-drivers-heading">Raised operating income</span>}
            subtitle={`Largest material effects vs. ${active.label.toLowerCase()}`}
          />
          <div className="px-5 py-3">
            <DriversList drivers={active.top_favorable} tone="favorable" />
          </div>
        </Card>
        <Card as="section" aria-labelledby="unfavorable-drivers-heading">
          <CardHeader
            title={<span id="unfavorable-drivers-heading">Lowered operating income</span>}
            subtitle={`Largest material effects vs. ${active.label.toLowerCase()}`}
          />
          <div className="px-5 py-3">
            <DriversList drivers={active.top_unfavorable} tone="unfavorable" />
          </div>
        </Card>
      </div>
    </div>
  );
}
