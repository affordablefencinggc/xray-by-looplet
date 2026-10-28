import assert from "node:assert/strict";
import test from "node:test";
import { description, execute, inputSchema, name, plumbingContract } from "./assistantTool.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic plumbing basis, revision A" });

/** The tool returns the engine's own result for the calculation that was chosen, so
 * each assertion names the shape it expects rather than the union. */
// The published shape puts a calculation's fields beside `calculation`. The test bodies keep
// writing {calculation, input} for readability and this lifts the fields up the same way a model must.
const flat = (call: { calculation: string; input: Record<string, unknown> }) => ({ calculation: call.calculation, ...call.input });
const run = <T>(call: unknown) => execute(flat(call as { calculation: string; input: Record<string, unknown> })) as unknown as T;

test("the tool declares one name, a description and a JSON schema", () => {
  assert.equal(name, "calculate_draft_plumbing");
  assert.ok(description.length > 100, "the description must say what the tool does");
  assert.ok(description.includes("never invent"), "the description must forbid inventing inputs");
  assert.ok(description.includes("draft"), "the description must state the draft boundary");
  assert.equal(typeof inputSchema, "object");
});

test("the JSON schema offers every calculation with its own input shape", () => {
  const schema = inputSchema as { oneOf?: Array<{ properties?: { calculation?: { const?: string } } }> };
  const names = (schema.oneOf ?? []).map((entry) => entry.properties?.calculation?.const).filter(Boolean);
  assert.deepEqual(names, [
    "pipe-schedule", "fixture-demand", "pipe-flow-check", "drainage-falls", "roof-catchment",
    "network-connectivity", "gas-supply", "process-service", "reference-case", "outlet-capacity",
    "support-spacing", "schedule-consistency",
  ]);
});

test("a pipe schedule runs and reports the draft envelope and the contract", () => {
  const result = run<{
    calculation: string; status: string; verifiedQuoteEligible: boolean;
    groups: Array<{ orderLengthM: number }>; plumbingContract: Record<string, string>;
  }>({
    calculation: "pipe-schedule",
    input: { runs: [{ runId: "R1", material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(10.01) }] },
  });
  assert.equal(result.calculation, "pipe-schedule");
  assert.equal(result.groups[0].orderLengthM, 11);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.plumbingContract.unknownRule.includes("null"));
});

test("a gas supply runs and reports a gas type mismatch", () => {
  const result = run<{
    appliances: Array<{ gasTypeMatchesService: boolean }>;
    issues: Array<{ kind: string }>;
  }>({
    calculation: "gas-supply",
    input: {
      service: { gasType: "natural gas", supplyPressureKpa: operand(5), gasDensityKgM3: operand(0.72), referenceCalorificValueMjKg: operand(36), referenceTemperatureC: operand(15) },
      branches: [{ branchId: "BR-1", nominalDiameterMm: operand(25), lengthM: operand(10), pressureDropPerMetreKpa: operand(0.25), maxVelocityMs: operand(8) }],
      appliances: [{ applianceId: "AP-1", branchId: "BR-1", gasType: "LPG", ratedInputKw: operand(30), minimumSupplyPressureKpa: operand(1.8) }],
    },
  });
  assert.equal(result.appliances[0].gasTypeMatchesService, false);
  assert.equal(result.issues[0].kind, "gas-type-mismatch");
});

test("a process service runs and reports a fluid mismatch", () => {
  const result = run<{ issues: Array<{ kind: string }> }>({
    calculation: "process-service",
    input: {
      service: { fluid: "heating water", supplyPressureKpa: operand(6), supplyTemperatureC: operand(80), densityKgM3: operand(950) },
      branches: [{ branchId: "BR-1", material: "steel", nominalDiameterMm: operand(50), lengthM: operand(20), pressureDropPerMetreKpa: operand(0.1), maxVelocityMs: operand(3), maxPressureKpa: operand(10), maxTemperatureC: operand(90) }],
      consumers: [{ consumerId: "CN-1", branchId: "BR-1", fluid: "chilled water", demandM3PerHour: operand(12), minSupplyPressureKpa: operand(2), maxPressureKpa: operand(10), maxTemperatureC: operand(90) }],
    },
  });
  assert.equal(result.issues.some((issue) => issue.kind === "fluid-mismatch"), true);
});

test("a reference case runs and reports a difference outside the tolerance", () => {
  const result = run<{ matches: boolean; issues: Array<{ kind: string }> }>({
    calculation: "reference-case",
    input: {
      caseId: "RC-1",
      description: "Synthetic published case",
      conditions: { fluidDensityKgM3: operand(1000), gravityMPerS2: operand(9.81) },
      computed: { flowLps: operand(5), pressureDropKpa: operand(10) },
      reference: { flowLps: operand(5.4), headLossM: operand(1), operatingPointLps: operand(5) },
      tolerance: { flowLpsPercent: operand(1), headLossMPercent: operand(1) },
    },
  });
  assert.equal(result.matches, false);
  assert.ok(result.issues.length >= 1);
});

