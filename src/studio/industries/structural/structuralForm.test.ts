import assert from "node:assert/strict";
import test from "node:test";
import { parseIndustryDraftLibrary, updateIndustryDraft } from "../draftStorage.ts";
import { createEmptyModalStudyForm } from "./modalStudy.ts";
import { createEmptySteelMemberCheckForm } from "./steelMemberCheck.ts";
import { createEmptyConcreteMemberDraft } from "./concreteMemberCheck.ts";
import {
  calculateStructuralForm,
  createEmptyStructuralBar,
  createEmptyStructuralBarLibraryEntry,
  createEmptyStructuralCombination,
  createEmptyStructuralCombinationFactor,
  createEmptyStructuralForm,
  createEmptyStructuralLoadCase,
  createEmptyStructuralModelMember,
  createEmptyStructuralModelNode,
  createEmptyStructuralMember,
  createEmptyStructuralSection,
  evaluateStructuralForm,
  structuralFormSchema,
  type StructuralForm,
} from "./structuralForm.ts";

const op = (value: string, sourceReference = "Synthetic section table, revision A") => ({ value, sourceReference });
const section = (over = {}) => ({ ...createEmptyStructuralSection(), sectionId: "UC", description: "Universal column", massKgPerM: op("23.4"), ...over });
const member = (over = {}) => ({ ...createEmptyStructuralMember(), memberId: "M1", sectionId: "UC", length: op("3.2", "Synthetic frame drawing"), ...over });
const form = (over: Partial<StructuralForm> = {}): StructuralForm => ({ ...createEmptyStructuralForm(), sections: [], ...over });

test("an empty worksheet reports nothing at all, not a zero", () => {
  assert.deepEqual(calculateStructuralForm(createEmptyStructuralForm()), { memberSchedule: null, barSchedule: null, loadCombinations: null, modelConnectivity: null });
});

test("members total per section with the order length rounded up and the mass from the supplied mass per metre", () => {
  const result = calculateStructuralForm(form({ sections: [section()], members: [member(), member({ memberId: "M2" }), member({ memberId: "M3", length: op("1.1", "Synthetic") })] }));
  const row = result.memberSchedule!.bySection[0];
  assert.equal(row.memberCount, 3);
  assert.equal(row.totalLengthM, 7.5);
  assert.equal(row.orderLengthM, 8);
  assert.equal(row.massKg, 7.5 * 23.4);
  assert.equal(result.memberSchedule!.status, "draft-unverified");
});

test("a blank mass per metre leaves the mass unknown, never zero; a reference with no value is refused", () => {
  const blank = calculateStructuralForm(form({ sections: [section({ massKgPerM: op("", "") })], members: [member()] }));
  assert.equal(blank.memberSchedule!.bySection[0].massKg, null);
  assert.equal(blank.memberSchedule!.totalMassKg, null);
  assert.throws(() => calculateStructuralForm(form({ sections: [section({ massKgPerM: op("", "Supplier table") })], members: [member()] })), /Section 1 mass per metre: enter the value for this reference/);
});

test("a value of 1.005 is read exactly, not as 1.004999", () => {
  const result = calculateStructuralForm(form({ sections: [section({ massKgPerM: op("1") })], members: [member({ length: op("1.005", "Synthetic") })] }));
  assert.equal(result.memberSchedule!.bySection[0].totalLengthM, 1.005);
  assert.equal(result.memberSchedule!.bySection[0].orderLengthM, 2);
});

