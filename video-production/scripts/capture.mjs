// Drives the REAL Close Acceleration Pack (frontend :5173 + API :8000) and
// saves a sharp still of every state the video shows, plus the on-screen
// rectangle of every element the camera or cursor targets.
//
// Nothing here alters the app: it clicks the same buttons a visitor would.
// Output (CAPTURE_OUT, default public/capture/): *.png, manifest.json, the
// revised run's three downloaded workbooks and its "Download all" ZIP.
//
//   node scripts/capture.mjs                        (app must be running: `make api` + `make web-live`)
//   CAPTURE_OUT=/tmp/smoke node scripts/capture.mjs  (smoke test without touching public/capture/)
//
// Shot names and rectangle keys are unchanged from the V2.0 interface, so the
// composition reads the same manifest shape. The V2 redesign moved some steps:
// "Generate example reports" runs the example, "Exact amounts" is a toggle in
// the driver panel, the bridge is an SVG waterfall, and the original-vs-revised
// comparison is on the Scenarios page the simulate button navigates to.

import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const APP = process.env.APP_URL ?? "http://localhost:5173";
const API = process.env.API_URL ?? "http://127.0.0.1:8000";
const OUT = process.env.CAPTURE_OUT ?? new URL("../public/capture/", import.meta.url).pathname;
const VIEW = { width: 1440, height: 810 }; // 16:9 so the app fills the video's window exactly
const DPR = 2; // 2880x1620 stills: room for clean digital zooms up to ~1.8x

// Reuse an already-installed Playwright browser instead of downloading one.
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = join(homedir(), "Library/Caches/ms-playwright");
  for (const v of ["1259", "1223", "1208", "1193"]) {
    const p = join(base, `chromium-${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`);
    if (existsSync(p)) return p;
  }
  throw new Error("No Chromium found; set CHROMIUM_PATH");
}

mkdirSync(OUT, { recursive: true });
const manifest = { viewport: VIEW, dpr: DPR, capturedAt: new Date().toISOString(), shots: {}, facts: {} };

const health = await fetch(`${API}/v2/health`).then((r) => r.json()).catch(() => null);
if (health?.status !== "ok") throw new Error(`API not healthy at ${API}`);

const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: DPR, acceptDownloads: true, reducedMotion: "reduce" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

// The visible part of an element, clipped to the frame: the composition only
// ever frames what the still actually shows.
const box = async (locator) => {
  const b = await locator.first().boundingBox();
  if (!b) throw new Error(`no box for ${locator}`);
  const x = Math.max(0, b.x), y = Math.max(0, b.y);
  const w = Math.min(VIEW.width, b.x + b.width) - x, h = Math.min(VIEW.height, b.y + b.height) - y;
  if (w <= 0 || h <= 0) throw new Error(`${locator} is outside the frame`);
  return { x: +x.toFixed(1), y: +y.toFixed(1), w: +w.toFixed(1), h: +h.toFixed(1) };
};
const text = async (locator) => (await locator.first().innerText()).replace(/\s+/g, " ").trim();
// Toasts confirm a run for a moment; never let one sit on top of a still.
const noToast = () => page.waitForFunction(() => !document.querySelector("[aria-live=polite] > *"), null, { timeout: 8000 }).catch(() => {});
const settle = async () => {
  await page.mouse.move(2, VIEW.height - 2); // park the real pointer where it triggers nothing
  await page.evaluate(() => document.fonts.ready);
  await noToast();
  await page.waitForTimeout(350);
};
async function shot(name, rects = {}) {
  const resolved = {};
  for (const [k, loc] of Object.entries(rects)) resolved[k] = await box(loc);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  manifest.shots[name] = { file: `capture/${name}.png`, rects: resolved };
  console.log("shot", name, Object.keys(resolved).join(", "));
}
async function hoverShot(name, locator) {
  await locator.first().hover();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  manifest.shots[name] = { file: `capture/${name}.png`, rects: { target: await box(locator) } };
  await page.mouse.move(2, VIEW.height - 2);
  console.log("hover", name);
}
async function progressShot(name) {
  try {
    await page.getByRole("status").getByText(/Calculating/).waitFor({ timeout: 1500 });
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    manifest.shots[name] = { file: `capture/${name}.png`, rects: { status: await box(page.getByRole("status")) } };
    console.log(`shot ${name} (real progress state)`);
    return (await page.getByRole("status").first().textContent()).trim();
  } catch {
    console.log(`${name}: the run finished before a progress state could be captured; none used`);
    return null;
  }
}
const nav = async (name) => {
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name, exact: true }).first().click();
  await page.locator("main h1").first().waitFor();
  await page.waitForTimeout(500);
};
async function save(download, name) {
  const path = join(OUT, name);
  await download.saveAs(path);
  return path;
}

