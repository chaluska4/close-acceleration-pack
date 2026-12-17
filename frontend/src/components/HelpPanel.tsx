import { Sheet } from "../design/ui";
import { Icon } from "../design/icons";
import { useReport } from "../lib/useReport";

const STEPS = [
  { label: "Monthly data", detail: "Twelve months of actual, budget and forecast P&L, plus units sold." },
  { label: "Checks", detail: "Every value is validated; a problem is reported by row and column, and nothing is guessed." },
  { label: "Calculation", detail: "Variance, KPIs, controls and the close plan come from one Python engine." },
  { label: "Reports", detail: "This workspace and three Excel workbooks, carrying the same numbers." },
];

const POINTS = [
  "Reports come from the same engine as the Excel files. Scenarios model a single month locally, without changing the close or its workbooks.",
  "The operating income bridge is reconciled to the cent. If it does not reconcile, no report is produced.",
  "An uploaded file is processed by the report service and not saved by it. Generated workbooks exist only in this browser tab.",
  "Materiality (more than 5% or $10,000) and the 200 bps cost-of-sales check are model assumptions for this demo, not approved policies.",
  "The forecast is used as supplied; when it was prepared can't be verified from the data.",
];

/** How it works and About, from the sidebar. */
export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { report, liveEnabled } = useReport();
  return (
    <Sheet open={open} onClose={onClose} title="How it works" labelId="help-heading">
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.label} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-white" aria-hidden="true">{i + 1}</span>
            <span className="min-w-0 text-[14px]">
              <span className="block font-semibold">{s.label}</span>
              <span className="block leading-snug text-ink-2">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>

      <ul className="mt-6 space-y-2.5 border-t border-line-2 pt-5 text-[13.5px] leading-relaxed text-ink-2">
        {POINTS.map((p) => (
          <li key={p} className="flex gap-2.5">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" aria-hidden="true" />{p}
          </li>
        ))}
      </ul>

      <div className="mt-6 grid gap-3 border-t border-line-2 pt-5 text-[13.5px]">
        <div className={`rounded-xl border p-3.5 ${report.mode === "sample" ? "border-brand" : "border-line"}`}>
          <p className="font-semibold">Prebuilt sample{report.mode === "sample" ? <span className="font-normal text-gold-ink"> · showing now</span> : null}</p>
          <p className="mt-1 leading-relaxed text-ink-2">Calculated ahead of time from the synthetic Beacon dataset, so it opens instantly. Its Day 1–5 close story is simulated.</p>
        </div>
        <div className={`rounded-xl border p-3.5 ${report.mode === "generated" ? "border-brand" : "border-line"}`}>
          <p className="font-semibold">Generated report{report.mode === "generated" ? <span className="font-normal text-gold-ink"> · showing now</span> : null}</p>
          <p className="mt-1 leading-relaxed text-ink-2">
            Every figure is recalculated and three new workbooks are produced, each stamped with a run reference. The checklist starts as a fresh,
            not-started plan, and controls with no evidence show as Not assessed.
            {liveEnabled ? null : " This deployment shows the prebuilt sample only."}
          </p>
        </div>
      </div>

      <div className="mt-6 border-t border-line-2 pt-5">
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-ink-3">About</h3>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
          Close Acceleration Pack is a portfolio project by <span className="font-medium text-ink">Colin Haluska</span>, Corporate Finance &amp; FP&amp;A.
          All data is synthetic and fictional.
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
          <a className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline sm:min-h-0" href="https://colinhaluska.com" target="_blank" rel="noreferrer">
            colinhaluska.com<Icon name="external" size={14} /><span className="sr-only">(opens in a new tab)</span>
          </a>
          <a className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline sm:min-h-0" href={report.meta.github_url} target="_blank" rel="noreferrer">
            Source on GitHub<Icon name="external" size={14} /><span className="sr-only">(opens in a new tab)</span>
          </a>
        </p>
      </div>
    </Sheet>
  );
}
