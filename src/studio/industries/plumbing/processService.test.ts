import assert from "node:assert/strict";
import test from "node:test";
import { calculateProcessServiceDraft } from "./processService.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic process service design basis, revision A" });

// Two consumers of 60 and 40 m3/h on one 100 mm branch carry 100 m3/h, which at a
// density of 998 kg/m3 is 99800 kg/h and 3.5367765131532294 m/s. One consumer of
// 60 m3/h on the same pipe carries 2.1220659078919377 m/s.
const BRANCH_VELOCITY_MS = 3.5367765131532294;
const SINGLE_CONSUMER_VELOCITY_MS = 2.1220659078919377;

const service = (over: Record<string, unknown> = {}) => ({
  fluid: "cooling water",
  supplyPressureKpa: operand(600),
  supplyTemperatureC: operand(12),
  densityKgM3: operand(998),
  declaredCapacityM3PerHour: operand(120),
  ...over,
});

const branch = (branchId: string, over: Record<string, unknown> = {}) => ({
  branchId,
  material: "carbon steel",
  nominalDiameterMm: operand(100),
  lengthM: operand(30),
  pressureDropPerMetreKpa: operand(2),
  fittingEquivalentLengthM: operand(6),
  maxVelocityMs: operand(5),
  maxPressureKpa: operand(1000),
  maxTemperatureC: operand(80),
  ...over,
});

const consumer = (consumerId: string, branchId: string, demandM3PerHour: number, over: Record<string, unknown> = {}) => ({
  consumerId,
  branchId,
  fluid: "cooling water",
  demandM3PerHour: operand(demandM3PerHour),
  minSupplyPressureKpa: operand(500),
  maxPressureKpa: operand(800),
  maxTemperatureC: operand(60),
  ...over,
});

test("a process service reports demand, velocity and the pressure at each consumer", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-2", "BR-1", 40)],
  });
  assert.equal(result.consumers[0].demandM3PerHour, 60);
  assert.equal(result.consumers[0].massFlowKgPerHour, 59880);
  assert.equal(result.consumers[0].pressureAtConsumerKpa, 528);
  assert.equal(result.consumers[0].withinConsumerPressureLimit, true);
  assert.equal(result.consumers[0].fluidMatchesService, true);
  assert.equal(result.consumers[0].withinVelocityLimit, true);
  assert.deepEqual(result.branches[0].consumerIds, ["CN-1", "CN-2"]);
  assert.equal(result.branches[0].demandM3PerHour, 100);
  assert.equal(result.branches[0].massFlowKgPerHour, 99800);
  assert.equal(result.branches[0].velocityMs, BRANCH_VELOCITY_MS);
  assert.equal(result.branches[0].withinVelocityLimit, true);
  assert.equal(result.branches[0].pressureDropKpa, 72);
  assert.equal(result.branches[0].pressureAtBranchEndKpa, 528);
  assert.equal(result.totals.totalDemandM3PerHour, 100);
  assert.equal(result.totals.totalMassFlowKgPerHour, 99800);
  assert.equal(result.totals.withinServiceCapacity, true);
  assert.equal(result.service.fluid, "cooling water");
  assert.equal(result.service.supplyPressureKpa, 600);
  assert.equal(result.service.supplyTemperatureC, 12);
  assert.equal(result.service.densityKgM3, 998);
  assert.equal(result.service.declaredCapacityM3PerHour, 120);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-process-service-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
  assert.equal(result.exclusions.length > 0, true);
  assert.deepEqual(result.issues, []);
});

test("the demand, velocity and pressure formulas state the units they use", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60)],
  });
  assert.equal(
    result.formula.demand,
    "branch demand (m3/h) = sum of the consumer demands on the branch; mass flow (kg/h) = branch demand (m3/h) x fluid density (kg/m3)",
  );
  assert.equal(
    result.formula.velocity,
    "velocity (m/s) = (branch demand (m3/h) / 3600) / (pi * (nominal diameter (mm) / 1000)^2 / 4)",
  );
  assert.equal(
    result.formula.pressure,
    "pressure drop (kPa) = pressure drop per metre (kPa/m) * (length (m) + fitting equivalent length (m)); pressure at consumer (kPa) = service supply pressure (kPa) - branch pressure drop (kPa)",
  );
});