// 1 — the prebuilt sample, before anything is run.
await page.goto(APP, { waitUntil: "networkidle" });
await settle();
const summary = page.locator("section[aria-labelledby='finding-heading']");
const runExample = page.getByRole("button", { name: "Generate example reports", exact: true });
await shot("01-sample", { runExample, card: summary });
await hoverShot("01-sample-hover", runExample);

// 2 — Generate example reports; keep whatever real progress state is on screen.
await runExample.first().click();
manifest.facts.exampleProgress = await progressShot("02-running");
const simulate = page.getByRole("button", { name: "Simulate a $1,000 marketing invoice" });
await simulate.waitFor({ timeout: 30000 });
await settle();
const heading = page.locator("#finding-heading");
const explain = page.getByRole("link", { name: "Explain variance" });
const exactSummary = page.getByRole("button", { name: "Exact amounts" });
manifest.facts.overviewFigure = await text(page.locator("#finding-heading + p"));
manifest.facts.overviewGap = await text(page.locator("#finding-heading ~ p").nth(1));
await shot("03-example", { heading, explain, simulate, exactSummary, card: summary });
await hoverShot("03-example-hover-simulate", simulate);
await hoverShot("03-example-hover-explain", explain);
await hoverShot("03-example-hover-exact", exactSummary);

// 3 — open "Exact amounts" (a real toggle in the driver panel).
await exactSummary.click();
await settle();
const dl = summary.locator("dl", { has: page.locator("dt", { hasText: "Bridge residual" }) });
const row = (label) => dl.locator("div", { has: page.locator("dt", { hasText: label }) });
manifest.facts.exact = Object.fromEntries(
  await dl.locator("div").evaluateAll((els) => els.map((e) => [e.querySelector("dt").textContent.trim(), e.querySelector("dd").textContent.trim()])),
);
await shot("04-exact", {
  heading, explain, dl,
  oi: row("Actual"), budgetOi: row("Budget"), gap: row("Difference"), bridgeDiff: row("Bridge residual"),
});
await hoverShot("04-exact-hover-explain", explain);

// 4 — Explain variance → the variance page, landed on the bridge.
await explain.first().click();
const bridge = page.locator("#bridge");
await bridge.waitFor();
await page.waitForTimeout(700);
await settle();
manifest.facts.exampleHeadline = await text(page.locator("main h1"));
manifest.facts.varianceCommentary = await text(page.locator("main h1 ~ p").first());
// Each step is a <g> with its visible bar (the other rect is the hit area).
const bars = bridge.locator("svg g[aria-label] > rect:not(.hit)");
const barBoxes = [];
for (let i = 0; i < (await bars.count()); i++) barBoxes.push(await box(bars.nth(i)));
const label = (t) => bridge.locator("svg text", { hasText: t });
const recon = bridge.locator("p", { hasText: "Budget variance reconciled" });
await shot("05-bridge", {
  card: bridge,
  lblBudget: label("$167,380"), lblSales: label("$83,268"), lblCogs: label("$27,549"), lblActual: label("$108,859"),
  recon,
});
manifest.shots["05-bridge"].bars = barBoxes;
manifest.facts.bridgeSteps = barBoxes.length;
manifest.facts.reconciliation = await text(recon);
// Exact revenue, from the Revenue line's detail panel (no other screen shows cents).
await page.getByRole("button", { name: /^Revenue: reduced operating income|^Revenue: added to operating income/ }).first().click();
const sheet = page.getByRole("dialog");
await sheet.waitFor();
manifest.facts.exactRevenue = await text(sheet.locator("dl > div", { has: page.locator("dt", { hasText: /^Actual$/ }) }).locator("dd"));
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// 5 — back to the Overview (the generated example is kept in app state).
await nav("Overview");
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
await shot("06-example-again", { simulate, heading });
await hoverShot("06-example-hover-simulate", simulate);

