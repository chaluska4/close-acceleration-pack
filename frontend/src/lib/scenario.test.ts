import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fresh, model, source } from "./scenario.ts";
import type { Report } from "./report";

const file = new URL("../data/variance.json", import.meta.url);
const report = { variance: JSON.parse(readFileSync(file, "utf8")) } as Report;
const s = source(report);

test("a neutral case reproduces the source to the cent", () => {
  const v = model(s, fresh()).value!;
  assert.deepEqual(v.scenario, s.actual);
  assert.equal(v.vsForecast, 1498148);
  assert.equal(v.gap, -5852126);
  assert.equal(v.change, 0);
});

test("recovering budget margin at actual volume does not close the gap", () => {
  const v = model(s, { ...fresh(), budgetMargin: true }).value!;
  assert.equal(v.change, 1866486);
  assert.equal(v.gap, -3985640);
  assert.equal(v.extra, 89565);
  assert.equal(v.effect.revenue, 0);
  assert.equal(v.effect.expenses, 0);
});

test("restoring both leaves only net excess operating expenses", () => {
  const v = model(s, { ...fresh(), budgetMargin: true, budgetRevenue: true }).value!;
  assert.equal(v.gap, -280195);
  assert.equal(v.scenario.oi, 16457848);
  assert.equal(v.gap, s.budget.opex - s.actual.opex);
  assert.equal(v.scenario.gross, s.budget.gross);
  assert.deepEqual(
    v.over.map((x) => x.line),
    ["Marketing", "Salaries"],
  );
  assert.equal(Math.round(v.recovered! * 1000), 952);
});

test("user can model a break-even spend change to the cent or beat budget", () => {
  const draft = { ...fresh(), budgetRevenue: true, budgetMargin: true, Marketing: "-2801.95" };
  assert.equal(model(s, draft).value!.gap, 0);
  const v = model(s, { ...draft, Other: "-0.01" }).value!;
  assert.equal(v.gap, 1);
  assert.equal(v.extra, null);
});

test("custom driver bridge adds up; neither report nor inputs mutated", () => {
  const prior = structuredClone(s);
  const d = { ...fresh(), growth: "6.15", margin: "43.65", Salaries: "135", Marketing: "-170.27", Other: "15.01" };
  const v = model(s, d).value!;
  assert.equal(v.effect.expenses, 2026);
  assert.equal(v.change, v.effect.revenue + v.effect.margin + v.effect.expenses);
  assert.deepEqual(s, prior);
  assert.equal(d.growth, "6.15");
});

test("non-positive margins never suggest positive sales as a fix", () => {
  for (const margin of ["0", "-1.25"]) {
    const v = model(s, { ...fresh(), margin }).value!;
    assert.ok(v.scenario.oi < 0);
    assert.equal(v.extra, null);
  }
});

test("invalid / incomplete inputs produce no result", () => {
  for (const field of [
    { growth: "-100" },
    { growth: "1e7" },
    { growth: "1000.01" },
    { margin: "100.1" },
    { Marketing: "-70404.14" },
    { Other: "0.005" },
    { Salaries: "-" },
    { Facilities: "" },
  ])
    assert.equal(model(s, { ...fresh(), ...field }).value, null);
});

test("an inconsistent close is never used for planning", () => {
  const changed = structuredClone(report);
  changed.variance.comparisons.budget.rows.find((row) => row.line_item === "COGS")!.actual += 0.01;
  assert.throws(() => source(changed), /reconcile/);
});

test("above-plan sources do not present an artificial recovery percentage", () => {
  const v = model({ ...s, budget: s.forecast }, fresh()).value!;
  assert.equal(v.gap, 1498148);
  assert.equal(v.recovered, null);
  assert.equal(v.extra, null);
});
