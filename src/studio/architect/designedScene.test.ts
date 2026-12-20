import { test } from "node:test";
import { surfaceMaterialKey } from './surfaceAppearance.ts';
import assert from "node:assert/strict";

test('explicit landscape materials render distinctly without changing geometry or evidence', () => {
  const p = emptyProject('landscape-materials');
  for (const [i, material] of ['Water', 'Planting', 'Concrete', 'Waterproof membrane'].entries()) {
    p.slabs.push({ id: `surface-${i}`, revision: 1, levelId: p.levels[0].id, name: material, material, points: [[i*2000,0],[i*2000+1000,0],[i*2000+1000,1000],[i*2000,1000]], offset: 0, thickness: 200 });
  }
  const before = JSON.stringify(p), scene = buildDesignedScene(p);
  assert.deepEqual(scene.objects.filter(o => o.category === 'slab').map(o => o.material), ['water', 'planting', 'slab', 'slab']);
  assert.notEqual(scene.materials.water.color, scene.materials.planting.color);
  assert.ok(scene.objects.every(o => o.evidenceState === 'inferred'));
  assert.equal(JSON.stringify(p), before);
  assert.equal(surfaceMaterialKey('  WATER  '), 'water');
});
import { createHash } from "node:crypto";
import { demonstration, emptyProject, newWall, pointInPolygon, removeEntity, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { BUILDING_CATALOG, parseSourceBuilding, type SourceBuilding } from "../sourceBuilding.ts";
import { exportIfc } from "./ifc.ts";
import { DESIGNED_MATERIALS, DESIGNED_SCENE_ID, MAX_DESIGNED_PART_INDICES, MAX_DESIGNED_PART_POSITIONS, buildDesignedScene, chunkMesh, sha256Hex } from "./designedScene.ts";
import { roofCoveringLiftMm } from "./roofClearance.ts";
import { fireStairDoorConfig, polygonArea, shaftDoorOpening, shaftWallRings, slabPolygonsWithVoids, stairFootprint, stairOpeningsByLevel, stairSteps } from "./geometry.ts";
import { distance, sub, unit } from "./model.ts";
import { primitives, projectBounds } from "./drawing.ts";

const footprint: Point[] = [[0, 0], [8000, 0], [8000, 5000], [0, 5000]];
/** One level, four walls, a door, a window, a slab and a hip roof: the smallest complete designed house. */
function house(id = "job"): ArchitectProject {
  const p = emptyProject(id), l = p.levels[0].id;
  for (let i = 0; i < 4; i++) p.walls.push(newWall(p, l, footprint[i], footprint[(i + 1) % 4]));
  p.openings.push(
    { id: "door-1", revision: 1, wallId: p.walls[0].id, tag: "D01", kind: "door", offset: 2000, width: 900, height: 2100, sill: 0, hinge: "left", swing: "in" },
    { id: "window-1", revision: 1, wallId: p.walls[1].id, tag: "W01", kind: "window", offset: 2500, width: 1800, height: 1200, sill: 900, hinge: "right", swing: "out" },
  );
  p.slabs.push({ id: "slab-1", revision: 1, levelId: l, name: "Ground slab", points: footprint, thickness: 150, offset: 0, material: "Concrete" });
  p.roofs.push({ id: "roof-1", revision: 1, levelId: l, name: "Hip roof", points: footprint, offset: 2700, eaves: 450, fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: true, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2, edges: footprint.map(() => ({ pitch: 22.5, gable: false })) });
  p.roomTags.push({ id: "room-1", revision: 1, levelId: l, point: [4000, 2500], name: "LIVING" });
  return validateProject(p);
}
const inside = (scene: SourceBuilding) => scene.objects.every(part => part.positions.every((v, i) => v >= scene.bounds.min[i % 3] && v <= scene.bounds.max[i % 3]));
const extent = (part: SourceBuilding["objects"][number], axis: number) => {
  const values = part.positions.filter((_, i) => i % 3 === axis);
  return [Math.min(...values), Math.max(...values)];
};

function stairProject() {
  const p = emptyProject("stair-opening");
  p.levels.push({ id: "upper", name: "First", elevation: 3000, height: 2700 });
  for (const level of p.levels) {
    p.slabs.push({ id: level.id + "-floor", levelId: level.id, revision: 1, name: "Floor", material: "Concrete",
      points: [[0, 0], [10000, 0], [10000, 10000], [0, 10000]], thickness: 200, offset: 0 });
  }
  p.stairs = [{ id: "flight", revision: 1, name: "Main", levelId: p.levels[0].id, toLevelId: "upper",
    layout: "straight", origin: [5000, 1000], length: 4000, width: 1000, riseMm: 3000, riserCount: 17,
    angleDeg: 90, cutUpperSlab: true }];
  return validateProject(p);
}

test("a rotated stair meets the landing exactly and only its footprint is removed from the upper floor", () => {
  const p = stairProject(), before = JSON.stringify(p);
  const scene = buildDesignedScene(p);
  const flight = scene.objects.find(part => part.id === "stair-flight")!;
  assert.deepEqual(extent(flight, 0), [4, 5]);
  assert.deepEqual(extent(flight, 2), [1, 5]);
  assert.deepEqual(extent(flight, 1), [0, 3], "rounded displayed riser heights must not accumulate");
  const floor = scene.objects.find(part => part.id === "slab-upper-floor")!;
  let topArea = 0;
  for (let i = 0; i < floor.indices.length; i += 3) {
    const [a, b, c] = floor.indices.slice(i, i + 3).map(index => floor.positions.slice(index * 3, index * 3 + 3));
    if (a[1] === 3 && b[1] === 3 && c[1] === 3)
      topArea += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
  }
  assert.equal(topArea, 96);
  assert.equal(polygonArea(slabPolygonsWithVoids(p.slabs[0], p)), 100e6);
  assert.equal(JSON.stringify(p), before);
});

test("Fit and the UP arrow follow the full rotated flight, including outside the slab", () => {
  const p = stairProject(), stair = p.stairs![0];
  stair.origin = [13000, 1000];
  assert.deepEqual(projectBounds(p).max, [13000, 10000]);
  const arrow = primitives(p, stair.levelId).filter(mark => mark.id === stair.id && mark.role === "dimension");
  assert.equal(arrow.length, 3);
  assert.deepEqual(arrow[0].points, [[12500, 1000], [12500, 5000]]);
  const wings = arrow.slice(1).map(mark => mark.points![1]);
  assert.ok(wings.every(pt => pt[1] < 5000));
  assert.ok(wings.some(pt => pt[0] < 12500) && wings.some(pt => pt[0] > 12500));
});

test("a stair only cuts an upper level, never its own or a lower level", () => {
  const p = stairProject(), stair = p.stairs![0];
  stair.toLevelId = stair.levelId;
  assert.equal(polygonArea(slabPolygonsWithVoids(p.slabs[0], p)), 100e6);
  stair.levelId = "upper";
  assert.equal(polygonArea(slabPolygonsWithVoids(p.slabs[0], p)), 100e6);
});

test("upper-floor cache input and plan void follow rotation, relocation, cut toggles and target changes", () => {
  const p = stairProject(), stair = p.stairs![0];
  const openings = () => stairOpeningsByLevel(p).get("upper") ?? [];
  const planRings = () => primitives(p, "upper").find(mark => mark.kind === "path" && mark.id === "upper-floor")!.rings!;
  const original = openings();
  assert.deepEqual(original, [[[5000, 1000], [5000, 5000], [4000, 5000], [4000, 1000]]]);
  assert.ok(pointInPolygon([4500, 3000], planRings()[1]));
  stair.angleDeg = 30;
  const rotated = openings();
  assert.notDeepEqual(rotated, original);
  assert.ok(!pointInPolygon([4500, 3000], planRings()[1]));
  assert.ok(pointInPolygon([6500, 2450], planRings()[1]));
  stair.origin = [1500, 6000];
  const moved = openings();
  assert.notDeepEqual(moved, rotated);
  assert.ok(!pointInPolygon([6500, 2450], planRings()[1]));
  assert.ok(pointInPolygon([3000, 7450], planRings()[1]));
  assert.ok(Math.abs(polygonArea(slabPolygonsWithVoids(p.slabs[1], p)) / 1e6 - 96) < 0.00001);
  stair.cutUpperSlab = false;
  assert.deepEqual(openings(), []);
  assert.equal(planRings().length, 1);
  stair.cutUpperSlab = true;
  p.levels.push({ id: "middle", name: "Mezzanine", elevation: 1500, height: 1200 });
  assert.deepEqual(openings(), moved, "an explicit destination is preserved");
  delete stair.toLevelId;
  assert.deepEqual(openings(), [], "an implicit destination moves to the next level");
  assert.deepEqual(stairOpeningsByLevel(p).get("middle"), moved);
  assert.equal(planRings().length, 1);
});

test("synchronous sha256 matches node:crypto across block and padding boundaries", () => {
  for (const text of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(63), "a".repeat(64), "a".repeat(120), "xray.designed/job/1", "ünïcode ✓ 日本"])
    assert.equal(sha256Hex(text), createHash("sha256").update(text).digest("hex"));
});