test("a consumer that requires a different fluid is reported", () => {
  const result = calculateProcessServiceDraft({
    service: service({ fluid: "cooling water" }),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-2", "BR-1", 40, { fluid: "potable water" })],
  });
  assert.deepEqual(result.issues, [
    { kind: "fluid-mismatch", consumerId: "CN-2", serviceFluid: "cooling water", consumerFluid: "potable water" },
  ]);
  assert.equal(result.consumers[1].fluidMatchesService, false);
  assert.equal(result.consumers[0].fluidMatchesService, true);
});

test("a consumer on a branch that is not declared is reported and joins no branch", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-9", "BR-9", 40)],
  });
  assert.deepEqual(result.issues, [{ kind: "unknown-branch", consumerId: "CN-9", branchId: "BR-9" }]);
  assert.equal(result.branches.length, 1);
  assert.equal(result.branches[0].demandM3PerHour, 60);
  assert.deepEqual(result.branches[0].consumerIds, ["CN-1"]);
  assert.equal(result.consumers[1].pressureAtConsumerKpa, null);
  assert.equal(result.consumers[1].withinConsumerPressureLimit, null);
  assert.equal(result.consumers[1].withinVelocityLimit, null);
  // The demand of a consumer on an undeclared branch still counts toward the service
  // total, so it is never silently omitted.
  assert.equal(result.totals.totalDemandM3PerHour, 100);
});

test("a missing fitting equivalent length leaves the branch and consumer pressure unknown, never zero", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1", { fittingEquivalentLengthM: undefined })],
    consumers: [consumer("CN-1", "BR-1", 60)],
  });
  assert.equal(result.branches[0].pressureDropKpa, null);
  assert.equal(result.branches[0].pressureAtBranchEndKpa, null);
  assert.equal(result.consumers[0].pressureAtConsumerKpa, null);
  assert.equal(result.consumers[0].withinConsumerPressureLimit, null);
  assert.notEqual(result.branches[0].pressureDropKpa, 0);
  assert.notEqual(result.consumers[0].pressureAtConsumerKpa, 0);
});

test("a branch velocity over its own limit is reported", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1", { maxVelocityMs: operand(3) })],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-2", "BR-1", 40)],
  });
  assert.deepEqual(result.issues, [
    { kind: "branch-velocity-over-limit", branchId: "BR-1", velocityMs: BRANCH_VELOCITY_MS, maxVelocityMs: 3 },
  ]);
  assert.equal(result.branches[0].withinVelocityLimit, false);
  assert.equal(result.consumers[0].withinVelocityLimit, false);
});

test("a velocity exactly at the supplied limit is within it", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1", { maxVelocityMs: operand(BRANCH_VELOCITY_MS) })],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-2", "BR-1", 40)],
  });
  assert.equal(result.branches[0].velocityMs, BRANCH_VELOCITY_MS);
  assert.equal(result.branches[0].withinVelocityLimit, true);
  assert.deepEqual(result.issues, []);
});

test("a pressure exactly at the consumer minimum is within it", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60, { minSupplyPressureKpa: operand(528) })],
  });
  assert.equal(result.consumers[0].pressureAtConsumerKpa, 528);
  assert.equal(result.consumers[0].withinConsumerPressureLimit, true);
  assert.deepEqual(result.issues, []);
});

test("a consumer below its minimum supply pressure is reported", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60, { minSupplyPressureKpa: operand(550) })],
  });
  assert.deepEqual(result.issues, [
    { kind: "consumer-pressure-insufficient", consumerId: "CN-1", pressureAtConsumerKpa: 528, minSupplyPressureKpa: 550 },
  ]);
  assert.equal(result.consumers[0].withinConsumerPressureLimit, false);
});

test("a branch or consumer whose allowable maximum pressure is below the supply pressure is reported", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1", { maxPressureKpa: operand(500) })],
    consumers: [consumer("CN-1", "BR-1", 60, { maxPressureKpa: operand(550) })],
  });
  assert.deepEqual(result.issues, [
    { kind: "pressure-over-limit", subject: "branch", branchId: "BR-1", maxPressureKpa: 500, supplyPressureKpa: 600 },
    { kind: "pressure-over-limit", subject: "consumer", consumerId: "CN-1", maxPressureKpa: 550, supplyPressureKpa: 600 },
  ]);
  assert.equal(result.branches[0].withinSupplyPressureLimit, false);
  assert.equal(result.consumers[0].withinSupplyPressureLimit, false);
});

