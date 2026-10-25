import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { orbitKeyAction, panCamera, orbitCamera, zoomCamera, revealCanvas, ORBIT_KEY_HINT_LINE, ORBIT_STEP_RAD, ZOOM_STEP } from "./orbitKeyboard.ts";

const key = (code: string, extra: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
  ({ key: extra.key ?? code, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });

test("the keys the 3D canvases answer to, and the keys they leave alone", () => {
  assert.equal(orbitKeyAction(key("ArrowLeft")), "pan-left");
  assert.equal(orbitKeyAction(key("ArrowUp", { shiftKey: true })), "orbit-up");
  assert.equal(orbitKeyAction(key("Equal", { key: "+" })), "zoom-in");
  assert.equal(orbitKeyAction(key("Equal", { key: "=" })), "zoom-in");
  assert.equal(orbitKeyAction(key("Minus", { key: "-" })), "zoom-out");
  assert.equal(orbitKeyAction(key("NumpadAdd", { key: "+" })), "zoom-in");
  assert.equal(orbitKeyAction(key("Home")), "fit");
  assert.equal(orbitKeyAction(key("Digit0", { key: "0" })), "fit");
  // Walk and fly letters, Tab, Escape and any Ctrl, Cmd or Alt chord are not ours.
  for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "Tab", "Escape", "Space", "KeyE"]) assert.equal(orbitKeyAction(key(code)), null, code);
  assert.equal(orbitKeyAction(key("ArrowLeft", { ctrlKey: true })), null);
  assert.equal(orbitKeyAction(key("Equal", { key: "+", metaKey: true })), null, "the browser's own Cmd and plus zoom is left alone");
  assert.equal(orbitKeyAction(key("Minus", { key: "-", altKey: true })), null);
});

const rig = () => {
  const camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 1000);
  camera.position.set(10, 6, 12); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const controls = { target: new THREE.Vector3(0, 0, 0), update: () => undefined, minDistance: 2, maxDistance: 60 };
  return { camera, controls };
};

test("a pan step moves the camera and the target together, so the view slides without turning", () => {
  const { camera, controls } = rig();
  const before = camera.position.clone(), dir = camera.getWorldDirection(new THREE.Vector3()).clone();
  panCamera(camera, controls, 24, 0, 600);
  const moved = camera.position.clone().sub(before);
  assert.ok(moved.length() > 0.05, "it moved: " + moved.length());
  assert.ok(Math.abs(moved.dot(dir)) < 1e-9, "sideways only");
  assert.ok(controls.target.distanceTo(new THREE.Vector3()) > 0.05 && controls.target.clone().sub(moved).length() < 1e-9, "the target moved by the same amount");
});

test("an orbit step keeps the distance to the target and stops short of the poles", () => {
  const { camera, controls } = rig();
  const distance = camera.position.distanceTo(controls.target);
  orbitCamera(camera, controls, ORBIT_STEP_RAD, 0);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target) - distance) < 1e-9);
  for (let i = 0; i < 80; i++) orbitCamera(camera, controls, 0, ORBIT_STEP_RAD);
  const phi = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi;
  assert.ok(phi > 0 && phi < 0.01, "held near the top pole, not over it: " + phi);
  const limited = { ...controls, minPolarAngle: 0.3, maxPolarAngle: 1.4 };
  for (let i = 0; i < 80; i++) orbitCamera(camera, limited, 0, -ORBIT_STEP_RAD);
  assert.ok(new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi <= 1.4 + 1e-9, "the viewer's own polar limit is respected");
});

