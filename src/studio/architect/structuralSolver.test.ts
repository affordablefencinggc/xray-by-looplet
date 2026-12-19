import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { autoSizeFailingStructuralMembers, runStructuralAnalysis } from "./structuralSolver.ts";

test("EP-02: detects intentionally under-sized columns/piers/transfer beams on a 30-storey Gold Coast Region B tower and deterministically auto-sizes to 100% PASS", () => {
  const base = emptyProject("ep02-struct");
  let seq = 1;
  const { project } = generateParametricTower(
    base,
    {
      name: "Region B Wind & Gravity Stress Tower",
      occupancy: "office",
      basementLevels: 2,
      podiumLevels: 3,
      towerLevels: 25,
      pierDiameterMm: 450, // Deliberately undersized for a 30-storey tower!
      pierDepthMm: 4000,
    },
    () => `ep02-${seq++}`,
  );
  // Deliberately undersize one basement column and one podium transfer beam
  const bCol = project.columns!.find((c) => c.levelId === project.levels[0]!.id)!;
  bCol.widthMm = 250;
  bCol.depthMm = 250;
  const tBeam = project.beams![0]!;
  tBeam.depthMm = 350;
  tBeam.widthMm = 300;

  const before = runStructuralAnalysis(project, {
    occupancy: "office",
    windRegion: "B",
    terrainCategory: "TC3",
    soilProfile: "greywacke-rock",
    maxTargetDcr: 0.9,
  });

  assert.equal(before.summary.overallStatus, "FAIL");
  assert.ok(before.summary.columnsFailed >= 1, "undersized 250mm basement column must fail gravity load takedown");
  assert.ok(before.summary.beamsFailed >= 1, "undersized 350mm transfer beam must fail bending/deflection");
  assert.ok(before.summary.piersFailed >= 1, "undersized 450mm bored piers must fail AS 2159 geotechnical bearing");
  assert.ok(before.wind.baseShearXKn > 2000, `Region B 30-storey base shear should be substantial, got ${before.wind.baseShearXKn} kN`);
  assert.ok(before.wind.overturningMomentXKnm > 100000);

  // Run deterministic auto-sizing solver and confirm 100% PASS
  const sized = autoSizeFailingStructuralMembers(project, {
    occupancy: "office",
    windRegion: "B",
    terrainCategory: "TC3",
    soilProfile: "greywacke-rock",
    maxTargetDcr: 0.9,
  });

  assert.ok(sized.changes.length >= 3);
  assert.equal(sized.after.summary.overallStatus, "PASS", `expected PASS after auto-sizing, remaining failures: ${JSON.stringify(sized.after.failingMembers.slice(0, 5))}`);
  assert.ok(sized.after.summary.maxColumnDcr <= 0.9);
  assert.ok(sized.after.summary.maxBeamDcr <= 0.9);
  assert.ok(sized.after.summary.maxPierDcr <= 0.9);
});
