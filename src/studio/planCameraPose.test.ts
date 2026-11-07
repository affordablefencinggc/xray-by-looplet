import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { levelRecordedCamera, planCameraPose } from "./planCameraPose.ts";

// Plan view of the source-model viewer (Visualise > 3D viewer, the plan trace and the generated wall framing), 2026-11-07. Daniel: "in this mode the movement is near impossible to control".
// The viewer builds its OrbitControls while camera.up is still +Y, and three caches the orbit axis from camera.up in that constructor, so a Plan camera whose up was (0, 0, -1)
// swung about world Y while lookAt rolled the view about the NEW up: spun to the east the model lay on its side, to the north it was upside down. These tests drive three's real
// OrbitControls in the viewer's own order (controls first, then the plan pose) and read the camera basis: the horizon has to stay level at every spin and tilt.
type Controls = OrbitControls & { _rotateLeft(angle: number): void; _rotateUp(angle: number): void };
const deg = (value: number) => (value * Math.PI) / 180;
const CENTER = new THREE.Vector3(12, 1.4, -8);
const EXTENT = 24;

function viewerPlan() {
  const camera = new THREE.PerspectiveCamera(42, 1.6, 0.001, 1e14);
  const orbit = new OrbitControls(camera, null) as unknown as Controls; // constructed while camera.up is +Y, as in SourceModelViewer.tsx
  orbit.enableDamping = false;
  orbit.target.copy(CENTER);
  const pose = planCameraPose(CENTER, EXTENT);
  camera.up.set(...pose.up);
  camera.position.set(...pose.position);
  camera.lookAt(CENTER);
  orbit.update();
  return { camera, orbit };
}
/** Spin about the model, then tilt away from the top-down view, the way a left drag does (rotateLeft, rotateUp). */
function spinAndTilt(camera: THREE.PerspectiveCamera, orbit: Controls, spin: number, tilt: number) {
  orbit._rotateLeft(deg(spin)); orbit.update();
  orbit._rotateUp(-deg(tilt)); orbit.update();
  return basis(camera, orbit);
}
function basis(camera: THREE.PerspectiveCamera, orbit: Controls) {
  camera.updateMatrixWorld(true);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), screenUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  return { rightY: right.y, upY: screenUp.y, polar: orbit.getPolarAngle(), screenUp };
}

test("the plan view reads north-up before anyone touches it", () => {
  const { camera, orbit } = viewerPlan();
  const b = basis(camera, orbit);
  assert.ok(b.screenUp.dot(new THREE.Vector3(0, 0, -1)) > 0.999, `screen up is ${b.screenUp.toArray().map((v) => v.toFixed(3)).join(",")}, north is -Z`);
  assert.ok(Math.abs(b.rightY) < 1e-9);
});

for (const tilt of [40, 75]) for (const spin of [0, 90, 180, 270]) {
  test(`the horizon stays level after a spin of ${spin} degrees and a tilt of ${tilt}`, () => {
    const { camera, orbit } = viewerPlan();
    const b = spinAndTilt(camera, orbit, spin, tilt);
    assert.ok(Math.abs(b.rightY) < 1e-6, `the screen's horizontal axis has a vertical part of ${b.rightY.toFixed(3)}: the picture is rolled`);
    assert.ok(Math.abs(b.upY - Math.sin(b.polar)) < 1e-6, `world vertical reads ${b.upY.toFixed(3)} up the screen; a level camera tilted ${(b.polar * 180 / Math.PI).toFixed(1)} degrees from the top shows ${Math.sin(b.polar).toFixed(3)}`);
    assert.ok(b.upY > 0.5, "the model is not on its side or upside down");
  });
}

test("the plan camera sits a hair south of the pole, so its orientation does not rest on three's handling of a camera exactly above its target", () => {
  const pose = planCameraPose(CENTER, EXTENT);
  assert.ok(pose.position[2] > CENTER.z && pose.position[2] - CENTER.z <= EXTENT * 0.02, `the plan camera is ${(pose.position[2] - CENTER.z).toFixed(3)} south of the pole`);
  assert.equal(pose.position[0], CENTER.x);
  assert.ok(pose.position[1] > CENTER.y + EXTENT * 2, "and far above the model");
});

test("a recorded Plan view from before the fix restores level and still reads north-up", () => {
  const old = { position: [CENTER.x, CENTER.y + EXTENT * 2.8, CENTER.z] as const, target: [CENTER.x, CENTER.y, CENTER.z] as const, up: [0, 0, -1] as const };
  const level = levelRecordedCamera(old);
  assert.deepEqual([...level.up], [0, 1, 0]);
  for (const spin of [0, 90, 180, 270]) {
    const camera = new THREE.PerspectiveCamera(42, 1.6, 0.001, 1e14);
    const orbit = new OrbitControls(camera, null) as unknown as Controls; orbit.enableDamping = false; orbit.target.fromArray([...old.target]);
    camera.position.fromArray([...level.position]); camera.up.fromArray([...level.up]); camera.lookAt(orbit.target); orbit.update();   // what restoreCamera does
    if (spin === 0) assert.ok(basis(camera, orbit).screenUp.dot(new THREE.Vector3(0, 0, -1)) > 0.999, "the restored plan view reads north-up");
    const b = spinAndTilt(camera, orbit, spin, 40);
    assert.ok(Math.abs(b.rightY) < 1e-6 && Math.abs(b.upY - Math.sin(b.polar)) < 1e-6, `restored old plan view, spin ${spin}: rightY ${b.rightY.toFixed(3)}, upY ${b.upY.toFixed(3)}`);
  }
});

test("a recorded view that was already level is restored exactly as it was", () => {
  const iso = { position: [30, 20, 25] as const, target: [12, 1.4, -8] as const, up: [0, 1, 0] as const };
  const level = levelRecordedCamera(iso);
  assert.deepEqual([...level.position], [...iso.position]);
  assert.deepEqual([...level.up], [...iso.up]);
});

test("an old recorded view that was rotated away from the pole keeps its position and gets a level up", () => {
  const rotated = { position: [40, 22, 3] as const, target: [12, 1.4, -8] as const, up: [0, 0, -1] as const };
  const level = levelRecordedCamera(rotated);
  assert.deepEqual([...level.position], [...rotated.position]);
  assert.deepEqual([...level.up], [0, 1, 0]);
});

const viewer = readFileSync(new URL("./SourceModelViewer.tsx", import.meta.url), "utf8");
test("the source-model viewer takes its plan camera and its restored camera from this module", () => {
  assert.match(viewer, /from ["']\.\/planCameraPose\.ts["']/);
  assert.match(viewer, /planCameraPose\(center, extent\)/);
  assert.match(viewer, /levelRecordedCamera\(/);
  assert.doesNotMatch(viewer, /camera\.up\.set\(0, 0, -1\)/, "the plan camera no longer turns the camera's up away from +Y");
});
