import assert from "node:assert/strict";
import test from "node:test";
import { checkReferenceCaseDraft } from "./referenceCase.ts";

const operand = (value: number, sourceReference: string) => ({ value, sourceReference });

const SOURCE_CASE = "Synthetic published case, revision A";
const SOURCE_ENGINE = "Synthetic engine run SC-03, run R1";
const SOURCE_FLUID = "Synthetic fluid property sheet, revision A";
const SOURCE_GRAVITY = "Synthetic local gravity value, revision A";
const SOURCE_TOLERANCE = "Synthetic designer tolerance, revision A";

type Overrides = Partial<Record<
  "density" | "gravity" | "computedFlow" | "pressureDrop" | "referenceFlow" | "referenceHead" | "operatingPoint" | "flowTolerance" | "headTolerance",
  number
>>;

// The reference states its own flow (5.4 L/s) and the flow at the operating point
// (5 L/s) as separate figures, so the report has to show both of them.
const buildCase = (over: Overrides = {}) => ({
  caseId: "RC-1",
  description: "Synthetic published case, revision A",
  conditions: {
    fluidDensityKgM3: operand(over.density ?? 1000, SOURCE_FLUID),
    gravityMPerS2: operand(over.gravity ?? 9.81, SOURCE_GRAVITY),
  },
  computed: {
    flowLps: operand(over.computedFlow ?? 5, SOURCE_ENGINE),
    pressureDropKpa: operand(over.pressureDrop ?? 49.05, SOURCE_ENGINE),
  },
  reference: {
    flowLps: operand(over.referenceFlow ?? 5.4, SOURCE_CASE),
    headLossM: operand(over.referenceHead ?? 5, SOURCE_CASE),
    operatingPointLps: operand(over.operatingPoint ?? 5, SOURCE_CASE),
  },
  tolerance: {
    flowLpsPercent: operand(over.flowTolerance ?? 5, SOURCE_TOLERANCE),
    headLossMPercent: operand(over.headTolerance ?? 5, SOURCE_TOLERANCE),
  },
});

// 49.05 kPa is 49050 Pa; over 1000 kg/m3 and 9.81 m/s2 that is 5 m of fluid.
const HEAD_LOSS_M = 5;

test("the worked example reports the case identity, the figures and the verdicts", () => {
  const result = checkReferenceCaseDraft(buildCase());
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-reference-case-v1");
  assert.equal(result.caseId, "RC-1");
  assert.equal(result.description, "Synthetic published case, revision A");
  assert.deepEqual(result.conditions, { fluidDensityKgM3: 1000, gravityMPerS2: 9.81 });
  assert.equal(result.computed.flowLps, 5);
  assert.equal(result.computed.pressureDropKpa, 49.05);
  assert.equal(result.computed.headLossM, HEAD_LOSS_M);
  // All three flow figures are visible: the computed flow, the flow the case states
  // and the flow at the reference operating point.
  assert.equal(result.reference.flowLps, 5.4);
  assert.equal(result.reference.operatingPointLps, 5);
  assert.equal(result.reference.headLossM, 5);
  assert.equal(result.reference.sourceReferences.headLossM, SOURCE_CASE);
  assert.equal(result.differences.flowDifferenceLps, 0);
  assert.equal(result.differences.headDifferenceM, 0);
  assert.equal(result.differences.flowDifferencePercent, 0);
  assert.equal(result.differences.headDifferencePercent, 0);
  assert.deepEqual(result.tolerance, { flowLpsPercent: 5, headLossMPercent: 5 });
  assert.equal(result.withinFlowTolerance, true);
  assert.equal(result.withinHeadTolerance, true);
  assert.equal(result.matches, true);
  assert.deepEqual(result.issues, []);
});

test("the head loss is the computed pressure drop in pascals over density times gravity", () => {
  const result = checkReferenceCaseDraft(buildCase({ pressureDrop: 58.86 }));
  assert.equal(result.computed.headLossM, (58.86 * 1000) / (1000 * 9.81));
  assert.equal(result.computed.headLossM, 6);
});

