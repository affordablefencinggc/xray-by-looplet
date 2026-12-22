import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { buildDxfExportSpec, csv } from "./exchange.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { autoSizeFailingStructuralMembers, runStructuralAnalysis } from "./structuralSolver.ts";

test("exchange.csv neutralises spreadsheet formula injection including negative expressions, leading spaces, and quotes", () => {
  const out = csv([
    ["=1+1", "-1+cmd|'/C calc'!A0", "  =SUM(A1:A9)", "+2*3", "@HYPERLINK", "'already", -42.5, null, "Plain"],
  ]);
  assert.equal(
    out,
    '"\'=1+1","\'--1+cmd|\'/C calc\'!A0","\'  =SUM(A1:A9)","\'+2*3","\'@HYPERLINK","\'\'already","-42.5","Unknown","Plain"'.replace("--1", "-1"),
  );
});

test("buildDxfExportSpec routes roof trusses to S-TRUS when present while leaving residential plans without trusses untouched", () => {
  const plain = emptyProject("dxf-no-truss");
  plain.walls.push({
    id: "w1",
    revision: 1,
    levelId: plain.levels[0]!.id,
    name: "Wall",
    a: [0, 0],
    b: [4000, 0],
    height: 2700,
    layers: [
      {
        id: "l1",
        name: "Timber stud",
        kind: "solid",
        thickness: 90,
        hatch: "timber",
        densityKgM3: 600,
        rateM2: null,
        supplierReference: "",
        rateRevision: "",
        wastePercent: 0,
      },
    ],
  });
  const plainSpec = buildDxfExportSpec(plain);
  assert.equal(plainSpec.layers.some((l) => l.name === "S-TRUS"), false);

  const withTruss = structuredClone(plain);
  withTruss.trusses = [
    {
      id: "tr-1",
      revision: 1,
      levelId: withTruss.levels[0]!.id,
      tag: "T1",
      name: "Roof Truss 1",
      kind: "fink",
      a: [0, 0],
      b: [4000, 0],
      elevationMm: 2700,
      pitchDeg: 22.5,
      overhangMm: 450,
      spacingMm: 600,
      material: "MGP10 pine",
    },
  ];
  const trussSpec = buildDxfExportSpec(withTruss);
  assert.equal(trussSpec.layers.some((l) => l.name === "S-TRUS"), true);
  assert.ok(trussSpec.entities.some((e) => e.layer === "S-TRUS"));
});

test("autoSizeFailingStructuralMembers actively stiffens lateral system when a slender tower fails H/500 wind drift", () => {
  // Slender 38-storey tower in cyclonic Wind Region D (88 m/s) with undersized 450 mm columns triggers wind-drift failure
  const { project } = generateParametricTower(emptyProject("slender-drift-test"), {
    name: "Slender Cyclonic Tower",
    occupancy: "office",
    basementLevels: 1,
    podiumLevels: 1,
    towerLevels: 36,
    baysX: 3,
    baysY: 3,
    gridBayXMm: 6000,
    gridBayYMm: 6000,
    passengerLifts: 1,
    includePiers: true,
  });
  for (const c of project.columns ?? []) {
    c.widthMm = 450;
    c.depthMm = 450;
  }

  const before = runStructuralAnalysis(project, { occupancy: "office", windRegion: "D", terrainCategory: "TC2" });
  assert.equal(before.wind.driftStatus, "FAIL", `Expected slender Region D tower to fail H/500 drift, got H/${before.wind.estimatedDriftRatio}`);

  const res = autoSizeFailingStructuralMembers(project, { occupancy: "office", windRegion: "D", terrainCategory: "TC2" });
  assert.ok(
    res.after.wind.estimatedDriftRatio! > before.wind.estimatedDriftRatio!,
    `Expected auto-sizer to improve wind drift stiffness (H/${before.wind.estimatedDriftRatio} -> H/${res.after.wind.estimatedDriftRatio})`,
  );
  assert.ok(res.changes.some((c) => /wind drift/i.test(c)), "Expected explicit wind-drift stiffening change entry");
});