test("zoom slides along the view line within the orbit limits, and an orthographic camera changes its zoom", () => {
  const { camera, controls } = rig();
  const d0 = camera.position.distanceTo(controls.target);
  zoomCamera(camera, controls, ZOOM_STEP);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target) - d0 / ZOOM_STEP) < 1e-9);
  for (let i = 0; i < 100; i++) zoomCamera(camera, controls, 1 / ZOOM_STEP);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target) - 60) < 1e-9, "stops at the far limit: the model stays reachable");
  for (let i = 0; i < 200; i++) zoomCamera(camera, controls, ZOOM_STEP);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target) - 2) < 1e-9, "stops at the near limit");
  const ortho = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  zoomCamera(ortho, { ...controls, minZoom: 0.25, maxZoom: 12 }, ZOOM_STEP);
  assert.ok(Math.abs(ortho.zoom - ZOOM_STEP) < 1e-9);
  for (let i = 0; i < 100; i++) zoomCamera(ortho, { ...controls, minZoom: 0.25, maxZoom: 12 }, ZOOM_STEP);
  assert.equal(ortho.zoom, 12);
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Fit scrolls the canvas into view only when part of it is off screen, and tolerates a missing canvas", () => {
  const calls: unknown[] = [];
  revealCanvas({ scrollIntoView: (options) => calls.push(options) });
  assert.deepEqual(calls, [{ block: "nearest", inline: "nearest", behavior: "instant" }]);
  assert.doesNotThrow(() => revealCanvas(null));
  assert.doesNotThrow(() => revealCanvas(undefined));
});

test("the one-line key hint names every key the canvas answers to", () => {
  for (const part of ["Arrows pan", "Shift + arrows orbit", "+ and - zoom", "Home fits"]) assert.ok(ORBIT_KEY_HINT_LINE.includes(part), part);
  const keyboard = read("./orbitKeyboard.ts");
  assert.match(keyboard, /canvas\.addEventListener\("focus", showHint\)/);
  assert.match(keyboard, /canvas\.addEventListener\("blur", hideHint\)/);
  assert.match(keyboard, /element\.setAttribute\("aria-hidden", "true"\)/, "the hint is visual; the canvas's aria-description carries the keys for assistive technology");
  assert.match(keyboard, /pointer-events:none/);
});

test("the hint is hidden while fly or walk owns the keyboard, and the viewers re-check it when the mode changes", () => {
  const keyboard = read("./orbitKeyboard.ts");
  assert.match(keyboard, /const showHint = \(\) => \{ if \(hint\) hint\.element\.hidden = !active\(\); \}/, "focusing the canvas shows the hint only while the orbit keys are live");
  assert.match(keyboard, /sync: \(\) => \{ if \(typeof document !== "undefined" && document\.activeElement === canvas\) showHint\(\); \}/);
  for (const file of ["./SourceBuildingViewer.tsx", "./architect/Architect3D.tsx"]) {
    const source = read(file);
    assert.match(source, /controls\.enabled = (mode|next) === "orbit";\s+syncKeyHint\(\);/, file + " re-checks the hint right after the mode switch");
    assert.match(source, /syncKeyHint = detachKeyboard\.sync;/, file);
  }
});

test("the three canvases share one role, every Fit button brings the canvas into view, and the Design canvas has a far and a near zoom limit", () => {
  assert.match(read("./SourceBuildingViewer.tsx"), /renderer\.domElement\.setAttribute\("role", "application"\)/);
  assert.match(read("./architect/Architect3D.tsx"), /renderer\.domElement\.setAttribute\("role", "application"\)/);
  assert.match(read("./SourceModelViewer.tsx"), /renderer\.domElement\.setAttribute\("role", "application"\)/);
  assert.match(read("./SourceModelViewer.tsx"), /revealCanvas\(hostRef\.current\?\.querySelector\("canvas"\)\)/);
  assert.match(read("./SourceBuildingViewer.tsx"), /fit\(\) \{ navigation\?\.stop\(\); fit\(\); revealCanvas\(renderer\.domElement\); \}/);
  assert.match(read("./architect/ArchitectWorkspace.tsx"), /<button onClick=\{\(\) => \{ fit\(\); revealCanvas\(document\.querySelector\("canvas\[aria-label='Live architectural 3D model'\]"\)\); \}\}>/);
  const arch = read("./architect/Architect3D.tsx");
  assert.match(arch, /controls\.minDistance = Math\.max\(0\.4, b\.getBoundingSphere\(new T\.Sphere\(\)\)\.radius\);/, "the near limit is the radius of the sphere round the model, so orbiting never takes the camera inside the building");
  assert.match(arch, /controls\.maxDistance = dist \* 6;/);
});