test("an outlet capacity check and a support spacing check both run", () => {
  const outlets = run<{ outlets: Array<{ flowM3PerSecond: number; withinCapacity: boolean }> }>({
    calculation: "outlet-capacity",
    input: {
      designRainfallIntensityMmPerHour: operand(45),
      outlets: [{ outletId: "OUT-1", capacityM3PerSecond: operand(0.001), catchments: [{ catchmentId: "RC-1", areaM2: operand(120) }] }],
    },
  });
  // 120 m2 at 45 mm/h is 1.5 L/s = 0.0015 m3/s, over a 0.001 m3/s outlet.
  assert.equal(outlets.outlets[0].flowM3PerSecond, 0.0015);
  assert.equal(outlets.outlets[0].withinCapacity, false);

  const supports = run<{ runs: Array<{ supportCount: number | null }> }>({
    calculation: "support-spacing",
    input: {
      runs: [{ runId: "PR-1", material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(30), maxSupportSpacingM: operand(3), barePipeLengthM: operand(30) }],
    },
  });
  assert.equal(supports.runs[0].supportCount, 10);
});

test("a network connectivity check and a drainage falls check both run", () => {
  const network = run<{ issues: Array<{ kind: string }> }>({
    calculation: "network-connectivity",
    input: {
      nodes: [{ nodeId: "N1" }, { nodeId: "N2" }],
      pipes: [{ pipeId: "P1", fromNodeId: "N1", toNodeId: "N2" }, { pipeId: "P2", fromNodeId: "N1", toNodeId: "N1" }],
    },
  });
  assert.equal(network.issues.some((issue) => issue.kind === "self-loop"), true);

  const falls = run<{ withinLimits: boolean; runs: Array<{ gradientText: string | null }> }>({
    calculation: "drainage-falls",
    input: { runs: [{ runId: "DR-1", upstreamInvertM: operand(3.25), downstreamInvertM: operand(2.75), lengthM: operand(30), minimumGradientOneIn: operand(60) }] },
  });
  assert.equal(falls.withinLimits, true);
  assert.equal(falls.runs[0].gradientText, "1 in 60");
});

test("a schedule consistency check runs and reports where the representations disagree", () => {
  const result = run<{ issues: Array<{ kind: string }> }>({
    calculation: "schedule-consistency",
    input: {
      risers: [{ riserId: "R1", service: "cold water", branchId: "BR-1", nodeId: "N-R1", nominalDiameterMm: operand(22) }],
      fixtures: [{ fixtureId: "F1", riserId: "R1", branchId: "BR-1", loadingUnits: operand(2) }],
      runs: [{ runId: "PR-1", riserId: "R1", material: "Copper", nominalDiameterMm: operand(15), lengthM: operand(12) }],
      schematic: { nodes: [{ nodeId: "N-R1" }], pipes: [{ pipeId: "P1", fromNodeId: "N-R1", toNodeId: "N-R1" }] },
    },
  });
  assert.equal(result.issues.some((issue) => issue.kind === "run-diameter-disagrees"), true);
});

test("a nested input object is refused, only fields beside the calculation are accepted", () => {
  const nested = { calculation: "pipe-schedule", input: { runs: [{ runId: "R1", material: "Copper", nominalDiameterMm: operand(22), lengthM: operand(10) }] } };
  assert.throws(() => execute(nested));
  assert.doesNotThrow(() => execute(flat(nested)));
});

test("every published branch carries its fields beside the calculation and keeps its required list", () => {
  const schema = inputSchema as { oneOf: Array<{ properties: Record<string, unknown>; required: string[] }> };
  for (const branch of schema.oneOf) {
    assert.equal("input" in branch.properties, false, "a branch still nests its fields under input");
    assert.ok(branch.required.includes("calculation"));
    assert.ok(branch.required.length > 1, "a branch lost its required fields");
  }
});

// The assistant request validator rejects a tool declaration deeper than 16 levels (boundedJson in
// src/studio/assistant/contract.ts) and the registration in appTools.ts wraps every adapter schema in
// objectSchema({ expectedJobId, input }), which adds two levels. This keeps the tool inside the bound as
// registered; before the flatten it measured 17 and every assistant turn failed with
// "Tool JSON exceeds supported bounds".
test("the schema stays inside the assistant request bound once the registration wrapper is added", () => {
  const depth = (value: unknown, level = 0): number => {
    let deepest = level;
    if (value && typeof value === "object") for (const child of Array.isArray(value) ? value : Object.values(value)) deepest = Math.max(deepest, depth(child, level + 1));
    return deepest;
  };
  const registered = { type: "object", properties: { expectedJobId: { type: "string" }, input: inputSchema }, required: ["expectedJobId", "input"] };
  assert.ok(depth(registered) <= 16, "registered depth " + depth(registered) + " exceeds the 16 level bound");
});

test("an unknown calculation is refused rather than guessed", () => {
  assert.throws(() => execute({ calculation: "sewerage", input: {} }));
});

test("a missing source reference is refused rather than calculated", () => {
  assert.throws(() => execute(flat({
    calculation: "pipe-schedule",
    input: { runs: [{ runId: "R1", material: "Copper", nominalDiameterMm: { value: 22 }, lengthM: operand(10) }] },
  })), /sourceReference/);
});

test("a value with no reference for one calculation never leaks into another", () => {
  assert.throws(() => execute(flat({
    calculation: "roof-catchment",
    input: { designRainfallIntensityMmPerHour: operand(45), catchments: [{ catchmentId: "RC-1", areaM2: { value: 120 } }] },
  })), /sourceReference/);
});

test("the contract states the rules an explanation must not infer", () => {
  const contract = plumbingContract as unknown as Record<string, string>;
  for (const key of ["unknownRule", "orderLengthRule", "demandRule", "pressureRule", "designConditionRule", "draftRule", "referenceCaseRule"]) {
    assert.ok(contract[key].length > 20, "the contract is missing " + key);
  }
  assert.ok(contract.unknownRule.includes("null"));
  assert.ok(contract.orderLengthRule.includes("UP"));
});
