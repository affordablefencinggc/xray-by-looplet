import assert from "node:assert/strict";
import test from "node:test";
import type { IndustrySourceState } from "../sourceBinding.ts";
import {
  calculatePlumbingForm,
  createEmptyPlumbingBindingDraft,
  createEmptyPlumbingForm,
  createEmptyPlumbingScheduleFixture,
  createEmptyPlumbingScheduleRiser,
  createEmptyPlumbingScheduleRun,
  createEmptyPlumbingSupportRun,
  createPlumbingSourceBinding,
  describePlumbingBindingEvidence,
  evaluatePlumbingFormBinding,
  plumbingFormError,
  plumbingFormSchema,
  type PlumbingBindingDraft,
  type PlumbingForm,
} from "./plumbingForm.ts";

const operand = (value: string) => ({ value, sourceReference: "QA synthetic plumbing basis, revision A" });

/** A form with one entry in every section, so every engine has something to calculate. */
const full = (): PlumbingForm => ({
  pipeRuns: [{ id: "PR-1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("10.01") }],
  fixtures: [{ id: "FIX-1", branchId: "BR-1", riserId: "RIS-1", loadingUnits: operand("2"), demandFactor: operand("0.5") }],
  flowRuns: [{ id: "FR-1", flowLps: operand("5"), internalDiameterMm: operand("50"), lengthM: operand("30"),
    lossPerMetreKpa: operand("0.25"), maxVelocityMs: operand("3") }],
  drainageRuns: [{ id: "DR-1", upstreamInvertM: operand("3.25"), downstreamInvertM: operand("2.75"),
    lengthM: operand("30"), minimumGradientOneIn: operand("60"), upstreamRunId: "" }],
  catchments: [{ id: "RC-1", areaM2: operand("120"), outletId: "OUT-1" }],
  rainfallIntensityMmPerHour: operand("45"),
  gasService: { gasType: "natural gas", supplyPressureKpa: operand("5"), gasDensityKgM3: operand("0.72"),
    referenceCalorificValueMjKg: operand("36"), referenceTemperatureC: operand("15"), declaredCapacityKw: operand("60") },
  gasBranches: [{ branchId: "BR-1", nominalDiameterMm: operand("25"), lengthM: operand("10"),
    pressureDropPerMetreKpa: operand("0.25"), maxVelocityMs: operand("8") }],
  gasAppliances: [{ applianceId: "AP-1", branchId: "BR-1", gasType: "natural gas", ratedInputKw: operand("30"),
    minimumSupplyPressureKpa: operand("1.8") }],
  processService: { fluid: "cooling water", supplyPressureKpa: operand("600"), supplyTemperatureC: operand("12"),
    densityKgM3: operand("998"), declaredCapacityM3PerHour: operand("120") },
  processBranches: [{ branchId: "PB-1", material: "carbon steel", nominalDiameterMm: operand("100"),
    lengthM: operand("30"), pressureDropPerMetreKpa: operand("2"), fittingEquivalentLengthM: operand("6"),
    maxVelocityMs: operand("5"), maxPressureKpa: operand("1000"), maxTemperatureC: operand("80") }],
  processConsumers: [{ consumerId: "PC-1", branchId: "PB-1", fluid: "cooling water", demandM3PerHour: operand("60"),
    minSupplyPressureKpa: operand("500"), maxPressureKpa: operand("800"), maxTemperatureC: operand("60") }],
  referenceCases: [{ caseId: "REF-1", description: "QA synthetic published case, revision A",
    conditions: { fluidDensityKgM3: operand("1000"), gravityMPerS2: operand("9.81") },
    computed: { flowLps: operand("5"), pressureDropKpa: operand("49.05") },
    reference: { flowLps: operand("5.4"), headLossM: operand("0.005"), operatingPointLps: operand("5") },
    tolerance: { flowLpsPercent: operand("5"), headLossMPercent: operand("5") } }],
  outletRainfallIntensityMmPerHour: operand("45"),
  outlets: [{ outletId: "OUT-2", capacityM3PerSecond: operand("2"),
    catchments: [{ catchmentId: "OC-1", areaM2: operand("120") }] }],
  supportRuns: [{ runId: "SR-1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("25"),
    maxSupportSpacingM: operand("3.5"), selectedSupportSpacingM: operand("3"), barePipeLengthM: operand("25"),
    insulationLengthM: operand("20") }],
  // The four representations the consistency check compares, entered so that they agree.
  scheduleRisers: [
    { riserId: "SCH-R1", service: "cold water", branchId: "SCH-BR-1", nodeId: "N-SCH-R1",
      nominalDiameterMm: operand("22"), insulationLengthM: operand("12") },
    { riserId: "SCH-R2", service: "hot water", branchId: "SCH-BR-2", nodeId: "N-SCH-R2",
      nominalDiameterMm: operand("15") },
  ],
  scheduleFixtures: [
    { fixtureId: "SCH-F1", riserId: "SCH-R1", branchId: "SCH-BR-1", loadingUnits: operand("2") },
    { fixtureId: "SCH-F2", riserId: "SCH-R1", branchId: "SCH-BR-1", loadingUnits: operand("3") },
    { fixtureId: "SCH-F3", riserId: "SCH-R2", branchId: "SCH-BR-2", loadingUnits: operand("1") },
  ],
  scheduleRuns: [
    { runId: "SCH-PR-1", riserId: "SCH-R1", material: "Copper", nominalDiameterMm: operand("22"), lengthM: operand("12") },
    { runId: "SCH-PR-2", riserId: "SCH-R2", material: "Copper", nominalDiameterMm: operand("15"), lengthM: operand("8") },
  ],
  scheduleSchematic: {
    nodes: [{ nodeId: "N-SCH-R1" }, { nodeId: "N-SCH-R2" }],
    pipes: [{ pipeId: "SCH-P1", fromNodeId: "N-SCH-R1", toNodeId: "N-SCH-R2" }],
  },
  calculated: true,
  binding: null,
});

const SHA256 = "0".repeat(64);
const source: IndustrySourceState = {
  projectId: "project-riverside",
  sourceRevision: { id: "rev-plumbing-plan-3", sha256: SHA256, name: "Plumbing plan revision 3" },
  calibrationId: "cal-plumbing-plan-3",
};
const bound = (overrides: Partial<PlumbingBindingDraft> = {}): PlumbingBindingDraft =>
  ({ pageIndexText: "2", evidenceClass: "traced", reference: "Sheet A-301 supply riser", ...overrides });

test("every section the user has filled in is calculated", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.pipeSchedule?.groups[0].orderLengthM, 11);
  assert.equal(result.fixtureDemand?.branches[0].demandUnits, 1);
  assert.equal(result.pipeFlowCheck?.runs[0].velocityMs, 2.546479089470325);
  assert.equal(result.pipeFlowCheck?.runs[0].withinVelocityLimit, true);
  assert.equal(result.drainageFalls?.runs[0].gradientOneIn, 60);
  assert.equal(result.drainageFalls?.withinLimits, true);
  assert.equal(result.roofCatchment?.catchments[0].flowM3PerS, 1.5);
  assert.equal(result.gasSupply?.appliances[0].massFlowKgPerHour, 3);
  assert.equal(result.gasSupply?.branches[0].velocityMs, 2.35785100876882);
  assert.equal(result.pipeSchedule?.status, "draft-unverified");
  assert.equal(result.pipeSchedule?.verifiedQuoteEligible, false);
});

