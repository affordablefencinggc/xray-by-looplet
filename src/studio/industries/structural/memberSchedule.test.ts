import assert from "node:assert/strict";
import test from "node:test";
import { calculateMemberScheduleDraft } from "./memberSchedule.ts";

const ref = (value: number) => ({ value, sourceReference: "Synthetic section table, revision A" });
const section = (sectionId: string, kgPerM?: number) => ({ sectionId, description: `Section ${sectionId}`, ...(kgPerM === undefined ? {} : { massKgPerM: ref(kgPerM) }) });
const member = (memberId: string, sectionId: string, length: number) => ({ memberId, sectionId, length: ref(length) });
const input = (sections: unknown[], members: unknown[]) => ({ sections, members });
const row = (result: ReturnType<typeof calculateMemberScheduleDraft>, id: string) => result.bySection.find((entry) => entry.sectionId === id)!;

test("members total per section: count, length, order length rounded up, and mass from the supplied mass per metre", () => {
  const result = calculateMemberScheduleDraft(input([section("UC", 23.4)], [member("M1", "UC", 3.2), member("M2", "UC", 3.2), member("M3", "UC", 1.1)]));
  assert.equal(row(result, "UC").memberCount, 3);
  assert.equal(row(result, "UC").totalLengthM, 7.5);
  assert.equal(row(result, "UC").orderLengthM, 8);
  assert.equal(row(result, "UC").massKg, 7.5 * 23.4);
  assert.equal(result.totalMassKg, 7.5 * 23.4);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.deepEqual(result.issues, []);
});

test("order length rounds up to a whole metre and never down; an exact whole metre is not bumped", () => {
  assert.equal(row(calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 10.001)])), "A").orderLengthM, 11);
  assert.equal(row(calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 10)])), "A").orderLengthM, 10);
  assert.equal(row(calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 0.001)])), "A").orderLengthM, 1);
});

test("lengths add exactly in millimetres, not as floats (0.1 + 0.2)", () => {
  const result = calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 0.1), member("M2", "A", 0.2)]));
  assert.equal(row(result, "A").totalLengthM, 0.3);
  assert.equal(row(result, "A").orderLengthM, 1);
});

test("a length and a mass per metre that are inexact in floating point (1.005) are read as exactly 1005 thousandths", () => {
  // 1.005 x 1000 is 1004.9999999999999 in floats; truncating would silently read 1004.
  const length = calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 1.005)]));
  assert.equal(row(length, "A").totalLengthM, 1.005);
  assert.equal(row(length, "A").orderLengthM, 2);
  const mass = calculateMemberScheduleDraft(input([section("A", 1.005)], [member("M1", "A", 2)]));
  assert.equal(row(mass, "A").massKg, 2.01);
});

test("a section with no supplied mass per metre has unknown mass (null), and a later member cannot make it known", () => {
  const result = calculateMemberScheduleDraft(input([section("PFC")], [member("M1", "PFC", 4), member("M2", "PFC", 2)]));
  assert.equal(row(result, "PFC").massKg, null);
  assert.equal(row(result, "PFC").totalLengthM, 6);
  assert.equal(result.totalMassKg, null);
});

test("an unknown mass in one section makes the total mass unknown but leaves the other section's mass known", () => {
  const result = calculateMemberScheduleDraft(input([section("UC", 10), section("PFC")], [member("M1", "UC", 2), member("M2", "PFC", 3)]));
  assert.equal(row(result, "UC").massKg, 20);
  assert.equal(row(result, "PFC").massKg, null);
  assert.equal(result.totalMassKg, null);
});

test("a section nobody uses has no row (unused is not zero length), and mass is exact in grams", () => {
  const result = calculateMemberScheduleDraft(input([section("UC", 0.001), section("UNUSED", 5)], [member("M1", "UC", 0.001)]));
  assert.equal(result.bySection.length, 1);
  assert.equal(row(result, "UC").massKg, 0.000001);
});

test("a member using an unknown section is reported and not counted", () => {
  const result = calculateMemberScheduleDraft(input([section("UC", 10)], [member("M1", "UC", 2), member("M2", "ZZ", 9)]));
  assert.deepEqual(result.issues, [{ kind: "member-uses-unknown-section", memberId: "M2", sectionId: "ZZ" }]);
  assert.equal(row(result, "UC").memberCount, 1);
});

test("duplicate section and member ids are reported and counted once; ids match as exact text", () => {
  const result = calculateMemberScheduleDraft(input([section("UC", 10), section("UC", 99)], [member("M1", "UC", 2), member("M1", "UC", 50)]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-section-id", sectionId: "UC" }, { kind: "duplicate-member-id", memberId: "M1" }]);
  assert.equal(row(result, "UC").totalLengthM, 2);
  assert.equal(row(result, "UC").massKg, 20);
  const exact = calculateMemberScheduleDraft(input([section("UC", 10)], [member("M1", "uc", 2)]));
  assert.equal(exact.issues[0].kind, "member-uses-unknown-section");
});

test("zero or negative lengths, four-decimal lengths, a missing source and extra keys are rejected, input unchanged", () => {
  assert.throws(() => calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 0)])));
  assert.throws(() => calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", -1)])));
  assert.throws(() => calculateMemberScheduleDraft(input([section("A", 1)], [member("M1", "A", 1.0001)])));
  assert.throws(() => calculateMemberScheduleDraft(input([section("A", 1.0001)], [member("M1", "A", 1)])));
  assert.throws(() => calculateMemberScheduleDraft(input([section("A", 1)], [{ memberId: "M1", sectionId: "A", length: { value: 1 } }])));
  assert.throws(() => calculateMemberScheduleDraft({ ...input([section("A", 1)], [member("M1", "A", 1)]), extra: 1 }));
  assert.throws(() => calculateMemberScheduleDraft(input([], [member("M1", "A", 1)])));
  const given = input([section("A", 1.5)], [member("M1", "A", 2)]);
  const snapshot = JSON.stringify(given);
  calculateMemberScheduleDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
