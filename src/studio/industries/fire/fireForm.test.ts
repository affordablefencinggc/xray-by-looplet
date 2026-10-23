import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFireForm,
  createEmptyFireForm,
  createEmptyFireHead,
  createEmptyFireHydrant,
  createEmptyFireZone,
  evaluateFireForm,
  fireFormSchema,
  type FireForm,
} from "./fireForm.ts";

const op = (value: string, sourceReference = "Synthetic design brief") => ({ value, sourceReference });
const none = () => ({ value: "", sourceReference: "" });
const zone = (over = {}) => ({ ...createEmptyFireZone(), zoneId: "Z1", area: op("100"), pipeLength: none(), ...over });
const head = (over = {}) => ({ ...createEmptyFireHead(), headId: "H1", zoneId: "Z1", coverage: op("12", "Synthetic head data sheet"), ...over });
const hydrant = (over = {}) => ({ ...createEmptyFireHydrant(), hydrantId: "HY1", zoneId: "Z1", ...over });
const form = (over: Partial<FireForm> = {}): FireForm => ({ ...createEmptyFireForm(), zones: [zone()], heads: [], hydrants: [], ...over });
const manyHeads = (count: number, coverage: string, zoneId = "Z1") => Array.from({ length: count }, (_, index) => head({ headId: `H${zoneId}-${index}`, zoneId, coverage: op(coverage, "Synthetic head data sheet") }));
const row = (result: ReturnType<typeof calculateFireForm>, id = "Z1") => result.fireServices!.zones.find((entry) => entry.zoneId === id)!;

test("an empty worksheet reports nothing at all, not a zero", () => {
  assert.deepEqual(calculateFireForm(createEmptyFireForm()), { fireServices: null });
});

test("a zone is covered when its heads add up to at least its area, and equal is covered", () => {
  const exact = calculateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(row(exact).covered, true);
  assert.equal(row(exact).coveredM2, 100);
  assert.deepEqual(exact.fireServices!.issues, []);
  const short = calculateFireForm(form({ heads: manyHeads(9, "10") }));
  assert.equal(row(short).covered, false);
  assert.deepEqual(short.fireServices!.issues, [{ kind: "zone-coverage-below-area", zoneId: "Z1", coveredM2: 90, areaM2: 100 }]);
});

test("a zone with no heads is reported and never treated as covered", () => {
  const result = calculateFireForm(form());
  assert.equal(row(result).covered, false);
  assert.equal(row(result).coveredM2, null);
  assert.deepEqual(result.fireServices!.issues, [{ kind: "zone-has-no-heads", zoneId: "Z1" }]);
});

test("coverage adds in exact hundredths: ten heads of 0.1 m2 cover exactly 1 m2", () => {
  const result = calculateFireForm(form({ zones: [zone({ area: op("1") })], heads: manyHeads(10, "0.1") }));
  assert.equal(row(result).covered, true);
  assert.equal(row(result).coveredM2, 1);
  const third = calculateFireForm(form({ zones: [zone({ area: op("0.3") })], heads: [head({ headId: "A", coverage: op("0.1") }), head({ headId: "B", coverage: op("0.2") })] }));
  assert.equal(row(third).covered, true);
});

test("pipe length is Unknown when not recorded, never zero, and its order length rounds up", () => {
  const blank = calculateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(row(blank).pipeLengthM, null);
  assert.equal(row(blank).pipeOrderLengthM, null);
  const given = calculateFireForm(form({ zones: [zone({ pipeLength: op("10.001", "Synthetic route drawing") })], heads: manyHeads(10, "10") }));
  assert.equal(row(given).pipeLengthM, 10.001);
  assert.equal(row(given).pipeOrderLengthM, 11);
  const whole = calculateFireForm(form({ zones: [zone({ pipeLength: op("10", "Synthetic route drawing") })], heads: manyHeads(10, "10") }));
  assert.equal(row(whole).pipeOrderLengthM, 10);
});

test("heads and hydrants in a zone that is not listed, and repeated ids, are reported and not counted", () => {
  const result = calculateFireForm(form({
    heads: [...manyHeads(10, "10"), head({ headId: "HX", zoneId: "ZZ" }), head({ headId: "H1" }), head({ headId: "H1" })],
    hydrants: [hydrant(), hydrant({ hydrantId: "HY2", zoneId: "ZZ" }), hydrant()],
    zones: [zone(), zone()],
  }));
  const kinds: string[] = result.fireServices!.issues.map((issue) => issue.kind);
  for (const kind of ["head-in-unknown-zone", "hydrant-in-unknown-zone", "duplicate-head-id", "duplicate-hydrant-id", "duplicate-zone-id"]) assert.ok(kinds.includes(kind), kind);
  assert.equal(row(result).hydrantCount, 1);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<FireForm>, RegExp]> = [
    [{ zones: [], heads: [head()] }, /Fire services: enter at least one zone before listing heads or hydrants/],
    [{ zones: [zone({ zoneId: " " })] }, /Zone 1 id: enter the identifier/],
    [{ zones: [zone({ area: op("") })] }, /Zone 1 area: enter the value/],
    [{ zones: [zone({ area: op("0") })] }, /Zone 1 area: enter a value greater than zero/],
    [{ zones: [zone({ area: op("-5") })] }, /Zone 1 area: enter an explicit decimal value/],
    [{ zones: [zone({ area: op("10.005") })] }, /Zone 1 area: enter at most 2 decimal places/],
    [{ zones: [zone({ area: op("100", "") })] }, /Zone 1 area: enter the source reference/],
    [{ zones: [zone({ pipeLength: op("5", "") })] }, /Zone 1 pipe length: enter the source reference/],
    [{ zones: [zone({ pipeLength: op("", "Synthetic") })] }, /Zone 1 pipe length: enter the value for this reference/],
    [{ zones: [zone({ pipeLength: op("1.2345") })] }, /Zone 1 pipe length: enter at most 3 decimal places/],
    [{ heads: [head({ headId: "" })] }, /Head 1 id: enter the identifier/],
    [{ heads: [head({ zoneId: "" })] }, /Head 1 zone: enter the identifier/],
    [{ heads: [head({ coverage: op("") })] }, /Head 1 coverage: enter the value/],
    [{ hydrants: [hydrant({ zoneId: "" })] }, /Hydrant 1 zone: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateFireForm(form(over)), message);
});

test("blank rows are skipped", () => {
  const result = calculateFireForm(form({ zones: [zone(), createEmptyFireZone()], heads: [...manyHeads(10, "10"), createEmptyFireHead()], hydrants: [createEmptyFireHydrant()] }));
  assert.equal(result.fireServices!.zones.length, 1);
  assert.equal(calculateFireForm(form({ zones: [createEmptyFireZone()], heads: [createEmptyFireHead()], hydrants: [createEmptyFireHydrant()] })).fireServices, null);
});

test("the stored form schema is strict, and the screen helper never throws", () => {
  assert.throws(() => fireFormSchema.parse({ ...createEmptyFireForm(), extra: 1 }));
  assert.throws(() => fireFormSchema.parse({ ...createEmptyFireForm(), zones: [{ ...zone(), area: { value: 100, sourceReference: "x" } }] }));
  const good = evaluateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(good.error, "");
  assert.equal(good.result!.fireServices!.zones[0].covered, true);
  const bad = evaluateFireForm(form({ zones: [zone({ zoneId: "" })] }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /Zone 1 id: enter the identifier/);
});

test("calculating does not change the form it is given", () => {
  const given = form({ heads: manyHeads(10, "10") });
  const snapshot = JSON.stringify(given);
  calculateFireForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});
