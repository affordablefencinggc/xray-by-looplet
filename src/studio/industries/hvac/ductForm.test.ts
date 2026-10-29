import assert from "node:assert/strict";
import test from "node:test";
import {
  INDUSTRY_BINDING_REASON_TEXT,
  INDUSTRY_SOURCE_BINDING_SCHEMA,
  createIndustrySourceBinding,
  describeIndustryBinding,
  isVerifiedEvidenceClass,
  type IndustryBindingReason,
  type IndustrySourceState,
} from "../sourceBinding.ts";
import { calculateDuctForm, createDuctSourceBinding, createEmptyDuctForm, createEmptyDuctSection, describeEvidenceClass, ductFormSchema, ductFormToSchedule, evaluateDuctFormBinding } from "./ductForm.ts";
const field = (value: string) => ({ value, sourceReference: "User schedule A" });
const section = () => ({ ...createEmptyDuctSection(), id: "D1", lengthM: field("10"), widthM: field("0.5"), heightM: field(".3") });
const SHA = "a".repeat(64);
const OTHER_SHA = "b".repeat(64);
const source = (overrides: Partial<IndustrySourceState> = {}): IndustrySourceState => ({
  projectId: "project-hvac",
  sourceRevision: { id: "rev-duct-1", sha256: SHA },
  calibrationId: "cal-duct-1",
  ...overrides,
});
const tracedBinding = (overrides: Record<string, unknown> = {}) => createIndustrySourceBinding({
  schema: INDUSTRY_SOURCE_BINDING_SCHEMA,
  projectId: "project-hvac",
  sourceRevisionId: "rev-duct-1",
  sha256: SHA,
  sourceName: "rev-duct-1",
  locator: { kind: "page", pageIndex: 2 },
  calibrationId: "cal-duct-1",
  units: "m",
  evidenceClass: "traced",
  reference: "Level 3 duct plan",
  boundAt: "2026-09-16T02:00:00.000Z",
  ...overrides,
});
test("empty draft has no invented measurements and cannot calculate", () => {
  assert.deepEqual(createEmptyDuctForm(), { sections: [], binding: null });
  assert.throws(() => calculateDuctForm(createEmptyDuctForm()), /Add a straight section/);
  assert.equal(createEmptyDuctSection().lengthM.value, "");
});
test("explicit rectangular inputs calculate 16 square metres and supplied 64 kg", () => {
  const input = { sections: [{ ...section(), includeSheetMass: true, sheetMassKgPerM2: field("4") }] };
  const original = JSON.stringify(input); const result = calculateDuctForm(input);
  assert.equal(result.developedAreaM2, 16); assert.equal(result.sheetMassKg, 64);
  assert.equal(result.verifiedQuoteEligible, false); assert.equal(result.status, "draft-unverified");
  assert.equal(result.sections[0].inputs.lengthM.sourceReference, "User schedule A");
  assert.equal(JSON.stringify(input), original);
});
test("round input ignores hidden rectangle values and optional unchecked mass", () => {
  const input = { sections: [{ ...section(), shape: "round" as const, diameterM: field(".4"), widthM: field("bad"), sheetMassKgPerM2: field("bad") }] };
  assert.equal(calculateDuctForm(input).developedAreaM2, Math.PI * .4 * 10);
  assert.equal(calculateDuctForm(input).sheetMassKg, null);
  assert.ok(!("widthM" in ductFormToSchedule(input).sections[0]));
});
test("mixed explicit sections do not invent missing mass totals", () => {
  const result = calculateDuctForm({ sections: [{ ...section(), includeSheetMass: true, sheetMassKgPerM2: field("4") }, { ...section(), id: "D2" }] });
  assert.equal(result.developedAreaM2, 32); assert.equal(result.sheetMassKg, null);
});
test("rejects empty, nondecimal, nonfinite, nonpositive and missing-reference operands", () => {
  for (const value of ["", " ", "0x10", "Infinity", "-2", "0", "1e400", "1e-400", "2m"]) assert.throws(() => calculateDuctForm({ sections: [{ ...section(), lengthM: field(value) }] }));
  assert.throws(() => calculateDuctForm({ sections: [{ ...section(), lengthM: { value: "2", sourceReference: " " } }] }), /source reference/);
  assert.throws(() => calculateDuctForm({ sections: [{ ...section(), includeSheetMass: true }] }), /sheet mass/);
});
test("duplicate names and unexpected persisted fields are rejected; drafts round trip", () => {
  assert.throws(() => calculateDuctForm({ sections: [section(), section()] }), /unique/);
  assert.equal(ductFormSchema.safeParse({ sections: [], verified: true }).success, false);
  const input = { sections: [section()] }; assert.deepEqual(ductFormSchema.parse(JSON.parse(JSON.stringify(input))), input);
});

