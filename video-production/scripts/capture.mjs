// Drives the REAL Close Acceleration Pack (frontend :5173 + API :8000) and
// saves a sharp still of every state the video shows, plus the on-screen
// rectangle of every element the camera or cursor targets.
//
// Nothing here alters the app: it clicks the same buttons a visitor would.
// Output: public/capture/*.png, public/capture/manifest.json and the revised
// run's downloaded variance workbook.
//
//   node scripts/capture.mjs            (app must be running: `make api` + `make web-live`)

import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const APP = process.env.APP_URL ?? "http://localhost:5173";
const API = process.env.API_URL ?? "http://127.0.0.1:8000";
const OUT = new URL("../public/capture/", import.meta.url).pathname;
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

const box = async (locator) => {
  const b = await locator.first().boundingBox();
  if (!b) throw new Error(`no box for ${locator}`);
  return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
};
const settle = async () => {
  await page.mouse.move(2, VIEW.height - 2); // park the real pointer where it triggers nothing
  await page.evaluate(() => document.fonts.ready);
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
  console.log("hover", name);
}

// 1 — the prebuilt sample, before anything is run.
await page.goto(APP, { waitUntil: "networkidle" });
await settle();
const runExample = page.getByRole("button", { name: "Run example", exact: true });
await shot("01-sample", { runExample, card: page.locator("section[aria-labelledby='finding-heading']") });
await hoverShot("01-sample-hover", runExample);

// 2 — click Run example; keep whatever real progress state is on screen.
await runExample.first().click();
try {
  await page.getByRole("status").getByText(/Calculating/).waitFor({ timeout: 1500 });
  await page.screenshot({ path: join(OUT, "02-running.png") });
  manifest.shots["02-running"] = { file: "capture/02-running.png", rects: { status: await box(page.getByRole("status")) } };
  console.log("shot 02-running (real progress state)");
} catch {
  console.log("run finished before a progress state could be captured; none used");
}
await page.getByRole("button", { name: "Simulate a $1,000 marketing invoice" }).waitFor({ timeout: 30000 });
await settle();
const heading = page.locator("#finding-heading");
manifest.facts.exampleHeadline = (await heading.textContent()).trim();
const explain = page.getByRole("link", { name: /Explain the gap/ });
const simulate = page.getByRole("button", { name: "Simulate a $1,000 marketing invoice" });
const exactSummary = page.locator("summary", { hasText: "Exact amounts and method" });
await shot("03-example", {
  heading, explain, simulate, exactSummary,
  card: page.locator("section[aria-labelledby='finding-heading']"),
});
await hoverShot("03-example-hover-simulate", simulate);
await hoverShot("03-example-hover-explain", explain);
await hoverShot("03-example-hover-exact", exactSummary);

// 3 — open "Exact amounts and method" (a real disclosure in the app).
await exactSummary.click();
await settle();
const dl = page.locator("section[aria-labelledby='finding-heading'] details dl");
const row = (label) => dl.locator("div", { has: page.locator("dt", { hasText: label }) });
manifest.facts.exact = Object.fromEntries(
  await dl.locator("div").evaluateAll((els) => els.map((e) => [e.querySelector("dt").textContent.trim(), e.querySelector("dd").textContent.trim()])),
);
await shot("04-exact", {
  heading, explain, dl,
  oi: row("Actual operating income"), budgetOi: row("Budget operating income"), gap: row("Actual minus budget"),
  gp: row("Actual gross profit"), sales: row("Actual sales"), bridgeDiff: row("Bridge difference"),
});
await hoverShot("04-exact-hover-explain", explain);

// 4 — Explain the gap → the variance page, opened at the bridge.
await explain.first().click();
await page.locator("#bridge").waitFor();
await page.waitForTimeout(600);
await settle();
const bars = page.locator("#bridge .recharts-bar-rectangle");
const nBars = await bars.count();
const barBoxes = [];
for (let i = 0; i < nBars; i++) barBoxes.push(await box(bars.nth(i)));
const label = (t) => page.locator("#bridge svg text", { hasText: t });
await shot("05-bridge", {
  card: page.locator("#bridge"),
  lblBudget: label("$167,380"), lblSales: label("-$83,268"), lblCogs: label("+$27,549"), lblActual: label("$108,859"),
  recon: page.locator("#bridge p", { hasText: "All changes accounted for" }),
});
manifest.shots["05-bridge"].bars = barBoxes;
manifest.facts.reconciliation = (await page.locator("#bridge p", { hasText: "All changes accounted for" }).textContent()).trim();