test("bad values are refused in plain words naming the row and the field", () => {
  const cases: Array<[Partial<StructuralForm>, RegExp]> = [
    [{ sections: [section()], members: [member({ length: op("", "Synthetic") })] }, /Member 1 length: enter the value/],
    [{ sections: [section()], members: [member({ length: op("0", "Synthetic") })] }, /Member 1 length: enter a value greater than zero/],
    [{ sections: [section()], members: [member({ length: op("-3", "Synthetic") })] }, /Member 1 length: enter an explicit decimal value/],
    [{ sections: [section()], members: [member({ length: op("3.0001", "Synthetic") })] }, /Member 1 length: enter at most 3 decimal places/],
    [{ sections: [section()], members: [member({ length: op("3", "") })] }, /Member 1 length: enter the source reference/],
    [{ sections: [section({ massKgPerM: op("23.4567", "Synthetic") })], members: [member()] }, /Section 1 mass per metre: enter at most 3 decimal places/],
    [{ sections: [section({ sectionId: "" })], members: [member()] }, /Section 1 id: enter the identifier/],
    [{ sections: [section({ description: "" })], members: [member()] }, /Section 1 description: enter the identifier/],
    [{ sections: [section()], members: [member(), member({ memberId: "M2", sectionId: "" })] }, /Member 2 section: enter the identifier/],
    [{ sections: [section()], members: [member({ memberId: " " })] }, /Member 1 id: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateStructuralForm(form(over)), message);
});

test("members need a section and sections need members; blank rows are skipped", () => {
  assert.throws(() => calculateStructuralForm(form({ members: [member()] })), /Member schedule: enter at least one section before listing members/);
  assert.throws(() => calculateStructuralForm(form({ sections: [section()] })), /Member schedule: enter at least one member/);
  const blank = calculateStructuralForm(form({ sections: [createEmptyStructuralSection()], members: [createEmptyStructuralMember()] }));
  assert.equal(blank.memberSchedule, null);
});

test("a member using an unknown section is reported by the engine and not counted", () => {
  const result = calculateStructuralForm(form({ sections: [section()], members: [member(), member({ memberId: "M2", sectionId: "ZZ" })] }));
  assert.deepEqual(result.memberSchedule!.issues, [{ kind: "member-uses-unknown-section", memberId: "M2", sectionId: "ZZ" }]);
  assert.equal(result.memberSchedule!.bySection[0].memberCount, 1);
});

test("the stored form schema is strict, and the screen helper never throws", () => {
  assert.throws(() => structuralFormSchema.parse({ ...createEmptyStructuralForm(), extra: 1 }));
  assert.throws(() => structuralFormSchema.parse({ ...createEmptyStructuralForm(), members: [{ ...member(), length: { value: 3.2, sourceReference: "x" } }] }));
  const good = evaluateStructuralForm(form({ sections: [section()], members: [member()] }));
  assert.equal(good.error, "");
  assert.equal(good.result!.memberSchedule!.bySection[0].memberCount, 1);
  const bad = evaluateStructuralForm(form({ sections: [section({ sectionId: "" })], members: [member()] }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /Section 1 id: enter the identifier/);
});

test("calculating does not change the form it is given", () => {
  const given = form({ sections: [section()], members: [member()] });
  const snapshot = JSON.stringify(given);
  calculateStructuralForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});

const lib = (over = {}) => ({ diameterMm: "12", massKgPerM: op("0.888", "Synthetic bar table"), ...over });
const bar = (over = {}) => ({ mark: "B1", diameterMm: "12", count: "10", cutLength: op("2.4", "Synthetic bar drawing"), ...over });

test("bars total per diameter, order length rounds up, mass comes from the bar size list", () => {
  const result = calculateStructuralForm(form({ barLibrary: [lib()], bars: [bar(), bar({ mark: "B2", count: "3", cutLength: op("1.1", "Synthetic") })] }));
  const row = result.barSchedule!.byDiameter[0];
  assert.equal(row.barCount, 13);
  assert.equal(row.totalLengthM, 27.3);
  assert.equal(row.orderLengthM, 28);
  assert.equal(row.massKg, 24.2424);
  assert.equal(result.memberSchedule, null);
});

test("a bar diameter with no bar size entry has unknown mass, not zero", () => {
  const result = calculateStructuralForm(form({ barLibrary: [lib()], bars: [bar({ diameterMm: "16" })] }));
  assert.equal(result.barSchedule!.byDiameter[0].massKg, null);
  assert.equal(result.barSchedule!.totalMassKg, null);
  assert.equal(result.barSchedule!.issues[0].kind, "diameter-not-in-library");
});

test("bad bar values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<StructuralForm>, RegExp]> = [
    [{ bars: [bar({ count: "" })] }, /Bar 1 count: enter the value/],
    [{ bars: [bar({ count: "2.5" })] }, /Bar 1 count: enter a whole number/],
    [{ bars: [bar({ count: "0" })] }, /Bar 1 count: enter a value greater than zero/],
    [{ bars: [bar({ diameterMm: "201" })] }, /Bar 1 diameter: enter at most 200/],
    [{ bars: [bar({ mark: " " })] }, /Bar 1 mark: enter the identifier/],
    [{ bars: [bar({ cutLength: op("2.4", "") })] }, /Bar 1 cut length: enter the source reference/],
    [{ bars: [bar({ cutLength: op("2.4001", "x") })] }, /Bar 1 cut length: enter at most 3 decimal places/],
    [{ barLibrary: [lib({ massKgPerM: op("0.888", "") })], bars: [bar()] }, /Bar size 1 mass per metre: enter the source reference/],
    [{ barLibrary: [lib({ diameterMm: "x" })], bars: [bar()] }, /Bar size 1 diameter: enter a whole number/],
    [{ barLibrary: [lib()] }, /Bar schedule: enter at least one bar/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateStructuralForm(form(over)), message);
});

test("blank bar rows are skipped and an older saved draft without bar fields still opens", () => {
  assert.equal(calculateStructuralForm(form({ barLibrary: [createEmptyStructuralBarLibraryEntry()], bars: [createEmptyStructuralBar()] })).barSchedule, null);
  const { barLibrary, bars, ...older } = createEmptyStructuralForm();
  const parsed = structuralFormSchema.parse(older);
  assert.deepEqual([parsed.barLibrary, parsed.bars], [[], []]);
});

test("a bar cut length of 1.005 is read exactly", () => {
  const result = calculateStructuralForm(form({ barLibrary: [lib()], bars: [bar({ count: "1", cutLength: op("1.005", "Synthetic") })] }));
  assert.equal(result.barSchedule!.byDiameter[0].totalLengthM, 1.005);
  assert.equal(result.barSchedule!.byDiameter[0].orderLengthM, 2);
});

const lcase = (over = {}) => ({ ...createEmptyStructuralLoadCase(), caseId: "DL", description: "Dead load", unit: "kN", magnitude: "10", sourceReference: "Synthetic loads schedule", ...over });
const lcombo = (over = {}) => ({ ...createEmptyStructuralCombination(), combinationId: "C1", description: "Combination one", ...over });
const lfactor = (over = {}) => ({ ...createEmptyStructuralCombinationFactor(), combinationId: "C1", caseId: "DL", factor: op("1.2", "Synthetic basis"), ...over });
const lform = (over: Partial<StructuralForm> = {}) => form({ loadCases: [lcase(), lcase({ caseId: "LL", description: "Live load", magnitude: "5" })], combinations: [lcombo()], combinationFactors: [lfactor(), lfactor({ caseId: "LL", factor: op("1.5", "Synthetic basis") })], ...over });

test("a combination is the sum of factor times load, including an opposing negative load", () => {
  const ok = calculateStructuralForm(lform());
  assert.equal(ok.loadCombinations!.combinations[0].value, 19.5);
  assert.equal(ok.loadCombinations!.combinations[0].unit, "kN");
  const uplift = calculateStructuralForm(lform({ loadCases: [lcase(), lcase({ caseId: "UP", description: "Uplift", magnitude: "-3" })], combinationFactors: [lfactor({ factor: op("0.9", "Synthetic") }), lfactor({ caseId: "UP", factor: op("1.5", "Synthetic") })] }));
  assert.equal(uplift.loadCombinations!.combinations[0].value, 4.5);
});

test("a mass with a supplied gravity becomes a weight in kN", () => {
  const result = calculateStructuralForm(lform({ loadCases: [lcase({ caseId: "M1", magnitude: "", massKg: "1000", gravityMPerS2: "9.81" })], combinationFactors: [lfactor({ caseId: "M1", factor: op("1", "Synthetic") })] }));
  assert.equal(result.loadCombinations!.combinations[0].value, 9.81);
});

test("a load of 0.29 is read exactly", () => {
  const result = calculateStructuralForm(lform({ loadCases: [lcase({ magnitude: "0.29" })], combinationFactors: [lfactor({ factor: op("1", "Synthetic") })] }));
  assert.equal(result.loadCombinations!.combinations[0].value, 0.29);
});

test("a combination that names an unknown case, mixes units, or repeats a case shows no total", () => {
  const unknown = calculateStructuralForm(lform({ combinationFactors: [lfactor({ caseId: "ZZ" })] }));
  assert.equal(unknown.loadCombinations!.combinations[0].value, null);
  assert.equal(unknown.loadCombinations!.issues[0].kind, "combination-names-unknown-case");
  const mixed = calculateStructuralForm(lform({ loadCases: [lcase(), lcase({ caseId: "LL", description: "Live", magnitude: "5", unit: "kPa" })], combinationFactors: [lfactor(), lfactor({ caseId: "LL" })] }));
  assert.equal(mixed.loadCombinations!.combinations[0].value, null);
  const twice = calculateStructuralForm(lform({ combinationFactors: [lfactor(), lfactor()] }));
  assert.equal(twice.loadCombinations!.combinations[0].value, null);
});

test("bad load values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<StructuralForm>, RegExp]> = [
    [{ loadCases: [lcase({ magnitude: "", massKg: "" })] }, /Load case 1: enter a magnitude, or a mass with a gravity/],
    [{ loadCases: [lcase({ massKg: "5" })] }, /Load case 1: give either a magnitude or a mass with a gravity, not both/],
    [{ loadCases: [lcase({ magnitude: "0" })] }, /Load case 1 magnitude: enter a value other than zero/],
    [{ loadCases: [lcase({ magnitude: "1.2345" })] }, /Load case 1 magnitude: enter at most 3 decimal places/],
    [{ loadCases: [lcase({ magnitude: "abc" })] }, /Load case 1 magnitude: enter an explicit decimal value/],
    [{ loadCases: [lcase({ magnitude: "", massKg: "100", gravityMPerS2: "" })] }, /Load case 1 gravity: enter the value/],
    [{ loadCases: [lcase({ magnitude: "", massKg: "-100", gravityMPerS2: "9.81" })] }, /Load case 1 mass: enter an explicit decimal value/],
    [{ loadCases: [lcase({ sourceReference: "" })] }, /Load case 1: enter the source reference/],
    [{ loadCases: [lcase({ unit: "" })] }, /Load case 1 unit: enter the identifier/],
    [{ combinationFactors: [lfactor({ factor: op("1.2", "") })] }, /Factor 1: enter the source reference for this value/],
    [{ combinationFactors: [lfactor(), lfactor({ combinationId: "C9" })] }, /Factor 2 combination: C9 is not in the list of combinations/],
    [{ combinationFactors: [] }, /Combination 1: add at least one factor row naming C1/],
    [{ combinations: [] }, /Load combinations: enter at least one combination/],
    [{ loadCases: [] }, /Load combinations: enter at least one load case/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateStructuralForm(lform(over)), message);
});

