import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall } from "../architect/model.ts";
import { polygonArea, rooms, union, wallOutline } from "../architect/geometry.ts";
import { buildOpeningSchedule } from "../architect/openingLibrary.ts";
import { ifcViewerCoverageForDesign } from "../architect/materialBridge.ts";
import { createProjectMaterials } from "../construction/projectMaterials.ts";
import { exportIfc } from "../architect/ifc.ts";
import { parseIfc } from "../formats/ifcImport.ts";
import { buildIfcProjectMaterials, tagArchitectProjectWithIfcSource } from "../formats/ifcMaterialBridge.ts";
import { prepareArchitectElements } from "./architectBridge.ts";
import {
  extractRoomLabelsFromPdfItems,
  planTraceToArchitectOperations,
  verifyPlanTraceDesignQuality,
} from "./planTraceToDesign.ts";
import type { SourceBuilding } from "../sourceBuilding.ts";

type SourceBuildingObject = SourceBuilding["objects"][number];

function boxMesh(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): { positions: number[]; indices: number[] } {
  return {
    positions: [
      x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0,
      x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1,
    ],
    indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
  };
}

function makeObj(
  id: string,
  category: SourceBuildingObject["category"],
  label: string,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  note = "",
): SourceBuildingObject {
  const { positions, indices } = boxMesh(x0, y0, z0, x1, y1, z1);
  return {
    id,
    category,
    label,
    level: category === "roof" ? "roof" : "ground",
    material: category,
    positions,
    indices,
    evidenceState: "traced",
    sourceRefs: [{ page: 8, region: [0, 0, 1, 1], evidenceState: "traced", note }],
  };
}

test("planTraceToArchitectOperations builds a valid 14,510 x 8,410 mm Design with unique opening tags and 5° skillion roof (#150)", () => {
  const scene: SourceBuilding = {
    schema: "xray.source-building/v1",
    source: { name: "Ebden.pdf", sha256: "a".repeat(64), pageCount: 12, title: "Ebden Street" },
    units: "m",
    coordinateSystem: "right-handed Y-up metres",
    bounds: { min: [1, 0, 2], max: [15.51, 3.6, 10.41] },
    materials: { wall: { color: "#ccc" }, door: { color: "#864" }, window: { color: "#6af" }, roof: { color: "#555" } },
    objects: [
      // 14.51 m x 8.41 m perimeter walls (90 mm thick)
      makeObj("w-n", "wall", "North wall", 1.0, 0, 2.0, 15.51, 2.7, 2.09),
      makeObj("w-s", "wall", "South wall", 1.0, 0, 10.32, 15.51, 2.7, 10.41),
      makeObj("w-w", "wall", "West wall", 1.0, 0, 2.0, 1.09, 2.7, 10.41),
      makeObj("w-e", "wall", "East wall", 15.42, 0, 2.0, 15.51, 2.7, 10.41),
      makeObj("w-int", "wall", "Hallway wall", 6.0, 0, 2.09, 6.09, 2.7, 10.32),
      // Repeated schedule tag D04 (3 instances) + W01 + W02
      makeObj("d1", "door", "D01 Entry 820", 3.0, 0, 1.98, 3.82, 2.04, 2.11, "D01"),
      makeObj("d4a", "door", "D04 Bedroom 720", 5.98, 0, 3.0, 6.11, 2.04, 3.72, "D04"),
      makeObj("d4b", "door", "D04 Bedroom 720", 5.98, 0, 5.5, 6.11, 2.04, 6.22, "D04"),
      makeObj("d4c", "door", "D04 Bath 720", 5.98, 0, 8.0, 6.11, 2.04, 8.72, "D04"),
      makeObj("w1", "window", "W01 Living 1800", 8.0, 0.9, 1.98, 9.8, 2.1, 2.11, "W01"),
      makeObj("w2", "window", "W02 Kitchen 1200", 11.0, 1.0, 10.30, 12.2, 2.1, 10.43, "W02"),
      makeObj("rm1", "room", "Living", 8.0, 0, 4.0, 12.0, 0.1, 7.0),
      makeObj("rf1", "roof", "5° skillion monopitch roof", 1.0, 2.7, 2.0, 15.51, 3.5, 10.41, "5° pitch skillion"),
    ],
    assumptions: ["Skillion roof at 5° pitch read from elevation notes."],
    sourceSheets: [{ page: 8, title: "Floor plan", width: 841, height: 594, role: "plan" }],
    summary: { floors: 1, wallRuns: 5, openings: 6, roofFaces: 1, objects: 13, visibleNamedRooms: 1, method: "plan-trace", status: "traced" },
  };

  const project = emptyProject("job-ebden");
  const levelId = project.levels[0]!.id;
  const plan = planTraceToArchitectOperations(scene, { levelId, wallThicknessMm: 90 });

  assert.equal(plan.footprintMm.widthMm, 14510);
  assert.equal(plan.footprintMm.depthMm, 8410);
  assert.equal(plan.wallCount, 5);
  assert.equal(plan.doorCount, 4);
  assert.equal(plan.windowCount, 2);
  assert.equal(plan.roomCount, 1);
  assert.equal(plan.slabIncluded, true);
  assert.equal(plan.roofIncluded, true);
  assert.equal(plan.roofPitchDeg, 5);
  assert.equal(plan.skippedOpenings, 0);

  // Repeated D04 tags are uniquely suffixed so ArchitectProject validation accepts all 3 instances.
  const doorTags = plan.openingSchedule.filter(o => o.kind === "door").map(o => o.tag);
  assert.deepEqual(doorTags, ["D01", "D04", "D04-2", "D04-3"]);

  // Every generated operation must validate cleanly through prepareArchitectElements!
  const prepared = prepareArchitectElements(project, {
    expectedJobId: project.id,
    expectedRevision: project.revision,
    operations: plan.operations,
  });
  assert.equal(prepared.draft.walls.length, 5);
  assert.equal(prepared.draft.openings.length, 6);
  assert.equal(prepared.draft.slabs.length, 1);
  assert.equal(prepared.draft.roofs.length, 1);
  assert.equal(prepared.draft.roomTags.length, 1);
});

