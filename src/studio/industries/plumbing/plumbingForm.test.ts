import assert from "node:assert/strict";
import test from "node:test";
import type { IndustrySourceState } from "../sourceBinding.ts";
import {
  calculatePlumbingForm,
  createEmptyPlumbingBindingDraft,
  createEmptyPlumbingForm,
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
