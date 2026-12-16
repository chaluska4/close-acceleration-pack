// Gate before every render: the figures the video states in captions must be
// exactly what the real app and the real revised workbook produced at capture.
import { readFileSync } from "node:fs";

const m = JSON.parse(readFileSync(new URL("../public/capture/manifest.json", import.meta.url), "utf8"));
const f = m.facts;
const checks = [
  ["finding headline", f.exampleHeadline, "December operating income was $58,521 below budget."],
  ["actual OI", f.exact["Actual operating income"], "$108,859.17"],
  ["budget OI", f.exact["Budget operating income"], "$167,380.43"],
  ["OI variance", f.exact["Actual minus budget"], "-$58,521.26"],
  ["gross profit", f.exact["Actual gross profit"], "$326,365.86"],
  ["revenue", f.exact["Actual sales"], "$775,349.93"],
  ["bridge difference", f.exact["Bridge difference"], "$0.00"],
  ["bridge footer", f.reconciliation, "✓ All changes accounted for · Difference $0.00"],
  ["marketing orig→rev", f.comparison[0].slice(1).join(" | "), "$70,404.13 | $71,404.13 | $1,000.00"],
  ["OI orig→rev", f.comparison[1].slice(1).join(" | "), "$108,859.17 | $107,859.17 | -$1,000.00"],
  ["variance orig→rev", f.comparison[2].slice(1).join(" | "), "-$58,521.26 | -$59,521.26 | -$1,000.00"],
  ["gross profit unchanged", f.grossProfitLine, "Gross profit is unchanged at $326,365.86: marketing sits below gross profit."],
  ["outputs show revised run", f.outputsRunId, f.revisedRunId],
  ["workbook is revised run", f.workbook?.run, f.revisedRunId],
  ["workbook OI", f.workbook?.oiValue?.toFixed(2), "107859.17"],
  ["workbook marketing", f.workbook?.marketingValue?.toFixed(2), "71404.13"],
];
let bad = 0;
for (const [name, got, want] of checks) {
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${got}${ok ? "" : `  (expected ${want})`}`);
}
if (f.originalRunId === f.revisedRunId) { console.log("FAIL  original and revised runs are the same run"); bad++; }
if (bad) { console.error(`${bad} fact check(s) failed — not rendering.`); process.exit(1); }
console.log(`All ${checks.length} fact checks passed (original ${f.originalRunId}, revised ${f.revisedRunId}).`);
