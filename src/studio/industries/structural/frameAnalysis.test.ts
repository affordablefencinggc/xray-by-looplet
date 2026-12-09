import test from "node:test";
import assert from "node:assert/strict";
import {
  AS_NZS_3679_1_SECTIONS,
  DEFAULT_STRUCTURAL_SECTION_ID,
  STEEL_BENDING_AXIS_LABEL,
  STEEL_MODULUS_GPA,
  computeFlexuralRigidityKnM2,
  getStructuralSection,
  solveCantileverFrameAnalysis,
} from "./frameAnalysis.ts";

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

test("S-04 / #102: published AS/NZS 3679.1:2016 strong-axis (Ix) section table computes EI = E * Ix accurately", () => {
  assert.equal(DEFAULT_STRUCTURAL_SECTION_ID, "310UB40.4");
  assert.equal(STEEL_MODULUS_GPA, 200);
  assert.equal(STEEL_BENDING_AXIS_LABEL, "Ix (strong axis)");
  assert.deepEqual(
    AS_NZS_3679_1_SECTIONS.map((s) => [s.id, s.ixMm4, s.eiKnM2]),
    [
      ["200UB29.8", 29.1e6, 5820],
      ["250UB37.3", 55.6e6, 11120],
      ["310UB40.4", 86.4e6, 17280],
      ["310UC96.8", 222e6, 44400],
      ["360UB50.7", 142e6, 28400],
      ["410UB59.7", 216e6, 43200],
      ["460UB74.6", 335e6, 67000],
    ],
  );
  assert.equal(computeFlexuralRigidityKnM2(86.4e6, 200), 17280);
  assert.equal(getStructuralSection("310UB40.4").axis, "Ix (strong axis)");
});

test("S-04 / #102: 310UB40.4 cantilever benchmark (L=3.6m, H=14kN, P=180kN, E=200GPa, Ix=86.4e6mm4)", () => {
  const res = solveCantileverFrameAnalysis({
    memberId: "COL-310UB40.4",
    sectionId: "310UB40.4",
    lateralLoadKn: 14,
    axialLoadKn: 180,
    heightM: 3.6,
    sourceReference: "AS/NZS 3679.1:2016 (Australia / New Zealand) 310UB40.4 Ix strong-axis benchmark",
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.sectionId, "310UB40.4");
  assert.equal(res.bendingAxis, "Ix (strong axis)");
  assert.equal(res.youngsModulusGpa, 200);
  assert.equal(res.ixMm4, 86.4e6);
  assert.equal(res.flexuralRigidityKnM2, 17280);
  assert.equal(res.firstOrderDisplacementMm, 12.6);
  assert.ok(Math.abs(res.eulerCriticalLoadKn - 3289.868) < 0.05);
  assert.ok(Math.abs(res.amplificationFactor - 1.057877) < 1e-4);
  assert.ok(Math.abs(res.secondOrderMomentKnM - 52.799) < 0.05);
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
  const badSection = solveCantileverFrameAnalysis({
    memberId: "COL-1",
    sectionId: "999UB999" as "310UB40.4",
    lateralLoadKn: 10,
    axialLoadKn: 100,
    heightM: 3,
    sourceReference: "ref",
  });
  assert.equal(badSection.ok, false);
});
