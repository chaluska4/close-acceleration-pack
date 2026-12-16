import { NavLink, Outlet } from "react-router-dom";
import { useReport } from "../lib/useReport";
import { ErrorBoundary } from "./ErrorBoundary";
import { ReportBanner } from "./run/ReportBanner";

// Short labels so all four fit on one line at 390px. The routes are unchanged,
// so existing deep links (#/variance, #/close, #/outputs) keep working.
const NAV_ITEMS = [
  { to: "/", label: "Overview", end: true },
  { to: "/variance", label: "Variance", end: false },
  { to: "/close", label: "Close", end: false },
  { to: "/outputs", label: "Reports", end: false },
];

function navLinkClass(isActive: boolean): string {
  const base =
    "relative whitespace-nowrap px-1 py-2 text-[15px] font-medium transition-colors after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full";
  return isActive
    ? `${base} text-white after:bg-[var(--color-champagne)]`
    : `${base} text-[var(--color-masthead-ink)] hover:text-white after:bg-transparent`;
}

export function Layout() {
  const { report } = useReport();
  const meta = report.meta;

  return (
    <div className="min-h-screen bg-[var(--color-surface-muted)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="bg-[var(--color-masthead)] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-3 sm:px-6 md:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--color-champagne)]/70 text-[13px] font-semibold tracking-wide text-[var(--color-champagne)]"
            >
              CH
            </span>
            <p className="truncate text-base font-semibold tracking-tight sm:text-lg">{meta.product_name}</p>
            <span className="hidden shrink-0 rounded-full border border-[var(--color-champagne)]/60 px-2 py-0.5 text-xs font-medium text-[var(--color-champagne)] sm:inline">
              Synthetic data
            </span>
          </div>
          <nav aria-label="Primary" className="-mx-1 flex w-full gap-5 md:mx-0 md:w-auto">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => navLinkClass(isActive)}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <ReportBanner />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] px-4 py-6 text-sm text-[var(--color-ink-muted)] sm:px-6">
        <p>
          Close Acceleration Pack · Colin Haluska ·{" "}
          <span>All data is synthetic and fictional; not real company reporting.</span>
        </p>
        <p className="flex gap-4">
          <a className="underline-offset-2 hover:text-[var(--color-navy)] hover:underline" href="https://colinhaluska.com" target="_blank" rel="noreferrer">
            colinhaluska.com<span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a className="underline-offset-2 hover:text-[var(--color-navy)] hover:underline" href={meta.github_url} target="_blank" rel="noreferrer">
            Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </footer>
    </div>
  );
}