test("blank load rows are skipped and an older saved draft without load fields still opens", () => {
  const blank = calculateStructuralForm(form({ loadCases: [createEmptyStructuralLoadCase()], combinations: [createEmptyStructuralCombination()], combinationFactors: [createEmptyStructuralCombinationFactor()] }));
  assert.equal(blank.loadCombinations, null);
  const { loadCases, combinations, combinationFactors, ...older } = createEmptyStructuralForm();
  const parsed = structuralFormSchema.parse(older);
  assert.deepEqual([parsed.loadCases, parsed.combinations, parsed.combinationFactors], [[], [], []]);
});

const mnode = (nodeId: string, x: string, y: string, z: string) => ({ ...createEmptyStructuralModelNode(), nodeId, x, y, z });
const mmember = (memberId: string, startNodeId: string, endNodeId: string) => ({ ...createEmptyStructuralModelMember(), memberId, startNodeId, endNodeId });
const mform = (over: Partial<StructuralForm> = {}) => form({ modelNodes: [mnode("A", "0", "0", "0"), mnode("B", "3", "0", "0"), mnode("C", "3", "4", "0")], modelMembers: [mmember("M1", "A", "B"), mmember("M2", "B", "C")], ...over });

test("a joined-up model reports its node, member and part counts and the straight-line member lengths", () => {
  const result = calculateStructuralForm(mform());
  const model = result.modelConnectivity!;
  assert.deepEqual([model.nodeCount, model.memberCount, model.componentCount], [3, 2, 1]);
  assert.equal(model.totalMemberLength, 7);
  assert.deepEqual(model.issues, []);
  const diagonal = calculateStructuralForm(mform({ modelMembers: [mmember("D1", "A", "C")] })).modelConnectivity!;
  assert.equal(diagonal.members[0].lengthM, 5);
});