test("an empty design is refused; a designed house becomes a valid, fully inferred Model scene", () => {
  assert.throws(() => buildDesignedScene(emptyProject("job")), /no walls, slabs or roofs/);
  const p = house(), scene = buildDesignedScene(p);
  assert.deepEqual(parseSourceBuilding(structuredClone(scene)), scene);
  assert.equal(scene.summary.objects, scene.objects.length);
  assert.ok(inside(scene));
  assert.ok(scene.objects.every(part => part.evidenceState === "inferred" && part.sourceRefs.length === 1 && part.sourceRefs.every(ref => ref.evidenceState === "inferred" && ref.page === 1)));
  assert.deepEqual([...new Set(scene.objects.map(part => part.category))].sort(), ["door", "roof", "roof-trim", "slab", "wall", "window"]);
  assert.ok(scene.objects.every(part => Object.hasOwn(DESIGNED_MATERIALS, part.material)));
  assert.equal(scene.source.sha256, createHash("sha256").update(`xray.designed/${p.id}/${p.revision}`).digest("hex"));
  assert.ok(BUILDING_CATALOG.every(entry => entry.sha256 !== scene.source.sha256));
  assert.equal(scene.source.pageCount, 1);
  assert.deepEqual(scene.sourceSheets.map(sheet => sheet.image), [`/models/${DESIGNED_SCENE_ID}/source-page-1.png`]);
  assert.deepEqual(scene.storeys, [{ id: p.levels[0].id, label: "Ground", elevation: 0 }]);
  assert.ok(scene.objects.every(part => part.storey === p.levels[0].id));
  assert.equal(scene.floorElevations, undefined);
  assert.deepEqual({ ...scene.summary }, { floors: 1, wallRuns: 4, openings: 2, roofFaces: 4, objects: scene.objects.length, visibleNamedRooms: 1, method: "Designed geometry from the Architectural workspace.", status: "designed" });
  assert.ok(scene.assumptions.length >= 3 && scene.assumptions.some(line => /no source drawing/i.test(line)));
});

