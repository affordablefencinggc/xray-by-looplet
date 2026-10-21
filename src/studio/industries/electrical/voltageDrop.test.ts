import assert from "node:assert/strict";
import test from "node:test";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic cable table, revision A" });
const run = (circuitId = "C1", over: Partial<Record<string, number>> = {}) => ({
  circuitId,
  nominalVoltageV: operand(over.v ?? 230),
  loadCurrentA: operand(over.i ?? 20),
  routeLengthM: operand(over.l ?? 50),
  cableMvPerAmpM: operand(over.mv ?? 4),
  maxDropPercent: operand(over.max ?? 5),
});

test("4 mV/A·m, 20 A over 50 m drops 4 V, 1.739 percent of 230 V", () => {
  const result = calculateVoltageDropDraft({ runs: [run()] });
  assert.equal(result.runs[0].dropV, 4);
  assert.equal(result.runs[0].dropPercent, (4 / 230) * 100);
  assert.equal(result.runs[0].withinSuppliedLimit, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("current-carrying capacity"));
});

test("a drop exactly at the supplied limit is within it; above is not", () => {
  // 10 V of 200 V is exactly 5 percent: 5 mV/A·m x 20 A x 100 m / 1000 = 10 V.
  const atLimit = calculateVoltageDropDraft({ runs: [run("C1", { v: 200, mv: 5, i: 20, l: 100, max: 5 })] });
  assert.equal(atLimit.runs[0].dropPercent, 5);
  assert.equal(atLimit.runs[0].withinSuppliedLimit, true);
  const over = calculateVoltageDropDraft({ runs: [run("C1", { v: 200, mv: 5, i: 20, l: 101, max: 5 })] });
  assert.equal(over.runs[0].withinSuppliedLimit, false);
  assert.equal(over.allWithinSuppliedLimit, false);
});

test("one failing run makes the overall result not within limit", () => {
  const result = calculateVoltageDropDraft({ runs: [run("C1"), run("C2", { l: 500 })] });
  assert.equal(result.runs[0].withinSuppliedLimit, true);
  assert.equal(result.runs[1].withinSuppliedLimit, false);
  assert.equal(result.allWithinSuppliedLimit, false);
});

test("zero or negative operands, a limit over 100, duplicates and extra keys are rejected", () => {
  assert.throws(() => calculateVoltageDropDraft({ runs: [run("C1", { i: 0 })] }));
  assert.throws(() => calculateVoltageDropDraft({ runs: [run("C1", { l: -1 })] }));
  assert.throws(() => calculateVoltageDropDraft({ runs: [run("C1", { max: 101 })] }));
  assert.throws(() => calculateVoltageDropDraft({ runs: [run("C1"), run("C1")] }));
  assert.throws(() => calculateVoltageDropDraft({ runs: [run()], extra: true }));
  assert.throws(() => calculateVoltageDropDraft({ runs: [] }));
});

test("input is not mutated", () => {
  const input = { runs: [run()] };
  const snapshot = JSON.stringify(input);
  calculateVoltageDropDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