test("negative and zero coordinates are accepted and compared exactly as typed", () => {
  const result = calculateStructuralForm(mform({ modelNodes: [mnode("A", "-1.5", "0", "0"), mnode("B", "1.5", "0", "0")], modelMembers: [mmember("M1", "A", "B")] }));
  assert.equal(result.modelConnectivity!.totalMemberLength, 3);
  const same = calculateStructuralForm(mform({ modelNodes: [mnode("A", "1", "0", "0"), mnode("B", "1.0", "0", "0")], modelMembers: [mmember("M1", "A", "B")] }));
  assert.deepEqual(same.modelConnectivity!.issues.map((issue) => issue.kind).sort(), ["coincident-nodes", "zero-length-member"]);
});

test("separate parts, unknown nodes, unused nodes and repeated ids are reported and not hidden", () => {
  const parts = calculateStructuralForm(mform({ modelNodes: [mnode("A", "0", "0", "0"), mnode("B", "3", "0", "0"), mnode("D", "10", "10", "10"), mnode("E", "10", "10", "13")], modelMembers: [mmember("M1", "A", "B"), mmember("M3", "D", "E")] })).modelConnectivity!;
  assert.equal(parts.componentCount, 2);
  assert.ok(parts.issues.some((issue) => issue.kind === "disconnected-model"));
  const unknown = calculateStructuralForm(mform({ modelMembers: [mmember("M1", "A", "ZZ")] })).modelConnectivity!;
  assert.ok(unknown.issues.some((issue) => issue.kind === "member-has-unknown-node"));
  assert.equal(unknown.memberCount, 0);
  assert.equal(unknown.totalMemberLength, null);
  const unused = calculateStructuralForm(mform({ modelMembers: [mmember("M1", "A", "B")] })).modelConnectivity!;
  assert.ok(unused.issues.some((issue) => issue.kind === "node-with-no-member"));
});

