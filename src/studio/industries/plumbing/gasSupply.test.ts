import assert from "node:assert/strict";
import test from "node:test";
import { calculateGasSupplyDraft } from "./gasSupply.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic gas design basis, revision A" });

// A 50 kW branch at CV 36 MJ/kg and density 0.72 kg/m3 carries 5 kg/h, 6.9444 m3/h,
// and at 25 mm internal diameter 3.9297516812813664 m/s. A 30 kW branch on the same
// pipe carries 3 kg/h and 2.35785100876882 m/s.
const BRANCH_VELOCITY_MS = 3.9297516812813664;
const SINGLE_APPLIANCE_VELOCITY_MS = 2.35785100876882;

const service = (over: Record<string, unknown> = {}) => ({
  gasType: "natural gas",
  supplyPressureKpa: operand(5),
  gasDensityKgM3: operand(0.72),
  referenceCalorificValueMjKg: operand(36),
  referenceTemperatureC: operand(15),
  ...over,
});

const branch = (branchId: string, over: Record<string, unknown> = {}) => ({
  branchId,
  nominalDiameterMm: operand(25),
  lengthM: operand(10),
  pressureDropPerMetreKpa: operand(0.25),
  fittingEquivalentLengthM: operand(2),
  maxVelocityMs: operand(8),
  ...over,
});

const appliance = (applianceId: string, branchId: string, ratedInputKw: number, over: Record<string, unknown> = {}) => ({
  applianceId,
  branchId,
  gasType: "natural gas",
  ratedInputKw: operand(ratedInputKw),
  minimumSupplyPressureKpa: operand(1.8),
  ...over,
});

test("a gas service reports demand, velocity and the pressure at each appliance", () => {
  const result = calculateGasSupplyDraft({
    service: service({ declaredCapacityKw: operand(60) }),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20)],
  });
  assert.equal(result.appliances[0].massFlowKgPerHour, 3);
  assert.equal(result.appliances[0].volumeFlowM3PerHour, 4.166666666666667);
  assert.equal(result.appliances[1].massFlowKgPerHour, 2);
  assert.equal(result.appliances[1].volumeFlowM3PerHour, 2.7777777777777777);
  assert.equal(result.branches[0].totalRatedInputKw, 50);
  assert.equal(result.branches[0].massFlowKgPerHour, 5);
  assert.equal(result.branches[0].velocityMs, BRANCH_VELOCITY_MS);
  assert.equal(result.branches[0].withinVelocityLimit, true);
  assert.equal(result.branches[0].pressureDropKpa, 3);
  assert.equal(result.branches[0].pressureAtBranchEndKpa, 2);
  assert.equal(result.appliances[0].pressureAtApplianceKpa, 2);
  assert.equal(result.appliances[0].withinAppliancePressureLimit, true);
  assert.equal(result.appliances[0].gasTypeMatchesService, true);
  assert.equal(result.totals.totalRatedInputKw, 50);
  assert.equal(result.totals.withinServiceCapacity, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-gas-supply-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
  assert.equal(result.exclusions.length > 0, true);
  assert.deepEqual(result.issues, []);
});

test("the demand and velocity formulas state the units they use", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30)],
  });
  assert.equal(result.formula.demand, "mass flow (kg/h) = rated input (kW) x 3.6 / reference calorific value (MJ/kg)");
  assert.equal(result.formula.volume, "volume flow (m3/h) = mass flow (kg/h) / gas density (kg/m3)");
  assert.equal(result.formula.velocity, "velocity (m/s) = (volume flow (m3/h) / 3600) / (pi * (nominal diameter (mm) / 1000)^2 / 4)");
});

test("an appliance rated for a different gas type is reported", () => {
  const result = calculateGasSupplyDraft({
    service: service({ gasType: "natural gas" }),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20, { gasType: "LPG" })],
  });
  assert.deepEqual(result.issues, [
    { kind: "gas-type-mismatch", applianceId: "AP-2", serviceGasType: "natural gas", applianceGasType: "LPG" },
  ]);
  assert.equal(result.appliances[1].gasTypeMatchesService, false);
  assert.equal(result.appliances[0].gasTypeMatchesService, true);
});

test("an appliance on a branch that is not declared is reported and joins no branch", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-9", "BR-9", 20)],
  });
  assert.deepEqual(result.issues, [{ kind: "unknown-branch", applianceId: "AP-9", branchId: "BR-9" }]);
  assert.equal(result.branches.length, 1);
  assert.equal(result.branches[0].totalRatedInputKw, 30);
  assert.deepEqual(result.branches[0].applianceIds, ["AP-1"]);
  assert.equal(result.appliances[1].pressureAtApplianceKpa, null);
  assert.equal(result.appliances[1].withinAppliancePressureLimit, null);
});

test("a demand above the declared service capacity is reported", () => {
  const result = calculateGasSupplyDraft({
    service: service({ declaredCapacityKw: operand(40) }),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20)],
  });
  assert.deepEqual(result.issues, [
    { kind: "service-capacity-exceeded", demandedKw: 50, declaredCapacityKw: 40 },
  ]);
  assert.equal(result.totals.withinServiceCapacity, false);
});

