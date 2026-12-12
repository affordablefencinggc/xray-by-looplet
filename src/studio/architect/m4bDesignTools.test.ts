import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeStairRiseAndRisers,
  emptyProject,
  newWall,
  revise,
  validateProject,
} from "./model.ts";
import {
  DEFAULT_WALL_PRESET_ID,
  layersForWallPreset,
  loadProjectWallPresetId,
  resolveUpdatedWallPresetId,
  saveProjectWallPresetId,
  wallPresetLabel,
  wallPresetStorageKey,
} from "./wallPresets.ts";
import { isPointInsideBuilding, primitives } from "./drawing.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf8");

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test("#106 default wall type persists per project and updates from last wall used or inspector change", () => {
  const storage = memoryStorage();
  const pA = emptyProject("proj-a");
  const pB = emptyProject("proj-b");

  assert.equal(loadProjectWallPresetId(storage, pA.id, pA), DEFAULT_WALL_PRESET_ID);
  saveProjectWallPresetId(storage, pA.id, "timber-stud-90");
  assert.equal(loadProjectWallPresetId(storage, pA.id, pA), "timber-stud-90");
  assert.equal(loadProjectWallPresetId(storage, pB.id, pB), DEFAULT_WALL_PRESET_ID, "Project B stays isolated from Project A");
  assert.notEqual(wallPresetStorageKey(pA.id), wallPresetStorageKey(pB.id));

  // Drawing a 90 mm timber stud wall automatically detects timber-stud-90
  const afterDraw = structuredClone(pB);
  afterDraw.walls.push(newWall(afterDraw, afterDraw.levels[0]!.id, [0, 0], [4000, 0], layersForWallPreset("timber-stud-90")));
  assert.equal(resolveUpdatedWallPresetId(pB, afterDraw), "timber-stud-90");

  // Changing that wall's preset in the inspector to 110 mm single brick detects single-brick-110
  const afterInspector = structuredClone(afterDraw);
  afterInspector.walls[0]!.layers = layersForWallPreset("single-brick-110");
  assert.equal(resolveUpdatedWallPresetId(afterDraw, afterInspector), "single-brick-110");
  assert.equal(wallPresetLabel("timber-stud-90"), "90 mm timber stud");

  const workspace = read("ArchitectWorkspace.tsx");
  assert.match(workspace, /data-testid="active-wall-preset"/);
  assert.match(workspace, /Wall: \{wallPresetLabel\(wallPresetId\)\}/);
});

test("#107 stair rise uses level-to-level difference (ceiling + slab depth) and updates risers/going & context checks", () => {
  // Single-level design: 2700 ceiling + 300 floor depth = 3000 mm rise, 17 risers, hasUpperLevel false
  const single = emptyProject("stair-single");
  const lvl0 = single.levels[0]!.id;
  const singleMetrics = computeStairRiseAndRisers(single, lvl0, 3600);
  assert.equal(singleMetrics.hasUpperLevel, false);
  assert.equal(singleMetrics.riseMm, 3000);
  assert.equal(singleMetrics.riserCount, 17);
  assert.equal(singleMetrics.riserHeightMm, 176.5);
  assert.equal(singleMetrics.goingMm, 250);
  assert.equal(singleMetrics.lengthMm, 4000);

  // Two-level design: Level 1 at 3000 mm elevation (2700 + 300)
  const twoLevel = structuredClone(single);
  twoLevel.levels.push({ id: "lvl-2", name: "Level 1", elevation: 3000, height: 2700 });
  const twoMetrics = computeStairRiseAndRisers(twoLevel, lvl0, 3600);
  assert.equal(twoMetrics.hasUpperLevel, true);
  assert.equal(twoMetrics.riseMm, 3000);
  assert.equal(twoMetrics.riserCount, 17);
  assert.ok(twoMetrics.goingMm >= 240, "NCC Housing Provisions min going is 240 mm");

  // Editing stair riseMm in revise() automatically recomputes riserCount and NCC-compliant goingMm
  const withStair = structuredClone(twoLevel);
  withStair.stairs = [{
    id: "stair-1",
    revision: 1,
    levelId: lvl0,
    toLevelId: "lvl-2",
    name: "Stair 1",
    layout: "straight",
    origin: [1000, 1000],
    width: 1000,
    length: 4000,
    riseMm: 3000,
    riserCount: 17,
    goingMm: 250,
    angleDeg: 0,
    cutUpperSlab: true,
  }];
  const editedRise = structuredClone(withStair);
  editedRise.stairs![0]!.riseMm = 3600;
  const revised = revise(validateProject(withStair), editedRise);
  assert.equal(revised.stairs![0]!.riserCount, 20);
  assert.ok((revised.stairs![0]!.goingMm ?? 0) >= 240);

  // Building footprint check (enclosed room vs outside)
  const boxed = emptyProject("stair-footprint");
  const bLvl = boxed.levels[0]!.id;
  const pts: [[number, number], [number, number]][] = [
    [[0, 0], [6000, 0]],
    [[6000, 0], [6000, 5000]],
    [[6000, 5000], [0, 5000]],
    [[0, 5000], [0, 0]],
  ];
  for (const [a, b] of pts) {
    boxed.walls.push(newWall(boxed, bLvl, a, b, layersForWallPreset("timber-stud-90")));
  }
  assert.equal(isPointInsideBuilding(boxed, bLvl, [2500, 2500]), true);
  assert.equal(isPointInsideBuilding(boxed, bLvl, [9000, 9000]), false);

  const workspace = read("ArchitectWorkspace.tsx");
  assert.match(workspace, /Single-level design: stair placed without upper floor slab cutout/);
  assert.match(workspace, /Stair placed outside enclosed floor\/building footprint/);
  assert.match(workspace, /cutUpperSlab \? " · cuts any overlapping upper slab" : ""/);
  assert.match(workspace, /angleDeg: stairHeading/);
  assert.match(workspace, /data-stair-preview=\{stairHeading\}/);
  assert.match(workspace, /Click the first corner, press Enter or choose Finish boundary/);
  assert.match(read("ArchitectInspector.tsx"), /Rotate stair 90°/);
});

