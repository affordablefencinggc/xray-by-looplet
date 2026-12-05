import test from "node:test";
import assert from "node:assert/strict";
import { solveCantileverFrameAnalysis } from "./frameAnalysis.ts";

test("S-04: first-order and second-order P-Delta cantilever frame matches exact closed-form equations", () => {
  const res = solveCantileverFrameAnalysis({
    memberId: "COL-1",
    lateralLoadKn: 10,
    axialLoadKn: 100,
    heightM: 3,
    flexuralRigidityKnM2: 10000,
    sourceReference: "Synthetic benchmark frame rev A",
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.baseShearKn, 10);
  assert.equal(res.firstOrderMomentKnM, 30);
  assert.equal(res.firstOrderDisplacementMm, 9);
  assert.ok(Math.abs(res.eulerCriticalLoadKn - 2741.557) < 0.01);
  assert.ok(Math.abs(res.amplificationFactor - 1.037855) < 1e-5);
  assert.ok(Math.abs(res.secondOrderDisplacementMm - 9.341) < 0.01);
  assert.ok(Math.abs(res.secondOrderMomentKnM - 30.934) < 0.01);
});

test("S-04: refuses unstable axial load at or above Euler buckling load P_cr", () => {
  const res = solveCantileverFrameAnalysis({
    memberId: "COL-BUCKLE",
    lateralLoadKn: 5,
    axialLoadKn: 3000,
    heightM: 3,
    flexuralRigidityKnM2: 10000,
    sourceReference: "Buckling test",
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.match(res.error, /buckling load/i);
});

test("S-04: rejects missing source reference or non-positive geometry/stiffness", () => {
  const bad = solveCantileverFrameAnalysis({
    memberId: "COL-1",
    lateralLoadKn: 10,
    axialLoadKn: 0,
    heightM: 0,
    flexuralRigidityKnM2: 10000,
    sourceReference: "ref",
  });
  assert.equal(bad.ok, false);
});