// 5 — back to the Overview (the generated example is kept in app state).
await page.getByRole("link", { name: "Overview" }).click();
await simulate.first().waitFor();
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
await shot("06-example-again", { simulate, heading });
await hoverShot("06-example-hover-simulate", simulate);

// 6 — Simulate the $1,000 marketing invoice (the app runs both calculations for real).
await simulate.first().click();
try {
  await page.getByRole("status").getByText(/Calculating/).waitFor({ timeout: 1500 });
  await page.screenshot({ path: join(OUT, "07-running.png") });
  manifest.shots["07-running"] = { file: "capture/07-running.png", rects: { status: await box(page.getByRole("status")) } };
  manifest.facts.revisedProgress = (await page.getByRole("status").textContent()).trim();
  console.log("shot 07-running (real progress state)");
} catch {
  console.log("revised run finished before a progress state could be captured; none used");
}
const viewRevised = page.getByRole("link", { name: /View revised reports/ });
await viewRevised.waitFor({ timeout: 30000 });
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
const cmp = page.locator("section[aria-labelledby='compare-heading']");
const cmpRow = (t) => cmp.locator("tbody tr", { hasText: t });
const gpLine = cmp.locator("p", { hasText: "Gross profit is unchanged" });
manifest.facts.comparison = await cmp.locator("tbody tr").evaluateAll((trs) =>
  trs.map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent.trim())),
);
manifest.facts.grossProfitLine = (await gpLine.textContent()).trim();
manifest.facts.comparisonHeadline = (await cmp.locator("h2").textContent()).trim();
await shot("08-compare", {
  card: cmp, headline: cmp.locator("h2"), table: cmp.locator("table"),
  rowMarketing: cmpRow("December marketing"), rowOI: cmp.locator("tbody tr").nth(1), rowVar: cmpRow("Operating income vs. budget"),
  gpLine, viewRevised,
});
await hoverShot("08-compare-hover-view", viewRevised);
// Run references, for matching the downloaded workbook to the revised run.
await cmp.locator("summary", { hasText: "Run references" }).click();
const refs = await cmp.locator("details p .font-mono").allTextContents();
manifest.facts.originalRunId = refs[0];
manifest.facts.revisedRunId = refs[1];
await cmp.locator("summary", { hasText: "Run references" }).click();

// 7 — View revised reports → the three generated workbooks.
await viewRevised.click();
await page.locator("#outputs-heading").waitFor();
await page.evaluate(() => window.scrollTo(0, 0));
await settle();
const item = (t) => page.locator("li", { has: page.locator("p", { hasText: t }) }).first();
const dlVariance = page.getByRole("link", { name: "Download Variance Analysis (.xlsx)" });
manifest.facts.outputsRunId = (await page.locator("#outputs-heading ~ dl .font-mono").first().textContent()).trim();
await shot("09-outputs", {
  list: page.locator("section[aria-labelledby='outputs-heading'] ul"),
  header: page.locator("section[aria-labelledby='outputs-heading'] > div").first(),
  variance: item("Variance Analysis"), kpi: item("KPI Dashboard"), close: item("Close Checklist"), dlVariance,
});
await hoverShot("09-outputs-hover-download", dlVariance);

// 8 — download the revised Variance Analysis workbook.
const [download] = await Promise.all([page.waitForEvent("download"), dlVariance.click()]);
const wbPath = join(OUT, "variance_analysis_revised.xlsx");
await download.saveAs(wbPath);
manifest.facts.downloadName = download.suggestedFilename();
console.log("downloaded", manifest.facts.downloadName);

writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
await browser.close();
console.log("facts", JSON.stringify(manifest.facts, null, 2));