test("geometry follows the authored design: wall heights, hosted openings, slab and roof levels", () => {
  const proj = house();
  const scene = buildDesignedScene(proj);
  const walls = scene.objects.filter(part => part.category === "wall");
  assert.ok(walls.length >= 4 && walls.every(part => part.level === "ground"));
  for (const wall of walls) {
    const [bottom, top] = extent(wall, 1);
    assert.ok(bottom >= -0.001 && top <= 2.7001, `wall spans ${bottom}..${top}`);
  }
  const leaf = scene.objects.find(part => part.id === "door-1")!, frame = scene.objects.find(part => part.id === "door-1-frame")!;
  assert.equal(leaf.category, "door"); assert.equal(leaf.material, "leaf"); assert.equal(frame.material, "frame");
  assert.deepEqual(extent(leaf, 1).map(v => Math.round(v * 1000)), [5, 2060]);
  const glass = scene.objects.find(part => part.id === "window-1")!;
  assert.equal(glass.material, "glass"); assert.equal(DESIGNED_MATERIALS.glass.opacity, 0.5);
  assert.deepEqual(extent(glass, 1).map(v => Math.round(v * 1000)), [940, 2060]);
  const slab = scene.objects.find(part => part.category === "slab")!;
  assert.deepEqual(extent(slab, 1).map(v => Math.round(v * 1000)), [-150, 0]);
  const roof = scene.objects.find(part => part.category === "roof")!;
  assert.equal(roof.level, "roof");
  // The eaves overhang 450 mm past the wall line, so the faces dip below the 2700 mm roof offset by 450·tan(22.5°), exactly as Architect3D draws them.
  // The roof covering is drawn roofCoveringLiftMm above the wall plate (so wall tops never poke through the eaves), in both viewers.
  const lift = roofCoveringLiftMm(proj, proj.roofs[0]);
  assert.ok(lift > 0 && lift <= 150);
  assert.equal(Math.round(extent(roof, 1)[0] * 1000), Math.round(2700 + lift - 450 * Math.tan(Math.PI / 8)));
  assert.ok(extent(roof, 1)[1] > 3.5);
  assert.ok(scene.objects.filter(part => part.category === "roof-trim").every(part => part.level === "roof" && part.indices.length % 3 === 0));
  assert.ok(scene.objects.every(part => part.indices.every(i => i < part.positions.length / 3)));
});

