import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Icon, Monogram, type IconName } from "../design/icons";
import { useToast } from "../design/toastContext";
import { describeReport } from "../lib/report";
import { formatGeneratedAt } from "../lib/format";
import { useReport } from "../lib/useReport";
import { ErrorBoundary } from "./ErrorBoundary";
import { HelpPanel } from "./HelpPanel";

// Routes are unchanged from V1 (#/variance, #/close, #/outputs keep working);
// Import and Scenarios are new.
const NAV: { to: string; label: string; icon: IconName; group: "Workspace" | "Data" }[] = [
  { to: "/", label: "Overview", icon: "overview", group: "Workspace" },
  { to: "/variance", label: "Variance Analysis", icon: "variance", group: "Workspace" },
  { to: "/close", label: "Close Management", icon: "close", group: "Workspace" },
  { to: "/outputs", label: "Reports", icon: "reports", group: "Workspace" },
  { to: "/import", label: "Import Data", icon: "import", group: "Data" },
  { to: "/scenarios", label: "Scenarios", icon: "scenarios", group: "Data" },
];

export function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [help, setHelp] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const { report } = useReport();
  const notify = useToast();

  // Drawer: Escape closes; focus moves in on open and back to the menu button on close.
  useEffect(() => {
    if (!drawer) return;
    drawerClose.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [drawer]);
  const closeDrawer = (restore = true) => {
    setDrawer(false);
    if (restore) menuButton.current?.focus();
  };

  // A route change moves focus to the new page's heading (not on first load).
  const firstPath = useRef(true);
  // A deep link ("Explain variance", "View ACC-03 …") carries its own landing
  // target in router state; that page moves scroll and focus itself.
  const navState = location.state as { focus?: string; control?: string } | null;
  const deepLink = Boolean(navState?.focus || navState?.control);
  useEffect(() => {
    if (firstPath.current) { firstPath.current = false; return; }
    setDrawer(false);
    if (deepLink) return;
    const t = requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
    return () => cancelAnimationFrame(t);
  }, [location.pathname, deepLink]);

  // Confirm each newly active generated report once.
  const lastRun = useRef(report.runId);
  useEffect(() => {
    if (report.runId === lastRun.current) return;
    lastRun.current = report.runId;
    if (report.runId) notify(`${describeReport(report).status} ready`);
    else notify("Showing the prebuilt sample");
  }, [report, notify]);

  return (
    <div className="min-h-screen bg-canvas text-ink lg:flex">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">
        Skip to content
      </a>

      <aside aria-label="Sidebar" className={`sticky top-0 z-30 hidden h-screen shrink-0 transition-[width] duration-200 ease-out lg:block ${collapsed ? "w-[68px]" : "w-[228px]"}`}>
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} onHelp={() => setHelp(true)} />
      </aside>

      <div className={`fixed inset-0 z-50 lg:hidden ${drawer ? "" : "pointer-events-none"}`} aria-hidden={!drawer} inert={!drawer}>
        <button type="button" tabIndex={-1} aria-label="Close navigation" onClick={() => closeDrawer()}
          className={`absolute inset-0 bg-[#050A14]/50 transition-opacity duration-200 ${drawer ? "opacity-100" : "opacity-0"}`} />
        <div role="dialog" aria-modal="true" aria-label="Navigation"
          className={`relative h-full w-[304px] max-w-[86vw] shadow-2xl transition-transform duration-200 ease-out ${drawer ? "translate-x-0" : "-translate-x-full"}`}>
          <Sidebar collapsed={false} closeRef={drawerClose} onClose={() => closeDrawer()} onNavigate={() => closeDrawer(false)}
            onHelp={() => { closeDrawer(false); setHelp(true); }} />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <header className="on-dark sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-white/[0.06] bg-nav px-2 text-white lg:hidden">
          <button ref={menuButton} type="button" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-dark-2 transition-colors duration-150 hover:bg-white/[0.06] active:bg-white/10">
            <Icon name="menu" />
          </button>
          <Monogram className="h-[18px] w-auto text-gold" />
          <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">Close Acceleration Pack</span>
        </header>

        <ContextBar />

        <main id="main-content" tabIndex={-1} className="outline-none">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>

        <footer className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 pb-10 text-[12.5px] text-ink-3 sm:px-8 lg:px-12">
          <p>All figures are synthetic and fictional. Not real company reporting.</p>
          <p className="flex gap-4">
            <a className="inline-flex min-h-11 items-center hover:text-ink hover:underline sm:min-h-0" href="https://colinhaluska.com" target="_blank" rel="noreferrer">
              colinhaluska.com<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a className="inline-flex min-h-11 items-center hover:text-ink hover:underline sm:min-h-0" href={report.meta.github_url} target="_blank" rel="noreferrer">
              Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </footer>
      </div>

      <HelpPanel open={help} onClose={() => setHelp(false)} />
    </div>
  );
}

