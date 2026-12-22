import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject } from "./model.ts";
import { buildStructuralKit } from "./structuralElements.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { autoSizeFailingStructuralMembers, runStructuralAnalysis } from "./structuralSolver.ts";
import { buildStarterTemplate } from "../templates/starterTemplates.ts";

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

const BASIS = { occupancy: "office", windRegion: "B", terrainCategory: "TC3", soilProfile: "greywacke-rock" } as const;

test("a house with footings and no columns: every pier is reported as not assessed, none is passed or failed against a made-up load", () => {
  const demo = demonstration("pier-no-column");
  const project = { ...demo, footings: buildStructuralKit(demo).footings };
  const piers = project.footings.filter((f) => f.kind === "pier-footing" || f.kind === "pad-footing");
  assert.ok(piers.length > 0, "the generated kit must contain piers or pads");

  const report = runStructuralAnalysis(project, BASIS);

  assert.deepEqual(report.piersNotAssessed.map((p) => p.id).sort(), piers.map((p) => p.id).sort());
  assert.ok(report.piersNotAssessed.every((p) => p.phiRgKn > 0), "the capacity is still known and stated");
  assert.equal(report.summary.piersNotAssessed, piers.length);
  assert.equal(report.piers.length, 0);
  assert.equal(report.summary.piersChecked, 0);
  assert.equal(report.summary.piersFailed, 0);
  assert.ok(!report.failingMembers.some((m) => m.kind === "pier"));
  assert.equal(report.summary.overallStatus, "INCOMPLETE");

  const sized = autoSizeFailingStructuralMembers(project, BASIS);
  assert.deepEqual(sized.changes, []);
  assert.equal(sized.project, project, "nothing fails, so the design is left exactly as it is");
});

test("nothing to check is not a pass", () => {
  assert.equal(runStructuralAnalysis(emptyProject("nothing"), BASIS).summary.overallStatus, "INCOMPLETE");
});

test("a pier keeps the load of the column within 1.5 m of it, and is not assessed once that column is further away", () => {
  let seq = 1;
  const { project } = generateParametricTower(
    emptyProject("pier-reach"),
    { name: "Reach tower", occupancy: "office", basementLevels: 1, podiumLevels: 1, towerLevels: 4, includePiers: true },
    () => `reach-${seq++}`,
  );
  const base = runStructuralAnalysis(project, BASIS);
  assert.equal(base.piersNotAssessed.length, 0, "every generated pier starts under a column");

  const shift = (mm: number) => {
    const moved = structuredClone(project);
    const pier = moved.footings!.find((f) => f.id === base.piers[0]!.id)!;
    pier.center = [pier.center![0] + mm, pier.center![1]];
    return runStructuralAnalysis(moved, BASIS);
  };

  const inside = shift(1400);
  assert.equal(inside.piersNotAssessed.length, 0);
  assert.equal(inside.piers.find((p) => p.id === base.piers[0]!.id)!.nStarKn, base.piers[0]!.nStarKn);

  const outside = shift(1600);
  assert.deepEqual(outside.piersNotAssessed.map((p) => p.id), [base.piers[0]!.id]);
  assert.equal(outside.summary.piersChecked, base.summary.piersChecked - 1);
  for (const pier of outside.piers) assert.equal(pier.nStarKn, base.piers.find((p) => p.id === pier.id)!.nStarKn);
  assert.notEqual(outside.summary.overallStatus, "PASS");
});

test("a design with no lift, fire stair or columns has its wind drift not assessed, not failed against the stiffness floor", () => {
  const project = buildStarterTemplate("office-tower");
  assert.equal((project.columns ?? []).length + (project.elevators ?? []).length + (project.stairs ?? []).length, 0);
  const report = runStructuralAnalysis(project, BASIS);
  assert.equal(report.wind.estimatedDriftRatio, null);
  assert.equal(report.wind.driftStatus, "NOT_ASSESSED");
  assert.ok(report.wind.baseShearXKn > 0, "the wind force itself is still worked out");
  assert.deepEqual(report.failingMembers, []);
  assert.equal(report.summary.overallStatus, "INCOMPLETE");
  assert.deepEqual(autoSizeFailingStructuralMembers(project, BASIS).changes, []);
});

test("wind drift is worked out from 4 lowest-level columns or from a lift, and not from 3 columns", () => {
  let seq = 1;
  const { project } = generateParametricTower(
    emptyProject("drift-boundary"),
    { name: "Boundary tower", occupancy: "office", basementLevels: 0, podiumLevels: 1, towerLevels: 4, passengerLifts: 1 },
    () => `db-${seq++}`,
  );
  assert.ok((project.elevators ?? []).length > 0);
  const lowest = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0]!.id;
  const ratioWithColumnsOnly = (count: number) => {
    const bare = structuredClone(project);
    bare.elevators = [];
    bare.stairs = [];
    bare.columns = bare.columns!.filter((c) => c.levelId === lowest).slice(0, count);
    assert.equal(bare.columns.length, count);
    return runStructuralAnalysis(bare, BASIS).wind.estimatedDriftRatio;
  };
  assert.equal(ratioWithColumnsOnly(3), null);
  assert.equal(typeof ratioWithColumnsOnly(4), "number");
  const liftOnly = structuredClone(project);
  liftOnly.columns = [];
  liftOnly.stairs = [];
  assert.equal(typeof runStructuralAnalysis(liftOnly, BASIS).wind.estimatedDriftRatio, "number");
});