test("the scene is deterministic for a project revision and changes identity with the revision or project", () => {
  const p = house();
  assert.deepEqual(buildDesignedScene(p), buildDesignedScene(structuredClone(p)));
  const revised = buildDesignedScene({ ...p, revision: p.revision + 1 });
  assert.notEqual(revised.source.sha256, buildDesignedScene(p).source.sha256);
  assert.deepEqual(revised.objects.map(part => part.id), buildDesignedScene(p).objects.map(part => part.id));
  assert.notEqual(buildDesignedScene({ ...p, id: "other" }).source.sha256, buildDesignedScene(p).source.sha256);
});

test("upper storeys carry their level identity, floor elevations and the upper level band", () => {
  const p = house(), upper = { id: "upper-level", name: "First floor", elevation: 3000, height: 2700 };
  p.levels.push(upper);
  p.walls.push(newWall(p, upper.id, [0, 0], [8000, 0]));
  const scene = buildDesignedScene(validateProject(p));
  assert.deepEqual(scene.storeys?.map(storey => [storey.id, storey.elevation]), [[p.levels[0].id, 0], ["upper-level", 3]]);
  assert.deepEqual(scene.floorElevations, { ground: 0, upper: 3 });
  const upperWall = scene.objects.find(part => part.storey === "upper-level")!;
  assert.equal(upperWall.level, "upper");
  assert.equal(Math.round(extent(upperWall, 1)[0] * 1000), 3000);
  assert.ok(scene.objects.filter(part => part.category === "wall" && part.storey !== "upper-level").every(part => part.level === "ground"));
  assert.ok(inside(scene) && scene.bounds.min[1] <= 0 && scene.bounds.max[1] >= 3);
});

test("reserved or colliding level identities fall back safely instead of producing an invalid scene", () => {
  const reserved = house();
  const original = reserved.levels[0].id;
  reserved.levels[0].id = "ground";
  for (const list of [reserved.walls, reserved.slabs, reserved.roofs, reserved.roomTags]) for (const entity of list) entity.levelId = "ground";
  const renamed = buildDesignedScene(validateProject(reserved));
  assert.notEqual(renamed.storeys![0].id, original);
  assert.equal(renamed.storeys![0].id, "designed-level-1");
  assert.ok(renamed.objects.every(part => part.storey === "designed-level-1"));
  const colliding = house();
  colliding.levels.push({ id: "mezzanine", name: "Mezzanine", elevation: 0, height: 2400 });
  const flat = buildDesignedScene(validateProject(colliding));
  assert.equal(flat.storeys, undefined);
  assert.ok(flat.objects.every(part => part.storey === undefined && part.level !== undefined));
  assert.deepEqual(parseSourceBuilding(structuredClone(flat)), flat);
});

