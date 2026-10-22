import assert from "node:assert/strict";
import test from "node:test";
import { checkFireServicesDraft } from "./sprinklerSchedule.ts";

const src = "Synthetic design brief, revision A";
const zone = (zoneId: string, areaM2: number, pipeLengthM?: number) => ({ zoneId, areaM2: { value: areaM2, sourceReference: src }, ...(pipeLengthM === undefined ? {} : { pipeLengthM: { value: pipeLengthM, sourceReference: src } }) });
const head = (headId: string, zoneId: string, coverageM2: number) => ({ headId, zoneId, coverageM2: { value: coverageM2, sourceReference: src } });
const hydrant = (hydrantId: string, zoneId: string) => ({ hydrantId, zoneId });
const input = (zones: unknown[], heads: unknown[] = [], hydrants: unknown[] = []) => ({ zones, heads, hydrants });
const z = (result: ReturnType<typeof checkFireServicesDraft>, id: string) => result.zones.find((entry) => entry.zoneId === id)!;

test("a zone whose heads together cover its area is covered; head and hydrant counts are given", () => {
  const result = checkFireServicesDraft(input([zone("Z1", 36)], [head("H1", "Z1", 12), head("H2", "Z1", 12), head("H3", "Z1", 12.5)], [hydrant("HY1", "Z1")]));
  assert.equal(z(result, "Z1").covered, true);
  assert.equal(z(result, "Z1").coveredM2, 36.5);
  assert.equal(z(result, "Z1").headCount, 3);
  assert.equal(z(result, "Z1").hydrantCount, 1);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("hazard classification"));
});

test("coverage exactly equal to the area is covered; a hundredth short is not", () => {
  assert.equal(z(checkFireServicesDraft(input([zone("Z1", 36)], [head("H1", "Z1", 18), head("H2", "Z1", 18)])), "Z1").covered, true);
  const short = checkFireServicesDraft(input([zone("Z1", 36)], [head("H1", "Z1", 18), head("H2", "Z1", 17.99)]));
  assert.deepEqual(short.issues, [{ kind: "zone-coverage-below-area", zoneId: "Z1", coveredM2: 35.99, areaM2: 36 }]);
  assert.equal(z(short, "Z1").covered, false);
});

test("coverage adds exactly in hundredths, including 0.29 (inexact in floating point) and 0.1 + 0.2", () => {
  assert.equal(z(checkFireServicesDraft(input([zone("Z1", 0.3)], [head("H1", "Z1", 0.1), head("H2", "Z1", 0.2)])), "Z1").covered, true);
  const inexact = checkFireServicesDraft(input([zone("Z1", 0.29)], [head("H1", "Z1", 0.29)]));
  assert.equal(z(inexact, "Z1").covered, true);
  assert.equal(z(inexact, "Z1").coveredM2, 0.29);
  assert.deepEqual(inexact.issues, []);
});

test("a zone with no heads is reported and never treated as covered; its covered area is unknown (null)", () => {
  const result = checkFireServicesDraft(input([zone("Z1", 36), zone("Z2", 10)], [head("H1", "Z1", 40)]));
  assert.deepEqual(result.issues, [{ kind: "zone-has-no-heads", zoneId: "Z2" }]);
  assert.equal(z(result, "Z2").covered, false);
  assert.equal(z(result, "Z2").coveredM2, null);
  assert.equal(z(result, "Z1").covered, true);
});

test("pipe length per zone rounds up to a whole metre and is unknown (null), not zero, when not recorded", () => {
  const result = checkFireServicesDraft(input([zone("Z1", 10, 12.001), zone("Z2", 10, 12), zone("Z3", 10)], [head("H1", "Z1", 10), head("H2", "Z2", 10), head("H3", "Z3", 10)]));
  assert.equal(z(result, "Z1").pipeOrderLengthM, 13);
  assert.equal(z(result, "Z2").pipeOrderLengthM, 12);
  assert.equal(z(result, "Z3").pipeLengthM, null);
  assert.equal(z(result, "Z3").pipeOrderLengthM, null);
  const inexact = checkFireServicesDraft(input([zone("Z1", 10, 1.005)], [head("H1", "Z1", 10)]));
  assert.equal(z(inexact, "Z1").pipeLengthM, 1.005);
  assert.equal(z(inexact, "Z1").pipeOrderLengthM, 2);
});

test("heads and hydrants in unknown zones are reported and not counted anywhere", () => {
  const result = checkFireServicesDraft(input([zone("Z1", 10)], [head("H1", "Z1", 10), head("H2", "ZX", 99)], [hydrant("HY1", "ZX"), hydrant("HY2", "Z1")]));
  assert.deepEqual(result.issues, [{ kind: "head-in-unknown-zone", headId: "H2", zoneId: "ZX" }, { kind: "hydrant-in-unknown-zone", hydrantId: "HY1", zoneId: "ZX" }]);
  assert.equal(z(result, "Z1").headCount, 1);
  assert.equal(z(result, "Z1").hydrantCount, 1);
});

test("duplicate zone, head and hydrant ids are reported and counted once; ids match as exact text", () => {
  const result = checkFireServicesDraft(input([zone("Z1", 10), zone("Z1", 999)], [head("H1", "Z1", 10), head("H1", "Z1", 500)], [hydrant("HY1", "Z1"), hydrant("HY1", "Z1")]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-zone-id", zoneId: "Z1" }, { kind: "duplicate-head-id", headId: "H1" }, { kind: "duplicate-hydrant-id", hydrantId: "HY1" }]);
  assert.equal(z(result, "Z1").coveredM2, 10);
  assert.equal(z(result, "Z1").hydrantCount, 1);
  const exact = checkFireServicesDraft(input([zone("Z1", 10)], [head("H1", "z1", 10)]));
  assert.deepEqual(exact.issues.map((issue) => issue.kind), ["head-in-unknown-zone", "zone-has-no-heads"]);
});

test("zero or negative areas, three-decimal areas, a missing source, no zones and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkFireServicesDraft(input([zone("Z1", 0)])));
  assert.throws(() => checkFireServicesDraft(input([zone("Z1", 10)], [head("H1", "Z1", -1)])));
  assert.throws(() => checkFireServicesDraft(input([zone("Z1", 10.005)])));
  assert.throws(() => checkFireServicesDraft(input([zone("Z1", 10, 1.0001)])));
  assert.throws(() => checkFireServicesDraft(input([{ zoneId: "Z1", areaM2: { value: 10 } }])));
  assert.throws(() => checkFireServicesDraft(input([])));
  assert.throws(() => checkFireServicesDraft({ ...input([zone("Z1", 10)]), extra: 1 }));
  const given = input([zone("Z1", 36, 12.5)], [head("H1", "Z1", 40)], [hydrant("HY1", "Z1")]);
  const snapshot = JSON.stringify(given);
  checkFireServicesDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