// 6 — Simulate the $1,000 marketing invoice: the app runs both calculations
// for real and opens the Scenarios page with the comparison.
await simulate.first().click();
await page.waitForURL(/#\/scenarios/);
manifest.facts.revisedProgress = await progressShot("07-running");
const cmp = page.locator("section[aria-labelledby='compare-heading']");
await cmp.waitFor({ timeout: 40000 });
const viewRevised = page.getByRole("link", { name: /View revised reports/ });
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
// Keep the whole table and the gross-profit note in frame (the button stays above it).
const gpLine = cmp.locator("p", { hasText: "Gross profit is unchanged" });
const gpRaw = await gpLine.boundingBox(); // unclipped: it may start below the frame
const overflow = gpRaw.y + gpRaw.height - (VIEW.height - 12);
if (overflow > 0) { await page.evaluate((dy) => window.scrollBy(0, dy), Math.ceil(overflow)); await settle(); }
const cmpRow = (t) => cmp.locator("tbody tr", { has: page.locator("th", { hasText: new RegExp(`^${t}$`) }) });
manifest.facts.scenarioHeadline = await text(page.locator("main h1"));
manifest.facts.scenarioLede = await text(page.locator("main h1 ~ p").first());
manifest.facts.comparison = await cmp.locator("tbody tr").evaluateAll((trs) =>
  trs.map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent.trim())),
);
manifest.facts.grossProfitLine = await text(gpLine);
manifest.facts.comparisonHeadline = await text(cmp.locator("h2"));
await shot("08-compare", {
  card: cmp, headline: cmp.locator("h2"), table: cmp.locator("table"),
  rowMarketing: cmpRow("December marketing"), rowOI: cmpRow("Operating income"), rowMargin: cmpRow("Operating margin"),
  rowVar: cmpRow("Operating income vs. budget"), gpLine, viewRevised,
});
await hoverShot("08-compare-hover-view", viewRevised);
// Run references, for matching every download to the revised run.
const refsToggle = cmp.locator("summary", { hasText: "Run references" });
await refsToggle.click();
const refs = await cmp.locator("details p .font-mono").allTextContents();
manifest.facts.originalRunId = refs[0];
manifest.facts.revisedRunId = refs[1];
await refsToggle.click();

// 7 — View revised reports → the three generated workbooks.
await viewRevised.click();
await page.locator("#outputs-heading").waitFor();
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
const list = page.getByRole("list", { name: "Workbooks" });
const item = (t) => list.locator("li", { has: page.locator("h2", { hasText: t }) }).first();
const dlVariance = page.getByRole("link", { name: "Download Variance Analysis (.xlsx)" });
manifest.facts.outputsHeadline = await text(page.locator("#outputs-heading"));
manifest.facts.outputsRunId = await text(page.locator("main dd.font-mono"));
await shot("09-outputs", {
  list, header: page.locator("#outputs-heading"),
  variance: item("Variance Analysis"), kpi: item("KPI Dashboard"), close: item("Close Checklist"), dlVariance,
  dlAll: page.getByRole("button", { name: "Download all (.zip)" }),
});
await hoverShot("09-outputs-hover-download", dlVariance);

// 8 — download every revised workbook and the ZIP, exactly as a visitor would.
const downloads = {};
for (const [title, file] of [["Variance Analysis", "variance_analysis_revised.xlsx"], ["KPI Dashboard", "kpi_dashboard_revised.xlsx"], ["Close Checklist", "close_checklist_revised.xlsx"]]) {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: `Download ${title} (.xlsx)` }).click()]);
  downloads[d.suggestedFilename()] = await save(d, file);
}
const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download all (.zip)" }).click()]);
manifest.facts.zipName = zip.suggestedFilename();
downloads.zip = await save(zip, "reports_revised.zip");
manifest.facts.downloadName = "variance_analysis.xlsx";
manifest.facts.downloads = Object.fromEntries(Object.entries(downloads).map(([k, v]) => [k, v.replace(OUT, "")]));
manifest.facts.consoleErrors = errors;
console.log("downloaded", Object.keys(downloads).join(", "));

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
await browser.close();
console.log("facts", JSON.stringify(manifest.facts, null, 2));