test("the bundled demonstration design renders as a designed scene", () => {
  const scene = buildDesignedScene(demonstration("demo"));
  assert.ok(scene.objects.length > 10 && inside(scene));
  assert.equal(scene.summary.wallRuns, 5); assert.equal(scene.summary.openings, 3); assert.equal(scene.summary.visibleNamedRooms, 2);
  assert.equal(scene.source.title, "Courtyard studio / demonstration");
});

test("a wall drawn after a deletion gets a name no other wall has, so the 3D parts and a revision comparison name it once", () => {
  const demo = demonstration("demo"), levelId = demo.levels[0]!.id;
  assert.deepEqual(demo.walls.map(w => w.name), ["Wall 1", "Wall 2", "Wall 3", "Wall 4", "Wall 5"]);
  // Delete Wall 2, then draw a wall the way the Wall tool does (newWall on the edited design).
  const edited = removeEntity(demo, demo.walls[1]!.id);
  const drawn = newWall(edited, levelId, [1500, 2000], [1500, 4000]);
  assert.equal(drawn.name, "Wall 6");
  edited.walls.push(drawn);
  const names = edited.walls.map(w => w.name);
  assert.equal(new Set(names).size, names.length, `wall names are unique: ${names.join(", ")}`);
  // A wall someone renamed is respected too: the next free number is used.
  edited.walls[0]!.name = "Wall 7";
  assert.equal(newWall(edited, levelId, [500, 500], [500, 1500]).name, "Wall 8");
  // In the 3D scene each wall's parts carry its own name.
  const scene = buildDesignedScene(validateProject(edited));
  const drawnLabels = scene.objects.filter(o => o.id.includes(drawn.id)).map(o => o.label);
  assert.ok(drawnLabels.length > 0 && drawnLabels.every(label => label.startsWith("Wall 6 ")), drawnLabels.join(" | "));
  assert.ok(!scene.objects.some(o => !o.id.includes(drawn.id) && o.label.startsWith("Wall 6 ")), "no other part is called Wall 6");
  // Without a deletion the numbering is unchanged: Wall 1, Wall 2, ...
  const fresh = emptyProject("fresh"), freshLevel = fresh.levels[0]!.id;
  for (let i = 0; i < 3; i++) fresh.walls.push(newWall(fresh, freshLevel, [i * 1000, 0], [i * 1000 + 900, 0]));
  assert.deepEqual(fresh.walls.map(w => w.name), ["Wall 1", "Wall 2", "Wall 3"]);
});

test("chunkMesh splits oversized >600k meshes into valid self-contained chunks under schema limits", () => {
  const positions: number[] = [];
  const indices: number[] = [];
  // Build 220,000 disjoint triangles = 660,000 indices (> 600,000 Zod cap) and 1,980,000 position floats
  const triCount = 220_000;
  for (let t = 0; t < triCount; t++) {
    const base = positions.length / 3;
    const x = t * 0.01;
    positions.push(x, 0, 0, x + 0.005, 0, 0, x, 0.005, 0);
    indices.push(base, base + 1, base + 2);
  }
  const chunks = chunkMesh({ positions, indices });
  assert.ok(chunks.length >= 5, `expected >= 5 chunks, got ${chunks.length}`);
  let totalIndices = 0;
  for (const ch of chunks) {
    assert.ok(ch.positions.length >= 9 && ch.positions.length <= MAX_DESIGNED_PART_POSITIONS);
    assert.ok(ch.indices.length >= 3 && ch.indices.length <= MAX_DESIGNED_PART_INDICES);
    assert.equal(ch.positions.length % 3, 0);
    assert.equal(ch.indices.length % 3, 0);
    const vCount = ch.positions.length / 3;
    assert.ok(ch.indices.every((idx) => idx >= 0 && idx < vCount));
    totalIndices += ch.indices.length;
  }
  assert.equal(totalIndices, triCount * 3);
});

