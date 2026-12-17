import { Link } from "react-router-dom";
import { Icon } from "../design/icons";
import { btn } from "../design/styles";
import { useReport } from "../lib/useReport";
import { formatCurrency, formatDifference, formatSignedCurrency } from "../lib/format";
import { source, model, expenses, fresh, type Driver, type Source, type Result } from "../lib/scenario";

const cash = (c: number) => (c !== 0 && Math.abs(c) < 100 ? formatDifference(c / 100) : formatCurrency(c / 100));
const exact = (c: number) => formatDifference(c / 100);
const signed = (c: number) =>
  c !== 0 && Math.abs(c) < 100 ? (c > 0 ? "+" : "") + formatDifference(c / 100) : formatSignedCurrency(c / 100);
const pct = (ratio: number, digits = 1) => (100 * ratio).toFixed(digits) + "%";
const compare = (c: number, label: string) =>
  c === 0 ? "At " + label : cash(Math.abs(c)) + (c > 0 ? " above " : " below ") + label;
const label = "text-sm font-medium text-ink-2";
const heading = "text-[18px] font-semibold tracking-tight";
const tone = (n: number) => (n === 0 ? "text-ink-2" : n > 0 ? "text-pos" : "text-neg");
function advice(r: Result, s: Source) {
  const expenseGap = r.scenario.opex - s.budget.opex;
  if (r.gap >= 0)
    return "The assumptions meet budget. Validate the price, volume and expense assumptions with the business owners before revising the forecast.";
  if (r.scenario.gross === s.budget.gross && expenseGap > 0) {
    const lines = r.over
      .slice(0, 2)
      .map((v) => v.line.toLowerCase())
      .join(" and ");
    return (
      "Gross profit is on plan. Review " +
      lines +
      " with budget owners. Net operating expenses are " +
      cash(expenseGap) +
      " above budget."
    );
  }
  if (r.extra === null)
    return "Review product mix and unit costs first. Higher revenue alone cannot close the gap at this margin within the model limits.";
  if (r.scenario.gm < s.budget.gm - 0.00005)
    return "Review pricing, product mix and unit costs. Test the budget margin before counting on revenue growth alone.";
  return (
    "Check the sales pipeline against the remaining gap. At this margin, about " +
    cash(r.extra * 100) +
    " in additional revenue would meet budget if operating expenses stay flat."
  );
}
function lines(s: Source, r: Result) {
  const a = s.actual,
    b = s.budget,
    v = r.scenario;
  return [
    ["Revenue", a.rev, v.rev, b.rev],
    ["Product costs", a.cost, v.cost, b.cost],
    ["Gross profit", a.gross, v.gross, b.gross],
    ["Gross margin", a.gm, v.gm, b.gm],
    ...expenses.map((l, i) => [l, a.spend[i], v.spend[i], b.spend[i]] as const),
    ["Operating expenses", a.opex, v.opex, b.opex],
    ["Operating income", a.oi, v.oi, b.oi],
    ["Operating margin", a.om, v.om, b.om],
  ].map(([name, ...numbers]) => {
    const title = String(name);
    return { title, cells: numbers.map((n) => (title.endsWith("margin") ? pct(Number(n), 2) : exact(Number(n)))) };
  });
}
function brief(period: string, ref: string, s: Source, r: Result) {
  const text = [
    "CLOSE ACCELERATION PACK    /    SCENARIO REVIEW",
    period + "   ·   " + ref + "   ·   Synthetic data   ·   What-if only",
    "",
    "Operating income: " + exact(r.scenario.oi),
    "Change vs. source: " + exact(r.change),
    "Variance vs. budget: " + exact(r.gap),
    "Variance vs. forecast: " + exact(r.vsForecast),
    "",
    "Decision to review",
    advice(r, s),
    "",
    "USD".padEnd(26) + "Source".padStart(21) + "Modeled".padStart(21) + "Budget".padStart(21),
    ...lines(s, r).map((l) => l.title.padEnd(26) + l.cells.map((x) => x.padStart(21)).join("")),
    "",
    "Operating income bridge from source",
    "Revenue at source margin: " + exact(r.effect.revenue),
    "Margin at modeled revenue: " + exact(r.effect.margin),
    "Operating expense impact: " + exact(r.effect.expenses),
    "",
    "One month only. Product costs scale with revenue at the selected margin.",
    "Expense changes are absolute dollars. No change to actuals, controls or original workbooks.",
  ].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Scenario-review-" + ref + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function Planning() {
  const { report } = useReport();
  let s: Source;
  try {
    s = source(report);
  } catch {
    return (
      <section className="card m-6 p-6" role="alert">
        <h1 className={heading}>Scenario model unavailable</h1>
        <p>The source P&amp;L is incomplete or does not reconcile. No assumptions were applied.</p>
        <Link to="/variance" className={btn.quiet}>
          Review the source report
        </Link>
      </section>
    );
  }
  return <Workspace s={s} />;
}

