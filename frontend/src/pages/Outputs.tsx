import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../design/icons";
import { T } from "../design/tokens";
import { useToast } from "../design/toastContext";
import { PageBand } from "../design/ui";
import { btn } from "../design/styles";
import { formatCurrency, formatGeneratedAt } from "../lib/format";
import { closeState, metrics, reportList, waterfallSteps as steps, zipName } from "../lib/insights";
import { describeReport, type Report } from "../lib/report";
import { useReport } from "../lib/useReport";
import { buildZip } from "../lib/zip";

const signed = (n: number | null) => (n === null ? "N/M" : `${n < 0 ? "−" : n > 0 ? "+" : ""}${formatCurrency(Math.abs(n))}`);

function kb(bytes: number | null): string | null {
  return bytes === null ? null : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Byte sizes: generated files carry theirs; the prebuilt sample's static
 * workbooks are sized from the server's Content-Length (never guessed). */
function useSizes(r: Report): Record<string, number | null> {
  const [fetched, setFetched] = useState<Record<string, number | null>>({});
  useEffect(() => {
    let live = true;
    const unknown = r.downloads.filter((d) => d.bytes === null);
    Promise.all(unknown.map(async (d) => {
      try {
        const res = await fetch(d.href, { method: "HEAD", cache: "no-store" });
        const n = Number(res.headers.get("content-length"));
        return [d.href, res.ok && n > 0 ? n : null] as const;
      } catch { return [d.href, null] as const; }
    })).then((pairs) => { if (live && pairs.length) setFetched((s) => ({ ...s, ...Object.fromEntries(pairs) })); });
    return () => { live = false; };
  }, [r]);
  return Object.fromEntries(r.downloads.map((d) => [d.name, d.bytes ?? fetched[d.href] ?? null]));
}

export function Outputs() {
  const { report, state } = useReport();
  const id = describeReport(report);
  const generated = report.mode === "generated";
  const files = reportList(report);
  const sizes = useSizes(report);
  const notify = useToast();
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const downloadAll = async () => {
    setZipping(true);
    setZipError(null);
    try {
      const entries = await Promise.all(files.map(async (f) => {
        const res = await fetch(f.href);
        if (!res.ok) throw new Error(f.name);
        return { name: f.name, bytes: new Uint8Array(await res.arrayBuffer()) };
      }));
      const url = URL.createObjectURL(new Blob([buildZip(entries) as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = zipName(report);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      notify(`Downloaded ${a.download} · ${entries.length} workbooks`);
    } catch {
      setZipError("The ZIP could not be built. Download the workbooks one at a time instead.");
    } finally {
      setZipping(false);
    }
  };

  return (
    <>
      <PageBand
        titleId="outputs-heading"
        eyebrow={`${id.period} · Reports`}
        title={`${id.period} Financial Reporting Package`}
        aside={
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[13.5px] sm:p-5 lg:mt-7">
            <div><dt className="text-on-dark-3">Reporting period</dt><dd className="mt-0.5 font-medium">{id.period}</dd></div>
            <div><dt className="text-on-dark-3">State</dt><dd className="mt-0.5 font-medium">{id.status}</dd></div>
            <div><dt className="text-on-dark-3">{generated ? "Run reference" : "Source"}</dt><dd className={`mt-0.5 font-medium ${generated ? "font-mono" : ""}`}>{generated ? report.runId : "Beacon sample"}</dd></div>
            <div><dt className="text-on-dark-3">{generated ? "Generated" : "Prepared"}</dt><dd className="mt-0.5 font-medium">{formatGeneratedAt(report.generatedAt)}</dd></div>
          </dl>
        }
      >
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-on-dark-2">
          A KPI dashboard, variance analysis and close checklist {generated ? (report.kind === "upload" ? "generated from your file" : report.kind === "revised" ? "regenerated with the simulated marketing invoice" : "generated from the Beacon example") : "prebuilt from the Beacon sample"}, using the source report. What-if scenarios stay separate.
        </p>
        {report.kind === "revised" && state.comparison ? (
          <p className="mt-3 max-w-2xl text-[14px] text-on-dark-3">
            The original and revised figures are compared on the <Link to="/scenarios?example=invoice" className="font-medium text-on-dark-2 underline underline-offset-4 hover:text-white">Scenarios page</Link>.
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={downloadAll} disabled={zipping || files.length === 0} className={btn.gold}>
            <Icon name="download" size={17} />{zipping ? "Preparing ZIP…" : "Download all (.zip)"}
          </button>
          <span className="text-[13px] text-on-dark-3">{files.length} Excel files, unchanged inside one ZIP</span>
        </div>
        {zipError ? <p role="alert" className="mt-3 text-[14px] text-neg-dark">{zipError}</p> : null}
      </PageBand>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">
        <ul className="relative z-10 -mt-12 grid grid-cols-1 gap-5 sm:-mt-14 md:grid-cols-3" aria-label="Workbooks">
          {files.map((f) => (
            <li key={f.name} className="card flex min-w-0 flex-col overflow-hidden">
              <Cover name={f.name} report={report} />
              <div className="flex flex-1 flex-col p-5">
                <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{f.title}</h2>
                <p className="mt-1 flex-1 text-[14px] leading-snug text-ink-2">{f.purpose}</p>
                <p className="mt-3 text-[12.5px] text-ink-3">
                  <span className="font-mono">{f.name}</span>
                  {kb(sizes[f.name] ?? null) ? ` · ${kb(sizes[f.name] ?? null)}` : ""}
                </p>
                <a href={f.href} download={f.name} onClick={() => notify(`Downloading ${f.name}`)} className={`${btn.primary} mt-4 w-full`}>
                  <Icon name="download" size={17} />Download {f.title} (.xlsx)
                </a>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-6 flex items-start gap-2 rounded-xl border border-line bg-white px-4 py-3 text-[13.5px] text-ink-2">
          <Icon name="info" size={17} className="mt-px shrink-0 text-ink-3" />
          {generated
            ? "These files were created for this run and exist only in this browser tab. Refreshing the page returns to the sample, so download what you need first."
            : <span>Prebuilt from the synthetic Beacon sample. <Link to="/import" className="font-medium text-brand underline-offset-4 hover:underline">Generate reports from your own file</Link></span>}
        </p>
      </div>
    </>
  );
}

/** A miniature drawn from this report's own figures, labelled as a summary
 * (not a picture of the spreadsheet). Uploads get their own numbers. */
function Cover({ name, report }: { name: string; report: Report }) {
  const label = <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-on-dark-4">Report summary</p>;
  const shell = "on-dark h-44 bg-exec px-5 pb-4 pt-4 text-white";
  if (name === "variance_analysis.xlsx") {
    const S = steps(report.variance.waterfall);
    const vals = S.flatMap((s) => [s.from, s.to, 0]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo || 1)) * 84;
    const bw = 100 / S.length;
    return (
      <div className={shell}>
        {label}
        <p className="mt-1 text-[13px] text-on-dark-2">Operating income vs. budget · {signed(report.variance.waterfall.reconciliation.oi_variance)}</p>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-2 h-[88px] w-full" aria-hidden="true">
          {S.map((s, i) => (
            <rect key={s.key} x={i * bw + bw * 0.18} width={bw * 0.64} y={y(Math.max(s.from, s.to))} height={Math.max(0.8, Math.abs(y(s.from) - y(s.to)))} rx={0.8}
              fill={s.total ? "#C9D1DE" : s.value >= 0 ? T.posDark : T.negDark} />
          ))}
        </svg>
      </div>
    );
  }
  if (name === "kpi_dashboard.xlsx") {
    const M = metrics(report);
    const spark = M[0]?.spark ?? [];
    const min = Math.min(...spark), max = Math.max(...spark);
    const d = spark.map((v, i) => `${i ? "L" : "M"}${(i / Math.max(1, spark.length - 1)) * 100},${30 - ((v - min) / (max - min || 1)) * 26}`).join(" ");
    return (
      <div className={shell}>
        {label}
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
          {M.map((m) => (
            <div key={m.key} className="min-w-0">
              <dt className="truncate text-[11.5px] text-on-dark-3">{m.label}</dt>
              <dd className={`text-[15px] font-semibold tabular-nums ${m.delta.favorable ? "" : "text-neg-dark"}`}>{m.value}</dd>
            </div>
          ))}
        </dl>
        {spark.length > 1 ? (
          <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-1.5 h-6 w-full" aria-hidden="true">
            <path d={d} fill="none" stroke={T.gold} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
      </div>
    );
  }
  const C = closeState(report);
  const cs = C.controls;
  return (
    <div className={shell}>
      {label}
      <p className="mt-1 text-[13px] text-on-dark-2">{C.summary.tasks_complete} of {C.summary.tasks_total} tasks · {cs.controls_effective} of {cs.controls_total} controls effective</p>
      <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
        {C.days.map((d) => (
          <div key={d.day} className="rounded-md bg-white/[0.06] p-1.5">
            <p className="text-[10.5px] text-on-dark-3">Day {d.day}</p>
            <div className="mt-1 space-y-1">
              {d.tasks.map((t) => (
                <span key={t.task_id} className="block h-1.5 rounded-full" style={{ background: t.status === "Complete" ? "#C9D1DE" : t.status === "Exception" || t.status === "Blocked" ? T.negDark : "rgba(255,255,255,0.18)" }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-1.5 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
        <span className="bg-[#C9D1DE]" style={{ flex: cs.controls_effective }} />
        <span className="bg-neg-dark" style={{ flex: cs.controls_exception }} />
        <span className="bg-white/20" style={{ flex: cs.controls_not_assessed }} />
      </div>
    </div>
  );
}
