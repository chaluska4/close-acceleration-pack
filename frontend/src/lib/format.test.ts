// Run with: npm test (Node's built-in test runner; no extra dependencies).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diffExact,
  formatCurrency,
  formatCurrencyK,
  formatDifference,
  formatExactDollars,
  formatExactWholeDollars,
  formatSignedCurrency,
  isZeroToTheCent,
} from "./format.ts";

test("reconciliation difference: zero, negative zero and float residue read $0.00", () => {
  assert.equal(formatDifference(0), "$0.00");
  assert.equal(formatDifference(-0), "$0.00");
  assert.equal(formatDifference(-1e-10), "$0.00");
  assert.equal(formatDifference(3.637978807091713e-12), "$0.00");
  assert.equal(formatDifference(0.0049), "$0.00");
  assert.ok(isZeroToTheCent(-1e-10));
});

test("reconciliation difference: one cent either way is shown, never hidden", () => {
  assert.equal(formatDifference(0.01), "$0.01");
  assert.equal(formatDifference(-0.01), "-$0.01");
  assert.ok(!isZeroToTheCent(0.01));
  assert.ok(!isZeroToTheCent(-0.01));
});

test("reconciliation difference: a real mismatch keeps its cents and separators", () => {
  assert.equal(formatDifference(-1234.5), "-$1,234.50");
  assert.equal(formatDifference(12.5), "$12.50");
});

test("whole dollars: separators, rounding and no negative zero", () => {
  assert.equal(formatCurrency(108859.17), "$108,859");
  assert.equal(formatCurrency(-58521.26), "-$58,521");
  assert.equal(formatCurrency(-0), "$0");
  assert.equal(formatCurrency(-1e-9), "$0");
  assert.equal(formatCurrency(-0.4), "-$0.40");
  assert.equal(formatCurrency(0.01), "$0.01");
  assert.equal(formatCurrencyK(-0.0001), "$0");
});

test("signed whole dollars for a change", () => {
  assert.equal(formatSignedCurrency(1000), "+$1,000");
  assert.equal(formatSignedCurrency(-83268.43), "-$83,268");
  assert.equal(formatSignedCurrency(-0), "$0");
});

test("exact decimal strings: cents kept, negative zero dropped", () => {
  assert.equal(formatExactDollars("-58521.26"), "-$58,521.26");
  assert.equal(formatExactDollars("-0.00"), "$0.00");
  assert.equal(formatExactDollars("0.00"), "$0.00");
  assert.equal(formatExactWholeDollars("-58521.26"), "-$58,521");
  assert.equal(formatExactWholeDollars("107859.50"), "$107,860");
  assert.equal(formatExactWholeDollars("-0.00"), "$0");
  assert.equal(formatExactWholeDollars("-0.01"), "-$0.01");
  assert.equal(diffExact("107859.17", "108859.17"), "-1000.00");
});
