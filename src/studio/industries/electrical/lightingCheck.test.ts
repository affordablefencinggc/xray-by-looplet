import assert from "node:assert/strict";
import test from "node:test";
import { ZodError } from "zod";
import { checkLightingDraft } from "./lightingCheck.ts";
import { parseLightingFixtureCsv } from "./lightingFixtureImport.ts";

const w = (value: number) => ({ value, sourceReference: "Synthetic fixture data sheet, revision A" });
const type = (fixtureTypeId = "LED-A", lm = 4000) => ({ fixtureTypeId, luminousFluxLm: w(lm) });
const room = (over: Record<string, unknown> = {}) => ({
  roomId: "R1", areaM2: w(20), targetLux: w(300), fixtureTypeId: "LED-A", fixtureCount: 4, utilisationFactor: w(0.6), maintenanceFactor: w(0.8), ...over,
});
const input = (rooms: unknown[] = [room()], fixtureTypes: unknown[] = [type()], fixtureTable?: unknown) => ({ fixtureTypes, rooms, ...(fixtureTable === undefined ? {} : { fixtureTable }) });

test("4 x 4000 lm x 0.6 x 0.8 over 20 m2 is 384 lux and meets a 300 lux target", () => {
  const result = checkLightingDraft(input());
  assert.equal(result.rooms[0].averageLux, 384);
  assert.equal(result.rooms[0].meetsTarget, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("uniformity"));
});

test("a supplied fixture table identity is carried with the room calculation", () => {
  const fixtureTable = {
    tableId: "SYNTHETIC-LIGHTING",
    revision: "A",
    sourceReference: "Synthetic fixture reference case - not approved photometry",
  };
  const result = checkLightingDraft(input([room()], [type()], fixtureTable));
  assert.deepEqual(result.fixtureTable, { ...fixtureTable, fixtureTypeCount: 1 });
  assert.equal(result.rooms[0].averageLux, 384);
  assert.equal(result.rooms[0].meetsTarget, true);
  assert.deepEqual(result.fixtureTypes, [{ fixtureTypeId: "LED-A", luminousFluxLm: 4000, sourceReference: "Synthetic fixture data sheet, revision A" }]);
});

test("a fixture table must identify its source and revision", () => {
  assert.throws(() => checkLightingDraft(input([room()], [type()], {
    tableId: "SYNTHETIC-LIGHTING", revision: "", sourceReference: "Synthetic source",
  })), (error) => error instanceof ZodError && error.issues.some((issue) => issue.path.join(".") === "fixtureTable.revision"));
});
test("every room result carries the target it was judged against, including when the result is unknown", () => {
  assert.equal(checkLightingDraft(input()).rooms[0].targetLux, 300);
  assert.equal(checkLightingDraft(input([room({ utilisationFactor: undefined, targetLux: w(500) })])).rooms[0].targetLux, 500);
  assert.equal(checkLightingDraft(input([room({ fixtureTypeId: "LED-Z", targetLux: w(150) })])).rooms[0].targetLux, 150);
});

test("exactly on target meets it; one fixture fewer than needed does not", () => {
  // 4 x 4000 x 0.6 x 0.8 / 20 = 384 exactly.
  assert.equal(checkLightingDraft(input([room({ targetLux: w(384) })])).rooms[0].meetsTarget, true);
  const below = checkLightingDraft(input([room({ targetLux: w(385) })]));
  assert.equal(below.rooms[0].meetsTarget, false);
  assert.deepEqual(below.issues, [{ kind: "average-lux-below-target", roomId: "R1", averageLux: 384, targetLux: 385 }]);
});

test("the comparison is exact where floating point is not (0.1 x 0.3 style factors)", () => {
  // 3 x 1000 lm x 0.7 x 0.9 / 10 m2 = 189 exactly; in floats 0.7*0.9 is 0.63 with drift.
  const exact = checkLightingDraft(input([room({ areaM2: w(10), fixtureCount: 3, targetLux: w(189), utilisationFactor: w(0.7), maintenanceFactor: w(0.9) })], [type("LED-A", 1000)]));
  assert.equal(exact.rooms[0].meetsTarget, true);
  const over = checkLightingDraft(input([room({ areaM2: w(10), fixtureCount: 3, targetLux: w(190), utilisationFactor: w(0.7), maintenanceFactor: w(0.9) })], [type("LED-A", 1000)]));
  assert.equal(over.rooms[0].meetsTarget, false);
});