// ── Sidebar ──────────────────────────────────────────────────────────────
function Sidebar({ collapsed, onToggle, onClose, onNavigate, onHelp, closeRef }: {
  collapsed: boolean;
  onToggle?: () => void;
  onClose?: () => void;
  onNavigate?: () => void;
  onHelp: () => void;
  closeRef?: React.Ref<HTMLButtonElement>;
}) {
  const item = (on: boolean) =>
    `group relative flex h-11 w-full items-center rounded-[9px] text-[14px] transition-colors duration-150 ${collapsed ? "justify-center" : "gap-3 px-3"} ${on ? "bg-white/[0.08] font-medium text-white" : "text-on-dark-3 hover:bg-white/[0.05] hover:text-white"}`;
  const tip = (label: string) =>
    collapsed ? (
      <span aria-hidden="true" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1A2740] px-2.5 py-1.5 text-[12.5px] font-medium text-white opacity-0 shadow-lg ring-1 ring-white/15 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    ) : null;

  return (
    <nav aria-label="Primary" className={`on-dark flex h-full flex-col ${collapsed ? "overflow-visible" : "overflow-hidden"} border-r border-white/[0.05] bg-nav`}>
      <div className={`flex h-[68px] shrink-0 items-center gap-3 border-b border-white/[0.06] ${collapsed ? "justify-center px-0" : onClose ? "pl-5 pr-2" : "px-5"}`}>
        <Monogram className="h-[22px] w-auto shrink-0 text-gold" title="Colin Haluska" />
        {!collapsed ? (
          <div className="min-w-0 leading-tight">
            <p className="whitespace-nowrap text-[13px] font-semibold tracking-[-0.01em] text-white">Close Acceleration Pack</p>
            <p className="mt-0.5 whitespace-nowrap text-[11.5px] text-on-dark-4">FP&amp;A workspace · V2.0</p>
          </div>
        ) : null}
        {onClose ? (
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close navigation" className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-dark-3 hover:bg-white/[0.06]">
            <Icon name="x" />
          </button>
        ) : null}
      </div>

      <div className={`flex-1 px-3 py-5 ${collapsed ? "overflow-visible" : "overflow-y-auto"}`}>
        {(["Workspace", "Data"] as const).map((g, gi) => (
          <div key={g} className={gi ? "mt-6" : ""}>
            {collapsed ? (gi ? <div className="mx-3 mb-3 border-t border-white/[0.08]" /> : null) : (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-on-dark-4">{g}</p>
            )}
            <ul className="space-y-1">
              {NAV.filter((n) => n.group === g).map((n) => (
                <li key={n.to} className="relative">
                  <NavLink to={n.to} end={n.to === "/"} onClick={onNavigate} className={({ isActive }) => item(isActive)}>
                    {({ isActive }) => (
                      <>
                        {isActive ? <span className={`absolute top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gold ${collapsed ? "-left-3" : "-left-3"}`} aria-hidden="true" /> : null}
                        <Icon name={n.icon} className={`transition-colors duration-150 ${isActive ? "text-gold" : "text-on-dark-4 group-hover:text-on-dark-2"}`} />
                        <span className={collapsed ? "sr-only" : "whitespace-nowrap"}>{n.label}</span>
                        {tip(n.label)}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="shrink-0 border-t border-white/[0.06]">
        <div className={`px-3 pt-3 ${collapsed ? "flex justify-center" : ""}`}>
          <button type="button" onClick={onHelp} className={`${item(false)} ${collapsed ? "w-11" : ""}`}>
            <Icon name="help" className="text-on-dark-4 group-hover:text-on-dark-2" />
            <span className={collapsed ? "sr-only" : "whitespace-nowrap"}>How it works</span>
            {tip("How it works")}
          </button>
        </div>
        {!collapsed ? (
          <div className="px-5 pb-1 pt-3">
            <p className="text-[13px] font-medium text-on-dark-2">Colin Haluska</p>
            <p className="mt-0.5 text-[12px] text-on-dark-4">Corporate Finance &amp; FP&amp;A</p>
            <a href="https://colinhaluska.com" target="_blank" rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center gap-1 text-[12.5px] text-[#C9B27F] transition-colors duration-150 hover:text-gold lg:mt-1.5 lg:min-h-0">
              colinhaluska.com<Icon name="external" size={13} /><span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        ) : null}
        {onToggle ? (
          <div className={`p-3 ${collapsed ? "flex justify-center" : ""}`}>
            <button type="button" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}
              className={`flex h-10 items-center gap-2 rounded-[9px] text-[12.5px] text-on-dark-4 transition-colors duration-150 hover:bg-white/[0.05] hover:text-white ${collapsed ? "w-10 justify-center" : "w-full px-3"}`}>
              <Icon name="collapse" size={18} className={`transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`} />
              {!collapsed ? "Collapse" : null}
            </button>
          </div>
        ) : <div className="h-3" />}
      </div>
    </nav>
  );
}

// ── Context bar: which report is on screen, shown once for every page ────
function ContextBar() {
  const { report, state, actions, busy, liveEnabled } = useReport();
  const id = describeReport(report);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const generated = report.mode === "generated";
  const cmp = state.comparison;

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const click = (e: MouseEvent) => { if (!panel.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("keydown", k);
    addEventListener("mousedown", click);
    return () => { removeEventListener("keydown", k); removeEventListener("mousedown", click); };
  }, [open]);

  return (
    <section aria-label="Report context" className="on-dark bg-exec text-white">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-white/[0.08] px-5 py-3 text-[13px] sm:px-8 sm:py-4 lg:px-12">
        <span className="font-semibold text-white">{id.subject}</span>
        <span className="text-on-dark-4" aria-hidden="true">/</span>
        <span className="text-on-dark-2">{id.period} close</span>
        <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[12px] text-on-dark-2">{id.status}</span>
        {busy ? (
          <span className="flex items-center gap-1.5 text-[12px] text-gold" aria-hidden="true">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/20 border-t-gold" />Generating…
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[12px] text-on-dark-3">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />Synthetic data
          </span>
          <span className="relative" ref={panel}>
            <button type="button" aria-expanded={open} aria-controls="report-details" onClick={() => setOpen((o) => !o)}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-1.5 text-[12.5px] font-medium text-[#D9C08C] hover:text-gold sm:min-h-8">
              Report details<Icon name="chevron" size={14} className={`transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
            </button>
            {open ? (
              <div id="report-details" className="fade absolute right-0 z-50 mt-2 w-[min(23rem,calc(100vw-2.5rem))] rounded-xl border border-line bg-white p-4 text-[13.5px] text-ink shadow-xl">
                <p className="font-semibold">{id.status}</p>
                <p className="mt-1 leading-relaxed text-ink-2">{id.about}</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-line-2 pt-3 text-ink-2">
                  {generated && cmp && report.kind === "revised" ? (
                    <>
                      <dt>Original run</dt><dd className="font-mono text-ink">{cmp.original.runId}</dd>
                      <dt>Revised run</dt><dd className="font-mono text-ink">{cmp.revised.runId}</dd>
                    </>
                  ) : generated ? (
                    <><dt>Run reference</dt><dd className="font-mono text-ink">{report.runId}</dd></>
                  ) : null}
                  <dt>{generated ? "Generated" : "Prepared"}</dt><dd className="text-ink">{formatGeneratedAt(report.generatedAt)}</dd>
                  <dt>Source</dt><dd className="text-ink">{report.kind === "upload" ? `Your ${report.sourceFormat === "xlsx" ? "XLSX" : "CSV"} file` : "Built-in Beacon dataset"}</dd>
                </dl>
                {generated && liveEnabled ? (
                  <button type="button" disabled={busy} onClick={() => { setOpen(false); actions.reset(); }}
                    className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[13.5px] font-medium text-ink hover:bg-canvas disabled:opacity-50 sm:min-h-9">
                    <Icon name="reset" size={16} />View sample
                  </button>
                ) : null}
              </div>
            ) : null}
          </span>
        </span>
      </div>
    </section>
  );
}
