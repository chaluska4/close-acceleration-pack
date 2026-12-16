// Gate before every render: the figures the video states in captions must be
// exactly what the real app and the real revised workbooks produced at capture.
// Reads CAPTURE_OUT (default public/capture/). Uses the system `unzip` to read
// workbook metadata and to compare the ZIP's contents byte for byte.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.env.CAPTURE_OUT ?? new URL("../public/capture/", import.meta.url).pathname;
const m = JSON.parse(readFileSync(join(OUT, "manifest.json"), "utf8"));
const f = m.facts;
const cmp = Object.fromEntries((f.comparison ?? []).map(([label, ...rest]) => [label, rest.join(" | ")]));
const run = f.revisedRunId;

const unzip = (...args) => execFileSync("unzip", args, { maxBuffer: 64 * 1024 * 1024 });
const subject = (file) => /<dc:subject>([^<]*)<\/dc:subject>/.exec(unzip("-p", join(OUT, file), "docProps/core.xml").toString())?.[1] ?? "";
const files = { "variance_analysis.xlsx": "variance_analysis_revised.xlsx", "kpi_dashboard.xlsx": "kpi_dashboard_revised.xlsx", "close_checklist.xlsx": "close_checklist_revised.xlsx" };
const zipEntries = unzip("-Z1", join(OUT, "reports_revised.zip")).toString().trim().split("\n").sort();
const zipSame = (name) => unzip("-p", join(OUT, "reports_revised.zip"), name).equals(readFileSync(join(OUT, files[name])));

const checks = [
  ["overview figure", f.overviewFigure, "$108,859"],
  ["overview gap", f.overviewGap?.startsWith("$58,521 below budget") ? "ok" : f.overviewGap, "ok"],
  ["variance headline", f.exampleHeadline, "Operating income was $58,521 below budget."],
  ["variance commentary", f.varianceCommentary, "Revenue finished $83,268 below budget. Product costs were $27,549 under budget, partially offsetting the revenue shortfall."],
  ["actual OI", f.exact?.["Actual"], "$108,859.17"],
  ["budget OI", f.exact?.["Budget"], "$167,380.43"],
  ["OI variance", f.exact?.["Difference"], "-$58,521.26"],
  ["bridge residual", f.exact?.["Bridge residual"], "$0.00"],
  ["revenue (exact)", f.exactRevenue, "$775,349.93"],
  ["bridge steps", String(f.bridgeSteps), "9"],
  ["bridge footer", f.reconciliation, "Budget variance reconciled · Difference $0.00"],
  ["scenario headline", f.scenarioHeadline, "One adjustment. Three financial reports automatically updated."],
  ["scenario lede", f.scenarioLede, "A simulated $1,000 marketing invoice lowered operating income from $108,859 to $107,859 and operating margin from 14.0% to 13.9%. The KPI dashboard, variance analysis and close checklist were regenerated automatically from the revised run."],
  ["marketing orig→rev", cmp["December marketing"], "$70,404.13 | $71,404.13 | +$1,000.00"],
  ["gross profit orig→rev", cmp["Gross profit"], "$326,365.86 | $326,365.86 | Unchanged"],
  ["OI orig→rev", cmp["Operating income"], "$108,859.17 | $107,859.17 | -$1,000.00"],
  ["margin orig→rev", cmp["Operating margin"], "14.04% | 13.91% | -0.13 pts"],
  ["variance orig→rev", cmp["Operating income vs. budget"], "-$58,521.26 | -$59,521.26 | -$1,000.00"],
  ["gross profit explained", f.grossProfitLine, "Gross profit is unchanged at $326,365.86 because marketing is an operating expense, recorded below gross profit. Operating expenses, operating income and operating margin all move."],
  ["reports headline", f.outputsHeadline, "December 2025 Financial Reporting Package"],
  ["reports show revised run", f.outputsRunId, run],
  ["ZIP named for revised run", f.zipName?.includes(run) ? run : f.zipName, run],
  ["ZIP holds exactly 3 workbooks", zipEntries.join(", "), "close_checklist.xlsx, kpi_dashboard.xlsx, variance_analysis.xlsx"],
  ...Object.entries(files).map(([name, file]) => [`${name} is revised run`, subject(file).includes(run) ? run : subject(file), run]),
  ...Object.keys(files).map((name) => [`ZIP ${name} byte-identical`, String(zipSame(name)), "true"]),
  ["no console errors", String((f.consoleErrors ?? []).length), "0"],
];
if (f.workbook) {
  checks.push(
    ["workbook render is revised run", f.workbook.run, run],
    ["workbook OI", f.workbook.oiValue?.toFixed(2), "107859.17"],
    ["workbook marketing", f.workbook.marketingValue?.toFixed(2), "71404.13"],
  );
}

let bad = 0;
for (const [name, got, want] of checks) {
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${got}${ok ? "" : `  (expected ${want})`}`);
}
if (!run || f.originalRunId === run) { console.log("FAIL  original and revised runs are missing or the same run"); bad++; }
if (bad) { console.error(`${bad} fact check(s) failed — not rendering.`); process.exit(1); }
console.log(`All ${checks.length} fact checks passed (original ${f.originalRunId}, revised ${run}).`);
