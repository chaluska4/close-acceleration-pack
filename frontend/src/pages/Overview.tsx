import { Card, CardHeader } from "../components/ui/Card";
import { FindingCard } from "../components/overview/FindingCard";
import { KpiCard } from "../components/overview/KpiCard";
import { MarginTrendChart } from "../components/overview/MarginTrendChart";
import { RevenueTrendChart } from "../components/overview/RevenueTrendChart";
import { UnitEconomicsChart } from "../components/overview/UnitEconomicsChart";
import { ExampleComparisonPanel } from "../components/run/ExampleComparisonPanel";
import { formatMonthShort } from "../lib/format";
import { useReport } from "../lib/useReport";

const PRIMARY = ["operating_income", "revenue", "gross_margin_pct", "operating_margin_pct"];
const SECONDARY = ["budget_attainment_pct", "forecast_accuracy_pct"];

export function Overview() {
  const { report } = useReport();
  const { cards, series } = report.kpis;
  const prior = series.length > 1 ? formatMonthShort(series[series.length - 2].month_label) : "prior month";
  const pick = (keys: string[]) => keys.map((k) => cards.find((c) => c.key === k)).filter((c) => c !== undefined);
  // Any card the engine adds later still shows, in the secondary row.
  const known = new Set([...PRIMARY, ...SECONDARY]);
  const secondary = [...pick(SECONDARY), ...cards.filter((c) => !known.has(c.key))];

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* The revised example leads with its own result; the month's general
          explanation follows it. */}
      {report.kind === "revised" ? <ExampleComparisonPanel /> : null}
      <FindingCard />

      <section aria-labelledby="exec-kpis-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="exec-kpis-heading" className="text-lg font-semibold text-[var(--color-navy)]">
            Key figures
          </h2>
          <p className="text-sm text-[var(--color-ink-muted)]">{report.meta.current_period_label}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {pick(PRIMARY).map((card) => (
            <KpiCard key={card.key} card={card} priorMonth={prior} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          {secondary.map((card) => (
            <KpiCard key={card.key} card={card} priorMonth={prior} size="secondary" />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="revenue-trend-heading">
          <CardHeader
            title={<span id="revenue-trend-heading">Sales: actual, budget and forecast</span>}
            subtitle="Trailing 12 months · axis in thousands of dollars · solid = actual, long dash = budget, short dash = forecast"
          />
          <div className="p-4">
            <RevenueTrendChart series={series} />
          </div>
        </Card>

        <Card as="section" aria-labelledby="margin-trend-heading">
          <CardHeader
            title={<span id="margin-trend-heading">Gross margin and operating margin</span>}
            subtitle="Trailing 12 months, percent of sales"
          />
          <div className="p-4">
            <MarginTrendChart series={series} />
          </div>
        </Card>

        <Card as="section" aria-labelledby="unit-economics-heading" className="lg:col-span-2">
          <CardHeader
            title={<span id="unit-economics-heading">Sales per unit and cost per unit</span>}
            subtitle="Trailing 12 months, dollars per unit"
          />
          <div className="p-4">
            <UnitEconomicsChart series={series} />
          </div>
        </Card>
      </div>
    </div>
  );
}
