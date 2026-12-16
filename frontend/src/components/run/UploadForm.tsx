import { useId, useRef, useState, type DragEvent } from "react";
import { MAX_FILE_BYTES } from "../../lib/api";
import type { FileStatus } from "../../lib/useReport";
import { useReport } from "../../lib/useReport";
import { buttonPrimary, buttonSecondary } from "./buttons";

const UPLOAD_DISCLOSURE =
  "Use fictional data only. This file is sent to a server for processing. Do not upload confidential information.";

function formatBytes(n: number): string {
  if (n >= 1024 * 1024 && n % (1024 * 1024) === 0) return `${n / (1024 * 1024)} MiB`;
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
}

/** What is known about the selected file. Only "selected" claims "not sent". */
const FILE_STATUS_TEXT: Record<FileStatus, string> = {
  selected: "Selected · not sent",
  checking: "Sending to be checked…",
  checked: "File checked",
  rejected: "Rejected · needs changes",
  check_failed: "Check did not complete",
  cancelled: "Check cancelled",
  generating: "Generating reports…",
  generated: "Reports generated from this file",
  generate_failed: "Generation did not complete",
};

const CAN_CHECK = new Set<FileStatus>(["selected", "check_failed", "cancelled"]);

/** Choose a file (kept local), check it (sent), review the preview, then
 * generate. The fictional-data warning sits beside the action that sends. */
export function UploadForm() {
  const { state, actions, busy } = useReport();
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const { file, fileStatus, preview } = state;

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const dropped = e.dataTransfer.files[0];
    if (dropped) actions.selectFile(dropped);
  };
  const choose = () => inputRef.current?.click();

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <p
        role="note"
        id={`${uid}-disclosure`}
        className="rounded-md border border-[var(--color-warning)]/40 bg-[var(--color-warning-bg)] px-3 py-2 text-sm font-medium text-[var(--color-ink)]"
      >
        {UPLOAD_DISCLOSURE}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a CSV or Excel file"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          e.target.value = ""; // allow picking the same file again
          if (picked) actions.selectFile(picked);
        }}
      />

      {file === null ? (
        <>
          <div
            onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm ${
              dragging ? "border-[var(--color-accent)] bg-[var(--color-accent-light)]" : "border-[var(--color-border)] bg-white"
            }`}
          >
            <p className="text-[var(--color-ink-secondary)]">Drag a .csv or .xlsx file here, or</p>
            <button type="button" className={buttonSecondary} onClick={choose} disabled={busy}>
              Choose a file
            </button>
            <p className="text-sm text-[var(--color-ink-muted)]">
              Choosing a file does not send it. Up to {formatBytes(MAX_FILE_BYTES)}.
            </p>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span className="text-[var(--color-ink-secondary)]">Start from a template:</span>
            <a className="text-[var(--color-accent)] underline" href={`${import.meta.env.BASE_URL}templates/beacon-baseline.xlsx`} download>
              Excel template (.xlsx)
            </a>
            <a className="text-[var(--color-accent)] underline" href={`${import.meta.env.BASE_URL}templates/beacon-baseline.csv`} download>
              CSV template (.csv)
            </a>
          </p>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-white px-4 py-3 text-sm">
            <p className="min-w-0 break-all text-[var(--color-navy)]">
              <span className="font-medium">{file.name}</span>{" "}
              <span className="text-[var(--color-ink-muted)]">({formatBytes(file.size)})</span>
              {fileStatus ? (
                <span className="ml-2 inline-block rounded-full bg-[var(--color-surface-muted)] px-2 py-0.5 text-sm font-medium text-[var(--color-ink-secondary)]">
                  {FILE_STATUS_TEXT[fileStatus]}
                </span>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              {fileStatus && CAN_CHECK.has(fileStatus) ? (
                <button
                  type="button"
                  className={buttonPrimary}
                  onClick={actions.check}
                  disabled={busy}
                  aria-describedby={`${uid}-disclosure`}
                >
                  Check file
                </button>
              ) : null}
              <button type="button" className={buttonSecondary} onClick={choose} disabled={busy}>
                Change file
              </button>
              <button type="button" className={buttonSecondary} onClick={() => actions.selectFile(null)} disabled={busy}>
                Remove
              </button>
            </div>
          </div>

          {preview ? (
            <div className="rounded-lg border border-[var(--color-good)]/30 bg-white p-4">
              <p className="text-sm font-semibold text-[var(--color-good)]">File checked. No issues found.</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <div><dt className="text-[var(--color-ink-muted)]">Period</dt><dd className="font-medium tabular-nums">{preview.period_span}</dd></div>
                <div><dt className="text-[var(--color-ink-muted)]">Rows</dt><dd className="font-medium tabular-nums">{preview.row_count}</dd></div>
                <div><dt className="text-[var(--color-ink-muted)]">Currency</dt><dd className="font-medium">{preview.currency}</dd></div>
                <div><dt className="text-[var(--color-ink-muted)]">Format</dt><dd className="font-medium">{preview.source_format.toUpperCase()}</dd></div>
              </dl>
              {preview.warnings.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[var(--color-ink-secondary)]">
                  {preview.warnings.map((w) => <li key={w.code}>{w.message}</li>)}
                </ul>
              ) : null}
              <button
                type="button"
                className={`${buttonPrimary} mt-3`}
                onClick={actions.generate}
                disabled={busy}
                aria-describedby={`${uid}-disclosure`}
              >
                Generate reports
              </button>
            </div>
          ) : null}
        </div>
      )}

      <details className="text-sm">
        <summary className="font-medium text-[var(--color-navy)]">
          <span className="disclosure-marker mr-1" aria-hidden="true">›</span>What the file must look like
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--color-ink-secondary)]">
          <li>One row per month, January to December of a single year, in US dollars.</li>
          <li>
            23 columns, matched by name (any order): <code>period</code> (text, YYYY-MM),{" "}
            <code>units_sold</code> (whole units), then for each of <code>actual_</code>, <code>budget_</code>,{" "}
            <code>forecast_</code>: <code>revenue</code>, <code>cogs</code>, <code>salaries</code>,{" "}
            <code>marketing</code>, <code>facilities</code>, <code>professional_services</code>, <code>other</code>.
          </li>
          <li>Plain numbers only, up to two decimals, no symbols, commas or formulas. Enter costs as positive spend; revenue must be above zero.</li>
          <li>Excel: one visible worksheet named <code>Data</code>, headers in row 1. CSV: UTF-8, comma separated.</li>
          <li>Nothing is guessed or filled in: a problem is reported with its row and column, and no reports are produced until it is fixed.</li>
          <li>The forecast is used as supplied; its creation date can't be verified from the file.</li>
        </ul>
      </details>
    </div>
  );
}