test("planTraceToArchitectOperations hosts Python lintel-only openings (doors + windows), trims exterior deck stubs, merges collinear walls, synthesizes atWall hosts, and extracts PDF room tags (#150)", () => {
  const lintelOpening = (
    id: string,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    opening: NonNullable<SourceBuildingObject["opening"]>,
  ): SourceBuildingObject => {
    const obj = makeObj(id, "opening", `${Math.round(opening.widthMm)} mm opening`, x0, opening.headMm / 1000, z0, x1, 2.7, z1);
    obj.opening = opening;
    return obj;
  };

  const scene: SourceBuilding = {
    schema: "xray.source-building/v1",
    source: { name: "Ebden-Sheet8.pdf", sha256: "b".repeat(64), pageCount: 12, title: "Ebden Street" },
    units: "m",
    coordinateSystem: "right-handed Y-up metres",
    bounds: { min: [12.869, 0, 8.619], max: [27.381, 3.57, 18.597] },
    materials: { wall: { color: "#ccc" }, opening: { color: "#999" }, window: { color: "#6af" }, roof: { color: "#555" } },
    objects: [
      // Fragmented North facade (z = 9.656..9.754) split by D03 (3000), W01 (2050), D02 (5300)
      makeObj("wall-h-1", "wall", "699 mm wall", 16.281, 0, 9.656, 16.98, 2.7, 9.754),
      makeObj("wall-h-2", "wall", "1947 mm wall", 19.033, 0, 9.656, 20.98, 2.7, 9.754),
      makeObj("wall-h-3", "wall", "999 mm wall", 26.281, 0, 9.656, 27.28, 2.7, 9.754),
      // Fragmented South facade (z = 17.962..18.064) split by T-junctions + W01 + D01 + W01
      makeObj("wall-h-15", "wall", "2599 mm wall", 12.971, 0, 17.962, 15.57, 2.7, 18.064),
      makeObj("wall-h-16", "wall", "474 mm wall", 15.68, 0, 17.962, 16.154, 2.7, 18.064),
      makeObj("wall-h-17", "wall", "364 mm wall", 18.208, 0, 17.962, 18.572, 2.7, 18.064),
      makeObj("wall-h-18", "wall", "4060 mm wall", 20.299, 0, 17.962, 24.359, 2.7, 18.064),
      makeObj("wall-h-19", "wall", "381 mm wall", 24.469, 0, 17.962, 24.85, 2.7, 18.064),
      makeObj("wall-h-20", "wall", "381 mm wall", 26.899, 0, 17.962, 27.28, 2.7, 18.064),
      // Interior wall line (z = 16.853..16.963)
      makeObj("wall-h-14", "wall", "512 mm wall", 23.846, 0, 16.853, 24.359, 2.7, 16.963),
      // West facade with exterior north deck stub (z=8.619..9.618) and south wing projection (to 18.597)
      makeObj("wall-v-21", "wall", "999 mm wall", 12.869, 0, 8.619, 12.971, 2.7, 9.618),
      makeObj("wall-v-22", "wall", "1096 mm wall", 12.869, 0, 9.754, 12.971, 2.7, 10.85),
      makeObj("wall-v-23", "wall", "2807 mm wall", 12.869, 0, 12.658, 12.971, 2.7, 15.464),
      makeObj("wall-v-24", "wall", "2134 mm wall", 12.869, 0, 16.463, 12.971, 2.7, 18.597),
      // East facade with exterior north deck stub + south wing projection
      makeObj("wall-v-32", "wall", "999 mm wall", 27.28, 0, 8.619, 27.381, 2.7, 9.618),
      makeObj("wall-v-33", "wall", "4517 mm wall", 27.28, 0, 10.465, 27.381, 2.7, 14.982),
      makeObj("wall-v-34", "wall", "1562 mm wall", 27.28, 0, 17.035, 27.381, 2.7, 18.597),
      // Lintel-only openings (y0 = 2.04..2.10!) with Python `obj.opening` metadata
      lintelOpening("opening-1", 13.281, 9.656, 16.281, 9.754, { kind: "door", source: "tag", widthMm: 3000, headMm: 2100, sillMm: 0, statedWidthMm: 3000, statedHeightMm: 2100, tag: "D03 (SLIDING DOOR, 3000 x 2100)", tagForm: "schedule", tagCode: "D03" }),
      lintelOpening("opening-2", 16.98, 9.656, 19.033, 9.754, { kind: "window", source: "tag", widthMm: 2053, headMm: 2040, sillMm: 583, statedWidthMm: 2050, statedHeightMm: 1457, tag: "W01 (AWNING WINDOW, 2050 x 1457)", tagForm: "schedule", tagCode: "W01" }),
      // Companion glass pane emitted by Python tracer — MUST be deduplicated, never double-counted!
      makeObj("window-2", "window", "2050 x 1457 window", 16.98, 0.583, 9.656, 19.033, 2.04, 9.754),
      lintelOpening("opening-3", 20.98, 9.656, 26.281, 9.754, { kind: "door", source: "tag", widthMm: 5300, headMm: 2100, sillMm: 0, statedWidthMm: 5300, statedHeightMm: 2100, tag: "D02 (SLIDING DOOR, 5300 x 2100)", tagForm: "schedule", tagCode: "D02" }),
      lintelOpening("opening-8", 16.154, 17.962, 18.208, 18.064, { kind: "window", source: "tag", widthMm: 2053, headMm: 2040, sillMm: 583, statedWidthMm: 2050, statedHeightMm: 1457, tag: "W01", tagForm: "schedule", tagCode: "W01" }),
      makeObj("window-8", "window", "2050 x 1457 window", 16.154, 0.583, 17.962, 18.208, 2.04, 18.064),
      lintelOpening("opening-9", 18.572, 17.962, 20.299, 18.064, { kind: "door", source: "tag", widthMm: 1727, headMm: 2090, sillMm: 0, statedWidthMm: 1390, statedHeightMm: 2090, tag: "D01", tagForm: "schedule", tagCode: "D01" }),
      lintelOpening("opening-10", 24.85, 17.962, 26.899, 18.064, { kind: "window", source: "tag", widthMm: 2049, headMm: 2040, sillMm: 583, statedWidthMm: 2050, statedHeightMm: 1457, tag: "W01", tagForm: "schedule", tagCode: "W01" }),
      makeObj("window-10", "window", "2050 x 1457 window", 24.85, 0.583, 17.962, 26.899, 2.04, 18.064),
      lintelOpening("opening-11", 12.869, 10.85, 12.971, 12.658, { kind: "window", source: "tag", widthMm: 1808, headMm: 2040, sillMm: 1183, statedWidthMm: 1810, statedHeightMm: 857, tag: "W02", tagForm: "schedule", tagCode: "W02" }),
      makeObj("window-11", "window", "1810 x 857 window", 12.869, 1.183, 10.85, 12.971, 2.04, 12.658),
      lintelOpening("opening-12", 12.869, 15.464, 12.971, 16.463, { kind: "window", source: "tag", widthMm: 999, headMm: 2040, sillMm: 1440, statedWidthMm: 850, statedHeightMm: 600, tag: "W05", tagForm: "schedule", tagCode: "W05" }),
      makeObj("window-12", "window", "850 x 600 window", 12.869, 1.44, 15.464, 12.971, 2.04, 16.463),
      // Unbacked `atWall` vertical door with NO traced collinear wall fragment — must synthesize host wall!
      lintelOpening("opening-13", 24.362, 17.05, 24.464, 17.87, { kind: "door", source: "tag", widthMm: 820, headMm: 2040, sillMm: 0, statedWidthMm: 820, statedHeightMm: 2040, tag: "D04", tagForm: "schedule", tagCode: "D04" }),
      lintelOpening("opening-14", 27.28, 9.618, 27.381, 10.465, { kind: "window", source: "tag", widthMm: 847, headMm: 2040, sillMm: 240, statedWidthMm: 610, statedHeightMm: 1800, tag: "W04", tagForm: "schedule", tagCode: "W04" }),
      makeObj("window-14", "window", "610 x 1800 window", 27.28, 0.24, 9.618, 27.381, 2.04, 10.465),
      lintelOpening("opening-15", 27.28, 14.982, 27.381, 17.035, { kind: "window", source: "tag", widthMm: 2053, headMm: 2040, sillMm: 1183, statedWidthMm: 2050, statedHeightMm: 857, tag: "W03", tagForm: "schedule", tagCode: "W03" }),
      makeObj("window-15", "window", "2050 x 857 window", 27.28, 1.183, 14.982, 27.381, 2.04, 17.035),
    ],
    assumptions: ["Automatic vector linework trace of one sheet."],
    sourceSheets: [{ page: 8, title: "Floor plan", width: 1190.52, height: 841.92, role: "plan" }],
    summary: {
      floors: 1,
      wallRuns: 17,
      openings: 11,
      doors: 4,
      windows: 7,
      dimensionCheck: {
        page: 8,
        checked: 38,
        agree: [
          { axis: "width", modelMm: 14512, sheetMm: 14510, text: "14510" },
          { axis: "depth", modelMm: 8407, sheetMm: 8410, text: "8410" },
        ],
      },
      roofFaces: 4,
      roofForm: "skillion",
      roofPitchDeg: 5,
      objects: 35,
      visibleNamedRooms: 0,
      wallHeightM: 2.7,
      method: "plan-trace",
      status: "automatic-approximate",
    },
  };

  // Extract room labels from simulated PDF positioned text items (with non-room noise & exterior deck).
  const pdfRooms = extractRoomLabelsFromPdfItems([
    { str: "MASTER BEDROOM", xM: 13.66, zM: 11.69, widthM: 1.84 },
    { str: "FFL 90.5", xM: 13.66, zM: 11.97, widthM: 0.54 },
    { str: "CA.", xM: 13.66, zM: 12.22, widthM: 0.21 },
    { str: "WALK-IN", xM: 13.66, zM: 14.29, widthM: 0.88 },
    { str: "ROBE", xM: 13.66, zM: 14.54, widthM: 0.54 },
    { str: "ENSUITE", xM: 14.08, zM: 16.39, widthM: 0.83 },
    { str: "BEDROOM 01", xM: 16.29, zM: 16.39, widthM: 1.23 },
    { str: "KITCHEN", xM: 17.52, zM: 11.69, widthM: 0.85 },
    { str: "DINING", xM: 21.66, zM: 11.69, widthM: 0.69 },
    { str: "LIVING", xM: 25.26, zM: 11.69, widthM: 0.65 },
    { str: "ENTRY", xM: 19.34, zM: 16.88, widthM: 0.61 },
    { str: "BATHROOM", xM: 22.1, zM: 15.41, widthM: 1.1 },
    { str: "LAUNDRY", xM: 21.33, zM: 16.62, widthM: 0.93 },
    { str: "CORRIDOR", xM: 21.33, zM: 17.33, widthM: 1.03 },
    { str: "BEDROOM 02", xM: 25.26, zM: 16.07, widthM: 1.27 },
    // Non-room noise & exterior deck label that must be rejected or clipped outside footprint
    { str: "WC", xM: 22.38, zM: 14.89, widthM: 0.2 },
    { str: "D01", xM: 19.26, zM: 17.85, widthM: 0.37 },
    { str: "3020", xM: 18.92, zM: 16.68, widthM: 0.45 },
    { str: "DECK", xM: 19.56, zM: 8.41, widthM: 0.6 },
  ]);

  const project = emptyProject("job-ebden-lintel");
  const levelId = project.levels[0]!.id;
  const plan = planTraceToArchitectOperations(scene, { levelId, wallThicknessMm: 90, pdfRoomLabels: pdfRooms });

  // Main building envelope excludes north/south deck projection stubs -> 14,512 x 8,408 mm (within ±10 mm of 14,510 x 8,410)
  assert.ok(Math.abs(plan.footprintMm.widthMm - 14510) <= 10, `expected width ~14510 mm, got ${plan.footprintMm.widthMm}`);
  assert.ok(Math.abs(plan.footprintMm.depthMm - 8410) <= 10, `expected depth ~8410 mm, got ${plan.footprintMm.depthMm}`);

  // All 11 unique openings hosted (4 doors + 7 windows), 0 skipped, 0 duplicate glass panes
  assert.equal(plan.doorCount, 4);
  assert.equal(plan.windowCount, 7);
  assert.equal(plan.skippedOpenings, 0);
  assert.equal(plan.roofPitchDeg, 5);
  assert.equal(plan.openingSchedule.filter(o => o.kind === "door").every(o => o.sillMm === 0), true);
  assert.ok(plan.openingSchedule.some(o => o.tag === "D02" && o.widthMm === 5300 && o.kind === "door"));
  assert.ok(plan.openingSchedule.some(o => o.tag === "D04" && o.widthMm === 820 && o.kind === "door"));

  // All 12 interior rooms created (including merged "Walk-In Robe"), exterior "Deck" excluded
  assert.equal(plan.roomCount, 12);
  assert.ok(plan.roomNames.includes("Walk-In Robe"));
  assert.ok(plan.roomNames.includes("Master Bedroom"));
  assert.ok(!plan.roomNames.includes("Deck"));

  // Full Architect validation succeeds cleanly
  const prepared = prepareArchitectElements(project, {
    expectedJobId: project.id,
    expectedRevision: project.revision,
    operations: plan.operations,
  });
  assert.equal(prepared.draft.openings.length, 11);
  assert.equal(prepared.draft.openings.filter(o => o.kind === "door").length, 4);
  assert.equal(prepared.draft.openings.filter(o => o.kind === "door").every(o => o.sill === 0), true);
  assert.equal(prepared.draft.roomTags.length, 12);

  // Fallback closed-room detection when neither room objects nor PDF labels are passed
  const fallbackPlan = planTraceToArchitectOperations(scene, { levelId, wallThicknessMm: 90 });
  assert.ok(fallbackPlan.roomCount >= 1, `expected >= 1 closed room tag in fallback, got ${fallbackPlan.roomCount}`);
});

