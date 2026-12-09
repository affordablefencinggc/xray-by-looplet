import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "../architect/model.ts";
import { prepareArchitectElements } from "./architectBridge.ts";
import { planTraceToArchitectOperations } from "./planTraceToDesign.ts";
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