test("a section with no entries is not calculated at all, so nothing reads as zero", () => {
  const empty = createEmptyPlumbingForm();
  const result = calculatePlumbingForm({ ...empty, calculated: true });
  assert.equal(result.pipeSchedule, null);
  assert.equal(result.fixtureDemand, null);
  assert.equal(result.pipeFlowCheck, null);
  assert.equal(result.drainageFalls, null);
  assert.equal(result.roofCatchment, null);
  assert.equal(result.gasSupply, null);
  assert.equal(result.processService, null);
  assert.equal(result.referenceCase, null);
  assert.equal(result.outletCapacity, null);
  assert.equal(result.supportSpacing, null);
  assert.equal(result.scheduleConsistency, null);
});

test("the process service section is calculated from the values the user supplied", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.processService?.service.fluid, "cooling water");
  assert.equal(result.processService?.service.densityKgM3, 998);
  assert.equal(result.processService?.service.declaredCapacityM3PerHour, 120);
  assert.equal(result.processService?.branches[0].demandM3PerHour, 60);
  assert.equal(result.processService?.branches[0].massFlowKgPerHour, 59880);
  assert.equal(result.processService?.branches[0].pressureDropKpa, 72);
  assert.equal(result.processService?.branches[0].pressureAtBranchEndKpa, 528);
  assert.equal(result.processService?.consumers[0].pressureAtConsumerKpa, 528);
  assert.equal(result.processService?.consumers[0].withinConsumerPressureLimit, true);
  assert.equal(result.processService?.totals.totalDemandM3PerHour, 60);
  assert.equal(result.processService?.totals.withinServiceCapacity, true);
});

