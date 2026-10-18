import assert from "node:assert/strict";
import { test } from "node:test";
import { researchedFramingDefaults } from "./framingDefaults.ts";
import { parseSourceBuilding, type SourceBuilding } from "./sourceBuilding.ts";
import { boxMesh, frameTrace, framingBatches, runsFromTrace } from "./traceFraming.ts";
import { WALL_FRAMING_REQUEST_SCHEMA, type WallFramingRequest, type WallFramingResult } from "./wallFraming.ts";

const PLAN_SHA = "a".repeat(64);
const sourceRef = { page: 1, region: [0, 0, 100, 100] as [number, number, number, number], evidenceState: "traced" as const, note: "Synthetic wall source." };

function syntheticScene(joinedWallPiece = false): SourceBuilding {
  const mesh = boxMesh(0, 0, 0, 3.6, 2.7, 0.09);
  const objects: SourceBuilding["objects"] = [{
    id: "synthetic-wall", category: "wall", label: "Synthetic wall", positions: mesh.positions, indices: mesh.indices,
    material: "wall", sourceRefs: [sourceRef], evidenceState: "traced",
  }];
  let maxX = 3.6;
  if (joinedWallPiece) {
    const secondMesh = boxMesh(3.6, 0, 0, 4.5, 2.7, 0.09);
    objects.push({
      id: "synthetic-wall-2", category: "wall", label: "Synthetic wall continuation", positions: secondMesh.positions, indices: secondMesh.indices,
      material: "wall", sourceRefs: [{ ...sourceRef, region: [50, 0, 100, 100], note: "Synthetic second wall source." }], evidenceState: "traced",
    });
    maxX = 4.5;
  }
  return parseSourceBuilding({
    schema: "xray.source-building/v1",
    source: { name: "synthetic-plan.pdf", sha256: PLAN_SHA, pageCount: 1 },
    units: "m",
    coordinateSystem: "Synthetic plan coordinates; metres, Y up.",
    bounds: { min: [0, 0, 0], max: [maxX, 2.7, 0.09] },
    materials: { wall: { color: "#d5d0c5", roughness: 0.8 } },
    objects,
    assumptions: ["Synthetic regression geometry; no customer drawing."],
    sourceSheets: [{ page: 1, title: "Synthetic page 1", width: 100, height: 100, role: "plan" }],
    summary: { wallRuns: objects.length, openings: 0, roofFaces: 0, objects: objects.length, visibleNamedRooms: 0, method: "synthetic test", status: "synthetic" },
  });
}

function resultFor(request: WallFramingRequest, componentsOmitted = false): WallFramingResult {
  const wall = request.walls[0]!;
  const thickness = request.studSize === "90x45" ? 0.045 : 0.035;
  const centre = request.studSize === "90x45" ? 0.6 : 0.45;
  const bays = Math.ceil(wall.lengthM / centre - 1e-9);
  const last = wall.lengthM - thickness / 2;
  const xs = Array.from({ length: bays + 1 }, (_, i) => Math.min(Math.max(i * centre, thickness / 2), last));
  const parts: WallFramingResult["walls"][number]["components"] = [];
  const add = (id: string, kind: "plate" | "stud" | "noggin", x0M: number, x1M: number, z0M: number, z1M: number) => {
    parts.push({ id, kind, x0M, x1M, z0M, z1M, lengthM: kind === "stud" ? z1M - z0M : x1M - x0M });
  };
  add("p1", "plate", 0, wall.lengthM, -thickness, 0);
  add("p2", "plate", 0, wall.lengthM, request.heightM, request.heightM + thickness);
  add("p3", "plate", 0, wall.lengthM, request.heightM + thickness, request.heightM + 2 * thickness);
  xs.forEach((x, i) => add(`s${i + 1}`, "stud", x - thickness / 2, x + thickness / 2, 0, request.heightM));
  const row = request.heightM / 2;
  for (let i = 0; i < xs.length - 1; i++) {
    const upper = i % 2 === 0;
    const z0 = row - thickness / 2 + (upper ? thickness : -thickness);
    add(`n${i + 1}`, "noggin", xs[i] + thickness / 2, xs[i + 1] - thickness / 2, z0, z0 + thickness);
  }
  const count = (kind: string) => parts.filter((part) => part.kind === kind).length;
  return {
    schema: "xray.wall-framing/v1", status: "recipe-estimate",
    recipe: {
      name: "synthetic-wall-recipe", defaultsDate: "synthetic", heightM: request.heightM, studSize: request.studSize,
      studCentreM: centre, studThicknessM: thickness, centreRule: "synthetic", doubleTopPlate: request.doubleTopPlate,
      staggerNoggings: request.staggerNoggings, noggingRows: request.noggingRows, kerfM: request.kerfM,
      stockLengthsM: [2.4, 3.6, 6], cornerStuds: 2, junctionStuds: 2, fullHeightStudsPerSide: 1,
    },
    tags: { plate: "p", stud: "s", noggin: "n" },
    walls: [{ id: wall.id, label: wall.label, lengthM: wall.lengthM, corners: [], junctions: [], openings: [], rows: [], components: parts, componentsOmitted }],
    totals: [
      { item: "wall plates 90x45", qty: count("plate") * wall.lengthM, unit: "lm", walls: 1, ids: "p1-p3" },
      { item: "wall studs 90x45", qty: count("stud"), unit: "ea", walls: 1, ids: `s1-s${count("stud")}` },
      { item: "wall noggins 90x45", qty: count("noggin"), unit: "ea", walls: 1, ids: `n1-n${count("noggin")}` },
    ],
    order: [], assumptions: ["Synthetic deterministic member result."],
  };
}