test("bad model values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<StructuralForm>, RegExp]> = [
    [{ modelNodes: [mnode("A", "", "0", "0")] }, /Node 1 x: enter the value/],
    [{ modelNodes: [mnode("A", "0", "abc", "0")] }, /Node 1 y: enter an explicit decimal value/],
    [{ modelNodes: [mnode("A", "0", "0", "1.2345")] }, /Node 1 z: enter at most 3 decimal places/],
    [{ modelNodes: [mnode("A", "2000000", "0", "0")] }, /Node 1 x: value is outside the supported numeric range/],
    [{ modelNodes: [mnode(" ", "0", "0", "0")] }, /Node 1 id: enter the identifier/],
    [{ modelMembers: [mmember("M1", "A", "")] }, /Model member 1 end node: enter the identifier/],
    [{ modelNodes: [], modelMembers: [mmember("M1", "A", "B")] }, /Model connectivity: enter at least one node before listing members/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateStructuralForm(mform(over)), message);
});

test("blank model rows are skipped and an older saved draft without model fields still opens", () => {
  assert.equal(calculateStructuralForm(form({ modelNodes: [createEmptyStructuralModelNode()], modelMembers: [createEmptyStructuralModelMember()] })).modelConnectivity, null);
  const { modelNodes, modelMembers, ...older } = createEmptyStructuralForm();
  const parsed = structuralFormSchema.parse(older);
  assert.deepEqual([parsed.modelNodes, parsed.modelMembers], [[], []]);
});

