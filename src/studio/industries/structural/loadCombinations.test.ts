import assert from "node:assert/strict";
import test from "node:test";
import { combineLoadsDraft } from "./loadCombinations.ts";

const src = "Synthetic load schedule, revision A";
const kn = (caseId: string, magnitude: number, unit = "kN") => ({ caseId, description: `Case ${caseId}`, unit, magnitude, sourceReference: src });
const massCase = (caseId: string, massKg: number, gravityMPerS2: number) => ({ caseId, description: `Mass ${caseId}`, unit: "kN", massKg, gravityMPerS2, sourceReference: src });
const combo = (combinationId: string, ...factors: Array<[string, number]>) => ({ combinationId, description: `Combination ${combinationId}`, factors: factors.map(([caseId, factor]) => ({ caseId, factor, sourceReference: src })) });
const input = (cases: unknown[], combinations: unknown[]) => ({ cases, combinations });
const value = (result: ReturnType<typeof combineLoadsDraft>, id: string) => result.combinations.find((entry) => entry.combinationId === id)!;

test("a combination is the sum of factor x load, with the supplied factors and exact arithmetic", () => {
  const result = combineLoadsDraft(input([kn("G", 10), kn("Q", 4)], [combo("C1", ["G", 1.25], ["Q", 1.5])]));
  assert.equal(value(result, "C1").value, 18.5);
  assert.equal(value(result, "C1").unit, "kN");
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("load factors and combination rules"));
});

test("sums are exact where floats drift (0.1 and 0.2 kN at factor 1 give exactly 0.3)", () => {
  const result = combineLoadsDraft(input([kn("A", 0.1), kn("B", 0.2)], [combo("C1", ["A", 1], ["B", 1])]));
  assert.equal(value(result, "C1").value, 0.3);
});

test("a magnitude and a factor that are inexact in floating point (1.005) are read as exactly 1005 thousandths", () => {
  // 1.005 x 1000 is 1004.9999999999999 in floats; truncating would silently read 1004.
  assert.equal(value(combineLoadsDraft(input([kn("A", 1.005)], [combo("C1", ["A", 1])])), "C1").value, 1.005);
  assert.equal(value(combineLoadsDraft(input([kn("A", 10)], [combo("C1", ["A", 1.005])])), "C1").value, 10.05);
});

test("a negative magnitude is an opposing action and reduces the sum", () => {
  const result = combineLoadsDraft(input([kn("G", 10), kn("W", -4)], [combo("C1", ["G", 0.9], ["W", 1.5])]));
  assert.equal(value(result, "C1").value, 3);
});

test("a mass becomes a weight using only the gravity the designer supplies", () => {
  const result = combineLoadsDraft(input([massCase("M", 1000, 9.81)], [combo("C1", ["M", 1])]));
  assert.equal(value(result, "C1").value, 9.81);
  const other = combineLoadsDraft(input([massCase("M", 1000, 9.8)], [combo("C1", ["M", 1])]));
  assert.equal(value(other, "C1").value, 9.8);
  assert.throws(() => combineLoadsDraft(input([{ caseId: "M", description: "d", unit: "kN", massKg: 1000, sourceReference: src }], [combo("C1", ["M", 1])])));
});

test("a mass and a magnitude can be combined in one combination and stay exact", () => {
  const result = combineLoadsDraft(input([massCase("M", 500, 9.81), kn("Q", 2.5)], [combo("C1", ["M", 1.2], ["Q", 1.5])]));
  assert.equal(value(result, "C1").value, 1.2 * 4.905 + 3.75);
});

test("a combination that mixes units is reported and not totalled, never summed across units", () => {
  const result = combineLoadsDraft(input([kn("G", 10), kn("P", 5, "kN/m")], [combo("C1", ["G", 1], ["P", 1])]));
  assert.deepEqual(result.issues, [{ kind: "combination-mixes-units", combinationId: "C1", units: ["kN", "kN/m"] }]);
  assert.equal(value(result, "C1").value, null);
  assert.equal(value(result, "C1").unit, null);
});

test("an unknown case or a case repeated in a combination blocks that total (null, not zero) and is reported", () => {
  const unknown = combineLoadsDraft(input([kn("G", 10)], [combo("C1", ["G", 1], ["X", 1])]));
  assert.deepEqual(unknown.issues, [{ kind: "combination-names-unknown-case", combinationId: "C1", caseId: "X" }]);
  assert.equal(value(unknown, "C1").value, null);
  const twice = combineLoadsDraft(input([kn("G", 10)], [combo("C1", ["G", 1], ["G", 2])]));
  assert.deepEqual(twice.issues, [{ kind: "case-listed-twice-in-combination", combinationId: "C1", caseId: "G" }]);
  assert.equal(value(twice, "C1").value, null);
});

test("a case no combination uses is reported, and one blocked combination does not block another", () => {
  const result = combineLoadsDraft(input([kn("G", 10), kn("Q", 4), kn("W", 1)], [combo("C1", ["G", 1]), combo("C2", ["Q", 1], ["Z", 1])]));
  assert.equal(value(result, "C1").value, 10);
  assert.equal(value(result, "C2").value, null);
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["combination-names-unknown-case", "case-used-by-no-combination"]);
});

test("duplicate case and combination ids are reported and counted once", () => {
  const result = combineLoadsDraft(input([kn("G", 10), kn("G", 99)], [combo("C1", ["G", 1]), combo("C1", ["G", 5])]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-case-id", caseId: "G" }, { kind: "duplicate-combination-id", combinationId: "C1" }]);
  assert.equal(result.combinations.length, 1);
  assert.equal(value(result, "C1").value, 10);
});

test("a zero magnitude, a zero or missing factor, a magnitude and a mass together, four decimals and extra keys are rejected, input unchanged", () => {
  assert.throws(() => combineLoadsDraft(input([kn("G", 0)], [combo("C1", ["G", 1])])));
  assert.throws(() => combineLoadsDraft(input([kn("G", 10)], [combo("C1", ["G", 0])])));
  assert.throws(() => combineLoadsDraft(input([{ ...kn("G", 10), massKg: 5, gravityMPerS2: 9.81 }], [combo("C1", ["G", 1])])));
  assert.throws(() => combineLoadsDraft(input([kn("G", 10.0001)], [combo("C1", ["G", 1])])));
  assert.throws(() => combineLoadsDraft(input([{ caseId: "G", description: "d", unit: "kN", magnitude: 10 }], [combo("C1", ["G", 1])])));
  assert.throws(() => combineLoadsDraft(input([kn("G", 10)], [{ combinationId: "C1", description: "d", factors: [] }])));
  assert.throws(() => combineLoadsDraft({ ...input([kn("G", 10)], [combo("C1", ["G", 1])]), extra: 1 }));
  const given = input([kn("G", 10), massCase("M", 100, 9.81)], [combo("C1", ["G", 1.25], ["M", 1])]);
  const snapshot = JSON.stringify(given);
  combineLoadsDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