test("a flow outside the tolerance is reported and fails the match", () => {
  const result = checkReferenceCaseDraft(buildCase({ computedFlow: 6 }));
  assert.equal(result.differences.flowDifferenceLps, 1);
  assert.equal(result.differences.flowDifferencePercent, 20);
  assert.equal(result.withinFlowTolerance, false);
  assert.equal(result.withinHeadTolerance, true);
  assert.equal(result.matches, false);
  assert.deepEqual(result.issues, [{
    kind: "flow-differs-from-reference",
    flowDifferencePercent: 20,
    flowTolerancePercent: 5,
  }]);
});

test("a head loss outside the tolerance is reported and fails the match", () => {
  const result = checkReferenceCaseDraft(buildCase({ pressureDrop: 58.86 }));
  assert.equal(result.computed.headLossM, 6);
  assert.equal(result.differences.headDifferenceM, 1);
  assert.equal(result.differences.headDifferencePercent, 20);
  assert.equal(result.withinHeadTolerance, false);
  assert.equal(result.withinFlowTolerance, true);
  assert.equal(result.matches, false);
  assert.deepEqual(result.issues, [{
    kind: "head-differs-from-reference",
    headDifferencePercent: 20,
    headTolerancePercent: 5,
  }]);
});

test("both figures outside the tolerance are reported together", () => {
  const result = checkReferenceCaseDraft(buildCase({ computedFlow: 6, pressureDrop: 58.86 }));
  assert.equal(result.issues.length, 2);
  assert.equal(result.issues[0].kind, "flow-differs-from-reference");
  assert.equal(result.issues[1].kind, "head-differs-from-reference");
  assert.equal(result.withinFlowTolerance, false);
  assert.equal(result.withinHeadTolerance, false);
  assert.equal(result.matches, false);
});

test("a flow exactly at the tolerance is within it", () => {
  // 5.625 L/s against a 5 L/s operating point is a 12.5 percent difference.
  const result = checkReferenceCaseDraft(buildCase({ computedFlow: 5.625, flowTolerance: 12.5 }));
  assert.equal(result.differences.flowDifferenceLps, 0.625);
  assert.equal(result.differences.flowDifferencePercent, 12.5);
  assert.equal(result.withinFlowTolerance, true);
  assert.equal(result.matches, true);
});

test("a flow just over the tolerance is not within it", () => {
  const result = checkReferenceCaseDraft(buildCase({ computedFlow: 5.63, flowTolerance: 12.5 }));
  assert.equal(result.differences.flowDifferencePercent > 12.5, true);
  assert.equal(result.withinFlowTolerance, false);
  assert.equal(result.matches, false);
});

test("a head loss exactly at the tolerance is within it", () => {
  // A computed head loss of 6 m against a published 5 m is a 20 percent
  // difference.
  const result = checkReferenceCaseDraft(buildCase({ pressureDrop: 58.86, headTolerance: 20 }));
  assert.equal(result.differences.headDifferencePercent, 20);
  assert.equal(result.withinHeadTolerance, true);
  assert.equal(result.matches, true);
});

test("a head loss just over the tolerance is not within it", () => {
  const result = checkReferenceCaseDraft(buildCase({ pressureDrop: 60, headTolerance: 20 }));
  assert.equal(result.differences.headDifferencePercent > 20, true);
  assert.equal(result.withinHeadTolerance, false);
  assert.equal(result.matches, false);
});