test("the reference case section is calculated from the values the user supplied", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.referenceCase?.length, 1);
  assert.equal(result.referenceCase?.[0].caseId, "REF-1");
  assert.equal(result.referenceCase?.[0].computed.flowLps, 5);
  assert.equal(result.referenceCase?.[0].computed.headLossM, 49.05 / (1000 * 9.81));
  assert.equal(result.referenceCase?.[0].reference.operatingPointLps, 5);
  assert.equal(result.referenceCase?.[0].differences.flowDifferencePercent, 0);
  assert.equal(result.referenceCase?.[0].withinFlowTolerance, true);
  assert.equal(result.referenceCase?.[0].matches, true);
  assert.deepEqual(result.referenceCase?.[0].issues, []);
});

test("the outlet capacity section is calculated from the values the user supplied", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.outletCapacity?.designRainfallIntensityMmPerHour, 45);
  assert.equal(result.outletCapacity?.outlets[0].flowM3PerSecond, 1.5);
  assert.equal(result.outletCapacity?.outlets[0].capacityM3PerSecond, 2);
  assert.equal(result.outletCapacity?.outlets[0].utilisationPercent, 75);
  assert.equal(result.outletCapacity?.outlets[0].withinCapacity, true);
  assert.deepEqual(result.outletCapacity?.outlets[0].catchmentIds, ["OC-1"]);
  assert.equal(result.outletCapacity?.totals.totalCatchmentAreaM2, 120);
  assert.equal(result.outletCapacity?.totals.outletsOverCapacity, 0);
});

test("the support spacing section is calculated from the values the user supplied", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.supportSpacing?.runs[0].maxSupportSpacingM, 3.5);
  assert.equal(result.supportSpacing?.runs[0].selectedSupportSpacingM, 3);
  assert.equal(result.supportSpacing?.runs[0].supportSpacingUsedM, 3);
  assert.equal(result.supportSpacing?.runs[0].supportCount, 9);
  assert.equal(result.supportSpacing?.runs[0].withinMaxSpacing, true);
  assert.equal(result.supportSpacing?.runs[0].barePipeLengthM, 25);
  assert.equal(result.supportSpacing?.runs[0].insulationLengthM, 20);
  assert.equal(result.supportSpacing?.totals.totalSupportCount, 9);
});

test("the schedule consistency section is calculated from the values the user supplied", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.scheduleConsistency?.consistent, true);
  assert.deepEqual(result.scheduleConsistency?.issues, []);
  assert.equal(result.scheduleConsistency?.status, "draft-unverified");
  assert.equal(result.scheduleConsistency?.verifiedQuoteEligible, false);
  assert.equal(result.scheduleConsistency?.risers.length, 2);
  assert.equal(result.scheduleConsistency?.risers[0].riserId, "SCH-R1");
  assert.equal(result.scheduleConsistency?.risers[0].service, "cold water");
  assert.equal(result.scheduleConsistency?.risers[0].branchId, "SCH-BR-1");
  assert.equal(result.scheduleConsistency?.risers[0].nodeId, "N-SCH-R1");
  assert.equal(result.scheduleConsistency?.risers[0].nominalDiameterMm, 22);
  assert.equal(result.scheduleConsistency?.risers[0].insulationLengthM, 12);
  assert.deepEqual(result.scheduleConsistency?.risers[0].fixtureIds, ["SCH-F1", "SCH-F2"]);
  assert.deepEqual(result.scheduleConsistency?.risers[0].runIds, ["SCH-PR-1"]);
  assert.equal(result.scheduleConsistency?.risers[0].totalLoadingUnits, 5);
  assert.equal(result.scheduleConsistency?.risers[0].totalPipeLengthM, 12);
  assert.deepEqual(result.scheduleConsistency?.schematic.nodeIds, ["N-SCH-R1", "N-SCH-R2"]);
  assert.equal(result.scheduleConsistency?.schematic.pipeCount, 1);
  assert.equal(result.scheduleConsistency?.totals.riserCount, 2);
  assert.equal(result.scheduleConsistency?.totals.fixtureCount, 3);
  assert.equal(result.scheduleConsistency?.totals.runCount, 2);
  assert.equal(result.scheduleConsistency?.totals.totalLoadingUnits, 6);
  assert.equal(result.scheduleConsistency?.totals.totalPipeLengthM, 20);
});

