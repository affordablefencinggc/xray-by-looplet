import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateStructuralForm,
  createEmptyStructuralBar,
  createEmptyStructuralBarLibraryEntry,
  createEmptyStructuralForm,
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
  assert.deepEqual(calculateStructuralForm(createEmptyStructuralForm()), { memberSchedule: null, barSchedule: null });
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
