import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { ROOF_BLOCKS_START_MESSAGE, ROOF_KIND, hiddenFloorsNote, isRoofMesh, roofBlocksWalkStart, walkableLevels } from "./walkLevels.ts";

const project = { levels: [
  { id: "g", name: "Ground", elevation: 0, height: 2700 },
  { id: "l1", name: "Level 1", elevation: 3000, height: 2700 },
  { id: "l2", name: "Level 2", elevation: 6000, height: 2700 },
] };

test("the picker offers the floors that are in the 3D scene and names the ones that are not", () => {
  const one = walkableLevels(project, "l1");
  assert.deepEqual(one.levels.map((l) => l.id), ["l1"]);
  assert.deepEqual(one.hidden.map((l) => l.id), ["g", "l2"]);
  assert.equal(hiddenFloorsNote(one.hidden), "Ground, Level 2 are not in the 3D view. Turn on All levels in 3D to walk them.");
  const all = walkableLevels(project, "all");
  assert.deepEqual(all.levels.map((l) => l.id), ["g", "l1", "l2"]);
  assert.equal(hiddenFloorsNote(all.hidden), null);
  assert.equal(hiddenFloorsNote([project.levels[1]]), "Level 1 is not in the 3D view. Turn on All levels in 3D to walk it.");
});

test("a scene level the project does not have falls back to every floor, never to an empty rail", () => {
  assert.deepEqual(walkableLevels(project, "gone").levels.map((l) => l.id), ["g", "l1", "l2"]);
  assert.deepEqual(walkableLevels({ levels: [] }, "all").levels, []);
});

test("the Design walk picker takes its floors from the scene and shows the note", () => {
  const source = readFileSync(new URL("./ArchitectWalkStart.tsx", import.meta.url), "utf8");
  assert.match(source, /walkableLevels\(project, initialLevel\)/);
  assert.match(source, /hiddenFloorsNote\(hidden\)/);
  assert.match(source, /floors=\{levels\.map/);
});

test("the Design walk picker shortens its plan on a short desktop so the final guidance can fit", () => {
  const css = readFileSync(new URL("../walkStartPlacement.css", import.meta.url), "utf8");
  const rule = /@media \(min-width: 761px\) and \(max-height: 850px\) \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /\.walk-start-picker \.arch-walk-plan\s*\{\s*height:\s*340px;/);
});

test("a refused walk start is an alert at the top of the canvas, clear of the legend strip along the bottom", () => {
  const css = readFileSync(new URL("./architect.css", import.meta.url), "utf8");
  const rule = /\.architect-3d-caption\[role="alert"\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /top: 64px;/);
  assert.match(rule, /bottom: auto;/);
  assert.match(rule, /z-index: 3;/, "above the legend strip, which is z-index 2");
  assert.match(css, /\.architect-lifecycle-legend \{[^}]*z-index: 2;/);
  assert.match(readFileSync(new URL("./Architect3D.tsx", import.meta.url), "utf8"), /<p role="alert" className="architect-3d-caption">\{navigationError\}<\/p>/);
});

test("the Design walk strip names the floor the feet are on", () => {
  const source = readFileSync(new URL("./Architect3D.tsx", import.meta.url), "utf8");
  assert.match(source, /<p className="architect-3d-floor" role="status">Walking on \{walkFloor\}<\/p>/);
  assert.match(source, /floor at \$\{point\.elevation\.toFixed\(3\)\} m/);
  assert.match(readFileSync(new URL("./architect.css", import.meta.url), "utf8"), /\.architect-walk-overlay > \.architect-3d-floor \{/);
});

test("the selected floor's elevation line keeps a readable colour", () => {
  const css = readFileSync(new URL("../walkStartPlacement.css", import.meta.url), "utf8");
  assert.match(css, /\.walk-floor-rail button\[aria-pressed="true"\] span \{ color: inherit;/);
});

const slab = (x: number, y: number, z: number, sx: number, sy: number, sz: number, kind?: string) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz)); mesh.position.set(x, y, z); mesh.updateMatrixWorld(true);
  if (kind) mesh.userData.kind = kind;
  return mesh;
};

test("a walk start the roof alone refuses is told apart from one refused for another reason", () => {
  const floor = slab(0, -0.1, 0, 30, 0.2, 30), low = slab(0, 1.75, 0, 4, 0.1, 4, ROOF_KIND);
  assert.equal(isRoofMesh(low), true); assert.equal(isRoofMesh(floor), false);
  const feet = new THREE.Vector3(0, 0, 0);
  // A roof 1.75 m up leaves less than the 1.8 m of headroom a person needs: the roof is the reason.
  assert.equal(roofBlocksWalkStart({ solids: [floor, low], supports: [floor], feet }), true);
  // The same place with the roof clear overhead is not refused at all.
  low.position.y = 1.9; low.updateMatrixWorld(true);
  assert.equal(roofBlocksWalkStart({ solids: [floor, low], supports: [floor], feet }), false);
  // A wall on the spot refuses it with or without the roof, so the roof is not named.
  low.position.y = 1.75; low.updateMatrixWorld(true);
  const wall = slab(0, 1.5, 0, 0.3, 3, 3);
  assert.equal(roofBlocksWalkStart({ solids: [floor, low, wall], supports: [floor], feet }), false);
  // No floor under the spot is refused with or without the roof, so the roof is not named either.
  assert.equal(roofBlocksWalkStart({ solids: [floor, low], supports: [floor], feet: new THREE.Vector3(40, 0, 0) }), false);
  // A roof that is the only solid in the scene never makes a start refusable by itself.
  assert.equal(roofBlocksWalkStart({ solids: [floor], supports: [floor], feet }), false);
});

test("the refusal that names the roof tells the person what to do, and the Design scene wires it", () => {
  assert.match(ROOF_BLOCKS_START_MESSAGE, /Hide the roof to start on this level/);
  const source = readFileSync(new URL("./Architect3D.tsx", import.meta.url), "utf8");
  assert.equal((source.match(/\.userData\.kind = ROOF_KIND/g) ?? []).length, 2, "roof faces and roof trims are both marked");
  assert.match(source, /roofBlocksStart\?\.\(start\)\) throw Error\(ROOF_BLOCKS_START_MESSAGE\)/);
  assert.match(source, /roofBlocksStart = \(start\) => roofBlocksWalkStart\(\{ solids, supports,/);
});