test("large 1,350+ element commercial building with multiple opening heights converts cleanly for Rich 3D viewer", () => {
  const p = emptyProject("commercial-1350");
  p.levels[0]!.name = "Ground Floor";
  p.levels[0]!.height = 4570;
  for (let lv = 1; lv < 4; lv++) {
    p.levels.push({ id: `lvl-${lv}`, name: `Level ${lv}`, elevation: lv * 4570, height: 4570 });
  }
  // 420 multi-layer walls across 4 levels + 960 openings spanning 8 distinct sill/head heights = 1,380 elements
  for (let i = 0; i < 420; i++) {
    const lvl = p.levels[i % p.levels.length]!;
    const idxOnLevel = Math.floor(i / p.levels.length);
    const col = idxOnLevel % 15;
    const row = Math.floor(idxOnLevel / 15);
    const x = col * 4000;
    const y = row * 4000;
    const w = newWall(p, lvl.id, [x, y], [x + 3200, y]);
    w.height = 4570;
    p.walls.push(w);
  }
  for (let i = 0; i < 960; i++) {
    const w = p.walls[i % p.walls.length]!;
    const slot = Math.floor(i / p.walls.length);
    const offset = 650 + slot * 900;
    if (offset + 400 >= 3200) continue;
    const sill = i % 2 === 0 ? 0 : 750 + (i % 4) * 150;
    const height = i % 2 === 0 ? 2100 + (i % 3) * 150 : 1200 + (i % 4) * 150;
    p.openings.push({
      id: `op-${i}`,
      revision: 1,
      wallId: w.id,
      tag: i % 2 === 0 ? `D${i + 1}` : `W${i + 1}`,
      kind: i % 2 === 0 ? "door" : "window",
      offset,
      width: 750,
      height,
      sill,
      hinge: "left",
      swing: "in",
    });
  }
  const scene = buildDesignedScene(p);
  assert.ok(scene.objects.length > 0 && scene.objects.length <= 5000);
  for (const obj of scene.objects) {
    assert.ok(obj.positions.length <= 600_000, `${obj.id} positions=${obj.positions.length} exceeded 600k`);
    assert.ok(obj.indices.length <= 600_000, `${obj.id} indices=${obj.indices.length} exceeded 600k`);
  }
  const totalCoords = scene.objects.reduce((sum, obj) => sum + obj.positions.length, 0);
  assert.ok(totalCoords < 1_000_000, `coalesced scene should stay compact, got ${totalCoords} floats`);
  // Round-trip strict schema validation passes with zero errors
  assert.doesNotThrow(() => parseSourceBuilding(scene));
});