function Workspace({ s }: { s: Source }) {
  const { report, state, actions, liveEnabled } = useReport();
  const a = s.actual,
    b = s.budget;
  const d = state.draft ?? fresh(),
    update = actions.editDraft;
  const { errors, value: r } = model(s, d);
  const period = report.meta.current_period_label,
    ref = report.runId ?? "Sample";
  const selected =
    expenses.some((line) => Number(d[line]) !== 0) || (!d.budgetRevenue && Number(d.growth) !== 0)
      ? "Custom"
      : d.budgetRevenue && d.budgetMargin
        ? "Revenue + margin"
        : d.budgetMargin
          ? "Budget margin"
          : "Custom";
  const field = (key: Driver, title: string, hint: string, unit: string, placeholder = "") => {
    const auto = key === "growth" ? d.budgetRevenue : key === "margin" && d.budgetMargin;
    const id = "field-" + key.replace(" ", "-");
    const val = auto ? (key === "growth" ? 100 * (b.rev / a.rev - 1) : 100 * b.gm).toFixed(2) : d[key];
    return (
      <div key={key}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <label htmlFor={id} className="block text-[15px] font-medium">
              {title}
            </label>
            <p className="mt-0.5 text-[13px] text-ink-3" id={id + "-hint"}>
              {auto ? "Exact budget rate" : hint}
            </p>
          </div>
          <div
            className={
              "flex min-h-11 w-[122px] shrink-0 items-center rounded-lg border bg-white px-3 text-sm focus-within:ring-2 focus-within:ring-brand " +
              (errors[key] ? "border-neg" : "border-[#cbd2dc]")
            }
          >
            {unit === "$" && <span className="text-ink-3">$</span>}
            <input
              autoComplete="off"
              inputMode="text"
              className="min-w-0 flex-1 text-right text-base font-medium tabular-nums outline-none placeholder:text-ink-3"
              id={id}
              placeholder={placeholder}
              aria-invalid={!!errors[key]}
              aria-describedby={id + "-hint" + (errors[key] ? " " + id + "-error" : "")}
              value={val}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) =>
                update({
                  ...d,
                  [key]: e.target.value,
                  ...(key === "growth"
                    ? { budgetRevenue: false }
                    : key === "margin"
                      ? { budgetMargin: false }
                      : {}),
                })
              }
            />
            {unit === "%" && <span className="ml-1 text-ink-3">%</span>}
          </div>
        </div>
        {errors[key] && (
          <p id={id + "-error"} className="mt-1 text-sm text-neg">
            {errors[key]}
          </p>
        )}
      </div>
    );
  };
  return (
    <>
      <section className="on-dark bg-exec text-white">
        <div className="mx-auto max-w-[1240px] px-5 pb-[84px] pt-7 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.14em] text-gold">
                {period} · What-if analysis
              </p>
              <h1 tabIndex={-1} className="mt-2 text-[32px] font-semibold leading-tight tracking-tight">
                Scenario model
              </h1>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Start a new case">
              <button className={btn.gold} onClick={() => update({ ...fresh(), budgetMargin: true })}>
                Use budget margin
              </button>
              <button
                className={btn.ghostDark}
                onClick={() => update({ ...fresh(), budgetRevenue: true, budgetMargin: true })}
              >
                Match revenue &amp; margin
              </button>
              <button
                className="flex min-h-11 items-center gap-1 px-2 text-sm text-on-dark-2"
                onClick={() => update(fresh())}
              >
                <Icon name="reset" size={16} />
                Reset
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm text-on-dark-2">
            Each preset starts from your current report. Scenarios never change the close or the three Excel files.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-[1240px] px-4 pb-14 sm:px-8 lg:px-12">
        <section
          aria-label="Scenario results"
          aria-live="polite"
          aria-atomic="true"
          className="card relative z-10 -mt-14 grid grid-cols-2 overflow-hidden sm:grid-cols-3"
        >
          {[
            ["Modeled operating income", r ? cash(r.scenario.oi) : "—", "Source " + cash(a.oi), "text-ink"],
            [
              "Impact on income",
              r ? signed(r.change) : "—",
              r ? "vs. source report" : "Check inputs",
              tone(r?.change ?? 0),
            ],
            ["Against budget", r ? signed(r.gap) : "—", "Budget " + cash(b.oi), tone(r?.gap ?? 0)],
          ].map(([title, num, sub, c], i) => (
            <div
              key={title}
              className={
                "min-w-0 p-4 sm:p-6 " +
                (i === 0 ? "col-span-2 border-t-[3px] border-gold sm:col-span-1" : "border-l border-line-2")
              }
            >
              <p className={label}>{title}</p>
              <p
                className={
                  "my-1 break-words text-[clamp(1.375rem,2.6vw,2.375rem)] font-semibold leading-tight tracking-tight tabular-nums " +
                  c
                }
              >
                {num}
              </p>
              <p className="text-sm text-ink-3">{sub}</p>
            </div>
          ))}
        </section>
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
          <section className="card min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}>Assumptions</h2>
              <span className="rounded-full bg-canvas px-3 py-1 text-[13px] font-medium text-brand">
                {selected}
              </span>
            </div>
            <div className="mt-4 space-y-4">
              {field("growth", "Revenue change", "From " + cash(a.rev), "%")}
              {field(
                "margin",
                "Gross margin",
                "Blank keeps " + pct(a.gm, 2) + " actual",
                "%",
                (100 * a.gm).toFixed(2),
              )}
              <p className="border-t border-line pt-4 text-sm text-ink-2">
                Enter expense changes in dollars. Negative amounts reduce spending.
              </p>
              {expenses
                .slice(0, 2)
                .map((line, i) => field(line, line + " change", "From " + cash(a.spend[i]), "$"))}
              <details>
                <summary className="flex min-h-11 items-center gap-2 text-sm font-medium text-brand">
                  <span className="disclosure-marker" aria-hidden="true">
                    ›
                  </span>
                  Other expenses{" "}
                  {expenses.slice(2).some((k) => errors[k])
                    ? "· Check inputs"
                    : expenses.slice(2).some((k) => Number(d[k]) !== 0)
                      ? "· Edited"
                      : ""}
                </summary>
                <div className="space-y-4 pt-2">
                  {expenses.slice(2).map((l, i) => field(l, l + " change", "From " + cash(a.spend[i + 2]), "$"))}
                </div>
              </details>
            </div>
          </section>
          {r ? (
            <section aria-label="Decision review" className="card min-w-0 p-5 sm:p-6">
              <h2 className={heading}>Operating income vs. budget</h2>
              <p className="mt-1 text-sm text-ink-2">{compare(a.oi - b.oi, "budget")} in the source report.</p>
              <div className="my-5 space-y-3">
                {(
                  [
                    ["Source", a.oi, "bg-[#8290a7]"],
                    ["Modeled", r.scenario.oi, "bg-brand"],
                    ["Budget", b.oi, "bg-gold"],
                  ] as const
                ).map(([name, value, color]) => {
                  const low = Math.min(0, a.oi, b.oi, r.scenario.oi),
                    high = Math.max(0, a.oi, b.oi, r.scenario.oi);
                  const size = high - low || 1;
                  return (
                    <div
                      key={name}
                      className="grid grid-cols-[66px_1fr_minmax(78px,auto)] items-center gap-2 text-sm font-medium"
                    >
                      {name}
                      <div className="relative h-3 rounded-sm bg-line-2" aria-hidden="true">
                        <div
                          className={"absolute h-full rounded-[3px] motion-safe:transition-all " + color}
                          style={{
                            left: pct((Math.min(value, 0) - low) / size, 4),
                            width: pct(Math.abs(value) / size, 4),
                          }}
                        />
                        {low < 0 && (
                          <span
                            className="absolute -top-1 h-5 w-px bg-ink-3"
                            style={{ left: pct(-low / size, 4) }}
                          />
                        )}
                      </div>
                      <span className="text-right tabular-nums">{cash(value)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-xl bg-canvas p-4">
                <p className="text-sm font-medium text-ink-2">Management review</p>
                <h3 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight">
                  {r.gap === 0
                    ? "Budget met"
                    : r.gap > 0
                      ? cash(r.gap) + " above budget"
                      : cash(-r.gap) + " still to close"}
                </h3>
                {r.recovered !== null && r.change > 0 && r.gap < 0 && (
                  <p className="mt-1 font-medium text-pos">
                    {r.recovered < 0.0005
                      ? "Less than 0.1%"
                      : r.recovered >= 0.9995
                        ? "Over 99.9%"
                        : pct(r.recovered)}{" "}
                    of the shortfall covered
                  </p>
                )}
                <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{advice(r, s)}</p>
              </div>
              <dl className="mt-4 divide-y divide-line-2">
                {(
                  [
                    ["Revenue at source margin", r.effect.revenue],
                    ["Margin at modeled revenue", r.effect.margin],
                    ["Operating expense impact", r.effect.expenses],
                  ] as const
                ).map(([k, n]) => (
                  <div key={k} className="flex items-baseline justify-between gap-2 py-2 text-sm">
                    <dt className="text-ink-2">{k}</dt>
                    <dd className={"font-semibold tabular-nums " + tone(n)}>{signed(n)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <button className={btn.primary} onClick={() => brief(period, ref, s, r)}>
                  <Icon name="download" size={17} />
                  Download brief
                </button>
                <Link to="/outputs" className={btn.quiet}>
                  Source reports
                </Link>
              </div>
            </section>
          ) : (
            <p className="card p-6 text-neg" role="alert">
              Check the highlighted assumptions to see the modeled result. Your source report is unchanged.
            </p>
          )}
        </div>
        {r && (
          <section className="card mt-5 p-5 sm:p-6">
            <h2 className={heading}>Profitability detail</h2>
            <p className="mt-1 text-sm text-ink-2">
              {period} · USD · {ref} · Modeled operating income is{" "}
              {compare(r.vsForecast, "forecast").toLowerCase()}.
            </p>
            <table className="mt-4 hidden w-full text-right text-sm tabular-nums sm:table">
              <caption className="sr-only">Source, modeled and budget amounts</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-left">
                    Measure
                  </th>
                  {["Source", "Modeled", "Budget"].map((k) => (
                    <th scope="col" key={k} className="py-2">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines(s, r).map(({ title, cells }) => (
                  <tr
                    key={title}
                    className={
                      "border-t border-line-2 " +
                      (title === "Operating income" ? "bg-surface-sel font-semibold" : "")
                    }
                  >
                    <th scope="row" className="py-2 text-left font-medium">
                      {title}
                    </th>
                    {cells.map((v, i) => (
                      <td key={i} className={i === 1 ? "font-semibold text-brand" : "text-ink-2"}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="divide-y divide-line-2 sm:hidden">
              {lines(s, r).map(({ title, cells }) => (
                <div key={title} className="py-3">
                  <h3 className="font-medium">{title}</h3>
                  {cells.map((v, i) => (
                    <div
                      key={i}
                      className={
                        "flex justify-between gap-2 text-sm " +
                        (i === 1 ? "font-semibold text-brand" : "text-ink-2")
                      }
                    >
                      <span>{["Source", "Modeled", "Budget"][i]}</span>
                      <span>{v}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink-2">
              Revenue changes at the source gross margin first. The selected margin then applies to modeled
              revenue. Product costs round to cents. All operating expenses stay fixed unless edited. This is a
              sensitivity test, not a new forecast.
            </p>
          </section>
        )}
        <div className="mt-4 flex flex-wrap gap-x-5">
          <Link to="/variance" className={btn.quiet}>
            Review variance
          </Link>
          {liveEnabled && (
            <Link to="/scenarios?example=invoice" className={btn.quiet}>
              Try the $1,000 invoice example
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
