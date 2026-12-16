// Shared controls for the Executive Finance UI. Small, dependency-free, and
// accessible by default: native buttons and dialogs, aria-pressed/expanded,
// visible focus, 44px touch targets on phones, motion inside 150–300 ms.
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icons";
import type { Dir } from "../lib/insights";

// ── Direction glyph ──────────────────────────────────────────────────────
export function Arrow({ dir, className = "" }: { dir: Dir; className?: string }) {
  if (dir === "flat") return <span className={className} aria-hidden="true">–</span>;
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={`inline-block shrink-0 ${className}`}>
      <path d={dir === "up" ? "M5 1.5L9 8H1z" : "M5 8.5L1 2h8z"} fill="currentColor" />
    </svg>
  );
}

// ── Segmented control ────────────────────────────────────────────────────
export function Segmented<K extends string>({
  options, value, onChange, label, dark = false, className = "",
}: {
  options: { key: K; label: ReactNode; count?: number }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex max-w-full rounded-[10px] p-1 ${dark ? "bg-white/[0.07]" : "bg-[#EEF1F5]"} ${className}`}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className={`press min-h-11 whitespace-nowrap rounded-[7px] px-3 text-[13.5px] font-medium transition-[background-color,color,box-shadow,transform] duration-150 sm:min-h-9 ${
              dark
                ? on ? "bg-white text-ink shadow-sm" : "text-on-dark-2 hover:text-white"
                : on ? "bg-white text-ink shadow-[0_1px_2px_rgba(16,24,40,0.1)]" : "text-ink-2 hover:text-ink"
            }`}
          >
            {o.label}
            {o.count !== undefined ? <span className={`ml-1.5 tabular-nums ${on ? "text-ink-3" : dark ? "text-on-dark-3" : "text-ink-3"}`}>{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

// ── Disclosure body with an animated height ──────────────────────────────
export function Expand({ open, id, children, className = "" }: { open: boolean; id?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`expand ${className}`} data-open={open} id={id} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

// ── Dark presentation band (page lead) ───────────────────────────────────
export function PageBand({ eyebrow, title, titleId, children, aside }: { eyebrow: ReactNode; title: ReactNode; titleId: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-labelledby={titleId} className="on-dark bg-exec text-white">
      <div className="mx-auto grid max-w-[1240px] gap-8 px-5 pb-20 pt-7 sm:px-8 sm:pb-24 sm:pt-9 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14 lg:px-12">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-gold">{eyebrow}</p>
          <h1 id={titleId} tabIndex={-1} className="mt-2 text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] outline-none sm:text-[34px]">
            {title}
          </h1>
          {children}
        </div>
        {aside ? <div className="min-w-0">{aside}</div> : null}
      </div>
    </section>
  );
}

/** The light workspace under a band; its first card overlaps the band. */
export function Workspace({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 lg:px-12">{children}</div>;
}

// ── Side sheet (native <dialog>: focus trap, Escape, focus return) ───────
export function Sheet({ open, onClose, title, labelId, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; labelId: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={labelId}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {open ? (
        <div className="flex h-full max-h-[inherit] flex-col">
          <div className="flex items-start gap-3 border-b border-line-2 px-5 py-4 sm:px-6">
            <h2 id={labelId} className="min-w-0 flex-1 pt-1.5 text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-canvas">
              <Icon name="x" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
          {footer ? <div className="border-t border-line-2 px-5 py-4 sm:px-6">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

// ── Small pieces ─────────────────────────────────────────────────────────
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block ${className}`} />;
}

export function Pill({ tone, children }: { tone: "pos" | "neg" | "warn" | "neutral" | "brand"; children: ReactNode }) {
  const cls = {
    pos: "bg-pos-bg text-pos",
    neg: "bg-neg-bg text-neg ring-1 ring-inset ring-neg-line",
    warn: "bg-warn-bg text-warn",
    neutral: "bg-[#EEF1F5] text-ink-2 ring-1 ring-inset ring-[#D5DAE2]",
    brand: "bg-brand text-white",
  }[tone];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-medium ${cls}`}>{children}</span>;
}

