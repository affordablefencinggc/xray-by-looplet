import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "../architect/model.ts";
import { prepareArchitectElements } from "./architectBridge.ts";
import { extractRoomLabelsFromPdfItems, planTraceToArchitectOperations } from "./planTraceToDesign.ts";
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
