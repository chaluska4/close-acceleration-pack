// Run with: npm test. Exercises the presentation logic against the packaged
// Beacon sample and against altered copies, so a hardcoded figure would fail.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { barShare, bridge, filterControls, filterRows, headline, insights, metrics, niceScale, prerequisites, closeState, issueParts, budgetCommentary, productCostRatio, exceptionSummary, operatingMargin, NO_FILTER } from "./insights.ts";
import { buildZip, crc32 } from "./zip.ts";
import type { Report } from "./report";

const data = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
function sample(): Report {
  const meta = data("meta.json");
  return {
    mode: "sample", kind: "sample", sourceFormat: null, meta,
    kpis: data("kpis.json"), variance: data("variance.json"), insights: data("management-insights.json"), close: data("close.json"),
    runId: null, generatedAt: meta.generated_at, source: meta.source, exact: null, downloads: [],
  } as Report;
}

test("bridge: grouped drivers account for the whole operating income difference to the cent", () => {
  const b = bridge(sample());
  const sum = b.drivers.reduce((s, d) => s + d.impact, 0);
  assert.ok(Math.abs(sum - b.total) < 0.005, `drivers ${sum} vs total ${b.total}`);
  assert.equal(b.lineCount, 7);
  assert.equal(b.drivers.length, 6);
  assert.equal(b.drivers.at(-1)?.label, "Facilities and other");
  assert.deepEqual(b.drivers.slice(0, 3).map((d) => d.label), ["Revenue", "Cost of goods sold", "Marketing"]);
  assert.ok(Math.abs(b.total - -58521.26) < 0.005);
});

test("bars are strictly proportional and never padded up", () => {
  const b = bridge(sample());
  assert.equal(barShare(b.max, b.max), 1);
  assert.ok(Math.abs(barShare(873.3, 83268.43) - 873.3 / 83268.43) < 1e-12);
  assert.equal(barShare(0, 100), 0);
  assert.equal(barShare(5, 0), 0);
});

test("headline and insights follow the engine figures for the active report", () => {
  const r = sample();
  const h = headline(r);
  assert.ok(Math.abs(h.actual - 108859.17) < 0.005);
  assert.ok(Math.abs(h.gap - -58521.26) < 0.005);
  const ins = insights(r);
  assert.deepEqual(ins.map((i) => i.label), ["Primary driver", "Margin pressure", "Against forecast", "Recommended action"]);
  assert.equal(ins[0].text, "Revenue finished $83,268 below budget.");
  assert.equal(ins[1].text, "Product costs were 57.9% of revenue, above the 55.5% planned.");
  assert.equal(ins[2].text, "Operating income finished $14,981 above the latest forecast.");
  assert.ok(!ins.some((i) => /confirm with the owners|place to look/i.test(`${i.text} ${i.detail ?? ""}`)));
});

test("changed inputs change the wording (no hardcoded findings)", () => {
  const r = sample();
  const rows = r.variance.comparisons.budget.rows;
  const rev = rows.find((x) => x.line_item === "Revenue")!;
  rev.variance = 12345.67; rev.actual = (rev.comparison ?? 0) + 12345.67; rev.favorable = true;
  r.variance.waterfall.components.find((c) => c.line_item === "Revenue")!.contribution = 12345.67;
  r.insights.management_note!.cogs_ratio.actual_pct = 0.53;
  const ins = insights(r);
  const driver = ins.find((i) => i.key === "driver")!;
  assert.equal(driver.text, "Product costs were $27,549 under budget.");
  const margin = ins.find((i) => i.key === "margin")!;
  assert.equal(margin.label, "Margin support");
  assert.match(margin.text, /53\.0% of revenue/);
});

test("metric band: sparklines only where the series is the same metric", () => {
  const m = metrics(sample());
  assert.deepEqual(m.map((x) => x.key), ["revenue", "gross_profit", "gross_margin", "operating_margin"]);
  assert.equal(m[0].spark?.length, 12);
  assert.equal(m[1].spark, undefined);
  assert.equal(m[1].meter?.label, "85.4% of budget");
  assert.equal(m[2].delta.text, "2.1 pts above KPI target");
});

test("P&L filters combine, keep subtotals and never alter totals", () => {
  const rows = sample().variance.comparisons.budget.rows;
  const all = filterRows(rows, NO_FILTER);
  assert.equal(all.rows.length, rows.length);
  const unfav = filterRows(rows, { material: false, favorable: false, unfavorable: true });
  assert.ok(unfav.rows.filter((x) => !x.is_subtotal).every((x) => x.favorable === false));
  assert.ok(unfav.rows.some((x) => x.line_item === "Operating Income"));
  const both = filterRows(rows, { material: false, favorable: true, unfavorable: true });
  assert.equal(both.shownLines, all.shownLines);
  const matUnfav = filterRows(rows, { material: true, favorable: false, unfavorable: true });
  assert.ok(matUnfav.rows.filter((x) => !x.is_subtotal).every((x) => x.material && x.favorable === false));
});