test("legacy saved section remains valid with wrap off and no thickness defaults", () => {
  const legacy = section(); delete legacy.includeWrap; delete legacy.insulationThicknessM; delete legacy.longitudinalOverlapM;
  assert.equal(calculateDuctForm({ sections: [legacy] }).wrap, null);
  assert.equal(createEmptyDuctSection().insulationThicknessM?.value, "");
});
test("rectangular external wrap adds thickness and explicit lap without altering metal", () => {
  const input = { sections: [{ ...section(), includeSheetMass: true, sheetMassKgPerM2: field("4"), includeWrap: true, insulationThicknessM: field(".025"), longitudinalOverlapM: field(".05") }] };
  const before = JSON.stringify(input); const result = calculateDuctForm(input);
  assert.equal(result.developedAreaM2, 16); assert.equal(result.sheetMassKg, 64);
  assert.ok(Math.abs(result.wrap!.wrapAreaM2 - 18.5) < 1e-10);
  assert.equal(result.wrap!.sections[0].overlapAreaM2, .5);
  assert.equal(result.wrap!.sections[0].inputs.insulationThicknessM.sourceReference, "User schedule A");
  assert.equal(result.wrap!.verifiedQuoteEligible, false);
  assert.equal(JSON.stringify(input), before);
});
test("round external wrap accepts referenced zero lap and selects only enabled sections", () => {
  const result = calculateDuctForm({ sections: [{ ...section(), shape: "round", diameterM: field(".4"), includeWrap: true, insulationThicknessM: field(".05"), longitudinalOverlapM: field("0") }, { ...section(), id: "unwrapped" }] });
  assert.equal(result.wrap!.sections.length, 1);
  assert.equal(result.wrap!.wrapAreaM2, Math.PI * .5 * 10);
  assert.equal(result.sheetMassKg, null);
});
test("enabled wrap rejects missing thickness, implicit zero lap and missing references", () => {
  const good = { ...section(), includeWrap: true, insulationThicknessM: field(".025"), longitudinalOverlapM: field("0") };
  for (const value of ["", "0", "-1", "Infinity"]) assert.throws(() => calculateDuctForm({ sections: [{ ...good, insulationThicknessM: field(value) }] }));
  for (const value of ["", "-1", "Infinity"]) assert.throws(() => calculateDuctForm({ sections: [{ ...good, longitudinalOverlapM: field(value) }] }));
  assert.throws(() => calculateDuctForm({ sections: [{ ...good, longitudinalOverlapM: { value: "0", sourceReference: "" } }] }));
});