test("an unsupplied insulation length on a schedule riser stays unknown, never zero", () => {
  const result = calculatePlumbingForm(full());
  assert.equal(result.scheduleConsistency?.risers[1].riserId, "SCH-R2");
  assert.equal(result.scheduleConsistency?.risers[1].insulationLengthM, null);
  assert.notEqual(result.scheduleConsistency?.risers[1].insulationLengthM, 0);
  assert.equal(result.scheduleConsistency?.risers[1].totalLoadingUnits, 1);
});

test("a disagreement between the representations is reported, never resolved", () => {
  const form = full();
  form.scheduleRuns[0].nominalDiameterMm = operand("15");
  const result = calculatePlumbingForm(form);
  assert.equal(result.scheduleConsistency?.consistent, false);
  assert.deepEqual(result.scheduleConsistency?.issues, [{
    kind: "run-diameter-disagrees", runId: "SCH-PR-1", riserDiameterMm: 22, runDiameterMm: 15,
  }]);
});

test("a schedule section value with no source reference is refused rather than calculated", () => {
  const riser = full();
  riser.scheduleRisers[0].nominalDiameterMm = { value: "22", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(riser), /source reference/);
  const fixture = full();
  fixture.scheduleFixtures[0].loadingUnits = { value: "2", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(fixture), /source reference/);
  const run = full();
  run.scheduleRuns[0].lengthM = { value: "12", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(run), /source reference/);
});

test("a schedule section value that is not a positive decimal is refused", () => {
  const zero = full();
  zero.scheduleRisers[0].nominalDiameterMm = operand("0");
  assert.throws(() => calculatePlumbingForm(zero), /greater than zero/);
  const negative = full();
  negative.scheduleFixtures[0].loadingUnits = operand("-2");
  assert.throws(() => calculatePlumbingForm(negative), /explicit decimal value/);
  const text = full();
  text.scheduleRuns[0].lengthM = operand("twelve");
  assert.throws(() => calculatePlumbingForm(text), /explicit decimal value/);
});

test("a schedule section reference with no value is refused rather than quietly dropped", () => {
  const optional = full();
  optional.scheduleRisers[0].insulationLengthM = { value: "", sourceReference: "QA synthetic insulation note" };
  assert.throws(() => calculatePlumbingForm(optional), /enter the value for this reference/);
  const required = full();
  required.scheduleRisers[1].nominalDiameterMm = { value: "", sourceReference: "QA synthetic diameter note" };
  assert.throws(() => calculatePlumbingForm(required), /enter the value/);
});

test("a schedule identifier with no entry is refused rather than guessed", () => {
  const form = full();
  form.scheduleRisers[0].riserId = "  ";
  assert.throws(() => calculatePlumbingForm(form), /enter the identifier/);
  const node = full();
  node.scheduleSchematic.pipes[0].toNodeId = "";
  assert.throws(() => calculatePlumbingForm(node), /enter the identifier/);
});

test("a blank row in the schedule section is not entered", () => {
  const form = full();
  form.scheduleRisers.push(createEmptyPlumbingScheduleRiser());
  form.scheduleFixtures.push(createEmptyPlumbingScheduleFixture());
  form.scheduleRuns.push(createEmptyPlumbingScheduleRun());
  const result = calculatePlumbingForm(form);
  assert.equal(result.scheduleConsistency?.risers.length, 2);
  assert.equal(result.scheduleConsistency?.fixtures.length, 3);
  assert.equal(result.scheduleConsistency?.runs.length, 2);
});