test("#211 room schedule subtracts enclosed core room and walls and adds inner walls to outer perimeter", () => {
  const p = emptyProject("core-211");
  const lvl = p.levels[0]!.id;
  const addW = (a: [number, number], b: [number, number]) => {
    const w = newWall(p, lvl, a, b);
    w.layers = [{ ...w.layers[0]!, thickness: 200 }];
    p.walls.push(w);
  };
  // 24 m × 16 m outer floor with 6 m × 4 m core room inside (200 mm walls)
  addW([0, 0], [24000, 0]);
  addW([24000, 0], [24000, 16000]);
  addW([24000, 16000], [0, 16000]);
  addW([0, 16000], [0, 0]);
  addW([9000, 6000], [15000, 6000]);
  addW([15000, 6000], [15000, 10000]);
  addW([15000, 10000], [9000, 10000]);
  addW([9000, 10000], [9000, 6000]);
  p.roomTags.push(
    { id: "tag-outer", revision: 1, levelId: lvl, point: [2000, 2000], name: "Main Floor" },
    { id: "tag-core", revision: 1, levelId: lvl, point: [12000, 8000], name: "Core" },
  );

  const rs = rooms(p, lvl);
  assert.equal(rs.length, 2);
  const outer = rs.find((r) => r.name === "Main Floor")!;
  const core = rs.find((r) => r.name === "Core")!;
  assert.ok(outer && core);
  assert.equal(outer.holes.length, 1);
  // Inner face of 24x16 (200mm walls) = 79.2 m; outer face of 6x4 core (200mm walls) = 20.8 m -> 100.0 m total perimeter
  assert.ok(Math.abs(outer.perimeterM - 100.0) < 0.01, `expected outer perimeter 100.0 m, got ${outer.perimeterM}`);
  const wallUnion = union(...p.walls.map((w) => wallOutline(w, p)));
  const wallFootprintM2 = polygonArea(wallUnion) / 1e6;
  const grossM2 = Math.max(...wallUnion.map((poly) => polygonArea([[poly[0]!]]) / 1e6));
  const totalCheck = outer.areaM2 + core.areaM2 + wallFootprintM2;
  assert.ok(Math.abs(totalCheck - grossM2) < 1e-4, `rooms (${(outer.areaM2 + core.areaM2).toFixed(4)}) + walls (${wallFootprintM2.toFixed(4)}) must equal gross (${grossM2.toFixed(4)})`);
});

