import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { buildFinding } from "../../lib/finding";
import { describeReport, type Report } from "../../lib/report";
import { formatDifference, formatExactDollars } from "../../lib/format";
import { useReport } from "../../lib/useReport";
import { buttonPrimary, buttonQuiet, buttonSecondary } from "../run/buttons";
import { RunStatus } from "../run/RunStatus";
import { UploadForm } from "../run/UploadForm";

// The last generated run whose heading received focus, so returning to the
// Overview later does not move focus again.
let lastFocusedRun: string | null = null;

function exactRows(report: Report): { label: string; value: string }[] {
  const budget = report.variance.comparisons.budget.rows;
  const actual = (line: string) => budget.find((r) => r.line_item === line)?.actual ?? null;
  const cents = (n: number | null) => (n === null ? "N/M" : formatDifference(n));
  const e = report.exact;
  const w = report.variance.waterfall;
  return [
    { label: "Actual operating income", value: e ? formatExactDollars(e.actual_oi) : cents(w.actual_oi) },
    { label: "Budget operating income", value: e ? formatExactDollars(e.budget_oi) : cents(w.budget_oi) },
    { label: "Actual minus budget", value: e ? formatExactDollars(e.oi_variance) : cents(w.reconciliation.oi_variance) },
    { label: "Actual gross profit", value: e ? formatExactDollars(e.gross_profit) : cents(actual("Gross Profit")) },
    { label: "Actual sales", value: cents(actual("Revenue")) },
    { label: "Bridge difference", value: e ? formatExactDollars(e.bridge_residual) : formatDifference(w.reconciliation.difference) },
  ];
}

const explainLink = (
  <Link to="/variance" state={{ focus: "bridge" }} className={buttonPrimary}>
    Explain the gap <span aria-hidden="true">→</span>
  </Link>
);

/** The Overview lead: the month's finding in one place for every state,
 * with the next action beside it. */