test("a schedule section with only some of its representations entered is refused", () => {
  const noFixtures = full();
  noFixtures.scheduleFixtures = [];
  assert.throws(() => calculatePlumbingForm(noFixtures), /at least one fixture row/);
  const noRuns = full();
  noRuns.scheduleRuns = [];
  assert.throws(() => calculatePlumbingForm(noRuns), /at least one takeoff run row/);
  const noNodes = full();
  noNodes.scheduleSchematic.nodes = [];
  assert.throws(() => calculatePlumbingForm(noNodes), /at least one schematic node row/);
  const noPipes = full();
  noPipes.scheduleSchematic.pipes = [];
  assert.throws(() => calculatePlumbingForm(noPipes), /at least one schematic pipe row/);
});

test("a new section with no entries is not calculated at all, so nothing reads as zero", () => {
  const form = full();
  form.processBranches = [];
  form.processConsumers = [];
  form.referenceCases = [];
  form.outlets = [];
  form.supportRuns = [];
  form.scheduleRisers = [];
  form.scheduleFixtures = [];
  form.scheduleRuns = [];
  form.scheduleSchematic = { nodes: [], pipes: [] };
  const result = calculatePlumbingForm(form);
  assert.equal(result.processService, null);
  assert.equal(result.referenceCase, null);
  assert.equal(result.outletCapacity, null);
  assert.equal(result.supportSpacing, null);
  assert.equal(result.scheduleConsistency, null);
});

test("a new section value with no source reference is refused rather than calculated", () => {
  const process = full();
  process.processBranches[0].lengthM = { value: "30", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(process), /source reference/);
  const reference = full();
  reference.referenceCases[0].computed.flowLps = { value: "5", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(reference), /source reference/);
  const outlet = full();
  outlet.outlets[0].catchments[0].areaM2 = { value: "120", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(outlet), /source reference/);
  const support = full();
  support.supportRuns[0].barePipeLengthM = { value: "25", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(support), /source reference/);
});

test("a new section value that is not a positive decimal is refused", () => {
  const process = full();
  process.processConsumers[0].demandM3PerHour = operand("0");
  assert.throws(() => calculatePlumbingForm(process), /greater than zero/);
  const reference = full();
  reference.referenceCases[0].tolerance.flowLpsPercent = operand("-5");
  assert.throws(() => calculatePlumbingForm(reference), /explicit decimal value/);
  const outlet = full();
  outlet.outletRainfallIntensityMmPerHour = operand("forty five");
  assert.throws(() => calculatePlumbingForm(outlet), /explicit decimal value/);
  const support = full();
  support.supportRuns[0].selectedSupportSpacingM = operand("0");
  assert.throws(() => calculatePlumbingForm(support), /greater than zero/);
});

test("a new section reference with no value is refused rather than quietly dropped", () => {
  const process = full();
  process.processService.declaredCapacityM3PerHour = { value: "", sourceReference: "QA synthetic capacity note" };
  assert.throws(() => calculatePlumbingForm(process), /enter the value for this reference/);
  const branch = full();
  branch.processBranches[0].fittingEquivalentLengthM = { value: "", sourceReference: "QA synthetic fitting note" };
  assert.throws(() => calculatePlumbingForm(branch), /enter the value for this reference/);
  const support = full();
  support.supportRuns[0].maxSupportSpacingM = { value: "", sourceReference: "QA synthetic spacing note" };
  assert.throws(() => calculatePlumbingForm(support), /enter the value for this reference/);
  // A required value with a reference but no number is refused too, never read as zero.
  const reference = full();
  reference.referenceCases[0].conditions.gravityMPerS2 = { value: "", sourceReference: "QA synthetic gravity note" };
  assert.throws(() => calculatePlumbingForm(reference), /enter the value/);
  const outlet = full();
  outlet.outlets[0].capacityM3PerSecond = { value: "", sourceReference: "QA synthetic outlet note" };
  assert.throws(() => calculatePlumbingForm(outlet), /enter the value/);
});