// S-14: a calculation record keeps the inputs, the equations with their units, the worksheet
// and ruleset versions, and a typed reviewer bound to exactly those inputs.
import { buildStructuralCalculationRecord, recordStructuralReview, structuralFingerprint, structuralReportText, STRUCTURAL_WORKSHEET_VERSION } from "./structuralReport.ts";
const reportForm = () => form({ sections: [section()], members: [member(), member({ memberId: "M2", length: op("4.8", "Synthetic frame drawing") })] });

test("older structural drafts retain their original schedule fingerprint", () => {
  const legacy = { sections: [], members: [], calculated: false };
  assert.equal(structuralFingerprint(legacy), "3e4378741155504c");
  for (const field of ["modalStudy", "steelMemberCheck", "concreteMember", "materialMethodCheck",
    "connectionDemand", "foundationInteraction", "retainingStages"]) {
    assert.equal(Object.hasOwn(structuralFormSchema.parse(legacy), field), false);
  }
});

test("partially entered studies round-trip through the project slot and stay outside a schedule review", () => {
  const reviewed = recordStructuralReview(reportForm(), "Synthetic reviewer", "2026-12-04");
  const edited = { ...reviewed,
    modalStudy: { ...createEmptyModalStudyForm(), dampingPercent: "0.", assetType: "bridge" },
    steelMemberCheck: { ...createEmptySteelMemberCheckForm(), section: "SECTION-A" },
    concreteMember: { ...createEmptyConcreteMemberDraft(), detailMark: "DETAIL-A" },
  };
  const project = "synthetic-studies-a";
  const saved = updateIndustryDraft(null, project, "structural", 0, structuralFormSchema.parse(edited));
  const raw = JSON.stringify(saved);
  const restored = structuralFormSchema.parse(parseIndustryDraftLibrary(raw, project).drafts.structural?.form);
  assert.deepEqual(restored, edited);
  assert.throws(() => parseIndustryDraftLibrary(raw, "synthetic-studies-b"), /another project/);
  assert.equal(structuralFingerprint(restored), reviewed.review?.fingerprint);
  assert.equal(buildStructuralCalculationRecord(restored, calculateStructuralForm(restored)).calculations.length, 1);
  assert.notEqual(structuralFingerprint({ ...restored, members: [] }), reviewed.review?.fingerprint);
});
test("S-14: the record lists the inputs with sources, the equations with units, the versions and the results", () => {
  const f = reportForm();
  const record = buildStructuralCalculationRecord(f, calculateStructuralForm(f));
  assert.equal(record.worksheetVersion, STRUCTURAL_WORKSHEET_VERSION);
  assert.equal(record.fingerprint, structuralFingerprint(f));
  assert.deepEqual(record.calculations.map(c => c.ruleset), ["structural-member-schedule-v1"]);
  const calc = record.calculations[0];
  assert.ok(calc.equations.some(line => line === "mass (kg) = total length (m) x mass per metre (kg/m)"));
  assert.deepEqual(calc.units, ["length: m", "mass per metre: kg/m", "mass: kg"]);
  assert.ok(calc.inputs.includes("Section UC (Universal column): mass per metre 23.4 kg/m [Synthetic section table, revision A]"));
  assert.ok(calc.inputs.includes("Member M2: section UC, length 4.8 m [Synthetic frame drawing]"));
  assert.ok(calc.results.includes("UC: 2 members, total 8 m, order 8 m, mass 187.2 kg"));
  assert.deepEqual(record.review, { status: "not-reviewed", reviewer: null, reviewedAt: null });
});
test("S-14: a review is bound to the inputs: any change puts it out of date, and undoing the change restores it", () => {
  const reviewed = recordStructuralReview(reportForm(), "QA Checker (typed, not verified)", "2026-10-28");
  const ok = buildStructuralCalculationRecord(reviewed, calculateStructuralForm(reviewed));
  assert.deepEqual(ok.review, { status: "reviewed", reviewer: "QA Checker (typed, not verified)", reviewedAt: "2026-10-28" });
  const changed = { ...reviewed, members: reviewed.members.map((m, i) => i === 1 ? { ...m, length: op("4.9", "Synthetic frame drawing") } : m) };
  assert.equal(buildStructuralCalculationRecord(changed, calculateStructuralForm(changed)).review.status, "review-out-of-date");
  assert.equal(buildStructuralCalculationRecord({ ...reviewed, calculated: !reviewed.calculated }, calculateStructuralForm(reviewed)).review.status, "reviewed");
  assert.throws(() => recordStructuralReview(reportForm(), " ", "2026-10-28"), /reviewer/);
  assert.throws(() => recordStructuralReview(reportForm(), "QA Checker", ""), /date/);
  assert.throws(() => recordStructuralReview(createEmptyStructuralForm(), "QA Checker", "2026-10-28"), /Enter the figures/);
  assert.equal(structuralFormSchema.safeParse({ ...reportForm(), review: undefined }).success, true);
});
test("S-14: a mass case's record shows its conversion into the kN it reports", () => {
  // Codex A review 2026-10-29, finding 4: the equation said mass x gravity "in N" while the case and result are in kN.
  const f = lform({ loadCases: [lcase({ caseId: "M1", description: "Plant mass", magnitude: "", massKg: "1000", gravityMPerS2: "9.81" })], combinationFactors: [lfactor({ caseId: "M1", factor: op("1", "Synthetic basis") })] });
  const record = buildStructuralCalculationRecord(f, calculateStructuralForm(f));
  const calc = record.calculations.find(c => c.ruleset === "structural-load-combinations-v1")!;
  assert.ok(calc.equations.includes("a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000 (mass x gravity is in N; 1 kN = 1000 N)"), calc.equations.join(" | "));
  assert.ok(!calc.equations.some(line => /, in N$/.test(line)), "no equation leaves a mass case in N");
  assert.ok(calc.units.includes("a mass case: kN (mass x gravity in N, divided by 1000)"), calc.units.join(" | "));
  assert.ok(calc.inputs.includes("Case M1 (Plant mass): mass 1000 kg x gravity 9.81 m/s2 = 9810 N = 9.81 kN [Synthetic loads schedule]"), calc.inputs.join(" | "));
  assert.ok(calc.results.includes("C1: 9.81 kN"), calc.results.join(" | "));
  // Exact for awkward values: 0.001 kg x 0.001 m/s2 is 0.000001 N, 0.000000001 kN.
  const tiny = lform({ loadCases: [lcase({ caseId: "M2", description: "Tiny", magnitude: "", massKg: "0.001", gravityMPerS2: "0.001" })], combinationFactors: [lfactor({ caseId: "M2", factor: op("1", "Synthetic basis") })] });
  const tinyCalc = buildStructuralCalculationRecord(tiny, calculateStructuralForm(tiny)).calculations.find(c => c.ruleset === "structural-load-combinations-v1")!;
  assert.ok(tinyCalc.inputs.includes("Case M2 (Tiny): mass 0.001 kg x gravity 0.001 m/s2 = 0.000001 N = 0.000000001 kN [Synthetic loads schedule]"), tinyCalc.inputs.join(" | "));
  // A magnitude case is unchanged.
  const plain = lform();
  const plainCalc = buildStructuralCalculationRecord(plain, calculateStructuralForm(plain)).calculations.find(c => c.ruleset === "structural-load-combinations-v1")!;
  assert.ok(plainCalc.inputs.includes("Case DL (Dead load): 10 kN [Synthetic loads schedule]"), plainCalc.inputs.join(" | "));
});

test("S-14: the report text carries every part, in plain ASCII", () => {
  const reviewed = recordStructuralReview(reportForm(), "QA Checker (typed, not verified)", "2026-10-28");
  const text = structuralReportText(buildStructuralCalculationRecord(reviewed, calculateStructuralForm(reviewed)));
  for (const part of ["Structural calculation record", `Worksheet version: ${STRUCTURAL_WORKSHEET_VERSION}`, "Ruleset: structural-member-schedule-v1", "Inputs", "Equations", "Units", "Results", "Reviewed by QA Checker (typed, not verified) on 2026-10-28", "Not a design, a member check or a compliance statement"]) assert.ok(text.includes(part), part);
  assert.ok([...text].every(ch => ch.charCodeAt(0) < 128), "ASCII only");
});