test("an area that is inexact in floating point (0.29 m2) is read as exactly 29 hundredths", () => {
  // 1 x 2900 lm x 1 x 1 / 0.29 m2 = exactly 10000 lux. 0.29 x 100 is 28.999999999999996 in floats.
  const fixtures = [type("LED-A", 2900)];
  const meets = checkLightingDraft(input([room({ areaM2: w(0.29), fixtureCount: 1, targetLux: w(10000), utilisationFactor: w(1), maintenanceFactor: w(1) })], fixtures));
  assert.equal(meets.rooms[0].averageLux, 10000);
  assert.equal(meets.rooms[0].meetsTarget, true);
  const short = checkLightingDraft(input([room({ areaM2: w(0.29), fixtureCount: 1, targetLux: w(10001), utilisationFactor: w(1), maintenanceFactor: w(1) })], fixtures));
  assert.equal(short.rooms[0].meetsTarget, false);
});

test("a missing factor leaves the average unknown, never zero and never assumed to be 1", () => {
  const noUf = checkLightingDraft(input([room({ utilisationFactor: undefined })]));
  assert.equal(noUf.rooms[0].averageLux, null);
  assert.equal(noUf.rooms[0].meetsTarget, null);
  assert.deepEqual(noUf.issues, [{ kind: "factors-missing-result-unknown", roomId: "R1" }]);
  const noMf = checkLightingDraft(input([room({ maintenanceFactor: undefined })]));
  assert.equal(noMf.rooms[0].averageLux, null);
});

test("zero fixtures is a real answer: 0 lux and below target, not unknown", () => {
  const result = checkLightingDraft(input([room({ fixtureCount: 0 })]));
  assert.equal(result.rooms[0].averageLux, 0);
  assert.equal(result.rooms[0].meetsTarget, false);
});

test("a sourced measured-average reference compares against the lumen-method average within its supplied tolerance", () => {
  const result = checkLightingDraft(input([room({ measuredAverageLux: w(390), referenceToleranceLux: w(6) })]));
  assert.deepEqual(result.rooms[0].referenceComparison, {
    measuredAverageLux: 390,
    measuredSourceReference: "Synthetic fixture data sheet, revision A",
    toleranceLux: 6,
    toleranceSourceReference: "Synthetic fixture data sheet, revision A",
    differenceLux: -6,
    withinTolerance: true,
  });
  assert.deepEqual(result.issues, []);
});

test("a measured-average reference outside its supplied tolerance is named as a finding", () => {
  const result = checkLightingDraft(input([room({ measuredAverageLux: w(390), referenceToleranceLux: w(5) })]));
  assert.equal(result.rooms[0].referenceComparison?.withinTolerance, false);
  assert.deepEqual(result.issues, [{
    kind: "reference-average-lux-outside-tolerance", roomId: "R1", averageLux: 384,
    measuredAverageLux: 390, toleranceLux: 5,
  }]);
});

test("a zero tolerance matches an exact average and an unavailable average leaves the comparison unknown", () => {
  const exact = checkLightingDraft(input([room({ measuredAverageLux: w(384), referenceToleranceLux: w(0) })]));
  assert.equal(exact.rooms[0].referenceComparison?.withinTolerance, true);
  assert.equal(exact.rooms[0].referenceComparison?.differenceLux, 0);

  const unknown = checkLightingDraft(input([room({
    utilisationFactor: undefined,
    measuredAverageLux: w(390),
    referenceToleranceLux: w(6),
  })]));
  assert.deepEqual(unknown.rooms[0].referenceComparison, {
    measuredAverageLux: 390,
    measuredSourceReference: "Synthetic fixture data sheet, revision A",
    toleranceLux: 6,
    toleranceSourceReference: "Synthetic fixture data sheet, revision A",
    differenceLux: null,
    withinTolerance: null,
  });
  assert.deepEqual(unknown.issues, [
    { kind: "factors-missing-result-unknown", roomId: "R1" },
    { kind: "reference-average-lux-result-unknown", roomId: "R1" },
  ]);
});