test("a blank row in a new section is not entered", () => {
  const form = full();
  form.supportRuns.push(createEmptyPlumbingSupportRun());
  form.processBranches.push({ branchId: "", material: "", nominalDiameterMm: { value: "", sourceReference: "" },
    lengthM: { value: "", sourceReference: "" }, pressureDropPerMetreKpa: { value: "", sourceReference: "" },
    maxVelocityMs: { value: "", sourceReference: "" }, maxPressureKpa: { value: "", sourceReference: "" },
    maxTemperatureC: { value: "", sourceReference: "" } });
  const result = calculatePlumbingForm(form);
  assert.equal(result.supportSpacing?.runs.length, 1);
  assert.equal(result.processService?.branches.length, 1);
});

test("a missing optional operand in a new section stays not supplied, so the engine reports unknown rather than zero", () => {
  const form = full();
  form.processBranches[0].fittingEquivalentLengthM = { value: "", sourceReference: "" };
  form.processService.declaredCapacityM3PerHour = { value: "", sourceReference: "" };
  form.supportRuns[0].maxSupportSpacingM = { value: "", sourceReference: "" };
  form.supportRuns[0].selectedSupportSpacingM = { value: "", sourceReference: "" };
  const result = calculatePlumbingForm(form);
  assert.equal(result.processService?.branches[0].pressureDropKpa, null);
  assert.equal(result.processService?.branches[0].pressureAtBranchEndKpa, null);
  assert.equal(result.processService?.consumers[0].pressureAtConsumerKpa, null);
  assert.notEqual(result.processService?.branches[0].pressureDropKpa, 0);
  assert.equal(result.processService?.totals.withinServiceCapacity, null);
  assert.equal(result.supportSpacing?.runs[0].supportSpacingUsedM, null);
  assert.equal(result.supportSpacing?.runs[0].supportCount, null);
  assert.equal(result.supportSpacing?.runs[0].withinMaxSpacing, null);
  assert.notEqual(result.supportSpacing?.runs[0].supportCount, 0);
});

test("an outlet with no catchment is refused rather than counted as a dry outlet", () => {
  const form = full();
  form.outlets[0].catchments = [];
  assert.throws(() => calculatePlumbingForm(form), /enter at least one catchment/);
});

test("the new sections start empty and a draft saved before they existed still opens", () => {
  const empty = createEmptyPlumbingForm();
  assert.deepEqual(empty.processBranches, []);
  assert.deepEqual(empty.processConsumers, []);
  assert.deepEqual(empty.referenceCases, []);
  assert.deepEqual(empty.outlets, []);
  assert.deepEqual(empty.supportRuns, []);
  assert.deepEqual(empty.scheduleRisers, []);
  assert.deepEqual(empty.scheduleFixtures, []);
  assert.deepEqual(empty.scheduleRuns, []);
  assert.deepEqual(empty.scheduleSchematic, { nodes: [], pipes: [] });
  assert.equal(empty.processService.fluid, "");
  assert.equal(empty.outletRainfallIntensityMmPerHour.value, "");

  const legacy: Record<string, unknown> = { ...full() };
  for (const key of ["processService", "processBranches", "processConsumers", "referenceCases",
    "outletRainfallIntensityMmPerHour", "outlets", "supportRuns", "scheduleRisers", "scheduleFixtures",
    "scheduleRuns", "scheduleSchematic"]) delete legacy[key];
  const parsed = plumbingFormSchema.parse(legacy);
  assert.deepEqual(parsed.processBranches, []);
  assert.deepEqual(parsed.processConsumers, []);
  assert.deepEqual(parsed.referenceCases, []);
  assert.deepEqual(parsed.outlets, []);
  assert.deepEqual(parsed.supportRuns, []);
  assert.deepEqual(parsed.scheduleRisers, []);
  assert.deepEqual(parsed.scheduleFixtures, []);
  assert.deepEqual(parsed.scheduleRuns, []);
  assert.deepEqual(parsed.scheduleSchematic, { nodes: [], pipes: [] });
  assert.equal(parsed.processService.fluid, "");
  assert.equal(parsed.outletRainfallIntensityMmPerHour.value, "");
  const result = calculatePlumbingForm(parsed);
  assert.equal(result.processService, null);
  assert.equal(result.referenceCase, null);
  assert.equal(result.outletCapacity, null);
  assert.equal(result.supportSpacing, null);
  assert.equal(result.scheduleConsistency, null);
});

test("a value with no source reference is refused rather than calculated", () => {
  const form = full();
  form.pipeRuns[0].lengthM = { value: "10", sourceReference: "" };
  assert.throws(() => calculatePlumbingForm(form), /source reference/);
});

