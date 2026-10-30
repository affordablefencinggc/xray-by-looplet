import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { test } from "node:test";
import { researchedFramingDefaults } from "./framingDefaults.ts";
import { parseSourceBuilding, type SourceBuilding } from "./sourceBuilding.ts";
import { KING_STUDS_PER_SIDE, junctionOnOpeningStuds } from "./framingJunctions.ts";
import { ENGINEERED_LINTEL_DEPTH_M, LINTEL_SPAN_TABLE, lintelDepthM } from "./framingLintels.ts";
import { assertWithinFramingLimit, boxMesh, dropJunctionsOnOpenings, frameTrace, FramingTooLarge, framingBatches, NothingFramed, notFramedThroughText, runsFromTrace, splitTallOpenings } from "./traceFraming.ts";
import { STUD_SIZES, WALL_FRAMING_REQUEST_SCHEMA, WallFramingError, type WallFramingRequest, type WallFramingResult } from "./wallFraming.ts";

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
  const studDepth = request.studSize === "90x45" ? 0.09 : 0.07;
  const centre = request.studSize === "90x45" ? 0.6 : 0.45;
  const bays = Math.ceil(wall.lengthM / centre - 1e-9);
  const last = wall.lengthM - studDepth / 2;
  const xs = Array.from({ length: bays + 1 }, (_, i) => Math.min(Math.max(i * centre, studDepth / 2), last));
  const far = [studDepth / 2];
  for (let at = centre / 2; at < wall.lengthM - 1e-9; at += centre) far.push(Math.min(Math.max(at, studDepth / 2), last));
  far.push(last);
  const faceRows = [{ face: "near" as const, xs }, { face: "far" as const, xs: far }];
  const parts: WallFramingResult["walls"][number]["components"] = [];
  const add = (id: string, kind: "plate" | "stud" | "noggin", x0M: number, x1M: number, z0M: number, z1M: number, face: "near" | "far" | "both") => {
    parts.push({ id, kind, x0M, x1M, z0M, z1M, lengthM: kind === "stud" ? z1M - z0M : x1M - x0M, face });
  };
  add("p1", "plate", 0, wall.lengthM, -thickness, 0, "both");
  add("p2", "plate", 0, wall.lengthM, request.heightM, request.heightM + thickness, "both");
  add("p3", "plate", 0, wall.lengthM, request.heightM + thickness, request.heightM + 2 * thickness, "both");
  let studIndex = 0, nogginIndex = 0;
  const row = request.heightM / 2;
  for (const { face, xs: faceXs } of faceRows) {
    faceXs.forEach((x) => add(`s${++studIndex}`, "stud", x - studDepth / 2, x + studDepth / 2, 0, request.heightM, face));
    for (let i = 0; i < faceXs.length - 1; i++) {
      const upper = i % 2 === 0;
      const z0 = row - thickness / 2 + (upper ? thickness : -thickness);
      add(`n${++nogginIndex}`, "noggin", faceXs[i]! + studDepth / 2, faceXs[i + 1]! - studDepth / 2, z0, z0 + thickness, face);
    }
  }
  const count = (kind: string) => parts.filter((part) => part.kind === kind).length;
  return {
    schema: "xray.wall-framing/v2", status: "recipe-estimate",
    recipe: {
      name: "synthetic-wall-recipe", defaultsDate: "synthetic", heightM: request.heightM, studSize: request.studSize,
      studCentreM: centre, studThicknessM: thickness, centreRule: "synthetic", doubleTopPlate: request.doubleTopPlate,
      staggerStuds: request.staggerStuds,
      staggerNoggings: request.staggerNoggings, noggingRows: request.noggingRows, kerfM: request.kerfM,
      stockLengthsM: [2.4, 3.6, 6], cornerStuds: 2, junctionStuds: 2, fullHeightStudsPerSide: 1,
    },
    tags: { plate: "p", stud: "s", noggin: "n" },
    walls: [{ id: wall.id, label: wall.label, lengthM: wall.lengthM, frameDepthM: wall.frameDepthM, corners: [], junctions: [], openings: [], rows: [], components: parts, componentsOmitted }],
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

test("the traced run keeps the source page and builds requests with the fixed framing rules", () => {
  const scene = syntheticScene();
  const traced = runsFromTrace(scene);
  assert.equal(traced.runs.length, 1);
  assert.equal(traced.runs[0]!.ref.page, 1);
  const defaults = researchedFramingDefaults();
  const batches = framingBatches(traced.runs, traced.wallHeightM, defaults);
  assert.equal(batches.length, 1);
  assert.ok(batches[0]!.request.schema === WALL_FRAMING_REQUEST_SCHEMA);
  assert.equal(batches[0]!.request.doubleTopPlate, true);
  assert.equal(batches[0]!.request.staggerStuds, true);
  assert.equal(batches[0]!.request.staggerNoggings, true);
  assert.equal(batches[0]!.request.walls[0]!.frameDepthM, 0.14);
  assert.equal(batches[0]!.request.heightM, 2.565);
  assert.throws(
    () => framingBatches(traced.runs, traced.wallHeightM, { ...defaults, doubleTopPlate: false }),
    /fixed framing rules/,
  );
  assert.throws(
    () => framingBatches(traced.runs, traced.wallHeightM, { ...defaults, staggerStuds: false }),
    /fixed framing rules/,
  );
  assert.throws(
    () => framingBatches(traced.runs, traced.wallHeightM, { ...defaults, staggerNoggings: false }),
    /fixed framing rules/,
  );
});

/** Two wall pieces with a 1.5 m gap between them (x 1.0 to 2.5) and one opening object in it whose header sits from `headM` to the top of the wall. */
function sceneWithOpening(opening: Record<string, unknown> | undefined, headM = 2.1): SourceBuilding {
  const piece = (id: string, x0: number, x1: number) => ({ id, category: "wall" as const, label: id, ...boxMesh(x0, 0, 0, x1, 2.7, 0.09), material: "wall", sourceRefs: [sourceRef], evidenceState: "traced" as const });
  const objects = [piece("wall-a", 0, 1), piece("wall-b", 2.5, 4),
    { id: "opening-1", category: "opening" as const, label: "1500 mm opening", ...boxMesh(1, headM, 0, 2.5, 2.7, 0.09), material: "wall", sourceRefs: [sourceRef], evidenceState: "inferred" as const, ...(opening ? { opening } : {}) }];
  return parseSourceBuilding({
    schema: "xray.source-building/v1", source: { name: "synthetic-plan.pdf", sha256: PLAN_SHA, pageCount: 1 }, units: "m", coordinateSystem: "Synthetic plan coordinates; metres, Y up.",
    bounds: { min: [0, 0, 0], max: [4, 2.7, 0.09] }, materials: { wall: { color: "#d5d0c5", roughness: 0.8 } }, objects, assumptions: ["Synthetic regression geometry; no customer drawing."],
    sourceSheets: [{ page: 1, title: "Synthetic page 1", width: 100, height: 100, role: "plan" }],
    summary: { wallRuns: 2, openings: 1, roofFaces: 0, objects: objects.length, visibleNamedRooms: 0, method: "synthetic test", status: "synthetic" },
  });
}
const tagged = (kind: "door" | "window", headMm: number, sillMm: number) => ({ kind, source: "tag", widthMm: 1500, headMm, sillMm });
const framedOpening = (scene: SourceBuilding) => {
  const traced = runsFromTrace(scene);
  return { run: traced.runs[0]!.openings[0]!, request: framingBatches(traced.runs, traced.wallHeightM, researchedFramingDefaults())[0]!.request.walls[0]!.openings![0]! };
};

test("an opening the trace sized from its tag is framed with that head and sill", () => {
  const window = framedOpening(sceneWithOpening(tagged("window", 2040, 840), 2.04));
  assert.deepEqual([window.run.headM, window.run.sillM], [2.04, 0.84]);
  assert.deepEqual([window.request.headM, window.request.sillM], [2.04, 0.84]);
  const door = framedOpening(sceneWithOpening(tagged("door", 2040, 0), 2.04));
  assert.deepEqual([door.request.headM, door.request.sillM], [2.04, 0]);
});

test("a window sill the framing rules cannot take is raised to 300 mm, and an opening with no tag keeps the head the trace assumed and no sill", () => {
  assert.equal(framedOpening(sceneWithOpening(tagged("window", 2040, 240), 2.04)).request.sillM, 0.3);
  const bare = framedOpening(sceneWithOpening(undefined, 2.1));
  assert.deepEqual([bare.request.headM, bare.request.sillM], [2.1, 0]);
});

/** The synthetic wall twice, one floor above the other (3 m apart), as a scene of stacked floors: the same line on both. */
function stackedScene(): SourceBuilding {
  const wall = (id: string, storey: string, y: number, page: number) => ({
    id, category: "wall" as const, label: id, ...boxMesh(0, y, 0, 3.6, y + 2.7, 0.09), material: "wall", sourceRefs: [{ ...sourceRef, page }], evidenceState: "traced" as const, storey,
  });
  const objects = [wall("floor1-wall-h-1", "floor1", 0, 1), wall("floor2-wall-h-1", "floor2", 3, 2)];
  return parseSourceBuilding({
    schema: "xray.source-building/v1", source: { name: "synthetic-plan.pdf", sha256: PLAN_SHA, pageCount: 2 }, units: "m", coordinateSystem: "Synthetic plan coordinates; metres, Y up.",
    bounds: { min: [0, 0, 0], max: [3.6, 5.7, 0.09] }, materials: { wall: { color: "#d5d0c5", roughness: 0.8 } }, objects, assumptions: ["Synthetic regression geometry; no customer drawing."],
    storeys: [{ id: "floor1", label: "Ground floor", elevation: 0 }, { id: "floor2", label: "First floor", elevation: 3 }],
    sourceSheets: [{ page: 1, title: "Synthetic page 1", width: 100, height: 100, role: "plan" }, { page: 2, title: "Synthetic page 2", width: 100, height: 100, role: "plan" }],
    summary: { wallRuns: 2, openings: 0, roofFaces: 0, objects: 2, visibleNamedRooms: 0, method: "synthetic test", status: "synthetic", floors: 2 },
  });
}

/** The synthetic wall plus a second wall turned `angleDeg` about its corner, as the trace reads a wall drawn at another angle than the plan's own. */
function sceneWithAngledWall(angleDeg: number): SourceBuilding {
  const base = syntheticScene();
  const mesh = boxMesh(5, 0, 5, 8.6, 2.7, 5.09);
  const c = Math.cos((angleDeg * Math.PI) / 180), s = Math.sin((angleDeg * Math.PI) / 180);
  const positions = mesh.positions.map((value, index) => {
    if (index % 3 === 1) return value;
    const x = mesh.positions[index - (index % 3)]! - 5, z = mesh.positions[index - (index % 3) + 2]! - 5;
    return Math.round(((index % 3 === 0 ? 5 + x * c - z * s : 5 + x * s + z * c)) * 1000) / 1000;
  });
  const angled = { id: "angled1-wall-h-1", category: "wall" as const, label: "3600 mm wall", positions, indices: mesh.indices, material: "wall", sourceRefs: [sourceRef], evidenceState: "traced" as const, angleDeg };
  return parseSourceBuilding({ ...base, bounds: { min: [0, 0, 0], max: [9, 2.7, 9] }, objects: [...base.objects, angled], summary: { ...base.summary, wallRuns: 2, objects: 2, angledWalls: 1, angles: [angleDeg] } });
}

test("a wall drawn at another angle is shown as traced and never framed, and the framing says how many were left", async () => {
  const scene = sceneWithAngledWall(30);
  const traced = runsFromTrace(scene);
  assert.equal(traced.runs.length, 1, "only the wall square to the plan's axes is a run");
  assert.equal(traced.angledWalls, 1);
  assert.deepEqual(traced.runs[0]!.pieceIds, ["synthetic-wall"]);
  assert.deepEqual(traced.unframed, [], "an angled wall is not also listed as a wall that could not be framed: its box is not a thick wall");
  const outcome = await frameTrace(scene, researchedFramingDefaults(), async (request) => resultForAll(request));
  assert.ok(outcome.notes.some((note) => note.text === "1 wall is drawn at another angle than the rest of the plan and is shown as traced, not framed: the framing builds walls square to the plan's axes."), JSON.stringify(outcome.notes));
  const alone = await frameTrace(syntheticScene(), researchedFramingDefaults(), async (request) => resultForAll(request));
  assert.equal(outcome.framed.parts, alone.framed.parts, "the angled wall adds no framing members");
  assert.ok(outcome.framed.scene.objects.some((part) => part.id === "angled1-wall-h-1"), "the angled wall is still in the model");
  const material = (id: string) => outcome.framed.scene.objects.find((part) => part.id === id)?.material;
  assert.deepEqual([material("synthetic-wall"), material("angled1-wall-h-1")], ["wall-ghost", "wall"], "the framed wall fades so its members show; the wall that was not framed stays solid");
  assert.ok(!alone.notes.some((note) => /another angle/.test(note.text)), "a plan with none says nothing about them");
});

/** The synthetic framer, one wall at a time, with the member tags kept apart between walls (the real engine numbers the members of a request as one running series). */
function resultForAll(request: WallFramingRequest): WallFramingResult {
  const results = request.walls.map((wall, index) => {
    const one = resultFor({ ...request, walls: [wall] });
    one.walls[0]!.components = one.walls[0]!.components.map((part) => ({ ...part, id: `${part.id}-${index}` }));
    return one;
  });
  return { ...results[0]!, walls: results.flatMap((result) => result.walls) };
}

test("a scene of stacked floors is framed one floor at a time: each floor's walls stand on that floor, belong to its storey and never join the floor below", async () => {
  const scene = stackedScene();
  const traced = runsFromTrace(scene);
  assert.equal(traced.runs.length, 2, "the two floors' walls share a line but are not one wall run");
  assert.deepEqual(traced.runs.map((run) => [run.pieceIds, run.storey, run.baseM, run.level]), [[["floor1-wall-h-1"], "floor1", 0, "ground"], [["floor2-wall-h-1"], "floor2", 3, "upper"]]);
  assert.match(traced.runs[0]!.label, /^Ground floor · Wall run 1 /);
  assert.match(traced.runs[1]!.label, /^First floor · Wall run 2 /);
  const outcome = await frameTrace(scene, researchedFramingDefaults(), async (request) => resultForAll(request));
  assert.ok(!outcome.notes.some((note) => /ground floor is framed/.test(note.text)), "nothing is left unframed on an upper floor");
  const frames = outcome.framed.scene.objects.filter((part) => part.category.startsWith("frame-"));
  const onFloor = (storey: string) => frames.filter((part) => part.storey === storey);
  assert.ok(onFloor("floor1").length > 0 && onFloor("floor1").length === onFloor("floor2").length, "each floor has the same members: the walls are the same");
  assert.ok(onFloor("floor1").every((part) => part.level === "ground") && onFloor("floor2").every((part) => part.level === "upper"));
  const lowest = (storey: string) => Math.min(...onFloor(storey).flatMap((part) => part.positions.filter((_v, i) => i % 3 === 1)));
  const highest = (storey: string) => Math.max(...onFloor(storey).flatMap((part) => part.positions.filter((_v, i) => i % 3 === 1)));
  assert.ok(lowest("floor1") >= 0 && highest("floor1") < 3, "the ground floor's members stay below the first floor");
  assert.ok(lowest("floor2") >= 3 && highest("floor2") < 6, "the first floor's members stand on the first floor, one level height up");
});

test("a window or door head on an upper floor is measured from that floor, not from the ground", () => {
  const upperWithOpening = (headAboveFloor: number) => {
    const base = stackedScene();
    const wall = (id: string, x0: number, x1: number) => ({ id, category: "wall" as const, label: id, ...boxMesh(x0, 3, 0, x1, 5.7, 0.09), material: "wall", sourceRefs: [{ ...sourceRef, page: 2 }], evidenceState: "traced" as const, storey: "floor2" });
    const gap = { id: "floor2-opening-1", category: "opening" as const, label: "opening", ...boxMesh(1, 3 + headAboveFloor, 0, 2.5, 5.7, 0.09), material: "wall", sourceRefs: [{ ...sourceRef, page: 2 }], evidenceState: "inferred" as const, storey: "floor2" };
    return parseSourceBuilding({ ...base, objects: [base.objects[0]!, wall("floor2-wall-a", 0, 1), wall("floor2-wall-b", 2.5, 3.6), gap], summary: { ...base.summary, objects: 4 } });
  };
  const run = runsFromTrace(upperWithOpening(2.1)).runs.find((entry) => entry.storey === "floor2")!;
  assert.equal(run.openings.length, 1);
  assert.ok(Math.abs(run.openings[0]!.headM - 2.1) < 1e-6, `2.1 m above the first floor, not 5.1 m above the ground (got ${run.openings[0]!.headM})`);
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
  const studs = frames.filter((part) => part.category === "frame-stud");
  const nearStud = studs.find((part) => part.id === "s1")!;
  const nearSecondStud = studs.find((part) => part.id === "s2")!;
  const farStud = studs.find((part) => part.id === "s8")!;
  const farSecondStud = studs.find((part) => part.id === "s9")!;
  const nearX = nearStud.positions.filter((_value, index) => index % 3 === 0);
  const nearSecondX = nearSecondStud.positions.filter((_value, index) => index % 3 === 0);
  const farSecondX = farSecondStud.positions.filter((_value, index) => index % 3 === 0);
  const nearZ = nearStud.positions.filter((_value, index) => index % 3 === 2);
  const farZ = farStud.positions.filter((_value, index) => index % 3 === 2);
  assert.ok(Math.abs((Math.max(...nearX) - Math.min(...nearX)) - 0.09) < 1e-9, "90 mm timber depth runs along the wall");
  assert.ok(Math.abs(((Math.min(...nearSecondX) + Math.max(...nearSecondX)) / 2) - ((Math.min(...farSecondX) + Math.max(...farSecondX)) / 2) - 0.3) < 1e-9, "the far stud face is staggered by half the 600 mm centre along the wall");
  assert.ok(Math.abs(((Math.min(...farZ) + Math.max(...farZ)) / 2) - ((Math.min(...nearZ) + Math.max(...nearZ)) / 2) - 0.095) < 1e-9, "faces are separate and offset across the plate");
  assert.ok(outcome.framed.scene.bounds.min[2] < scene.bounds.min[2], "inferred framing widens the declared scene bounds");
  const noggins = frames.filter((part) => part.category === "frame-noggin");
  const elevations = noggins.map((part) => {
    const ys = part.positions.filter((_value, index) => index % 3 === 1);
    return [Math.min(...ys), Math.max(...ys)];
  });
  assert.equal(elevations.length, 13);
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

test("a sheet with more walls than one framing request can carry is refused in plain words, before anything is sent", () => {
  const batch = (walls: number) => ({ stud: "90x45", runIds: [], request: { walls: Array.from({ length: walls }, () => ({})) } }) as never;
  assert.doesNotThrow(() => assertWithinFramingLimit([batch(500), batch(40)]));
  let thrown: unknown;
  try {
    assertWithinFramingLimit([batch(40), batch(722)]);
  } catch (error) {
    thrown = error;
  }
  assert.ok(thrown instanceof FramingTooLarge);
  const message = (thrown as FramingTooLarge).message;
  assert.match(message, /722 wall runs/);
  assert.match(message, /at most 500/);
  assert.match(message, /3D plan model is not affected/);
  assert.doesNotMatch(message, /expected array|Too big|inputs cannot be used/);
  assert.doesNotMatch(message, /\.\s*$/, "no trailing full stop: the screen adds its own");
});

test("when no wall can be framed the message carries the engine's reason for each refusal, not just the fact", async () => {
  const refuse = async () => {
    throw new WallFramingError("Wall 1: A junction at 2.2 m falls on the studs of Opening 1; move one of them.", "refused");
  };
  await assert.rejects(frameTrace(syntheticScene(), researchedFramingDefaults(), refuse), (error: unknown) => {
    const text = (error as Error).message;
    return /No wall in this trace could be framed\./.test(text) && /A junction at 2\.2 m falls on the studs of Opening 1/.test(text);
  });
});

test("the over-limit message explains a plan line that counts more walls than the largest stud-size group", () => {
  const batch = (walls: number) => ({ stud: "90x45", runIds: [], request: { walls: Array.from({ length: walls }, () => ({})) } }) as never;
  let thrown: unknown;
  try {
    assertWithinFramingLimit([batch(536), batch(186)], 722);
  } catch (error) {
    thrown = error;
  }
  assert.ok(thrown instanceof FramingTooLarge);
  const message = (thrown as FramingTooLarge).message;
  assert.match(message, /This sheet has 722 wall runs\./);
  assert.match(message, /one stud size at a time/);
  assert.match(message, /largest group here has 536/);
  assert.match(message, /at most 500/);
});

// ---- an opening taller than the wall leaves room for ---------------------------------------------------------------------------------------------------

/** The engine's own lintel table (engine/python/xray/assemblies.py), read from its source so this test never trusts a copy: [max span m, depth m] rows and the depth past the table. */
const PYTHON_ASSEMBLIES = readFileSync(new URL("../../engine/python/xray/assemblies.py", import.meta.url), "utf8");
const PYTHON_LINTEL_ROWS = [...(/"lintel_span_table":\s*\(([\s\S]*?)\),\s*\n\s*"engineered_lintel_depth_m"/.exec(PYTHON_ASSEMBLIES)?.[1] ?? "")
  .matchAll(/\(([\d.]+),\s*([\d.]+),\s*"([A-Za-z0-9_]+)"\)/g)].map((match) => [Number(match[1]), Number(match[2])] as const);
const PYTHON_ENGINEERED_DEPTH = Number(/"engineered_lintel_depth_m":\s*([\d.]+)/.exec(PYTHON_ASSEMBLIES)?.[1]);
const PYTHON_KING_STUDS = Number(/"king_studs_per_side":\s*(\d+)/.exec(PYTHON_ASSEMBLIES)?.[1]);
const pythonLintel = (widthM: number) => PYTHON_LINTEL_ROWS.find(([span]) => widthM <= span + 1e-9)?.[1] ?? PYTHON_ENGINEERED_DEPTH;

/** A framer that refuses what the engine refuses (wall_frame.validate_openings: a head plus its lintel above the studs), as /api/wall-framing does with HTTP 422, and records every request. */
function strictFramer() {
  const sent: WallFramingRequest[] = [];
  let refusals = 0;
  const framer = async (request: WallFramingRequest) => {
    sent.push(request);
    request.walls.forEach((wall, index) => {
      for (const opening of wall.openings ?? []) {
        const depth = pythonLintel(opening.widthM);
        if (opening.headM + depth > request.heightM + 1e-9) {
          refusals += 1;
          throw new WallFramingError(`Wall ${index + 1}: ${opening.label}: its head (${opening.headM} m) plus a ${depth * 1000} mm lintel is taller than the ${request.heightM} m wall; lower the head or raise the wall height.`, "refused");
        }
      }
      // wall_frame.validate_openings, read from the Python source below: a junction within an opening's jack and king studs (and half a stud beyond) is refused
      const stud = request.studSize === "90x45" ? 0.09 : 0.07;
      for (const opening of wall.openings ?? []) {
        const zone = (opening.jacksPerSide + PYTHON_KING_STUDS) * stud;
        for (const at of wall.junctions ?? []) {
          if (opening.atM - zone - stud / 2 <= at && at <= opening.atM + opening.widthM + zone + stud / 2) {
            refusals += 1;
            throw new WallFramingError(`Wall ${index + 1}: A junction at ${at} m falls on the studs of ${opening.label}; move one of them.`, "refused");
          }
        }
      }
    });
    const result = resultForAll(request);
    // the engine answers each wall with the openings it framed
    return { ...result, walls: result.walls.map((wall, index) => ({ ...wall, openings: (request.walls[index]!.openings ?? []).map((opening) => ({ ...opening })) })) };
  };
  return { framer, sent, refusals: () => refusals };
}

/** One 7 m wall (2.7 m high, 90 mm thick) in three traced pieces: a 3.0 m roller door tagged "30-30roller door" from 1.5 to 4.5 m, its head at 2600 mm (100 mm under the wall's top,
 * as the trace caps a door taller than the walls), and a 1.2 m window from 5.2 to 6.4 m (head 2100, sill 900). Synthetic only. */
function sceneWithTallDoor(): SourceBuilding {
  const piece = (id: string, x0: number, x1: number) => ({ id, category: "wall" as const, label: id, ...boxMesh(x0, 0, 0, x1, 2.7, 0.09), material: "wall", sourceRefs: [sourceRef], evidenceState: "traced" as const });
  const gap = (id: string, label: string, x0: number, x1: number, headM: number, opening: Record<string, unknown>) =>
    ({ id, category: "opening" as const, label, ...boxMesh(x0, headM, 0, x1, 2.7, 0.09), material: "wall", sourceRefs: [sourceRef], evidenceState: "inferred" as const, opening });
  const objects = [
    piece("wall-a", 0, 1.5), piece("wall-b", 4.5, 5.2), piece("wall-c", 6.4, 7),
    gap("opening-roller", "3000 mm door", 1.5, 4.5, 2.6, { kind: "door", source: "tag", widthMm: 3000, headMm: 2600, sillMm: 0, statedWidthMm: 3000, statedHeightMm: 3000, tag: "30-30roller door" }),
    gap("opening-window", "1200 mm window", 5.2, 6.4, 2.1, { kind: "window", source: "tag", widthMm: 1200, headMm: 2100, sillMm: 900 }),
  ];
  return parseSourceBuilding({
    schema: "xray.source-building/v1", source: { name: "synthetic-plan.pdf", sha256: PLAN_SHA, pageCount: 1 }, units: "m", coordinateSystem: "Synthetic plan coordinates; metres, Y up.",
    bounds: { min: [0, 0, 0], max: [7, 2.7, 0.09] }, materials: { wall: { color: "#d5d0c5", roughness: 0.8 } }, objects, assumptions: ["Synthetic regression geometry; no customer drawing."],
    sourceSheets: [{ page: 1, title: "Synthetic page 1", width: 100, height: 100, role: "plan" }],
    summary: { wallRuns: 3, openings: 2, roofFaces: 0, objects: objects.length, visibleNamedRooms: 0, method: "synthetic test", status: "synthetic" },
  });
}

const alongX = (part: SourceBuilding["objects"][number]) => {
  const xs = part.positions.filter((_value, index) => index % 3 === 0);
  return [Math.min(...xs), Math.max(...xs)] as const;
};

test("an opening whose head and lintel are taller than the wall is never sent: the wall is framed either side of it and the opening is named, with no refusal (no HTTP 422)", async () => {
  const scene = sceneWithTallDoor();
  const { framer, sent, refusals } = strictFramer();
  const outcome = await frameTrace(scene, researchedFramingDefaults(), framer);

  // Nothing the engine would refuse is ever asked of it: no refusal, so no HTTP 422 and no "Failed to load resource" in the browser.
  assert.equal(refusals(), 0, `the framing request carried an opening the engine refuses: ${JSON.stringify(sent.map((request) => request.walls.map((wall) => wall.openings)))}`);
  for (const request of sent) {
    assert.equal(request.heightM, 2.565, "the wall is not raised: the studs stay 2.7 m less the three plates");
    for (const wall of request.walls) for (const opening of wall.openings ?? []) {
      assert.ok(opening.headM + pythonLintel(opening.widthM) <= request.heightM + 1e-9, `${wall.label}: ${opening.label} (head ${opening.headM} m, ${opening.widthM} m wide) was sent`);
    }
  }
  assert.ok(sent.some((request) => request.walls.some((wall) => (wall.openings ?? []).some((opening) => opening.widthM === 1.2 && opening.headM === 2.1 && opening.sillM === 0.9))), "the window in the same wall is still framed as drawn");

  // The wall is framed either side of the door and never through it.
  const frames = outcome.framed.scene.objects.filter((part) => part.category.startsWith("frame-"));
  assert.ok(frames.length > 0);
  const through = frames.filter((part) => { const [x0, x1] = alongX(part); return x1 > 1.5 + 0.001 && x0 < 4.5 - 0.001; });
  assert.deepEqual(through.map((part) => part.label), [], "no plate, stud, noggin or lintel stands in or spans the roller door");
  const before = frames.filter((part) => alongX(part)[1] <= 1.5 + 0.001), after = frames.filter((part) => alongX(part)[0] >= 4.5 - 0.001);
  assert.ok(before.length > 0 && after.length > 0, "both sides of the door are framed");
  assert.equal(before.length + after.length, frames.length);
  assert.equal(outcome.counts.runs, 1, "one traced wall run, framed in two parts");
  assert.equal(outcome.counts.openings, 1, "the window is the one opening framed");
  assert.equal(outcome.counts.parts, frames.length);

  // The panel names the opening: which one, its head, the wall height, the lintel, that it was not framed through, and the parts either side.
  const named = outcome.notes.filter((note) => note.text.includes("30-30roller door"));
  assert.equal(named.length, 1, JSON.stringify(outcome.notes));
  const text = named[0]!.text;
  assert.equal(named[0]!.level, "warning");
  assert.match(text, /opening-roller/);
  assert.match(text, /head (is )?2600 mm/);
  assert.match(text, /290 mm lintel/);
  assert.match(text, /2565 mm/);
  assert.match(text, /2700 mm wall/);
  assert.match(text, /not framed through/);
  const sides = /(\d+) parts on one side and (\d+) on the other/.exec(text);
  assert.ok(sides, text);
  assert.deepEqual([Number(sides![1]), Number(sides![2])], [before.length, after.length], "the counts said are the parts built either side");
  assert.ok(!outcome.notes.some((note) => /framed without its openings|refused it/.test(note.text)), "the wall is not framed straight through the door, and nothing was refused");

  // The framing's own record says it too, and the wall keeps its traced height.
  assert.ok(outcome.framed.scene.assumptions.some((line) => line.includes("30-30roller door") && /not framed through/.test(line)), "the framed model's record names the opening");
  const walls = outcome.framed.scene.objects.filter((part) => part.category === "wall");
  assert.ok(walls.every((part) => Math.max(...part.positions.filter((_value, index) => index % 3 === 1)) === 2.7), "the traced walls stay 2.7 m high");
});

test("the browser's lintel table is the engine's: every row, the depth past the table, and the depth picked at and around each span", () => {
  assert.ok(PYTHON_LINTEL_ROWS.length >= 5, "the Python table was read");
  assert.deepEqual(LINTEL_SPAN_TABLE.map(([span, depth]) => [span, depth]), PYTHON_LINTEL_ROWS);
  assert.equal(ENGINEERED_LINTEL_DEPTH_M, PYTHON_ENGINEERED_DEPTH);
  for (const width of [0.3, 0.87, 1.2, 1.2001, 1.5, 1.8, 2.4, 2.822, 3, 3.316, 3.6, 4.8, 4.801, 6, 12]) assert.equal(lintelDepthM(width), pythonLintel(width), `${width} m`);
});

test("a wall divided at a tall opening keeps each corner, junction and other opening on the part it falls in, and a side with under 100 mm of wall is said, not framed", () => {
  const defaults = researchedFramingDefaults();
  const traced = runsFromTrace(sceneWithTallDoor());
  const run = { ...traced.runs[0]!, corners: ["start", "end"] as ("start" | "end")[], junctions: [0.8, 2, 6] };
  const { runs, notFramedThrough } = splitTallOpenings([run], traced.wallHeightM, defaults);
  assert.deepEqual(runs.map((part) => [part.id, part.partOf, round(part.a), round(part.b), part.corners, part.junctions, part.openings.map((o) => [o.id, o.atM])]), [
    ["run-1-part-1", "run-1", 0, 1.5, ["start"], [0.8], []],
    ["run-1-part-2", "run-1", 4.5, 7, ["end"], [1.5], [["opening-window", 0.7]]],
  ]);
  assert.equal(notFramedThrough.length, 1);
  assert.deepEqual({ ...notFramedThrough[0]! }, {
    id: "opening-roller", name: "opening-roller", runId: "run-1", runName: "Wall run 1", widthM: 3, headM: 2.6, lintelM: 0.29, studHeightM: 2.565, wallHeightM: 2.7,
    sides: ["run-1-part-1", "run-1-part-2"], junctionsInside: 1,
  });
  assert.match(notFramedThroughText(notFramedThrough[0]!, () => 12), /Another wall meets this one inside the opening's width; no junction studs were added there\./);

  // the same door at the very start of the wall: 50 mm before it is too short to frame
  const atStart = { ...run, openings: run.openings.map((o) => (o.id === "opening-roller" ? { ...o, atM: 0.05 } : o)) };
  const started = splitTallOpenings([atStart], traced.wallHeightM, defaults);
  assert.deepEqual(started.runs.map((part) => [round(part.a), round(part.b), part.corners]), [[3.05, 7, ["end"]]]);
  assert.deepEqual(started.notFramedThrough[0]!.sides, [null, "run-1-part-1"]);
  const text = notFramedThroughText(started.notFramedThrough[0]!, () => 20);
  assert.match(text, /none \(under 100 mm of wall there\) on one side and 20 parts on the other/);

  // a wall whose openings all fit is passed on untouched
  const ordinary = runsFromTrace(sceneWithOpening(tagged("door", 2040, 0), 2.04));
  const kept = splitTallOpenings(ordinary.runs, ordinary.wallHeightM, defaults);
  assert.deepEqual(kept, { runs: ordinary.runs, notFramedThrough: [] });
  // the edge: a head whose lintel just reaches the studs is framed; one millimetre more is not
  const at = (headMm: number) => splitTallOpenings(runsFromTrace(sceneWithOpening(tagged("door", headMm, 0), headMm / 1000)).runs, 2.7, defaults).notFramedThrough.length;
  assert.deepEqual([at(2375), at(2376)], [0, 1], "1.5 m takes a 190 mm lintel: 2375 + 190 = 2565 fits the studs, 2376 does not");
});

const round = (value: number) => Math.round(value * 1000) / 1000;

// ---- a wall that meets another wall inside an opening's jack and king studs -----------------------------------------------------------------------------

const PYTHON_WALL_FRAME = readFileSync(new URL("../../engine/python/xray/wall_frame.py", import.meta.url), "utf8");
const PYTHON_PROTOCOL = readFileSync(new URL("../../engine/python/xray/wall_framing_protocol.py", import.meta.url), "utf8");

/** A 4 m wall (2.7 m high, `t` thick: 0.09 frames as 90x45, 0.07 as 70x35) with a 1.5 m opening from 1.0 to 2.5 m, and a wall of the same thickness meeting it from the front at each x in `meets`. */
function sceneWithMeetingWalls(t: 0.09 | 0.07, meets: readonly number[]): SourceBuilding {
  const piece = (id: string, x0: number, x1: number) => ({ id, category: "wall" as const, label: id, ...boxMesh(x0, 0, 0, x1, 2.7, t), material: "wall", sourceRefs: [sourceRef], evidenceState: "traced" as const });
  const crossing = (x: number) => ({ id: `meet-${x}`, category: "wall" as const, label: `meet-${x}`, ...boxMesh(x - t / 2, 0, t, x + t / 2, 2.7, 3), material: "wall", sourceRefs: [sourceRef], evidenceState: "traced" as const });
  const objects = [piece("wall-a", 0, 1), piece("wall-b", 2.5, 4), ...meets.map(crossing),
    { id: "opening-1", category: "opening" as const, label: "1500 mm opening", ...boxMesh(1, 2.1, 0, 2.5, 2.7, t), material: "wall", sourceRefs: [sourceRef], evidenceState: "inferred" as const }];
  return parseSourceBuilding({
    schema: "xray.source-building/v1", source: { name: "synthetic-plan.pdf", sha256: PLAN_SHA, pageCount: 1 }, units: "m", coordinateSystem: "Synthetic plan coordinates; metres, Y up.",
    bounds: { min: [0, 0, 0], max: [4, 2.7, 3] }, materials: { wall: { color: "#d5d0c5", roughness: 0.8 } }, objects, assumptions: ["Synthetic regression geometry; no customer drawing."],
    sourceSheets: [{ page: 1, title: "Synthetic page 1", width: 100, height: 100, role: "plan" }],
    summary: { wallRuns: 2 + meets.length, openings: 1, roofFaces: 0, objects: objects.length, visibleNamedRooms: 0, method: "synthetic test", status: "synthetic" },
  });
}

test("the browser's junction rule is the engine's: the rule's lines, the king studs and the stud depths are read from the Python source", () => {
  assert.match(PYTHON_WALL_FRAME, /if a - zone - t \/ 2 <= at <= b \+ zone \+ t \/ 2:\s*\n\s*raise ValueError\(f"A junction at/, "the engine's junction test");
  assert.match(PYTHON_WALL_FRAME, /t = float\(cfg\["stud_depth_m"\]\)/);
  assert.match(PYTHON_WALL_FRAME, /return \(int\(opening\.jacks_per_side\) \+ int\(cfg\.get\("king_studs_per_side", 1\)\)\) \* float\(cfg\["stud_depth_m"\]\)/, "the zone of studs each side");
  assert.equal(KING_STUDS_PER_SIDE, PYTHON_KING_STUDS);
  for (const size of STUD_SIZES) {
    const depth = Number(new RegExp(`"${size.id}": \\{[^}]*"depthM": ([\\d.]+)`).exec(PYTHON_PROTOCOL)?.[1]);
    assert.equal(size.depthMm / 1000, depth, `${size.id} stud depth`);
  }
});

test("the junction rule agrees with the real engine at every edge: run through the Python request check at, either side of, and between the edges of each opening's studs", (t) => {
  const cases: { stud: "90x45" | "70x35"; atM: number; widthM: number; jacks: number; junction: number }[] = [];
  for (const stud of ["90x45", "70x35"] as const) {
    const depth = STUD_SIZES.find((entry) => entry.id === stud)!.depthMm / 1000;
    for (const [atM, widthM, jacks] of [[3, 0.87, 1], [2.5, 1.2, 2], [4, 3, 3], [1.2, 1.8, 3]] as const) {
      const zone = (jacks + KING_STUDS_PER_SIDE) * depth, lo = atM - zone - depth / 2, hi = atM + widthM + zone + depth / 2;
      for (const junction of [lo - 0.01, lo - 0.001, lo - 1e-9, lo, lo + 1e-9, lo + 0.001, atM, atM + widthM / 2, hi - 0.001, hi - 1e-9, hi, hi + 1e-9, hi + 0.001, hi + 0.01]) {
        if (junction >= 0 && junction <= 12) cases.push({ stud, atM, widthM, jacks, junction });
      }
    }
  }
  const request = (c: (typeof cases)[number]) => ({
    schema: WALL_FRAMING_REQUEST_SCHEMA, heightM: 2.565, studSize: c.stud, doubleTopPlate: true, staggerStuds: true, staggerNoggings: true, noggingRows: 1, kerfM: 0,
    walls: [{ id: "w", label: "w", lengthM: 12, frameDepthM: c.stud === "90x45" ? 0.14 : 0.12, junctions: [c.junction],
      openings: [{ label: "Opening 1", atM: c.atM, widthM: c.widthM, headM: 2.1, sillM: 0, jacksPerSide: c.jacks }] }],
  });
  const script = [
    "import json, sys",
    "from xray.wall_framing_protocol import parse_request, ProtocolError",
    "out = []",
    "for raw in json.load(sys.stdin):",
    "    try:",
    "        parse_request(raw); out.append('')",
    "    except ProtocolError as error:",
    "        out.append(str(error))",
    "json.dump(out, sys.stdout)",
  ].join("\n");
  const run = spawnSync(process.env.XRAY_PYTHON_EXECUTABLE || (process.platform === "win32" ? "python.exe" : "python3"), ["-B", "-c", script], {
    input: JSON.stringify(cases.map(request)), encoding: "utf8", maxBuffer: 1 << 24,
    env: { ...process.env, PYTHONPATH: [resolve("engine/python"), process.env.PYTHONPATH].filter(Boolean).join(delimiter), PYTHONIOENCODING: "utf-8" },
  });
  if (run.error || run.status !== 0) { t.skip(`the Python engine could not be run here: ${run.error?.message ?? run.stderr.slice(0, 200)}`); return; }
  const answers = JSON.parse(run.stdout) as string[];
  assert.equal(answers.length, cases.length);
  let refused = 0;
  cases.forEach((c, index) => {
    const depth = STUD_SIZES.find((entry) => entry.id === c.stud)!.depthMm / 1000;
    const engine = /A junction at/.test(answers[index]!);
    assert.equal(answers[index]!.length === 0 || engine, true, `the only refusal in this request is a junction: ${answers[index]}`);
    assert.equal(junctionOnOpeningStuds(c.junction, c.atM, c.widthM, c.jacks, depth), engine, `${c.stud} opening at ${c.atM} m, ${c.widthM} m wide, ${c.jacks} jacks, junction ${c.junction}: engine says "${answers[index]}"`);
    if (engine) refused += 1;
  });
  assert.ok(refused > 20 && refused < cases.length - 20, `both answers were exercised (${refused} of ${cases.length} refused)`);
});

test("a junction on an opening's studs is dropped alone: the opening stays framed, the other junctions stay, no request is refused, and the dropped one is named (90x45 and 70x35)", async () => {
  for (const [t, keep, drop, far] of [[0.09, 0.7, 0.85, 3.3], [0.07, 0.78, 0.9, 3.3]] as const) {
    const scene = sceneWithMeetingWalls(t, [keep, drop, far]);
    const traced = runsFromTrace(scene);
    assert.deepEqual(traced.runs.find((run) => run.axis === "x")!.junctions, [keep, drop, far], `${t} m walls: all three walls meet the run`);
    const { framer, sent, refusals } = strictFramer();
    const outcome = await frameTrace(scene, researchedFramingDefaults(), async (request) => {
      const result = await framer(request);
      return { ...result, walls: result.walls.map((wall, index) => ({ ...wall, junctions: request.walls[index]!.junctions ?? [] })) };
    });
    const size = t === 0.09 ? "90x45" : "70x35";
    assert.equal(refusals(), 0, `${size}: the engine would have refused a request: ${JSON.stringify(sent.map((request) => request.walls.map((wall) => [wall.junctions, wall.openings?.length])))}`);
    assert.deepEqual(sent.map((request) => request.studSize), [size], `${size}: one request`);
    const along = sent[0]!.walls.find((wall) => (wall.openings ?? []).length > 0)!;
    assert.deepEqual(along.junctions, [keep, far], `${size}: only the junction on the studs is left out`);
    assert.equal(along.openings!.length, 1, `${size}: the opening is still framed`);
    assert.equal(outcome.counts.junctions, 2, `${size}: the other two junctions are framed`);
    assert.equal(outcome.counts.openings, 1);
    assert.ok(!outcome.notes.some((note) => /framed without|refused it/.test(note.text)), "nothing fell back to framing a wall without its openings or junctions");
    assert.equal(outcome.droppedJunctions.length, 1);
    assert.deepEqual({ ...outcome.droppedJunctions[0]! }, { runId: "run-1", runName: "Wall run 1", atM: drop, openingId: "opening-1", openingName: "1500 mm opening", fromM: 1, toM: 2.5 });
    const named = outcome.notes.filter((note) => note.about === "junction");
    assert.equal(named.length, 1, JSON.stringify(outcome.notes));
    assert.equal(named[0]!.level, "warning");
    assert.match(named[0]!.text, new RegExp(`^Another wall meets Wall run 1 at ${drop} m, on the jack and king studs of 1500 mm opening \\(opening-1, from 1 m to 2.5 m\\)`));
    assert.match(named[0]!.text, /no junction studs were added there/);
    assert.match(named[0]!.text, /The opening is framed and the wall's other junctions are kept\.$/);
  }
});

test("a junction on the studs of an opening in the part of a divided wall is dropped and named by its place along the traced wall", () => {
  const defaults = researchedFramingDefaults();
  const traced = runsFromTrace(sceneWithTallDoor());
  const run = { ...traced.runs[0]!, junctions: [0.8, 2, 6, 6.9] };
  const split = splitTallOpenings([run], traced.wallHeightM, defaults);
  const { runs, dropped } = dropJunctionsOnOpenings(split.runs, traced.runs, traced.wallHeightM, defaults);
  // part 2 starts at 4.5 m with the window at 0.7 to 1.9 m: its studs reach from 0.475 to 2.125 m, so 6 m (1.5 m into the part) is on them; 6.9 m (2.4 m in) is not
  assert.deepEqual(runs.map((part) => [part.id, part.junctions]), [["run-1-part-1", [0.8]], ["run-1-part-2", [2.4]]]);
  assert.deepEqual(dropped.map((item) => [item.runId, item.runName, item.atM, item.openingId, item.fromM, item.toM]), [["run-1-part-2", "Wall run 1, part 2 of 2", 6, "opening-window", 5.2, 6.4]]);
});

test("a wall with no junction on any opening's studs is passed on untouched, and a junction a millimetre inside the edge of the studs is dropped and one a millimetre beyond is kept (the exact edge is the engine comparison above)", () => {
  const defaults = researchedFramingDefaults();
  const traced = runsFromTrace(sceneWithMeetingWalls(0.09, [0.7, 3.3]));
  assert.deepEqual(dropJunctionsOnOpenings(traced.runs, traced.runs, traced.wallHeightM, defaults), { runs: traced.runs, dropped: [] });
  // 90x45, a 1.5 m opening at 1.0 m with one jack each side: studs from 1.0 - 0.18 - 0.045 = 0.775 m to 2.5 + 0.225 = 2.725 m
  const at = (x: number) => dropJunctionsOnOpenings(runsFromTrace(sceneWithMeetingWalls(0.09, [x])).runs, traced.runs, traced.wallHeightM, defaults).dropped.length;
  assert.deepEqual([at(0.776), at(0.774), at(2.724), at(2.726)], [1, 0, 1, 0]);
});

test("when no wall can be framed the error is the final kind, so the screen can leave out a Retry that cannot help", async () => {
  const refuse = async () => {
    throw new WallFramingError("Wall 1: A junction at 2.2 m falls on the studs of Opening 1; move one of them.", "refused");
  };
  await assert.rejects(frameTrace(syntheticScene(), researchedFramingDefaults(), refuse), (error: unknown) => error instanceof NothingFramed);
});