test("controls filter and task prerequisites", () => {
  const r = sample();
  assert.deepEqual(filterControls(r.close.controls, "Exception", "").map((c) => c.control_id), ["ACC-03"]);
  assert.equal(filterControls(r.close.controls, "all", "acc-03").length, 1);
  const t7 = r.close.calendar.find((t) => t.task_id === "T7")!;
  assert.ok(prerequisites(r.close.calendar, t7).length > 0);
  const cs = closeState(r);
  assert.equal(cs.days.length, 5);
  assert.equal(cs.simulated, true);
});

test("nice axis ticks are round and include zero when the data crosses it", () => {
  const om = sample().kpis.series.map((p) => p.operating_margin_pct);
  const s = niceScale([...om, 0.12], "pct");
  assert.ok(s.ticks.includes(0));
  assert.ok(s.domain[0] <= Math.min(...om) && s.domain[1] >= Math.max(...om));
  assert.deepEqual(niceScale([411968, 858618], "money").ticks, [400000, 500000, 600000, 700000, 800000, 900000]);
});

test("zip: entries are stored byte-for-byte with valid CRCs (checked by the system unzip)", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const a = new Uint8Array(4096).map((_, i) => (i * 7) & 0xff);
  const b = new TextEncoder().encode("second file");
  const zip = buildZip([{ name: "a.xlsx", bytes: a }, { name: "b.xlsx", bytes: b }], new Date("2026-12-16T12:00:00Z"));
  const dir = mkdtempSync(join(tmpdir(), "cap-zip-"));
  const file = join(dir, "t.zip");
  writeFileSync(file, zip);
  const listing = execFileSync("unzip", ["-tq", file]).toString();
  assert.match(listing, /No errors detected/);
  assert.deepEqual(new Uint8Array(execFileSync("unzip", ["-p", file, "a.xlsx"])), a);
  assert.equal(execFileSync("unzip", ["-p", file, "b.xlsx"]).toString(), "second file");
});

test("validation issues show their location once", () => {
  const a = issueParts({ row: 13, field: "actual_cogs", message: "Row 13 · actual_cogs: enter a nonnegative amount" });
  assert.deepEqual(a, { where: "Row 13 · actual_cogs", msg: "Enter a nonnegative amount" });
  const b = issueParts({ row: null, field: null, message: "The file is empty." });
  assert.deepEqual(b, { where: "", msg: "The file is empty." });
  const c = issueParts({ row: 4, field: "period", message: "period must be YYYY-MM" });
  assert.equal(c.where, "Row 4 · period"); assert.equal(c.msg, "Period must be YYYY-MM");
});

test("budget commentary reads as management English and follows the data", () => {
  const r = sample();
  assert.deepEqual(budgetCommentary(r), [
    "Revenue finished $83,268 below budget.",
    "Product costs were $27,549 under budget, partially offsetting the revenue shortfall.",
  ]);
  // Flip the inputs: revenue now beats budget and product costs overrun.
  const f = structuredClone(r);
  for (const c of f.variance.waterfall.components) if (c.contribution !== null) c.contribution = -c.contribution;
  for (const row of f.variance.comparisons.budget.rows) if (row.variance !== null) row.variance = -row.variance;
  assert.deepEqual(budgetCommentary(f), [
    "Revenue finished $83,268 above budget.",
    "Product costs were $27,549 over budget, partially offsetting the stronger revenue.",
  ]);
});

test("lower product-cost dollars are never called an efficiency when the ratio rose", () => {
  const pc = productCostRatio(sample())!;
  assert.equal(pc.pressure, true);
  assert.equal(pc.text, "Product costs were 57.9% of revenue, above the 55.5% planned.");
  assert.match(pc.detail!, /under budget in dollars, but each dollar of revenue carried more product cost than planned/);
  assert.doesNotMatch(`${pc.text} ${pc.detail}`, /efficien|saving|improv/i);
});

test("the control exception leads with ratio, budget gap and threshold", () => {
  const r = sample();
  const exc = r.close.controls.find((c) => c.status === "Exception")!;
  assert.equal(exceptionSummary(r, exc), "Product costs were 57.9% of revenue, 2.4 points above the 55.5% budget and beyond the 2.0-point review threshold.");
  const other = { ...exc, process_area: "Payroll" };
  assert.equal(exceptionSummary(r, other), exc.detail);
});

test("operating margin comes from the engine's KPI card", () => {
  const r = sample();
  assert.equal(operatingMargin(r), r.kpis.cards.find((c) => c.key === "operating_margin_pct")!.value);
});