test("a measured lux and tolerance must be supplied together", () => {
  assert.throws(() => checkLightingDraft(input([room({ measuredAverageLux: w(390) })])), (error) => error instanceof ZodError);
  assert.throws(() => checkLightingDraft(input([room({ referenceToleranceLux: w(5) })])), (error) => error instanceof ZodError);
});

test("a fixture CSV is read as an all-or-nothing sourced user table", () => {
  const result = parseLightingFixtureCsv([
    "fixture type id,luminous flux lm",
    "LED-A,4000",
    "LED-B,3000",
  ].join("\n"), {
    fileName: "fixtures.csv", tableId: "SYNTHETIC-LIGHTING", revision: "A",
    sourceReference: "Synthetic fixture table - not approved photometry",
  });
  assert.deepEqual(result, {
    ok: true,
    fixtureTypes: [
      { fixtureTypeId: "LED-A", luminousFluxLm: { value: "4000", sourceReference: "Synthetic fixture table - not approved photometry; Imported from fixtures.csv, line 2" } },
      { fixtureTypeId: "LED-B", luminousFluxLm: { value: "3000", sourceReference: "Synthetic fixture table - not approved photometry; Imported from fixtures.csv, line 3" } },
    ],
    fixtureTable: { tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture table - not approved photometry" },
    sentence: "Imported 2 fixture types from fixtures.csv. Each lumen value keeps its file and line; the supplied table id, revision and source stay attached.",
  });
});

test("a bad fixture CSV row refuses the whole table and names its line", () => {
  const result = parseLightingFixtureCsv("fixture type id,luminous flux lm\nLED-A,4000\nLED-B,Unknown", {
    fileName: "fixtures.csv", tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture table",
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.problems[0], /^Line 3: the luminous flux "Unknown" is not a positive whole number of lumens/);
    assert.match(result.problems.at(-1)!, /Nothing was imported/);
  }
});

test("duplicate fixture ids in a supplied CSV refuse the whole replacement table", () => {
  const result = parseLightingFixtureCsv("fixture type id,luminous flux lm\nLED-A,4000\nLED-A,3000", {
    fileName: "fixtures.csv", tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture table",
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.problems[0], /^Line 3: fixture type id "LED-A" appears more than once/);
    assert.match(result.problems.at(-1)!, /Nothing was imported/);
  }
});

test("an unknown fixture type gives no result, and duplicate fixture types and rooms are reported once", () => {
  const unknown = checkLightingDraft(input([room({ fixtureTypeId: "LED-Z" })]));
  assert.deepEqual(unknown.issues, [{ kind: "room-uses-unknown-fixture-type", roomId: "R1", fixtureTypeId: "LED-Z" }]);
  assert.equal(unknown.rooms[0].averageLux, null);
  const dup = checkLightingDraft(input([room(), room({ fixtureCount: 99 })], [type(), type("LED-A", 1)]));
  assert.deepEqual(dup.issues.map((issue) => issue.kind), ["duplicate-fixture-type-id", "duplicate-room-id"]);
  assert.equal(dup.rooms.length, 1);
  assert.equal(dup.rooms[0].averageLux, 384);
});

test("three-decimal areas, factors over 1, three-decimal factors, zero targets, missing sources and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkLightingDraft(input([room({ areaM2: w(20.005) })])));
  assert.throws(() => checkLightingDraft(input([room({ utilisationFactor: w(1.2) })])));
  assert.throws(() => checkLightingDraft(input([room({ maintenanceFactor: w(0.8005) })])));
  assert.throws(() => checkLightingDraft(input([room({ targetLux: w(0) })])));
  assert.throws(() => checkLightingDraft(input([room({ areaM2: { value: 20 } })])));
  assert.throws(() => checkLightingDraft({ ...input(), extra: 1 }));
  assert.throws(() => checkLightingDraft(input([], [type()])));
  const given = input();
  const snapshot = JSON.stringify(given);
  checkLightingDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