test("elevators cut slab voids on every served floor, build 3D shaft+doors+cab+overrun, and export IfcTransportElement (.ELEVATOR.)", () => {
  const p = emptyProject("elevator-3d-ifc");
  p.levels = [
    { id: "g", name: "Ground", elevation: 0, height: 3600 },
    { id: "l2", name: "Level 2", elevation: 3600, height: 3600 },
    { id: "l3", name: "Level 3", elevation: 7200, height: 3600 },
  ];
  for (const lv of p.levels) {
    p.slabs.push({
      id: `slab-${lv.id}`, revision: 1, levelId: lv.id, name: `${lv.name} slab`,
      points: [[0, 0], [16000, 0], [16000, 14000], [0, 14000]], thickness: 200, offset: 0, material: "Concrete",
    });
  }
  p.elevators = [{
    id: "el-1", revision: 1, levelId: "g", tag: "FL1", name: "Firefighter Lift",
    kind: "fire-fighter", center: [8000, 7000], shaftWidthMm: 2200, shaftDepthMm: 2600,
    wallThicknessMm: 200, doorSide: "south", doorWidthMm: 1100, doorHeightMm: 2100,
    pitDepthMm: 1500, overrunMm: 3800, fireRating: "120/120/120", cutSlabs: true,
  }];
  p.stairs = [{
    id: "fs-1", revision: 1, levelId: "g", toLevelId: "l2", name: "Fire Escape Stair 1",
    layout: "U", stairKind: "fire-isolated", fireRating: "120/120/120",
    enclosureWallThicknessMm: 200, doorSide: "south", origin: [2000, 5000],
    width: 1200, length: 4800, riseMm: 3600, riserCount: 20, goingMm: 252.6, cutUpperSlab: true,
  }];
  const valid = validateProject(p);
  const openings = stairOpeningsByLevel(valid);
  assert.ok((openings.get("g")?.length ?? 0) >= 1, "base slab cuts lift pit void");
  assert.ok((openings.get("l2")?.length ?? 0) >= 2, "Level 2 slab cuts both lift shaft and fire stair void");
  assert.ok((openings.get("l3")?.length ?? 0) >= 1, "Level 3 slab cuts lift shaft void");

  // Net area of Level 3 slab is reduced by the 2.2m x 2.6m = 5.72 m2 lift shaft
  const grossM2 = 16 * 14;
  const netL3M2 = polygonArea(slabPolygonsWithVoids(valid.slabs[2]!, valid, openings)) / 1e6;
  assert.ok(Math.abs((grossM2 - netL3M2) - 5.72) < 0.05, `expected ~5.72 m2 void cut, got ${grossM2 - netL3M2}`);

  const scene = buildDesignedScene(valid);
  assert.doesNotThrow(() => parseSourceBuilding(scene));
  assert.ok(scene.objects.some((o) => o.id === "elevator-shaft-el-1"), "elevator shaft 3D mesh present");
  assert.ok(scene.objects.some((o) => o.id === "elevator-doors-el-1"), "elevator landing doors 3D mesh present");
  assert.ok(scene.objects.some((o) => o.id === "elevator-cab-el-1"), "elevator cab 3D mesh present");
  assert.ok(scene.objects.some((o) => o.id === "stair-core-fs-1"), "fire stair enclosure 3D mesh present");
  assert.ok(scene.objects.some((o) => o.id === "stair-door-fs-1"), "fire stair exit door 3D mesh present");

  const ifc = exportIfc(valid);
  assert.match(ifc, /IFCTRANSPORTELEMENT\([^;]+,\.ELEVATOR\.\)/);
  assert.match(ifc, /fire-isolated U stair \(FRL 120\/120\/120\)/);
});

