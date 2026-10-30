import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { DESIGNED_SOURCE_NAME } from "./architect/designedScene.ts";
import { createDesignMeasureLayer, type DesignMeasureState } from "./designMeasureLayer.ts";
import { designMeasurementAccuracyMm, designMeasurementScale } from "./designMeasurement.ts";

const designed = { source: { name: DESIGNED_SOURCE_NAME }, units: "m", coordinateSystem: "Designed project metres, Y up, origin at project origin." };
// A 4 m x 2.7 m x 0.2 m wall slab seen from the front: x 0 to 4, y 0 to 2.7, z 0 to 0.2 (Y up, as a design is).
function fixture(over: { scale?: ReturnType<typeof designMeasurementScale>; blocked?: string | null } = {}) {
  const geometry = new THREE.BoxGeometry(4, 2.7, 0.2).translate(2, 1.35, 0.1);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  const scene = new THREE.Scene(); scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-3, 3, 2.5, -1.2, 0.1, 50);
  camera.position.set(2, 1.35, 10); camera.lookAt(2, 1.35, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const rect = { left: 0, top: 0, width: 600, height: 370 };
  const canvas = { getBoundingClientRect: () => rect, dataset: {} as Record<string, string> };
  const states: DesignMeasureState[] = [];
  const meshes = [{ positions: [...geometry.getAttribute("position").array] }];
  const layer = createDesignMeasureLayer({ scene, camera: () => camera, canvas: canvas as unknown as HTMLCanvasElement, meshes: () => [mesh],
    scale: over.scale === undefined ? designMeasurementScale(designed) : over.scale, accuracyMm: designMeasurementAccuracyMm(meshes),
    refusal: () => over.blocked ?? null, invalidate: () => {}, onChange: (state) => states.push(state) });
  // The pixel of a scene point, as the viewer would draw it.
  const px = (x: number, y: number, z: number): [number, number] => { const p = new THREE.Vector3(x, y, z).project(camera); return [(p.x + 1) / 2 * rect.width, (1 - p.y) / 2 * rect.height]; };
  return { layer, states, canvas, px, scene };
}

test("R-09 design layer: two clicks near two corners measure the corner-to-corner distance, hand-checked", () => {
  const { layer, states, px, canvas } = fixture();
  layer.start();
  assert.equal(states.at(-1)!.phase, "first");
  assert.equal(layer.active(), true);
  const [ax, ay] = px(0, 0, 0.2), [bx, by] = px(4, 2.7, 0.2); // front bottom-left and front top-right: 4 m along, 2.7 m up
  assert.equal(layer.pick(ax + 5, ay - 4), true, "the first click is taken");
  assert.equal(states.at(-1)!.phase, "second");
  assert.deepEqual(states.at(-1)!.points[0]!.point.map((v) => Math.round(v * 1e6) / 1e6 + 0), [0, 0, 0.2], "snapped to the corner, not the surface point 5 px away");
  assert.equal(states.at(-1)!.points[0]!.corner, true);
  layer.pick(bx - 6, by + 3);
  const done = states.at(-1)!;
  assert.equal(done.phase, "done");
  assert.ok(Math.abs(done.result!.distance - Math.hypot(4, 2.7, 0)) < 1e-6, `distance ${done.result!.distance}`);
  assert.equal(Math.round(done.result!.distance * 1e4) / 1e4, 4.8260);
  assert.deepEqual(done.result!.components.map((v) => Math.round(v * 1e6) / 1e6 + 0), [4, 2.7, 0]);
  assert.equal(done.result!.scaleSource, "authored-design");
  assert.ok(done.result!.accuracyMm > 0.17 && done.result!.accuracyMm < 0.2);
  assert.equal(layer.active(), false, "the measure ends after the second point");
  const reported = JSON.parse(canvas.dataset.designMeasure!);
  assert.equal(reported.phase, "done"); assert.equal(Math.round(reported.distance * 1e4) / 1e4, 4.826);
});

test("R-09 design layer: a click in the middle of a face keeps the surface point, a click off the model picks nothing", () => {
  const { layer, states, px } = fixture();
  layer.start();
  const [mx, my] = px(2, 1.35, 0.2);
  layer.pick(mx, my);
  const first = states.at(-1)!;
  assert.equal(first.points[0]!.corner, false);
  assert.ok(Math.abs(first.points[0]!.point[2] - 0.2) < 1e-6 && Math.abs(first.points[0]!.point[0] - 2) < 0.02);
  const before = states.length;
  layer.pick(2, 2); // far outside the wall on screen
  assert.equal(states.at(-1)!.phase, "second");
  assert.match(states.at(-1)!.status, /no visible model surface/i);
  assert.ok(states.length > before);
});

test("R-09 design layer: it refuses without the design's scale or while a view that displaces parts is on, and cancel and Escape end it", () => {
  const noScale = fixture({ scale: null });
  noScale.layer.start();
  assert.equal(noScale.layer.active(), false);
  assert.match(noScale.states.at(-1)!.status, /authored design/i);
  const blocked = fixture({ blocked: "Turn Explode off to measure." });
  blocked.layer.start();
  assert.equal(blocked.layer.active(), false);
  assert.equal(blocked.states.at(-1)!.status, "Turn Explode off to measure.");
  assert.equal(blocked.layer.pick(10, 10), false, "an inactive measure takes no clicks, so selection works as before");
  const f = fixture();
  f.layer.start(); f.layer.cancel();
  assert.equal(f.layer.active(), false); assert.equal(f.states.at(-1)!.phase, "idle");
  f.layer.start(); f.layer.pick(...f.px(0, 0, 0.2)); f.layer.clear();
  assert.equal(f.states.at(-1)!.points.length, 0); assert.equal(f.layer.active(), false);
});

test("R-09 design layer: a hit the section or cut-away has clipped away is not a point on the displayed model", () => {
  const f = fixture();
  const mesh = f.scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  // Clip everything with x > 3 (three keeps the side where the plane distance is not negative).
  mesh.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 3)];
  f.layer.start();
  const [cx, cy] = f.px(3.9, 1.35, 0.2);
  f.layer.pick(cx, cy);
  assert.match(f.states.at(-1)!.status, /no visible model surface/i, "the clipped part of the wall is not pickable");
  const [kx, ky] = f.px(1, 1.35, 0.2);
  f.layer.pick(kx, ky);
  assert.equal(f.states.at(-1)!.phase, "second");
});