test("an unbound worksheet still calculates and is labelled unverified", () => {
  for (const form of [{ sections: [section()], binding: null }, { sections: [section()] }]) {
    const { evaluation, result } = evaluateDuctFormBinding(form, source());
    assert.equal(evaluation.status, "unbound");
    assert.match(describeIndustryBinding(evaluation), /Not bound/);
    assert.equal(result!.developedAreaM2, 16);
    assert.equal(result!.status, "draft-unverified");
    assert.equal(result!.verifiedQuoteEligible, false);
  }
});
test("incomplete supplied mass stays unknown through the evaluator", () => {
  const form = { sections: [{ ...section(), includeSheetMass: true, sheetMassKgPerM2: field("4") }, { ...section(), id: "D2" }], binding: null };
  const { result } = evaluateDuctFormBinding(form, source());
  assert.equal(result!.developedAreaM2, 32);
  assert.equal(result!.sheetMassKg, null);
});
test("a binding built from explicit inputs round-trips through the duct form schema", () => {
  const binding = createDuctSourceBinding({ pageIndex: "2", evidenceClass: "traced", reference: "Level 3 duct plan" }, source());
  assert.equal(binding.projectId, "project-hvac");
  assert.equal(binding.sourceRevisionId, "rev-duct-1");
  assert.equal(binding.sha256, SHA);
  assert.equal(binding.calibrationId, "cal-duct-1");
  assert.equal(binding.units, "m");
  assert.deepEqual(binding.locator, { kind: "page", pageIndex: 2 });
  assert.match(binding.boundAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const form = { sections: [section()], binding };
  assert.deepEqual(ductFormSchema.parse(JSON.parse(JSON.stringify(form))), form);
  assert.equal(evaluateDuctFormBinding(form, source()).result!.developedAreaM2, 16);
});
test("an empty or non-numeric page index is refused rather than defaulting to 0", () => {
  for (const pageIndex of ["", " ", "0x10", "2.5", "-1", "two", "1e3"]) {
    assert.throws(() => createDuctSourceBinding({ pageIndex, evidenceClass: "declared", reference: "Plan" }, source()), /page number/, pageIndex);
  }
  assert.throws(() => createDuctSourceBinding({ pageIndex: "3", evidenceClass: "", reference: "Plan" }, source()), /evidence class/);
  assert.throws(() => createDuctSourceBinding({ pageIndex: "3", evidenceClass: "declared", reference: "Plan" }, source({ sourceRevision: null })), /source revision/);
  const chosenZero = createDuctSourceBinding({ pageIndex: "0", evidenceClass: "declared", reference: "Supplier sheet" }, source({ calibrationId: null }));
  assert.deepEqual(chosenZero.locator, { kind: "page", pageIndex: 0 });
});
test("a stale binding withholds the result and names every reason", () => {
  const form = { sections: [section()], binding: tracedBinding() };
  const cases: Array<[Partial<IndustrySourceState>, IndustryBindingReason]> = [
    [{ projectId: "project-other" }, "project-changed"],
    [{ sourceRevision: null }, "source-missing"],
    [{ sourceRevision: { id: "rev-duct-2", sha256: SHA } }, "source-replaced"],
    [{ sourceRevision: { id: "rev-duct-1", sha256: OTHER_SHA } }, "source-revised"],
    [{ calibrationId: "cal-duct-2" }, "calibration-changed"],
  ];
  for (const [override, reason] of cases) {
    const { evaluation, result } = evaluateDuctFormBinding(form, source(override));
    assert.equal(evaluation.status, "stale", reason);
    assert.deepEqual(evaluation.reasons, [reason]);
    assert.equal(result, null, `${reason} must withhold the number`);
    assert.ok(describeIndustryBinding(evaluation).includes(INDUSTRY_BINDING_REASON_TEXT[reason]));
  }
});
test("a declared binding is never described as source-verified", () => {
  const binding = tracedBinding({ evidenceClass: "declared", calibrationId: null, locator: { kind: "document", section: "supplier-quote" } });
  const form = { sections: [section()], binding };
  const { evaluation, result } = evaluateDuctFormBinding(form, source({ calibrationId: null }));
  assert.equal(evaluation.status, "current");
  assert.equal(isVerifiedEvidenceClass(binding.evidenceClass), false);
  assert.equal(result!.status, "draft-unverified");
  assert.equal(result!.verifiedQuoteEligible, false);
  assert.match(describeEvidenceClass("declared"), /not source-verified/);
  assert.doesNotMatch(describeEvidenceClass("declared"), /source-derived/);
  assert.match(describeEvidenceClass("traced"), /source-derived/);
  assert.doesNotMatch(describeEvidenceClass("traced"), /not source-verified/);
});
test("source-derived evidence cannot be bound without its calibration", () => {
  assert.throws(() => createDuctSourceBinding({ pageIndex: "2", evidenceClass: "traced", reference: "Plan" }, source({ calibrationId: null })), /calibration/);
  assert.throws(() => tracedBinding({ calibrationId: null }), /calibration/);
});

// H-04: steady-state sensible heating and cooling loads from cited weather, zone and fabric
// inputs, compared with a benchmark the designer cites. Nothing is defaulted.
import { calculateHvacLoadsForm, createEmptyHvacLoads, createEmptyLoadElement, createEmptyLoadZone, evaluateHvacLoadsForm } from "./hvacLoads.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const cite = (value: string, sourceReference = "QA synthetic load brief") => ({ value, sourceReference });
const blank = () => ({ value: "", sourceReference: "" });
const element = (elementId: string, area: string, u: string) => ({ ...createEmptyLoadElement(), elementId, area: cite(area), uValue: cite(u, "QA synthetic U-value schedule") });
const loadZone = (over = {}) => ({ ...createEmptyLoadZone(), zoneId: "Z1", winterIndoorC: cite("21"), summerIndoorC: cite("24"),
  elements: [element("Wall", "50", "0.5"), element("Window", "10", "3"), element("Roof", "60", "0.25")],
  ventilationLs: cite("30"), internalGainsW: cite("500"), solarGainsW: cite("400"), ...over });
const loads = (over = {}) => ({ ...createEmptyHvacLoads(), winterOutdoorC: cite("1", "QA synthetic weather file"), summerOutdoorC: cite("34", "QA synthetic weather file"), airHeatCapacity: cite("1.2", "QA synthetic air property"), zones: [loadZone()], ...over });

test("H-04: a zone's heating and cooling loads are its fabric and ventilation terms at the cited design temperatures", () => {
  const result = calculateHvacLoadsForm(loads())!;
  const z = result.zones[0];
  assert.equal(z.uaWPerK, 70);
  assert.deepEqual(z.heating, { deltaK: 20, fabricW: 1400, ventilationW: 720, totalW: 2120 });
  assert.deepEqual(z.cooling, { deltaK: 10, fabricW: 700, ventilationW: 360, internalW: 500, solarW: 400, totalW: 1960 });
  assert.deepEqual(result.totals, { heatingW: 2120, coolingW: 1960 });
  assert.deepEqual(result.weather, { winterOutdoorC: 1, summerOutdoorC: 34, source: "QA synthetic weather file" });
  assert.deepEqual(result.issues, []);
});

test("H-04: loads are compared with a cited benchmark within a stated tolerance", () => {
  const result = calculateHvacLoadsForm(loads({ zones: [loadZone({ benchmarkHeatingW: cite("2100", "QA synthetic benchmark case 4"), benchmarkCoolingW: cite("1800", "QA synthetic benchmark case 4"), benchmarkTolerancePercent: cite("2", "QA synthetic benchmark case 4") })] }))!;
  const b = result.zones[0].benchmark!;
  assert.equal(b.heating.status, "matches");
  assert.ok(Math.abs(b.heating.differencePercent! - 0.9523809523809524) < 1e-9);
  assert.equal(b.cooling.status, "differs");
  assert.ok(Math.abs(b.cooling.differencePercent! - 8.88888888888889) < 1e-9);
  assert.equal(b.heating.sourceReference, "QA synthetic benchmark case 4");
  assert.equal(b.cooling.sourceReference, "QA synthetic benchmark case 4");
  assert.deepEqual(result.issues, [{ kind: "load-differs-from-benchmark", zoneId: "Z1", load: "cooling", computedW: 1960, benchmarkW: 1800, differencePercent: 8.89, tolerancePercent: 2 }]);
  const noTolerance = calculateHvacLoadsForm(loads({ zones: [loadZone({ benchmarkHeatingW: cite("2100") })] }))!;
  assert.equal(noTolerance.zones[0].benchmark!.heating.status, "not-comparable");
});

test("H-04: each benchmark row cites its own source: the cooling row never shows the heating benchmark's source", () => {
  // Codex A review 2026-10-29, finding 2: one reference per zone, the heating one first, was printed on both rows.
  const result = calculateHvacLoadsForm(loads({ zones: [loadZone({ benchmarkHeatingW: cite("2100", "Winter schedule A"), benchmarkCoolingW: cite("1800", "Summer schedule B"), benchmarkTolerancePercent: cite("2", "QA synthetic tolerance note") })] }))!;
  const b = result.zones[0].benchmark!;
  assert.equal(b.heating.sourceReference, "Winter schedule A");
  assert.equal(b.cooling.sourceReference, "Summer schedule B");
  assert.equal(b.toleranceSourceReference, "QA synthetic tolerance note");
  assert.equal("reference" in b, false, "no single zone-wide reference that one row could borrow");
  const coolingOnly = calculateHvacLoadsForm(loads({ zones: [loadZone({ benchmarkCoolingW: cite("1800", "Summer schedule B"), benchmarkTolerancePercent: cite("2", "QA synthetic tolerance note") })] }))!.zones[0].benchmark!;
  assert.equal(coolingOnly.heating.status, "not-checked");
  assert.equal(coolingOnly.heating.sourceReference, null);
  assert.equal(coolingOnly.cooling.sourceReference, "Summer schedule B");
  // The panel prints each row's own source, not a zone-wide one.
  const panel = readFileSync(join(import.meta.dirname, "HvacLoadsPanel.tsx"), "utf8");
  assert.ok(panel.includes("{c.sourceReference}") && !panel.includes("zone.benchmark!.reference"), "the comparison table's source cell is the row's own");
});

test("H-04: a winter design temperature that is not below the indoor one gives no heating load and says so", () => {
  const result = calculateHvacLoadsForm(loads({ winterOutdoorC: cite("22", "QA synthetic weather file") }))!;
  assert.equal(result.zones[0].heating, null);
  assert.equal(result.totals.heatingW, null);
  assert.deepEqual(result.issues, [{ kind: "no-heating-temperature-difference", zoneId: "Z1", indoorC: 21, outdoorC: 22 }]);
  // A negative design temperature is read as such.
  assert.equal(calculateHvacLoadsForm(loads({ winterOutdoorC: cite("-4", "QA synthetic weather file") }))!.zones[0].heating!.deltaK, 25);
});

test("H-04: every operand needs a value and its source; gains and ventilation may be left out; two zones total", () => {
  assert.equal(evaluateHvacLoadsForm(loads({ zones: [loadZone({ elements: [element("Wall", "50", "")] })] })).error, "Zone 1 element 1 U-value: enter the value.");
  assert.equal(evaluateHvacLoadsForm(loads({ airHeatCapacity: cite("1.2", "") })).error, "Air heat capacity: enter the source reference for this value.");
  const bare = calculateHvacLoadsForm(loads({ zones: [loadZone({ ventilationLs: blank(), internalGainsW: blank(), solarGainsW: blank() })] }))!;
  assert.deepEqual(bare.zones[0].heating, { deltaK: 20, fabricW: 1400, ventilationW: 0, totalW: 1400 });
  assert.equal(bare.zones[0].ventilationStated, false);
  const two = calculateHvacLoadsForm(loads({ zones: [loadZone(), loadZone({ zoneId: "Z2", elements: [element("Wall", "20", "0.5")], ventilationLs: blank(), internalGainsW: blank(), solarGainsW: blank() })] }))!;
  assert.deepEqual(two.totals, { heatingW: 2320, coolingW: 2060 });
  assert.equal(calculateHvacLoadsForm(createEmptyHvacLoads()), null);
});