test("a branch or consumer whose allowable maximum temperature is below the supply temperature is reported", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1", { maxTemperatureC: operand(10) })],
    consumers: [consumer("CN-1", "BR-1", 60, { maxTemperatureC: operand(10) })],
  });
  assert.deepEqual(result.issues, [
    { kind: "temperature-over-limit", subject: "branch", branchId: "BR-1", maxTemperatureC: 10, supplyTemperatureC: 12 },
    { kind: "temperature-over-limit", subject: "consumer", consumerId: "CN-1", maxTemperatureC: 10, supplyTemperatureC: 12 },
  ]);
  assert.equal(result.branches[0].withinSupplyTemperatureLimit, false);
  assert.equal(result.consumers[0].withinSupplyTemperatureLimit, false);
});

test("the service capacity verdict is false above the declared capacity and unknown without one", () => {
  const over = calculateProcessServiceDraft({
    service: service({ declaredCapacityM3PerHour: operand(80) }),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-2", "BR-1", 40)],
  });
  assert.deepEqual(over.issues, [
    { kind: "service-capacity-exceeded", totalDemandM3PerHour: 100, declaredCapacityM3PerHour: 80 },
  ]);
  assert.equal(over.totals.withinServiceCapacity, false);

  const undeclared = calculateProcessServiceDraft({
    service: service({ declaredCapacityM3PerHour: undefined }),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60)],
  });
  assert.equal(undeclared.totals.withinServiceCapacity, null);
  assert.notEqual(undeclared.totals.withinServiceCapacity, true);
  assert.equal(undeclared.service.declaredCapacityM3PerHour, null);
  assert.deepEqual(undeclared.issues, []);
});

test("a duplicated consumer id and a duplicated branch id are counted once and reported", () => {
  const consumers = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1")],
    consumers: [consumer("CN-1", "BR-1", 60), consumer("CN-1", "BR-1", 40)],
  });
  assert.equal(consumers.totals.totalDemandM3PerHour, 60);
  assert.deepEqual(consumers.issues, [{ kind: "duplicate-consumer-id", consumerId: "CN-1" }]);

  const branches = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1"), branch("BR-1", { nominalDiameterMm: operand(10) })],
    consumers: [consumer("CN-1", "BR-1", 60)],
  });
  assert.equal(branches.branches.length, 1);
  // The first branch's 100 mm pipe is used, so the velocity is the 100 mm figure and
  // not the much faster one the 10 mm repeat would have produced.
  assert.equal(branches.branches[0].nominalDiameterMm, 100);
  assert.equal(branches.branches[0].velocityMs, SINGLE_CONSUMER_VELOCITY_MS);
  assert.deepEqual(branches.issues, [{ kind: "duplicate-branch-id", branchId: "BR-1" }]);
});

test("a declared branch with no consumers carries no demand and is still reported", () => {
  const result = calculateProcessServiceDraft({
    service: service(),
    branches: [branch("BR-1"), branch("BR-2")],
    consumers: [consumer("CN-1", "BR-1", 60)],
  });
  assert.equal(result.branches.length, 2);
  assert.equal(result.branches[1].branchId, "BR-2");
  assert.equal(result.branches[1].demandM3PerHour, 0);
  assert.equal(result.branches[1].massFlowKgPerHour, 0);
  assert.equal(result.branches[1].velocityMs, 0);
  assert.equal(result.branches[1].withinVelocityLimit, true);
  assert.deepEqual(result.branches[1].consumerIds, []);
});

test("bad operands, missing source references, extra keys and empty lists are rejected", () => {
  assert.throws(() => calculateProcessServiceDraft({ service: service({ supplyPressureKpa: operand(0) }), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service({ densityKgM3: operand(-998) }), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service({ supplyTemperatureC: operand(Number.POSITIVE_INFINITY) }), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service({ declaredCapacityM3PerHour: operand(Number.MAX_SAFE_INTEGER + 10) }), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1", { lengthM: operand(0) })], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1", { pressureDropPerMetreKpa: operand(-2) })], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 0)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: { ...service(), supplyPressureKpa: { value: 600 } }, branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)], extra: true }));
  assert.throws(() => calculateProcessServiceDraft({ service: { ...service(), pressure: operand(600) }, branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [], consumers: [consumer("CN-1", "BR-1", 60)] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1")], consumers: [] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [branch("BR-1")], consumers: [{ ...consumer("CN-1", "BR-1", 60), note: "extra" }] }));
  assert.throws(() => calculateProcessServiceDraft({ service: service(), branches: [{ ...branch("BR-1"), material: 42 }], consumers: [consumer("CN-1", "BR-1", 60)] }));
});

test("the input is not mutated", () => {
  const input = { service: service(), branches: [branch("BR-1")], consumers: [consumer("CN-1", "BR-1", 60)] };
  const snapshot = JSON.stringify(input);
  calculateProcessServiceDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
