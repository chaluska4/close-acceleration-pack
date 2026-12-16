import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { T } from "../../design/tokens";
import { formatCurrency, formatCurrencyK, formatPercent } from "../../lib/format";
import { grossProfitMonth, niceScale, series, chartTitle, type MetricKey, type Pt } from "../../lib/insights";
import type { Report } from "../../lib/report";

type SeriesKey = "actual" | "budget" | "forecast" | "target";
const STYLE: Record<SeriesKey, { name: string; color: string; dash?: string; width: number }> = {
  actual: { name: "Actual", color: T.brand, width: 2.75 },
  budget: { name: "Budget", color: T.budget, dash: "7 5", width: 1.75 },
  forecast: { name: "Forecast", color: T.forecast, dash: "1.5 4.5", width: 2.25 },
  target: { name: "KPI target", color: T.goldGraphic, dash: "7 5", width: 1.5 },
};

function Swatch({ k }: { k: SeriesKey }) {
  const s = STYLE[k];
  return (
    <svg width="26" height="10" aria-hidden="true" className="shrink-0">
      <line x1="1" y1="5" x2="25" y2="5" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
    </svg>
  );
}

export function PerformanceChart({ report, metric }: { report: Report; metric: MetricKey }) {
  if (metric === "gross_profit") return <GrossProfitBars report={report} />;
  const data = series(report, metric);
  if (data.length === 0) return null;
  const pct = metric !== "revenue";
  const keys: SeriesKey[] = pct ? ["actual", "target"] : ["actual", "budget", "forecast"];
  const fmt = (v: number) => (pct ? formatPercent(v) : formatCurrency(v));
  const last = data[data.length - 1];
  const month = report.meta.current_period_label.split(" ")[0];
  const scale = niceScale(data.flatMap((d) => keys.map((k) => d[k] ?? 0)), pct ? "pct" : "money");
  const title = chartTitle(report, metric).title;
  const summary = `${title}, ${data[0].label} to ${last.label}. ${keys.map((k) => `${month} ${STYLE[k].name.toLowerCase()} ${fmt(last[k] ?? 0)}`).join(", ")}. Full values in the table that follows.`;

  return (
    <figure className="fade m-0" key={metric}>
      <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px]" aria-label={`Series, ${month} values`}>
        {keys.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <Swatch k={k} />
            <span className="text-ink-2">{STYLE[k].name}</span>
            <span className="font-semibold tabular-nums text-ink">{fmt(last[k] ?? 0)}</span>
          </li>
        ))}
      </ul>
      <div role="img" aria-label={summary} className="h-[260px] sm:h-[296px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid stroke={T.line2} vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: T.ink3 }} axisLine={false} tickLine={false} tickMargin={10} interval="preserveStartEnd" minTickGap={8} />
            <YAxis tick={{ fontSize: 12, fill: T.ink3 }} axisLine={false} tickLine={false} width={pct ? 44 : 56} domain={scale.domain} ticks={scale.ticks} interval={0}
              tickFormatter={(v: number) => (pct ? `${Math.round(v * 100)}%` : formatCurrencyK(v))} />
            {scale.domain[0] < 0 ? <ReferenceLine y={0} stroke="#98A2B3" strokeWidth={1} /> : null}
            <Tooltip cursor={{ stroke: "#C9D0DA", strokeDasharray: "3 3" }} isAnimationActive={false} content={<Tip keys={keys} fmt={fmt} />} />
            {keys.slice().reverse().map((k) => (
              <Line key={k} name={STYLE[k].name} dataKey={k} stroke={STYLE[k].color} strokeWidth={STYLE[k].width} strokeDasharray={STYLE[k].dash}
                dot={false} isAnimationActive={false} strokeLinecap="round"
                activeDot={k === "actual" ? { r: 4.5, fill: T.brand, stroke: "#fff", strokeWidth: 2 } : { r: 3, fill: STYLE[k].color, stroke: "#fff", strokeWidth: 1.5 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-[13px]">
        <summary className="inline-flex min-h-11 items-center gap-1 font-medium text-ink-2 hover:text-ink sm:min-h-8">
          <span className="disclosure-marker" aria-hidden="true">›</span>View as table
        </summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line-2">
          <table className="w-full text-right">
            <caption className="sr-only">{title} by month</caption>
            <thead className="sticky top-0 bg-surface-2 text-ink-3"><tr><th scope="col" className="px-3 py-2 text-left font-medium">Month</th>{keys.map((k) => <th scope="col" key={k} className="px-3 py-2 font-medium">{STYLE[k].name}</th>)}</tr></thead>
            <tbody className="divide-y divide-line-2">{data.map((d) => <tr key={d.label}><th scope="row" className="px-3 py-1.5 text-left font-normal text-ink-2">{d.label}</th>{keys.map((k) => <td key={k} className={`px-3 py-1.5 ${k === "actual" ? "font-medium text-ink" : "text-ink-2"}`}>{fmt(d[k] ?? 0)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function Tip({ active, payload, keys, fmt }: { active?: boolean; payload?: { payload: Pt }[]; keys: SeriesKey[]; fmt: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="min-w-[180px] rounded-[10px] border border-line bg-white/95 px-3.5 py-3 text-[13px] shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)] backdrop-blur">
      <p className="mb-2 font-semibold text-ink">{p.label}</p>
      <dl className="space-y-1.5">
        {keys.map((k) => (
          <div key={k} className="flex items-center justify-between gap-5">
            <dt className="flex items-center gap-2 text-ink-2"><Swatch k={k} />{STYLE[k].name}</dt>
            <dd className={`tabular-nums ${k === "actual" ? "font-semibold text-ink" : "text-ink-2"}`}>{fmt(p[k] ?? 0)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Gross profit exists for the reporting month only, so it is compared, not trended. */
function GrossProfitBars({ report }: { report: Report }) {
  const rows = grossProfitMonth(report);
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  const month = report.meta.current_period_label.split(" ")[0];
  return (
    <figure className="fade m-0">
      <ul className="space-y-5 pt-2" aria-label={`${month} gross profit`}>
        {rows.map((r) => (
          <li key={r.name}>
            <div className="mb-1.5 flex items-baseline justify-between text-[14px]">
              <span className="text-ink-2">{r.name}</span>
              <span className={`tabular-nums ${r.name === "Actual" ? "text-[18px] font-semibold text-ink" : "font-medium text-ink-2"}`}>{formatCurrency(r.value)}</span>
            </div>
            <div className="h-3 rounded-full bg-[#F0F2F6]" aria-hidden="true">
              <div className="h-3 rounded-full" style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, background: r.name === "Actual" ? T.brand : r.name === "Budget" ? T.budget : T.forecast }} />
            </div>
            {r.diff !== undefined && r.diff !== null ? (
              <p className="mt-1.5 text-[13px] tabular-nums text-ink-3">
                Actual is {formatCurrency(Math.abs(r.diff))} {r.diff < 0 ? "below" : "above"} {r.name.toLowerCase()}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <figcaption className="mt-6 border-t border-line-2 pt-3 text-[13px] text-ink-3">
        Gross profit is reported for the closing month only, so there is no monthly series to trend. See gross margin for the 12-month view.
      </figcaption>
    </figure>
  );
}