test("a tolerance of zero is rejected, so an exact match needs a very small positive percentage", () => {
  assert.throws(() => checkReferenceCaseDraft(buildCase({ flowTolerance: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ headTolerance: 0 })));
  // A very small positive percentage is how an exact match is asked for.
  const result = checkReferenceCaseDraft(buildCase({ flowTolerance: 0.001, headTolerance: 0.001 }));
  assert.equal(result.withinFlowTolerance, true);
  assert.equal(result.withinHeadTolerance, true);
  assert.equal(result.matches, true);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => checkReferenceCaseDraft(buildCase({ density: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ density: -1000 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ gravity: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ gravity: -9.81 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ computedFlow: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ computedFlow: -5 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ pressureDrop: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ pressureDrop: -49.05 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ referenceFlow: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ referenceHead: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ referenceHead: -5 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ operatingPoint: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ operatingPoint: -5 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ flowTolerance: 0 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ headTolerance: -1 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ computedFlow: Number.MAX_SAFE_INTEGER + 10 })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ pressureDrop: Number.POSITIVE_INFINITY })));
  assert.throws(() => checkReferenceCaseDraft(buildCase({ operatingPoint: Number.NaN })));
});

test("an operand without a source reference is rejected, as are extra keys", () => {
  const caseInput = buildCase();
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    computed: { ...caseInput.computed, flowLps: { value: 5 } },
  }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    reference: { ...caseInput.reference, headLossM: { value: 5, sourceReference: "  " } },
  }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    tolerance: { ...caseInput.tolerance, flowLpsPercent: { value: 5, sourceReference: "" } },
  }));
  assert.throws(() => checkReferenceCaseDraft({ ...caseInput, extra: true }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    conditions: { ...caseInput.conditions, fluidTemperatureC: 20 },
  }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    reference: { ...caseInput.reference, referenceCaseId: "RC-2" },
  }));
});

test("a missing reference, a missing tolerance or a missing computed figure is rejected", () => {
  const caseInput = buildCase();
  const { reference, ...withoutReference } = caseInput;
  assert.throws(() => checkReferenceCaseDraft(withoutReference));
  assert.throws(() => checkReferenceCaseDraft({ ...caseInput, reference: undefined }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    reference: {
      flowLps: operand(5.4, SOURCE_CASE),
      headLossM: operand(5, SOURCE_CASE),
    },
  }));
  assert.throws(() => checkReferenceCaseDraft({
    ...caseInput,
    reference: {
      flowLps: operand(5.4, SOURCE_CASE),
      operatingPointLps: operand(5, SOURCE_CASE),
    },
  }));
  const { tolerance, ...withoutTolerance } = caseInput;
  assert.throws(() => checkReferenceCaseDraft(withoutTolerance));
  const { computed, ...withoutComputed } = caseInput;
  assert.throws(() => checkReferenceCaseDraft(withoutComputed));
  assert.throws(() => checkReferenceCaseDraft({ ...caseInput, caseId: "" }));
});

test("the formula strings state the units used", () => {
  const result = checkReferenceCaseDraft(buildCase());
  assert.equal(result.formula.headLossM, "head loss (m of fluid) = pressure drop (kPa) x 1000 / (fluid density (kg/m3) * gravity (m/s2))");
  assert.equal(result.formula.differencePercent, "difference percent = |difference| / reference figure * 100");
});

test("the input is not mutated", () => {
  const input = buildCase();
  const snapshot = JSON.stringify(input);
  checkReferenceCaseDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});

// Physical anchor: a pressure of 9.81 kPa is 9810 Pa, and water at 1000 kg/m3 under
// 9.81 m/s2 weighs 9810 N/m3, so 9.81 kPa of water is one metre of head. 98.1 kPa is
// ten metres. The kilopascals must become pascals before the division.
test("the head loss converts kilopascals to pascals: 9.81 kPa of water is one metre of head", () => {
  const one = checkReferenceCaseDraft(buildCase({ pressureDrop: 9.81, referenceHead: 1 }));
  assert.ok(Math.abs(one.computed.headLossM - 1) < 1e-12, `expected 1 m, got ${one.computed.headLossM} m`);
  assert.equal(one.withinHeadTolerance, true);
  const ten = checkReferenceCaseDraft(buildCase({ pressureDrop: 98.1, referenceHead: 10 }));
  assert.ok(Math.abs(ten.computed.headLossM - 10) < 1e-11, `expected 10 m, got ${ten.computed.headLossM} m`);
  assert.equal(ten.withinHeadTolerance, true);
});
