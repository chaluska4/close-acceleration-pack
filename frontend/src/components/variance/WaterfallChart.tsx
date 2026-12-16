import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { displayLine } from "../../lib/finding";
import { formatCurrency, formatCurrencyK, formatDifference, formatSignedCurrency } from "../../lib/format";
import type { Waterfall } from "../../lib/types";
import { axisTickStyle, gridStroke, tooltipContentStyle } from "../overview/chartTheme";

interface WaterfallBar {
  name: string;
  fullName: string;
  base: number;
  delta: number;
  isTotal: boolean;
  favorable: boolean | null;
  value: number;
  label: string;
}

// Same hues as the status colors, so green/red mean the same thing everywhere.
const GOOD = "#0a7d0a";
const CRITICAL = "#b92d2d";
const NAVY = "#1f2a44";

function axisName(line: string): string {
  if (line === "COGS") return "Cost of goods";
  if (line === "Professional Services") return "Prof. services";
  return displayLine(line);
}

function buildBars(waterfall: Waterfall): WaterfallBar[] {
  const bars: WaterfallBar[] = [];
  const budgetOi = waterfall.budget_oi ?? 0;
  bars.push({
    name: "Budget", fullName: "Budget operating income", base: 0, delta: budgetOi, isTotal: true,
    favorable: null, value: budgetOi, label: formatCurrency(budgetOi),
  });

  let running = budgetOi;
  for (const component of waterfall.components) {
    const contribution = component.contribution ?? 0;
    bars.push({
      name: axisName(component.line_item),
      fullName: displayLine(component.line_item),
      base: Math.min(running, running + contribution),
      delta: Math.abs(contribution),
      isTotal: false,
      favorable: contribution >= 0,
      value: contribution,
      label: formatSignedCurrency(contribution),
    });
    running += contribution;
  }

  const actual = waterfall.actual_oi ?? running;
  bars.push({
    name: "Actual", fullName: "Actual operating income", base: 0, delta: actual, isTotal: true,
    favorable: null, value: actual, label: formatCurrency(actual),
  });
  return bars;
}

function barFill(bar: WaterfallBar): string {
  if (bar.isTotal) return NAVY;
  return bar.favorable ? GOOD : CRITICAL;
}

function WaterfallTooltip({ active, payload }: { active?: boolean; payload?: { payload: WaterfallBar }[] }) {
  if (!active || !payload?.length) return null;
  const bar = payload[0]?.payload;
  if (!bar) return null;
  return (
    <div style={tooltipContentStyle} className="bg-white px-3 py-2">
      <p className="font-semibold text-[var(--color-navy)]">{bar.fullName}</p>
      <p className="tabular-nums">{bar.isTotal ? formatDifference(bar.value) : `${bar.value > 0 ? "+" : ""}${formatDifference(bar.value)} impact on profit`}</p>
    </div>
  );
}

/** Text equivalent of the bridge, with exact cents: the chart's replacement
 * on phones and its accessible description everywhere. */
export function WaterfallList({ waterfall, className = "" }: { waterfall: Waterfall; className?: string }) {
  const bars = buildBars(waterfall);
  return (
    <ol className={`flex flex-col divide-y divide-[var(--color-border)] text-[15px] ${className}`}>
      {bars.map((bar) => (
        <li key={bar.fullName} className={`flex items-baseline justify-between gap-3 py-2 ${bar.isTotal ? "font-semibold text-[var(--color-navy)]" : ""}`}>
          <span>{bar.fullName}</span>
          <span
            className={`tabular-nums ${bar.isTotal ? "" : bar.favorable ? "text-[var(--color-good)]" : "text-[var(--color-critical)]"}`}
          >
            {bar.isTotal ? formatDifference(bar.value) : `${bar.value > 0 ? "+" : ""}${formatDifference(bar.value)}`}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function WaterfallChart({ waterfall }: { waterfall: Waterfall }) {
  const data = buildBars(waterfall);

  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ top: 24, right: 8, left: 0, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid stroke={gridStroke} vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ ...axisTickStyle, fontSize: 13 }}
          axisLine={{ stroke: gridStroke }}
          tickLine={false}
          interval={0}
          height={28}
        />
        <YAxis
          tick={axisTickStyle}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => formatCurrencyK(v)}
          width={56}
        />
        <Tooltip content={<WaterfallTooltip />} cursor={{ fill: "rgba(31, 42, 68, 0.04)" }} />
        <Bar dataKey="base" stackId="bridge" fill="transparent" isAnimationActive={false} />
        <Bar dataKey="delta" stackId="bridge" radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {data.map((bar) => (
            <Cell key={bar.fullName} fill={barFill(bar)} />
          ))}
          <LabelList dataKey="label" position="top" style={{ fontSize: 13, fontWeight: 600, fill: "#101828" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