test("source-building contract accepts every generated timber-member category", () => {
  const categories = [
    "frame-plate", "frame-bottom-plate", "frame-top-plate", "frame-ribbon-plate", "frame-stud", "frame-corner", "frame-junction", "frame-king", "frame-jack",
    "frame-crip_over", "frame-crip_under", "frame-sill", "frame-lintel", "frame-noggin",
  ] as const;
  const base = syntheticScene();
  const part = base.objects[0]!;
  const parsed = parseSourceBuilding({
    ...base,
    objects: categories.map((category, index) => ({ ...part, id: `synthetic-frame-${index + 1}`, category })),
    summary: { ...base.summary, objects: categories.length },
  });
  assert.deepEqual(parsed.objects.map((entry) => entry.category), categories);
});

test("the traced run keeps the source page and builds requests with both configured rules", () => {
  const scene = syntheticScene();
  const traced = runsFromTrace(scene);
  assert.equal(traced.runs.length, 1);
  assert.equal(traced.runs[0]!.ref.page, 1);
  const defaults = researchedFramingDefaults();
  const batches = framingBatches(traced.runs, traced.wallHeightM, defaults);
  assert.equal(batches.length, 1);
  assert.ok(batches[0]!.request.schema === WALL_FRAMING_REQUEST_SCHEMA);
  assert.equal(batches[0]!.request.doubleTopPlate, true);
  assert.equal(batches[0]!.request.staggerNoggings, true);
  assert.equal(batches[0]!.request.heightM, 2.565);
  assert.throws(
    () => framingBatches(traced.runs, traced.wallHeightM, { ...defaults, doubleTopPlate: false }),
    /fixed framing rules/,
  );
  assert.throws(
    () => framingBatches(traced.runs, traced.wallHeightM, { ...defaults, staggerNoggings: false }),
    /fixed framing rules/,
  );
});

test("a framed scene visibly contains both top members and alternating noggings linked to the original plan", async () => {
  const scene = syntheticScene();
  const defaults = researchedFramingDefaults();
  const outcome = await frameTrace(scene, defaults, async (request) => resultFor(request));
  const frames = outcome.framed.scene.objects.filter((part) => part.category.startsWith("frame-"));
  assert.equal(outcome.counts.parts, frames.length);
  assert.equal(new Set(frames.map((part) => part.id)).size, frames.length);
  assert.ok(frames.some((part) => part.label === "Top plate p2" && part.category === "frame-top-plate"));
  assert.ok(frames.some((part) => part.label === "Bottom plate p1" && part.category === "frame-bottom-plate"));
  assert.ok(frames.some((part) => part.label === "Ribbon plate p3" && part.category === "frame-ribbon-plate"));
  const noggins = frames.filter((part) => part.category === "frame-noggin");
  const elevations = noggins.map((part) => {
    const ys = part.positions.filter((_value, index) => index % 3 === 1);
    return [Math.min(...ys), Math.max(...ys)];
  });
  assert.equal(elevations.length, 6);
  assert.notDeepEqual(elevations[0], elevations[1]);
  assert.ok(Math.abs((elevations[0]![0] - elevations[1]![1]) - 0.045) < 1e-9, "adjacent blocks leave a visible gap around the shared row centreline");
  for (const part of frames) {
    assert.equal(part.evidenceState, "inferred");
    assert.equal(part.sourceRefs[0]!.page, 1);
    assert.match(part.sourceRefs[0]!.note, new RegExp(PLAN_SHA));
  }
  assert.equal(outcome.framed.scene.source.sha256, PLAN_SHA);
  assert.ok(outcome.framed.scene.assumptions.at(-1)!.includes("upper member is the ribbon plate"));
  assert.ok(outcome.framed.scene.assumptions.at(-1)!.includes("alternates nogging heights"));
});

test("a merged wall run keeps every contributing source wall reference on each generated member", async () => {
  const scene = syntheticScene(true);
  const run = runsFromTrace(scene).runs[0]!;
  assert.deepEqual(run.pieceIds, ["synthetic-wall", "synthetic-wall-2"]);
  assert.deepEqual(run.refs.map((entry) => entry.id), ["synthetic-wall", "synthetic-wall-2"]);
  const outcome = await frameTrace(scene, researchedFramingDefaults(), async (request) => resultFor(request));
  const framePart = outcome.framed.scene.objects.find((part) => part.category === "frame-stud")!;
  assert.equal(framePart.sourceRefs.length, 2);
  assert.ok(framePart.sourceRefs.some((ref) => ref.note.includes("traced wall synthetic-wall")));
  assert.ok(framePart.sourceRefs.some((ref) => ref.note.includes("traced wall synthetic-wall-2")));
});

test("a counted result with omitted geometry is refused instead of shown as an incomplete frame", async () => {
  await assert.rejects(
    frameTrace(syntheticScene(), researchedFramingDefaults(), async (request) => resultFor(request, true)),
    /omitted their geometry/,
  );
});