test("#210, #212, #213, #214, skillion roof closure, and 6-point quality gate on IFC-to-plan-trace rebuild", () => {
  // Start with a 2-level IFC-imported design whose lowest storey is 1,800 mm high + IFC coverage badge active
  const ifcProj = emptyProject("ifc-rebuild-test");
  ifcProj.name = "RP20_039";
  ifcProj.levels = [
    { id: "lvl-sub", name: "RL 87.435", elevation: 675, height: 1800 },
    { id: "lvl-ffl", name: "FFL 90.5", elevation: 3375, height: 2400 },
  ];
  const oldW = newWall(ifcProj, "lvl-sub", [0, 0], [5000, 0]);
  ifcProj.walls.push(oldW);
  const ifcText = exportIfc(ifcProj);
  const parsedIfc = parseIfc(ifcText);
  const ifcSource = { sha256: "a".repeat(64), name: "RP20_039_DA00_25.06.23.ifc", pageCount: 1, discipline: "Architectural" as const };
  const taggedIfc = tagArchitectProjectWithIfcSource(ifcProj, {
    sha256: ifcSource.sha256,
    fileName: ifcSource.name,
  });
  const reg = buildIfcProjectMaterials(parsedIfc, createProjectMaterials("ifc-rebuild-test"), ifcSource).next;
  assert.ok(ifcViewerCoverageForDesign(taggedIfc, reg)?.covered === true, "IFC coverage active before rebuild");

  // Build synthetic plan-trace scene with 5° skillion roof, sliding doors D02/D03, 3× D04 hinged, awning windows, and doorway break
  const objects: SourceBuildingObject[] = [
    makeObj("w-n", "wall", "Wall", 0, 0, 0, 14.51, 2.4, 0.09),
    makeObj("w-s", "wall", "Wall", 0, 0, 8.32, 14.51, 2.4, 8.41),
    makeObj("w-w", "wall", "Wall", 0, 0, 0, 0.09, 2.4, 8.41),
    makeObj("w-e", "wall", "Wall", 14.42, 0, 0, 14.51, 2.4, 8.41),
    // Interior horizontal wall with a 1,100 mm collinear doorway gap
    makeObj("w-m1", "wall", "Wall", 0.09, 0, 4.15, 2.15, 2.4, 4.24),
    makeObj("w-m2", "wall", "Wall", 3.25, 0, 4.15, 4.10, 2.4, 4.24),
    makeObj("w-v1", "wall", "Wall", 4.01, 0, 0.09, 4.10, 2.4, 8.32),
    // Openings with Revit/PDF schedule descriptions
    makeObj("op-d02", "door", "D02 (ALUMINIUM FRAME SLIDING DOOR, 5300 x 2100)", 5.0, 0, 0, 10.3, 2.1, 0.09, "D02"),
    makeObj("op-d03", "door", "D03 (ALUMINIUM FRAME SLIDING DOOR, 3000 x 2100)", 11.0, 0, 0, 14.0, 2.1, 0.09, "D03"),
    makeObj("op-d04-1", "door", "D04 (INTERNAL HINGED REDICOTE, 820 x 2040)", 2.2, 0, 4.15, 3.02, 2.04, 4.24, "D04"),
    makeObj("op-d04-2", "door", "D04 (INTERNAL HINGED REDICOTE, 820 x 2040)", 4.01, 0, 1.5, 4.10, 2.04, 2.32, "D04"),
    makeObj("op-d04-3", "door", "D04 (INTERNAL HINGED REDICOTE, 820 x 2040)", 4.01, 0, 5.5, 4.10, 2.04, 6.32, "D04"),
    makeObj("op-w01", "window", "W01 (ALUMINIUM FRAME AWNING WINDOW, 2050 x 1457)", 1.0, 0.9, 8.32, 3.05, 2.357, 8.41, "W01"),
  ];
  const scene: SourceBuilding = {
    schema: "xray.source-building/v1",
    source: { name: "ebden.pdf", sha256: "b".repeat(64), pageCount: 12 },
    units: "m",
    coordinateSystem: "right-handed Y-up metres",
    bounds: { min: [0, 0, 0], max: [14.51, 3.1, 8.41] },
    materials: { wall: { color: "#ccc" }, door: { color: "#864" }, window: { color: "#6af" }, roof: { color: "#555" } },
    objects,
    assumptions: ["5° skillion roof"],
    sourceSheets: [],
    summary: {
      objects: objects.length,
      wallRuns: 7,
      openings: 6,
      roofFaces: 1,
      visibleNamedRooms: 0,
      method: "test",
      status: "ok",
      roofPitchDeg: 5,
      roofForm: "skillion",
    },
  };
  const roomLabels = [
    { name: "Master Bedroom", xM: 2.0, zM: 2.0 },
    { name: "Ensuite", xM: 2.0, zM: 6.0 },
    { name: "Kitchen", xM: 7.0, zM: 4.0 },
    { name: "Living", xM: 12.0, zM: 4.0 },
  ];
  const built = planTraceToArchitectOperations(scene, {
    levelId: "lvl-sub",
    wallThicknessMm: 90,
    wallHeightMm: 2400,
    pdfRoomLabels: roomLabels,
  });
  const prep = prepareArchitectElements(taggedIfc, {
    expectedJobId: taggedIfc.id,
    expectedRevision: taggedIfc.revision,
    clearExisting: true,
    designSourceTag: "plan-trace",
    resetLevels: { id: "lvl-sub", name: "Ground", elevationMm: 0, heightMm: 2400 },
    operations: built.operations,
  });

  // #210: Stale IFC coverage badge cleared
  assert.equal(ifcViewerCoverageForDesign(prep.draft, reg), null);
  // #213: 1 clean Ground level at 2,400 mm ceiling
  assert.equal(prep.draft.levels.length, 1);
  assert.equal(prep.draft.levels[0]!.height, 2400);
  // #212: D02/D03 sliding, W01 awning, D04 × 3 grouped on one row
  const sched = buildOpeningSchedule(prep.draft);
  assert.equal(sched.grouped.find((g) => g.typeMark === "D02")?.typeLabel, "Sliding glass door");
  assert.equal(sched.grouped.find((g) => g.typeMark === "D03")?.typeLabel, "Sliding glass door");
  assert.equal(sched.grouped.find((g) => g.typeMark === "W01")?.typeLabel, "Awning window");
  assert.equal(sched.grouped.find((g) => g.typeMark === "D04")?.summaryLabel, "D04 × 3");
  // #214 & Quality Gate: all 4 rooms distinct, 0 mm skillion roof gap, 6/6 quality checks PASS
  const qg = verifyPlanTraceDesignQuality(prep.draft, {
    levelId: "lvl-sub",
    expectedCeilingMm: 2400,
    expectedRoomCount: 4,
    expectedRoofPitchDeg: 5,
    replacedExisting: true,
  });
  assert.equal(qg.passed, true, `expected 6/6 quality checks PASS: ${JSON.stringify(qg.checks)}`);
  assert.equal(qg.metrics.maxRoofGapMm, 0);
  assert.equal(qg.metrics.roomCount, 4);
});
