import test from "node:test";
import assert from "node:assert/strict";
import { walkStartYaw } from "./walkStartHeading.ts";

test("aimed heading faces the clicked plan direction in the walkthrough camera", () => {
  const origin = { x: 12, z: -7 };
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0], [2, -3]]) {
    const yaw = walkStartYaw(origin, { x: origin.x + dx, z: origin.z + dz });
    const length = Math.hypot(dx, dz);
    assert.ok(Math.abs(-Math.sin(yaw) - dx / length) < 1e-10);
    assert.ok(Math.abs(-Math.cos(yaw) - dz / length) < 1e-10);
  }
});

test("hovering on the marker or invalid coordinates retains its heading", () => {
  assert.equal(walkStartYaw({ x: 1, z: 2 }, { x: 1, z: 2 }, .75), .75);
  assert.equal(walkStartYaw({ x: 1, z: 2 }, { x: NaN, z: 2 }, .75), .75);
});

import { bindWalkViewer, captureWalkOffer } from "./walkFromHere.ts";
import { walkStartAtHit, walkSurfaceFromIntersection, type WalkSurfaceHit } from "./walkStartPlacement.ts";
import { createSyntheticWalkBuilding } from "./testFixtures/syntheticWalkBuilding.ts";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { emptyProject, validateProject } from "./architect/model.ts";

test("walk from here captures the clicked point on one canvas and refuses stale menus", () => {
  const canvas = { isConnected: true } as HTMLCanvasElement;
  const hits: number[][] = [];
  const dispose = bindWalkViewer(canvas, (x, y) => () => { hits.push([x, y]); });
  assert.equal(captureWalkOffer(null, 1, 1), null);
  assert.equal(captureWalkOffer(canvas, NaN, 0), null);
  assert.equal(captureWalkOffer({isConnected: true} as HTMLCanvasElement, 1, 1), null);
  const current = captureWalkOffer(canvas, 102.5, 50)!;
  current();
  const unbind = bindWalkViewer(canvas, () => () => hits.push([2]));
  dispose();
  current();
  captureWalkOffer(canvas, 0, 0)!();
  unbind();
  assert.equal(captureWalkOffer(canvas, 1, 2), null);
  assert.deepEqual(hits, [[102.5, 50], [2]]);
});

test("walk here keeps exact floor coordinates and the selected storey, including over another floor", () => {
  const model = createSyntheticWalkBuilding();
  const hit: WalkSurfaceHit = { floor: "upper", partId: "synthetic-bed1", category: "room", x: 11, y: 3.135, z: 0, normalY: 1, towardX: 0, towardZ: 1 };
  for (const [floor, elevation, partId] of [["upper", 3.135, "synthetic-bed1"], ["ground", .015, "synthetic-kitchen"]] as const) {
    const result = walkStartAtHit(model, { ...hit, floor, y: elevation, partId });
    assert.ok(result.ok);
    assert.deepEqual([result.placement.x, result.placement.z, result.placement.elevation], [11, 0, elevation]);
    assert.equal(result.placement.supportId, partId);
  }
  for (const bad of [null, { ...hit, floor: "missing" }, { ...hit, category: "roof" as const }, { ...hit, x: NaN }, { ...hit, x: 6.5 },
    { ...hit, partId: "synthetic-bed2" }, { ...hit, y: 3.3 }, { ...hit, y: NaN }, { ...hit, normalY: 0 }, { ...hit, normalY: -1 }])
    assert.equal(walkStartAtHit(model, bad).ok, false);
  const wall = walkStartAtHit(model, { ...hit, x: 15, partId: "synthetic-bed1-walls", category: "wall", normalY: 0, towardX: 1, towardZ: 0 });
  assert.ok(wall.ok);
  assert.equal(wall.placement.level, "upper");
  assert.ok(wall.placement.x < 15 && Math.hypot(15 - wall.placement.x, wall.placement.z) <= 1.25001);
});

test("a picked gallery cannot silently land on a slab three metres below in the same storey", () => {
  const p = emptyProject("stacked-slabs");
  for (const [id, offset] of [["base", 0], ["gallery", 3000]] as const) {
    p.slabs.push({ id, levelId: p.levels[0]!.id, revision: 1, name: id, thickness: 150, offset, material: "Concrete",
      points: [[0, 0], [8000, 0], [8000, 9000], [0, 9000]] });
  }
  const model = buildDesignedScene(validateProject(p));
  const meshes = model.objects.map(part => {
    const geom = new BufferGeometry();
    geom.setAttribute("position", new Float32BufferAttribute(part.positions, 3));
    geom.setIndex(part.indices);
    const mesh = new Mesh(geom, new MeshBasicMaterial({ side: DoubleSide }));
    mesh.userData.partId = part.id;
    return mesh;
  });
  const ray = new Raycaster(new Vector3(4, 10, 4), new Vector3(0, -1, 0));
  const first = ray.intersectObjects(meshes)[0]!;
  assert.equal(first.object.userData.partId, "slab-gallery");
  assert.equal(first.point.y, 3);
  const gallery = model.objects.find(part => part.id === "slab-gallery")!;
  const result = walkStartAtHit(model, walkSurfaceFromIntersection(gallery, first, ray.ray.direction));
  assert.equal(result.ok, false);
});

test("exploded room clicks use original floor height and reject a substituted mesh", () => {
  const model = createSyntheticWalkBuilding();
  const room = model.objects.find(p => p.id === "synthetic-bed1")!;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(room.positions, 3));
  geometry.setIndex(room.indices);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  mesh.userData.partId = room.id;
  mesh.position.y = .12;
  mesh.updateMatrixWorld();
  const ray = new Raycaster(new Vector3(11, 9, 0), new Vector3(0, -1, 0));
  const hit = ray.intersectObject(mesh)[0]!;
  assert.ok(Math.abs(hit.point.y - 3.255) < .001);
  const result = walkStartAtHit(model, walkSurfaceFromIntersection(room, hit, ray.ray.direction));
  assert.ok(result.ok);
  assert.equal(result.placement.elevation, 3.135);
  assert.equal(result.placement.supportId, room.id);
  mesh.userData.partId = "synthetic-kitchen";
  assert.equal(walkSurfaceFromIntersection(room, hit, ray.ray.direction), null);
});