test("a value that is not a positive decimal is refused", () => {
  const zero = full();
  zero.pipeRuns[0].lengthM = operand("0");
  assert.throws(() => calculatePlumbingForm(zero), /greater than zero/);
  const negative = full();
  negative.pipeRuns[0].lengthM = operand("-4");
  assert.throws(() => calculatePlumbingForm(negative), /explicit decimal value/);
  const text = full();
  text.pipeRuns[0].lengthM = operand("ten");
  assert.throws(() => calculatePlumbingForm(text), /explicit decimal value/);
});

test("a reference with no value is refused rather than quietly dropped", () => {
  const form = full();
  form.pipeRuns[0].fittings = { value: "", sourceReference: "QA synthetic fitting schedule" };
  assert.throws(() => calculatePlumbingForm(form), /enter the value for this reference/);
});

test("an empty optional operand stays not supplied, so the engine reports unknown rather than zero", () => {
  const form = full();
  form.pipeRuns[0].insulationLengthM = { value: "", sourceReference: "" };
  const result = calculatePlumbingForm(form);
  assert.equal(result.pipeSchedule?.groups[0].insulationLengthM, null);
  assert.notEqual(result.pipeSchedule?.groups[0].insulationLengthM, 0);
});

test("an uncalculated worksheet reports nothing", () => {
  const form = { ...full(), calculated: false };
  const { result, error } = evaluatePlumbingFormBinding(form, source);
  assert.equal(result, null);
  assert.equal(error, null);
});

test("an unbound worksheet still calculates and says so", () => {
  const { evaluation, result } = evaluatePlumbingFormBinding(full(), source);
  assert.equal(evaluation.status, "unbound");
  assert.ok(result);
  assert.match(describePlumbingBindingEvidence(null), /Not bound/);
});

test("a current binding is source-derived but still not verified for a quote", () => {
  const form = { ...full(), binding: createPlumbingSourceBinding(source, bound(), "2026-10-22T00:00:00.000Z") };
  const { evaluation, result } = evaluatePlumbingFormBinding(form, source);
  assert.equal(evaluation.status, "current");
  assert.ok(result);
  assert.match(describePlumbingBindingEvidence(form.binding), /Source-derived traced evidence/);
  assert.match(describePlumbingBindingEvidence(form.binding), /not eligible for verified quotes/);
});

test("a stale binding withholds the result entirely", () => {
  const form = { ...full(), binding: createPlumbingSourceBinding(source, bound(), "2026-10-22T00:00:00.000Z") };
  const moved = { ...source, sourceRevision: { id: "rev-plumbing-plan-4", sha256: SHA256 } };
  const { evaluation, result, error } = evaluatePlumbingFormBinding(form, moved);
  assert.equal(evaluation.status, "stale");
  assert.equal(result, null);
  assert.equal(error, null);
});

test("a binding is refused when the page, the evidence class or the reference is missing", () => {
  assert.throws(() => createPlumbingSourceBinding(source, bound({ pageIndexText: "" }), "2026-10-22T00:00:00.000Z"), /whole number/);
  assert.throws(() => createPlumbingSourceBinding(source, bound({ evidenceClass: "" }), "2026-10-22T00:00:00.000Z"), /Evidence class/);
  assert.throws(() => createPlumbingSourceBinding(source, bound({ reference: "" }), "2026-10-22T00:00:00.000Z"), /Reference/);
  assert.throws(() => createPlumbingSourceBinding({ ...source, sourceRevision: null }, bound(), "2026-10-22T00:00:00.000Z"), /no current source revision/);
});

test("the binding draft starts empty and the form rejects unknown keys", () => {
  const draft = createEmptyPlumbingBindingDraft();
  assert.deepEqual(draft, { pageIndexText: "", evidenceClass: "", reference: "" });
  assert.throws(() => plumbingFormSchema.parse({ ...full(), extra: true }));
});

test("the form is not mutated and a form error reads as a sentence", () => {
  const form = full();
  const snapshot = JSON.stringify(form);
  calculatePlumbingForm(form);
  assert.equal(JSON.stringify(form), snapshot);
  assert.equal(plumbingFormError(new Error("boom")), "boom");
  assert.match(plumbingFormError({ issues: [] }), /./);
});
