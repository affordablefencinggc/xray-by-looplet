import assert from "node:assert/strict";
import test from "node:test";
import { calculatePipeFlowCheckDraft } from "./pipeFlowCheck.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic pressure loss table, revision A" });
type Overrides = Partial<Record<"flow" | "diameter" | "length" | "lossPerMetre" | "maxVelocity" | "fittingLength" | "maxLoss", number>>;
const run = (runId: string, over: Overrides = {}) => ({
  runId,
  flowLps: operand(over.flow ?? 5),
  internalDiameterMm: operand(over.diameter ?? 50),
  lengthM: operand(over.length ?? 30),
  lossPerMetreKpa: operand(over.lossPerMetre ?? 0.25),
  maxVelocityMs: operand(over.maxVelocity ?? 3),
  ...(over.fittingLength === undefined ? {} : { fittingEquivalentLengthM: operand(over.fittingLength) }),
  ...(over.maxLoss === undefined ? {} : { maxPressureLossKpa: operand(over.maxLoss) }),
});

// 5 L/s through a 50 mm internal pipe: 0.005 m3/s over pi * 0.05^2 / 4.
const VELOCITY_MS = 2.546479089470325;

test("the worked example reports velocity, straight loss and total loss for one run", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: 6, maxLoss: 12 })] });
  const r = result.runs[0];
  assert.equal(r.runId, "R1");
  assert.equal(r.velocityMs, VELOCITY_MS);
  assert.equal(r.withinVelocityLimit, true);
  assert.equal(r.straightRunLossKpa, 7.5);
  assert.equal(r.totalLossKpa, 9);
  assert.equal(r.withinLossLimit, true);
  assert.equal(result.withinLimits, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-pipe-flow-check-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
});

test("a velocity exactly at the supplied limit is within it", () => {
  // The designer entered the computed velocity itself as the ceiling.
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { maxVelocity: VELOCITY_MS })] });
  assert.equal(result.runs[0].velocityMs, VELOCITY_MS);
  assert.equal(result.runs[0].withinVelocityLimit, true);
});

test("a velocity just over the supplied limit is not within it", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { flow: 5.01, maxVelocity: VELOCITY_MS })] });
  assert.equal(result.runs[0].velocityMs > VELOCITY_MS, true);
  assert.equal(result.runs[0].withinVelocityLimit, false);
  assert.equal(result.withinLimits, false);
});

test("a pressure loss exactly at the supplied limit is within it", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: 6, maxLoss: 9 })] });
  assert.equal(result.runs[0].totalLossKpa, 9);
  assert.equal(result.runs[0].withinLossLimit, true);
  assert.equal(result.withinLimits, true);
});

test("a pressure loss over the supplied limit fails the overall result", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: 6, maxLoss: 8 })] });
  assert.equal(result.runs[0].totalLossKpa, 9);
  assert.equal(result.runs[0].withinLossLimit, false);
  assert.equal(result.withinLimits, false);
});

test("one failing run makes the overall result not within limits", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [
    run("R1", { flow: 1, fittingLength: 6, maxLoss: 12 }),
    run("R2", { flow: 5.01, maxVelocity: VELOCITY_MS, fittingLength: 6, maxLoss: 12 }),
  ] });
  assert.equal(result.runs[0].withinVelocityLimit, true);
  assert.equal(result.runs[1].withinVelocityLimit, false);
  assert.equal(result.withinLimits, false);
});

test("a missing fitting equivalent length leaves the total loss null and never zero", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { maxLoss: 12 })] });
  assert.equal(result.runs[0].straightRunLossKpa, 7.5);
  assert.equal(result.runs[0].totalLossKpa, null);
  assert.notEqual(result.runs[0].totalLossKpa, 0);
  assert.equal(result.runs[0].withinLossLimit, null);
  assert.equal(result.withinLimits, null);
});

test("a run with no loss limit reports a null loss verdict", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: 6 })] });
  assert.equal(result.runs[0].totalLossKpa, 9);
  assert.equal(result.runs[0].withinLossLimit, null);
  assert.equal(result.withinLimits, null);
});

test("a duplicated run id is reported and counted once", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [
    run("R1", { fittingLength: 6, maxLoss: 12 }),
    run("R1", { flow: 9, fittingLength: 6, maxLoss: 12 }),
  ] });
  assert.equal(result.runs.length, 1);
  // The first entry is the one kept: 5 L/s, not the 9 L/s of the repeat.
  assert.equal(result.runs[0].velocityMs, VELOCITY_MS);
  assert.deepEqual(result.issues, [{ kind: "duplicate-run-id", runId: "R1" }]);
});

test("the formula strings state the units used", () => {
  const result = calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: 6, maxLoss: 12 })] });
  assert.equal(result.runs[0].formula, "velocity (m/s) = (flow L/s / 1000) / (pi * (internal diameter mm / 1000)^2 / 4)");
  assert.equal(result.runs[0].lossFormula, "total loss (kPa) = loss per metre (kPa/m) * (length (m) + fitting equivalent length (m))");
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { flow: 0 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { flow: -1 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { diameter: 0 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { length: -3 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { lossPerMetre: 0 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { maxVelocity: 0 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { fittingLength: -2 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { maxLoss: 0 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { length: Number.MAX_SAFE_INTEGER + 10 })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { flow: Number.POSITIVE_INFINITY })] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1", { flow: Number.NaN })] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty run lists", () => {
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [{
    runId: "R1",
    flowLps: { value: 5 },
    internalDiameterMm: operand(50),
    lengthM: operand(30),
    lossPerMetreKpa: operand(0.25),
    maxVelocityMs: operand(3),
  }] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [{ ...run("R1"), flowLps: { value: 5, sourceReference: "  " } }] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [run("R1")], extra: true }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [{ ...run("R1"), material: "Copper" }] }));
  assert.throws(() => calculatePipeFlowCheckDraft({ runs: [] }));
});

test("the input is not mutated", () => {
  const input = { runs: [run("R1", { fittingLength: 6, maxLoss: 12 })] };
  const snapshot = JSON.stringify(input);
  calculatePipeFlowCheckDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