test("fire-isolated U-stairs keep every tread strictly inside concrete shaft walls, preserve >= 2.1 m clear doorway headroom, and have solid monolithic waist overlap on all 4 door sides and rotations", () => {
  for (const doorSide of ["north", "south", "east", "west"] as const) {
    for (const angleDeg of [0, 90] as const) {
      const stair = {
        id: `fs-${doorSide}-${angleDeg}`,
        revision: 1,
        levelId: "g",
        toLevelId: "l2",
        name: `Fire Escape (${doorSide}, ${angleDeg}deg)`,
        layout: "U" as const,
        stairKind: "fire-isolated" as const,
        fireRating: "120/120/120",
        enclosureWallThicknessMm: 200,
        doorSide,
        origin: [2000, 5000] as Point,
        angleDeg,
        width: 1200,
        length: 5400,
        riseMm: 3600,
        riserCount: 20,
        goingMm: 255,
        cutUpperSlab: true,
      };
      const fp = stairFootprint(stair);
      const [sw, se, , nw] = fp;
      const totalLen = distance(sw, se);
      const totalWid = distance(sw, nw);
      const uDir = unit(sw, se);
      const vDir = unit(sw, nw);
      const toUV = (pt: Point): [number, number] => {
        const rel = sub(pt, sw);
        return [rel[0] * uDir[0] + rel[1] * uDir[1], rel[0] * vDir[0] + rel[1] * vDir[1]];
      };

      const cfg = fireStairDoorConfig(stair);
      const encT = cfg.encT;
      const levelElev = 7200;
      const steps = stairSteps(stair, levelElev);
      assert.ok(steps.length >= 22, `expected entry landing + 20 steps + mid-landing, got ${steps.length}`);

      // 1. Entry floor landing sits solid at levelElev right inside the doorway.
      const entrySlab = steps[0]!;
      assert.equal(entrySlab.top, levelElev, `${doorSide}/${angleDeg}: entry landing top must match floor elevation`);
      assert.ok(entrySlab.top - entrySlab.bottom >= 150, `${doorSide}/${angleDeg}: entry landing must be solid concrete slab`);

      // 2. Every vertex of every step & landing lies strictly inside [encT + 3, total - encT - 3] (zero wall penetration / z-fighting).
      for (const [idx, step] of steps.entries()) {
        for (const vtx of step.ring) {
          const [u, v] = toUV(vtx);
          assert.ok(
            u >= encT + 3 && u <= totalLen - encT - 3,
            `${doorSide}/${angleDeg} step ${idx}: u=${u.toFixed(1)} penetrated enclosure wall [${encT}, ${totalLen - encT}]`,
          );
          assert.ok(
            v >= encT + 3 && v <= totalWid - encT - 3,
            `${doorSide}/${angleDeg} step ${idx}: v=${v.toFixed(1)} penetrated enclosure wall [${encT}, ${totalWid - encT}]`,
          );
        }
      }

      // 3. Doorway clear headroom: zero risers/treads above floor elevation overlap the entry landing u-span below levelElev + riseMm - 200.
      const entryU0 = cfg.entryAtEast ? totalLen - encT - cfg.entryLandingDepth : encT;
      const entryU1 = cfg.entryAtEast ? totalLen - encT : encT + cfg.entryLandingDepth;
      for (const [idx, step] of steps.slice(1).entries()) {
        const us = step.ring.map((pt) => toUV(pt)[0]);
        const minU = Math.min(...us);
        const maxU = Math.max(...us);
        const overlapsEntryZone = maxU > entryU0 + 5 && minU < entryU1 - 5;
        if (overlapsEntryZone) {
          assert.ok(
            step.bottom >= levelElev + 2100,
            `${doorSide}/${angleDeg} step ${idx + 1}: encroaches on doorway headroom (bottom=${step.bottom - levelElev} mm < 2100 mm)`,
          );
        }
      }

      // 4. Monolithic waist overlap: consecutive treads in Flight 1 & Flight 2 overlap vertically (no floating corner-to-corner blocks).
      const halfRisers = Math.floor(stair.riserCount / 2);
      for (let i = 1; i < halfRisers; i++) {
        const prev = steps[i]!;
        const curr = steps[i + 1]!;
        assert.ok(
          curr.bottom < prev.top - 50,
          `${doorSide}/${angleDeg} flight 1 step ${i}: missing monolithic waist overlap (curr.bottom=${curr.bottom}, prev.top=${prev.top})`,
        );
      }
      const f2Start = 1 + halfRisers + 1;
      for (let j = 0; j < stair.riserCount - halfRisers - 1; j++) {
        const prev = steps[f2Start + j]!;
        const curr = steps[f2Start + j + 1]!;
        assert.ok(
          curr.bottom < prev.top - 50,
          `${doorSide}/${angleDeg} flight 2 step ${j}: missing monolithic waist overlap (curr.bottom=${curr.bottom}, prev.top=${prev.top})`,
        );
      }

      // 5. Door opening aligns to the shaft wall cutout within 0.01 mm on all 4 sides.
      const door = shaftDoorOpening(fp, cfg.doorSide, cfg.doorWidthMm, cfg.doorCenterOffsetMm, cfg.encT);
      const rings = shaftWallRings(fp, cfg.encT, cfg.doorSide, cfg.doorWidthMm, cfg.doorCenterOffsetMm);
      assert.ok(rings.length >= 4, `${doorSide}/${angleDeg}: shaftWallRings must produce enclosure walls with doorway cutout`);
      const [au, av] = toUV(door.a);
      const [bu, bv] = toUV(door.b);
      const span = Math.hypot(bu - au, bv - av);
      assert.ok(Math.abs(span - cfg.doorWidthMm) < 0.01, `${doorSide}/${angleDeg}: door span ${span} !== ${cfg.doorWidthMm}`);
      if (doorSide === "north" || doorSide === "south") {
        const doorCenterU = (au + bu) / 2;
        assert.ok(
          doorCenterU >= entryU0 + cfg.doorWidthMm / 2 - 5 && doorCenterU <= entryU1 - cfg.doorWidthMm / 2 + 5,
          `${doorSide}/${angleDeg}: door center u=${doorCenterU.toFixed(1)} must sit inside clear entry landing [${entryU0}, ${entryU1}]`,
        );
      }
    }
  }
});