test("#108 column and section primitives are high-contrast with cross, halo, label, arrows and A bubbles", () => {
  const p = emptyProject("col-sec");
  const lvl = p.levels[0]!.id;
  p.columns = [{
    id: "col-1",
    revision: 1,
    levelId: lvl,
    name: "Column 1",
    center: [2000, 2000],
    shape: "steel-shs",
    widthMm: 90,
    depthMm: 90,
    heightMm: 2700,
    material: "90x90 SHS",
  }];
  const prims = primitives(p, lvl, "plan");
  const colPrims = prims.filter((pr) => pr.id === "col-1");
  assert.ok(colPrims.some((pr) => pr.kind === "circle"), "column emits a screen-legible halo circle");
  assert.ok(colPrims.filter((pr) => pr.kind === "line").length >= 2, "column emits diagonal cross lines");
  assert.ok(colPrims.some((pr) => pr.kind === "text" && pr.text === "C1"), "column emits C1 label");

  const secPrims = prims.filter((pr) => pr.id === "section");
  const secMainLine = secPrims.find((pr) => pr.kind === "line" && pr.dash);
  assert.equal(secMainLine?.stroke, "#364449");
  assert.equal(secMainLine?.width, 14);
  assert.equal(secPrims.filter((pr) => pr.kind === "circle").length, 2, "section emits two A bubbles");
  assert.equal(secPrims.filter((pr) => pr.kind === "text" && pr.text === "A").length, 2);

  const workspace = read("ArchitectWorkspace.tsx");
  assert.match(workspace, /setNotice\(`Placed \$\{columnName\} \(\$\{Math\.round\(colWidth\)\}×\$\{Math\.round\(colDepth\)\} mm\) at \$\{pt\[0\]\}, \$\{pt\[1\]\} mm\.`\)/);
  assert.match(workspace, /Updated Section A–A line; switch to Section view to inspect cut\./);
  assert.match(workspace, /data-section-preview="true"/);
});

test("#109 top-row expand button keeps flush-left alignment and expanded height never slices content", () => {
  const topRowCss = read("../adjustableTopRow.css");
  const topRowTsx = read("../AdjustableTopRow.tsx");
  const archCss = read("architect.css");
  assert.match(topRowCss, /\.adjustable-top-row > \.top-row-expand \{[^}]*justify-content:\s*flex-start;/);
  assert.match(topRowTsx, /height:\s*visibleCollapsed \? 28 : "auto"/);
  assert.match(archCss, /\.architect-workspace button:not\(\.top-row-expand\):not\(\.top-row-toggle\)/);
});
