import { useState } from "react";
import { T } from "../../design/tokens";
import { useWidth } from "../../design/hooks";
import { formatCurrency, formatCurrencyK, formatDifference } from "../../lib/format";
import { niceScale, waterfallSteps as steps, type Step } from "../../lib/insights";
import type { Waterfall as WaterfallData } from "../../lib/types";

const signed = (n: number) => (Math.abs(n) < 0.5 ? "$0" : `${n > 0 ? "+" : "−"}${formatCurrency(Math.abs(n))}`);

export function WaterfallChart({ data, selected, onSelect }: { data: WaterfallData; selected: string | null; onSelect: (line: string) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const S = steps(data);
  const H = 340, top = 30, bottom = 46, left = 56, right = 8;
  const scale = niceScale([0, ...S.flatMap((s) => [s.from, s.to])], "money");
  const [lo, hi] = scale.domain;
  const plotW = Math.max(0, width - left - right);
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo || 1)) * (H - top - bottom);
  const slot = plotW / S.length;
  const bw = Math.min(64, slot * 0.62);
  const x = (i: number) => left + slot * i + (slot - bw) / 2;
  const fill = (s: Step) => (s.total ? T.brand : s.value >= 0 ? T.pos : T.neg);
  const focus = hover ?? selected;

  return (
    <div ref={ref} className="relative w-full">
      {width > 0 ? (
        <svg width={width} height={H} role="group" aria-label="Operating income bridge from budget to actual" className="block overflow-visible">
          {scale.ticks.map((t) => (
            <g key={t} aria-hidden="true">
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#98A2B3" : T.line2} />
              <text x={left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize="12" fill={T.ink3} className="tabular-nums">{formatCurrencyK(t)}</text>
            </g>
          ))}
          {/* Connectors: each step starts where the previous one ended. */}
          {S.slice(0, -1).map((s, i) => (
            <line key={`c-${s.key}`} aria-hidden="true" x1={x(i) + bw} x2={x(i + 1)} y1={y(s.to)} y2={y(s.to)} stroke="#98A2B3" strokeDasharray="3 3" />
          ))}
          {S.map((s, i) => {
            const y1 = y(Math.max(s.from, s.to));
            const h = Math.max(1, Math.abs(y(s.from) - y(s.to)));
            const on = s.line !== null && selected === s.line;
            const dim = focus !== null && s.line !== focus && !s.total;
            const label = s.total ? formatCurrency(s.value) : signed(s.value);
            const below = !s.total && s.value < 0;
            const words = s.short.split(" ");
            const twoLines = s.short.length > 10 && words.length > 1 && slot < 96;
            const interactive = s.line !== null;
            return (
              <g key={s.key}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? on : undefined}
                aria-label={interactive ? `${s.name}: ${s.value < 0 ? "reduced" : "added to"} operating income by ${formatDifference(Math.abs(s.value))}. Open details` : `${s.name} ${formatDifference(s.value)}`}
                onClick={interactive ? () => onSelect(s.line!) : undefined}
                onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(s.line!); } } : undefined}
                onPointerEnter={(e) => interactive && e.pointerType === "mouse" && setHover(s.line)}
                onPointerLeave={() => setHover(null)}
                className={`${interactive ? "cursor-pointer" : ""} outline-none [&:focus-visible>rect.hit]:stroke-brand`}
                style={{ opacity: dim ? 0.4 : 1, transition: "opacity 150ms" }}
              >
                <rect className="hit" x={x(i) - 6} y={top - 24} width={bw + 12} height={H - top - bottom + 44} rx={8} fill={on ? "rgba(212,175,106,0.10)" : "transparent"} stroke={on ? T.gold : "transparent"} strokeWidth={on ? 1.5 : 2} />
                <rect x={x(i)} y={y1} width={bw} height={h} rx={3} fill={fill(s)} />
                <text x={x(i) + bw / 2} y={below ? y1 + h + 16 : y1 - 8} textAnchor="middle" fontSize="12.5" fontWeight={600} fill={s.total ? T.ink : s.value >= 0 ? T.pos : T.neg} className="tabular-nums">
                  {label}
                </text>
                <text x={x(i) + bw / 2} y={H - bottom + 20} textAnchor="middle" fontSize="12" fill={s.total ? T.ink : T.ink2} fontWeight={s.total ? 600 : 400}>
                  {twoLines ? (
                    <>
                      <tspan x={x(i) + bw / 2}>{words[0]}</tspan>
                      <tspan x={x(i) + bw / 2} dy="1.2em">{words.slice(1).join(" ")}</tspan>
                    </>
                  ) : s.short}
                </text>
              </g>
            );
          })}
        </svg>
      ) : <div style={{ height: H }} />}
    </div>
  );
}

/** Text equivalent with exact cents: the chart's replacement on phones and
 * its accessible list everywhere. Each driver opens the same details. */
export function WaterfallList({ data, onSelect, className = "" }: { data: WaterfallData; onSelect: (line: string) => void; className?: string }) {
  return (
    <ol className={`divide-y divide-line-2 text-[14.5px] ${className}`}>
      {steps(data).map((s) => (
        <li key={s.key}>
          {s.line ? (
            <button type="button" onClick={() => onSelect(s.line!)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-canvas">
              <span className="flex items-center gap-2.5">
                <span className={`h-2.5 w-2.5 rounded-[3px] ${s.value >= 0 ? "bg-pos" : "bg-neg"}`} aria-hidden="true" />
                {s.name}
              </span>
              <span className={`tabular-nums font-medium ${s.value >= 0 ? "text-pos" : "text-neg"}`}>
                {s.value > 0 ? "+" : ""}{formatDifference(s.value)}
                <span className="sr-only">{s.value < 0 ? " (reduced operating income)" : " (added to operating income)"}</span>
              </span>
            </button>
          ) : (
            <p className="flex min-h-11 items-center justify-between gap-3 px-2 py-2 font-semibold">
              <span>{s.name}</span><span className="tabular-nums">{formatDifference(s.value)}</span>
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