test("no declared service capacity leaves the capacity verdict unknown, never true", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30)],
  });
  assert.equal(result.totals.withinServiceCapacity, null);
  assert.notEqual(result.totals.withinServiceCapacity, true);
  assert.equal(result.service.declaredCapacityKw, null);
});

test("a missing fitting equivalent length leaves the branch pressure unknown, never zero", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1", { fittingEquivalentLengthM: undefined })],
    appliances: [appliance("AP-1", "BR-1", 30)],
  });
  assert.equal(result.branches[0].pressureDropKpa, null);
  assert.equal(result.branches[0].pressureAtBranchEndKpa, null);
  assert.equal(result.appliances[0].pressureAtApplianceKpa, null);
  assert.equal(result.appliances[0].withinAppliancePressureLimit, null);
  assert.notEqual(result.branches[0].pressureDropKpa, 0);
});

test("a branch velocity over the supplied limit is reported", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1", { maxVelocityMs: operand(3) })],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20)],
  });
  assert.deepEqual(result.issues, [
    { kind: "branch-velocity-over-limit", branchId: "BR-1", velocityMs: BRANCH_VELOCITY_MS, maxVelocityMs: 3 },
  ]);
  assert.equal(result.branches[0].withinVelocityLimit, false);
});

test("a velocity exactly at the supplied limit is within it", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1", { maxVelocityMs: operand(BRANCH_VELOCITY_MS) })],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-2", "BR-1", 20)],
  });
  assert.equal(result.branches[0].velocityMs, BRANCH_VELOCITY_MS);
  assert.equal(result.branches[0].withinVelocityLimit, true);
  assert.deepEqual(result.issues, []);
});

test("a pressure exactly at the appliance minimum is within it", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30, { minimumSupplyPressureKpa: operand(2) })],
  });
  assert.equal(result.appliances[0].pressureAtApplianceKpa, 2);
  assert.equal(result.appliances[0].withinAppliancePressureLimit, true);
  assert.deepEqual(result.issues, []);
});

test("an appliance below its minimum inlet pressure is reported", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30, { minimumSupplyPressureKpa: operand(2.5) })],
  });
  assert.deepEqual(result.issues, [
    { kind: "appliance-pressure-insufficient", applianceId: "AP-1", pressureAtApplianceKpa: 2, minimumSupplyPressureKpa: 2.5 },
  ]);
  assert.equal(result.appliances[0].withinAppliancePressureLimit, false);
});

test("a duplicated appliance id is counted once and reported", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-1", 30), appliance("AP-1", "BR-1", 20)],
  });
  assert.equal(result.totals.totalRatedInputKw, 30);
  assert.deepEqual(result.issues, [{ kind: "duplicate-appliance-id", applianceId: "AP-1" }]);
});

test("a duplicated branch id is reported and the first branch is used", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1"), branch("BR-1", { nominalDiameterMm: operand(10) })],
    appliances: [appliance("AP-1", "BR-1", 30)],
  });
  assert.equal(result.branches.length, 1);
  // The first branch's 25 mm pipe is used, so the velocity is the 25 mm figure and
  // not the much faster one the 10 mm repeat would have produced.
  assert.equal(result.branches[0].velocityMs, SINGLE_APPLIANCE_VELOCITY_MS);
  assert.deepEqual(result.issues, [{ kind: "duplicate-branch-id", branchId: "BR-1" }]);
});

test("a declared branch with no appliances carries no demand", () => {
  const result = calculateGasSupplyDraft({
    service: service(),
    branches: [branch("BR-1")],
    appliances: [appliance("AP-1", "BR-2", 30)],
  });
  assert.equal(result.branches[0].totalRatedInputKw, 0);
  assert.equal(result.branches[0].massFlowKgPerHour, 0);
  assert.equal(result.branches[0].velocityMs, 0);
  assert.equal(result.branches[0].withinVelocityLimit, true);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => calculateGasSupplyDraft({ service: service({ supplyPressureKpa: operand(0) }), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service({ gasDensityKgM3: operand(-1) }), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service({ referenceCalorificValueMjKg: operand(Number.MAX_SAFE_INTEGER + 10) }), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service({ referenceTemperatureC: operand(Number.POSITIVE_INFINITY) }), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1", { lengthM: operand(0) })], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1", { pressureDropPerMetreKpa: operand(-0.25) })], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 0)] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty lists", () => {
  assert.throws(() => calculateGasSupplyDraft({ service: { ...service(), supplyPressureKpa: { value: 5 } }, branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)], extra: true }));
  assert.throws(() => calculateGasSupplyDraft({ service: { ...service(), pressure: operand(5) }, branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [], appliances: [appliance("AP-1", "BR-1", 30)] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1")], appliances: [] }));
  assert.throws(() => calculateGasSupplyDraft({ service: service(), branches: [branch("BR-1")], appliances: [{ ...appliance("AP-1", "BR-1", 30), note: "extra" }] }));
});

test("the input is not mutated", () => {
  const input = { service: service(), branches: [branch("BR-1")], appliances: [appliance("AP-1", "BR-1", 30)] };
  const snapshot = JSON.stringify(input);
  calculateGasSupplyDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
