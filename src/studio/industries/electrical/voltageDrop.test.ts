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
  assert.throws(() => calculateVoltageDropDraft({ runs: [{ ...run(), supplyPath: { status: "stated", boardIds: ["DB-1"], submains: [{ boardId: "DB-1", dropV: { value: -1, sourceReference: "Synthetic" } }] } }] }));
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

test("a downstream run adds each sourced submain drop and divides the sum by the supplied voltage", () => {
  const result = calculateVoltageDropDraft({ runs: [{
    ...run("RG1", { v: 400, i: 10.4, l: 32, mv: 5 }),
    supplyPath: {
      status: "stated",
      boardIds: ["MB-1", "SB-2"],
      submains: [{ boardId: "SB-2", dropV: { ...operand(1.25), sourceReference: "Synthetic submain calculation, revision A" } }],
    },
  }] });
  const calculated = result.runs[0];
  assert.equal(calculated.dropV, 1.664);
  assert.equal(calculated.upstreamSubmainDropV, 1.25);
  assert.ok(Math.abs(calculated.totalDropV! - 2.914) < 1e-12);
  assert.ok(Math.abs(calculated.totalDropPercent! - 0.7285) < 1e-12);
  assert.equal(calculated.withinSuppliedLimit, true);
  assert.equal(calculated.inputs.supplyPath?.status, "stated");
  assert.equal(calculated.inputs.supplyPath?.status === "stated" ? calculated.inputs.supplyPath.submains[0].dropV?.sourceReference : "", "Synthetic submain calculation, revision A");
});

test("a sourced zero submain drop is a real value and is included in the stated path total", () => {
  const result = calculateVoltageDropDraft({ runs: [{
    ...run("RG1", { v: 400, i: 10.4, l: 32, mv: 5 }),
    supplyPath: {
      status: "stated",
      boardIds: ["MB-1", "SB-2"],
      submains: [{ boardId: "SB-2", dropV: { value: 0, sourceReference: "Synthetic submain calculation, revision A" } }],
    },
  }] });
  assert.equal(result.runs[0].upstreamSubmainDropV, 0);
  assert.equal(result.runs[0].totalDropV, result.runs[0].dropV);
  assert.equal(result.runs[0].totalDropPercent, result.runs[0].dropPercent);
});

test("a stated supply path with an unstated submain drop does not silently use zero", () => {
  const result = calculateVoltageDropDraft({ runs: [{
    ...run("RG1", { v: 400, i: 10.4, l: 32, mv: 5 }),
    supplyPath: { status: "stated", boardIds: ["MB-1", "SB-2"], submains: [{ boardId: "SB-2" }] },
  }] });
  const calculated = result.runs[0];
  assert.equal(calculated.dropV, 1.664);
  assert.equal(calculated.upstreamSubmainDropV, null);
  assert.equal(calculated.totalDropV, null);
  assert.equal(calculated.totalDropPercent, null);
  assert.equal(calculated.withinSuppliedLimit, null);
});

test("a run without a stated supply keeps the local drop but does not report a supply-total percentage", () => {
  const result = calculateVoltageDropDraft({ runs: [{ ...run("RG1", { v: 400, i: 10.4, l: 32, mv: 5 }), supplyPath: { status: "not-stated" } }] });
  assert.equal(result.runs[0].dropV, 1.664);
  assert.equal(result.runs[0].totalDropV, null);
  assert.equal(result.runs[0].totalDropPercent, null);
});
