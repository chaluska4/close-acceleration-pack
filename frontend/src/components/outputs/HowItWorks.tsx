import { formatGeneratedAt } from "../../lib/format";

interface PipelineStep {
  label: string;
  detail: string;
}

const STEPS: PipelineStep[] = [
  { label: "Monthly data", detail: "12 months of actual, budget and forecast P&L, plus units sold" },
  { label: "Checks", detail: "Every value validated; any problem reported by row and column" },
  { label: "Calculation", detail: "Variance, KPIs, controls and close plan from one Python engine" },
  { label: "Reports", detail: "This app and three Excel workbooks, with the same numbers" },
];

const POINTS = [
  "The app and the downloadable workbooks come from the same calculation, not two separate sources.",
  "The operating income bridge is checked independently to the cent; if it does not reconcile, no report is produced.",
  "An uploaded file is processed by the report service and not saved by it. Generated workbooks are held only in this browser tab.",
  "All data is fictional and synthetic.",
];

export function HowItWorks({ generatedAt, mode }: { generatedAt: string; mode: "sample" | "generated" }) {
  return (
    <div className="border-t border-[var(--color-border)] p-5 sm:px-6">
      <ol className="flex flex-col gap-2 lg:flex-row lg:items-stretch lg:gap-2">
        {STEPS.map((step, index) => (
          <li key={step.label} className="flex flex-1 items-center gap-2">
            <div className="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--color-navy)]">
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-navy)] text-[11px] font-bold text-white"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                {step.label}
              </p>
              <p className="mt-1 pl-7 text-sm text-[var(--color-ink-secondary)]">{step.detail}</p>
            </div>
            {index < STEPS.length - 1 ? (
              <span
                className="hidden shrink-0 text-lg text-[var(--color-ink-muted)] lg:inline"
                aria-hidden="true"
              >
                →
              </span>
            ) : null}
          </li>
        ))}
      </ol>

      <ul className="mt-5 flex flex-col gap-2">
        {POINTS.map((point) => (
          <li key={point} className="flex gap-2 text-sm text-[var(--color-ink-secondary)]">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ul>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className={`rounded-lg border p-4 ${mode === "sample" ? "border-[var(--color-navy)]" : "border-[var(--color-border)]"}`}>
          <p className="text-sm font-semibold text-[var(--color-navy)]">
            Prebuilt sample {mode === "sample" ? <span className="font-normal text-[var(--color-accent)]">· showing now</span> : null}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-secondary)]">
            The Beacon dataset was calculated ahead of time, so it opens instantly. Its Day 1–5 close story is simulated.
          </p>
        </div>
        <div className={`rounded-lg border p-4 ${mode === "generated" ? "border-[var(--color-navy)]" : "border-[var(--color-border)]"}`}>
          <p className="text-sm font-semibold text-[var(--color-navy)]">
            Generated report {mode === "generated" ? <span className="font-normal text-[var(--color-accent)]">· showing now</span> : null}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-secondary)]">
            The file is checked, then every figure is recalculated and three new workbooks are produced, each stamped
            with a run reference. The service does not save the file. The checklist starts as a fresh, not-started plan,
            and controls with no evidence show as Not assessed.
          </p>
        </div>
      </div>

      <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
        {mode === "sample" ? "Last generated" : "This report generated"}:{" "}
        <span className="font-medium text-[var(--color-ink-secondary)]">{formatGeneratedAt(generatedAt)}</span>
      </p>
    </div>
  );
}