export function FindingCard() {
  const { report, state, actions, busy, liveEnabled } = useReport();
  const finding = buildFinding(report);
  const identity = describeReport(report);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // A newly generated report: focus its heading (once). The revised example
  // leads with its comparison, which takes focus instead.
  useEffect(() => {
    if (report.mode !== "generated" || report.runId === lastFocusedRun) return;
    lastFocusedRun = report.runId;
    if (report.kind !== "revised") headingRef.current?.focus();
  }, [report]);

  const sample = report.kind === "sample";
  const showLauncher = liveEnabled && !busy && (sample || launcherOpen);
  // A file that already produced the report on screen is spent: opening the
  // upload again starts from an empty form rather than a hidden one.
  const toggleUpload = () => {
    if (!uploadOpen && state.fileStatus === "generated") actions.selectFile(null);
    setUploadOpen((v) => !v);
  };
  const scenario = () => {
    setConfirmSwitch(false);
    actions.runExample("marketing");
  };

  return (
    <section aria-labelledby="finding-heading" className="rounded-xl border border-[var(--color-border)] bg-white p-5 shadow-sm sm:p-6">
      <p className="text-sm font-medium text-[var(--color-ink-secondary)]">
        {identity.period} · What changed this month
      </p>
      <h2
        id="finding-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-[var(--color-navy)] outline-none sm:text-[34px]"
      >
        {finding.headline}
      </h2>
      {finding.sentences.length > 0 ? (
        <ul className="mt-3 space-y-1 text-base leading-relaxed text-[var(--color-ink)]">
          {finding.sentences.map((s) => <li key={s}>{s}</li>)}
        </ul>
      ) : null}
      {finding.nextStep ? (
        <p className="mt-3 border-l-4 border-l-[var(--color-accent)] pl-3 text-base text-[var(--color-ink)]">
          <strong className="font-semibold text-[var(--color-navy)]">Next step:</strong> {finding.nextStep}{" "}
          <span className="text-[var(--color-ink-secondary)]">A place to look, not an established cause.</span>
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3">
        {sample && liveEnabled ? (
          <p className="text-[15px] text-[var(--color-ink-secondary)]">
            Generate a dashboard, variance analysis and close checklist from monthly financial data.
          </p>
        ) : null}

        {!busy ? (
          <div className="flex flex-wrap items-center gap-2">
            {sample && liveEnabled ? (
              <>
                <button type="button" className={buttonPrimary} onClick={() => actions.runExample("baseline")}>
                  Run example
                </button>
                <button
                  type="button"
                  className={buttonSecondary}
                  aria-expanded={uploadOpen}
                  onClick={toggleUpload}
                >
                  Upload file
                </button>
                <Link to="/variance" state={{ focus: "bridge" }} className={buttonQuiet}>
                  Explain the gap <span aria-hidden="true">→</span>
                </Link>
              </>
            ) : (
              <>
                {explainLink}
                {report.kind === "example" && liveEnabled ? (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <button type="button" className={buttonSecondary} onClick={scenario}>
                      Simulate a $1,000 marketing invoice
                    </button>
                    <span className="text-sm text-[var(--color-ink-muted)]">Beacon example only</span>
                  </span>
                ) : null}
                {liveEnabled ? (
                  <button
                    type="button"
                    className={buttonQuiet}
                    aria-expanded={launcherOpen}
                    onClick={() => { setLauncherOpen((v) => !v); setUploadOpen(false); setConfirmSwitch(false); }}
                  >
                    New report
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {showLauncher && !sample ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--color-surface-muted)] p-3">
            <button type="button" className={buttonPrimary} onClick={() => actions.runExample("baseline")}>
              Run example
            </button>
            <button type="button" className={buttonSecondary} aria-expanded={uploadOpen} onClick={toggleUpload}>
              Upload file
            </button>
            {report.kind === "upload" ? (
              <button type="button" className={buttonSecondary} aria-expanded={confirmSwitch} onClick={() => setConfirmSwitch((v) => !v)}>
                Simulate a $1,000 marketing invoice
              </button>
            ) : null}
          </div>
        ) : null}

        {confirmSwitch && !busy ? (
          <div className="rounded-lg border border-[var(--color-border)] bg-white p-3 text-[15px]">
            <p>
              The invoice simulation uses the built-in Beacon example, not your uploaded file. Your file is not changed.
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" className={buttonPrimary} onClick={scenario}>
                Switch to the Beacon example
              </button>
              <button type="button" className={buttonSecondary} onClick={() => setConfirmSwitch(false)}>
                Keep my report
              </button>
            </div>
          </div>
        ) : null}

        <RunStatus />

        {liveEnabled && (uploadOpen || (state.file !== null && (sample || launcherOpen))) && !(state.fileStatus === "generated") ? (
          <UploadForm />
        ) : null}
      </div>

      <details className="mt-5 border-t border-[var(--color-border)] pt-4 text-[15px]">
        <summary className="font-medium text-[var(--color-navy)]">
          <span className="disclosure-marker mr-1" aria-hidden="true">›</span>Exact amounts and method
        </summary>
        <dl className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {exactRows(report).map((r) => (
            <div key={r.label} className="flex justify-between gap-3 border-b border-[var(--color-border)] py-1">
              <dt className="text-[var(--color-ink-secondary)]">{r.label}</dt>
              <dd className="font-medium tabular-nums text-[var(--color-navy)]">{r.value}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[var(--color-ink-secondary)]">
          <li>
            A variance is called material when it is more than 5% or more than $10,000 (no percent is shown on a base under $1,000); the
            cost-of-sales check flags a gap of more than 200 bps. These are model assumptions for this demo, not policies you approved.
          </li>
          <li>The forecast is used as supplied; when it was prepared can't be verified from the data.</li>
          <li>Also from the analysis: {report.insights.risk_action}</li>
        </ul>
      </details>
    </section>
  );
}
