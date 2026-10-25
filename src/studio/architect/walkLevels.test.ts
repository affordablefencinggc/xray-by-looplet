import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hiddenFloorsNote, walkableLevels } from "./walkLevels.ts";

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
