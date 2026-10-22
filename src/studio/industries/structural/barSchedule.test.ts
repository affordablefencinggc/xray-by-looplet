import assert from "node:assert/strict";
import test from "node:test";
import { calculateBarScheduleDraft } from "./barSchedule.ts";

const src = "Synthetic supplier bar table, revision A";
const lib = (diameterMm: number, kgPerM: number) => ({ diameterMm, massKgPerM: { value: kgPerM, sourceReference: src } });
const bar = (mark: string, diameterMm: number, count: number, cutLength: number) => ({ mark, diameterMm, count, cutLength: { value: cutLength, sourceReference: src } });
const input = (library: unknown[], bars: unknown[]) => ({ library, bars });
const row = (result: ReturnType<typeof calculateBarScheduleDraft>, d: number) => result.byDiameter.find((entry) => entry.diameterMm === d)!;

test("bars total per diameter: count, length, order length rounded up, and mass from the supplied mass per metre", () => {
  const result = calculateBarScheduleDraft(input([lib(12, 0.888)], [bar("01", 12, 10, 2.4), bar("02", 12, 5, 1.1)]));
  assert.equal(row(result, 12).barCount, 15);
  assert.equal(row(result, 12).totalLengthM, 29.5);
  assert.equal(row(result, 12).orderLengthM, 30);
  assert.equal(row(result, 12).massKg, 29.5 * 0.888);
  assert.equal(result.totalMassKg, 29.5 * 0.888);
  assert.deepEqual(row(result, 12).marks, ["01", "02"]);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("laps, cover, hooks and bending allowances"));
});

test("order length rounds up to a whole metre and never down; an exact whole metre is not bumped", () => {
  assert.equal(row(calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 1, 10.001)])), 12).orderLengthM, 11);
  assert.equal(row(calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 1, 10)])), 12).orderLengthM, 10);
  assert.equal(row(calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 1, 0.001)])), 12).orderLengthM, 1);
});

test("lengths add exactly in millimetres: 0.1 + 0.2, and 1.005 (stored as 1004.9999999999999) is read as 1005", () => {
  assert.equal(row(calculateBarScheduleDraft(input([lib(10, 1)], [bar("01", 10, 1, 0.1), bar("02", 10, 1, 0.2)])), 10).totalLengthM, 0.3);
  const inexact = calculateBarScheduleDraft(input([lib(10, 1)], [bar("01", 10, 1, 1.005)]));
  assert.equal(row(inexact, 10).totalLengthM, 1.005);
  assert.equal(row(inexact, 10).orderLengthM, 2);
  const mass = calculateBarScheduleDraft(input([lib(10, 1.005)], [bar("01", 10, 2, 1)]));
  assert.equal(row(mass, 10).massKg, 2.01);
});

test("a diameter with no library entry has unknown mass (null), never zero, but its length is still totalled", () => {
  const result = calculateBarScheduleDraft(input([lib(12, 0.888)], [bar("01", 12, 2, 3), bar("02", 16, 4, 2.5)]));
  assert.equal(row(result, 16).massKg, null);
  assert.equal(row(result, 16).totalLengthM, 10);
  assert.equal(row(result, 12).massKg, 6 * 0.888);
  assert.equal(result.totalMassKg, null);
  assert.deepEqual(result.issues, [{ kind: "diameter-not-in-library", mark: "02", diameterMm: 16 }]);
});

test("a later bar cannot make an unknown mass known", () => {
  const result = calculateBarScheduleDraft(input([], [bar("01", 12, 1, 1), bar("02", 12, 1, 1)]));
  assert.equal(row(result, 12).massKg, null);
  assert.equal(result.issues.length, 2);
});

test("diameters are listed in ascending order whatever the input order", () => {
  const result = calculateBarScheduleDraft(input([lib(16, 1.5), lib(10, 0.6)], [bar("01", 16, 1, 1), bar("02", 10, 1, 1)]));
  assert.deepEqual(result.byDiameter.map((entry) => entry.diameterMm), [10, 16]);
});

test("a repeated bar mark is reported and counted once; a duplicate library diameter keeps the first", () => {
  const result = calculateBarScheduleDraft(input([lib(12, 0.888), lib(12, 9.999)], [bar("01", 12, 2, 3), bar("01", 12, 100, 3)]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-library-diameter", diameterMm: 12 }, { kind: "duplicate-bar-mark", mark: "01" }]);
  assert.equal(row(result, 12).barCount, 2);
  assert.equal(row(result, 12).massKg, 6 * 0.888);
});

test("marks match as exact text", () => {
  const result = calculateBarScheduleDraft(input([lib(12, 1)], [bar("a1", 12, 1, 1), bar("A1", 12, 1, 1)]));
  assert.deepEqual(result.issues, []);
  assert.equal(row(result, 12).barCount, 2);
});

test("zero or fractional counts and diameters, four-decimal lengths, a missing source and extra keys are rejected, input unchanged", () => {
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 0, 1)])));
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 1.5, 1)])));
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12.5, 1, 1)])));
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [bar("01", 12, 1, 1.0001)])));
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [{ mark: "01", diameterMm: 12, count: 1, cutLength: { value: 1 } }])));
  assert.throws(() => calculateBarScheduleDraft(input([lib(12, 1)], [])));
  assert.throws(() => calculateBarScheduleDraft({ ...input([lib(12, 1)], [bar("01", 12, 1, 1)]), extra: 1 }));
  const given = input([lib(12, 0.888)], [bar("01", 12, 3, 2.4)]);
  const snapshot = JSON.stringify(given);
  calculateBarScheduleDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
