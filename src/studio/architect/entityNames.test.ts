import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { demonstration, emptyProject, removeEntity, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { unusedBoundaryName, unusedGridLabel, unusedOpeningTag } from "./entityNames.ts";

const square: Point[] = [[0, 0], [4000, 0], [4000, 3000], [0, 3000]];

/** A roof or slab added the way the Roof and Slab tools add one: named by the helper, then validated. */
function drawBoundary(p: ArchitectProject, kind: "roof" | "slab"): ArchitectProject {
  const q = structuredClone(p), levelId = q.levels[0]!.id, base = { id: randomUUID(), revision: 1, levelId, name: unusedBoundaryName(q, kind), points: square };
  if (kind === "roof") q.roofs.push({ ...base, offset: 2700, eaves: 450, fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: true, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2, edges: square.map(() => ({ pitch: 22.5, gable: false })) });
  else q.slabs.push({ ...base, thickness: 150, offset: 0, material: "Concrete" });
  return validateProject(q);
}
/** A door or window added the way the Door and Window tools add one, on the demonstration's east wall, which carries none. */
function drawOpening(p: ArchitectProject, kind: "door" | "window", offset: number): ArchitectProject {
  const q = structuredClone(p);
  q.openings.push({ id: randomUUID(), revision: 1, wallId: q.walls[1]!.id, tag: unusedOpeningTag(q, kind), kind, offset, width: 900, height: 2100, sill: 0, hinge: "left", swing: "in" });
  return validateProject(q);
}
function drawGrid(p: ArchitectProject, axis: "x" | "y"): ArchitectProject {
  const q = structuredClone(p);
  q.grids.push({ id: randomUUID(), revision: 1, label: unusedGridLabel(q, axis), axis, position: q.grids.length * 1000 });
  return validateProject(q);
}
const idOf = (items: { id: string; name?: string; tag?: string; label?: string }[], text: string) => items.find((i) => i.name === text || i.tag === text || i.label === text)!.id;

for (const [kind, word, key] of [["roof", "Roof", "roofs"], ["slab", "Slab", "slabs"]] as const) {
  test(`a ${kind} drawn after a deletion takes a name no other ${kind} has, and the numbering is unchanged when nothing was deleted`, () => {
    let p = demonstration("names");
    const original = p[key].map((item) => item.name);
    for (let i = 0; i < 3; i++) p = drawBoundary(p, kind);
    assert.deepEqual(p[key].map((item) => item.name), [...original, `${word} 2`, `${word} 3`, `${word} 4`]);
    // Delete the second one drawn: three are left, so counting alone would call the next one "<word> 4" again.
    p = removeEntity(p, idOf(p[key], `${word} 3`));
    assert.deepEqual(p[key].map((item) => item.name), [...original, `${word} 2`, `${word} 4`]);
    assert.equal(unusedBoundaryName(p, kind), `${word} 5`);
    p = drawBoundary(p, kind);
    const names = p[key].map((item) => item.name);
    assert.equal(new Set(names).size, names.length, `${kind} names are unique: ${names.join(", ")}`);
  });
}

test("a roof or slab someone renamed is respected, and a name used by a wall, slab or roof is never given twice", () => {
  let p = emptyProject("renamed");
  p = drawBoundary(p, "roof");
  p.roofs[0]!.name = "Roof 2";
  assert.equal(unusedBoundaryName(p, "roof"), "Roof 3");
  p = drawBoundary(p, "slab");
  p.slabs[0]!.name = "Roof 3"; // another kind carrying the name counts as taken too
  assert.equal(unusedBoundaryName(p, "roof"), "Roof 4");
  p.walls.push({ ...demonstration("w").walls[0]!, levelId: p.levels[0]!.id, name: "Slab 2" });
  assert.equal(unusedBoundaryName(p, "slab"), "Slab 3");
});

test("a door or window drawn after a deletion gets the next free mark, the same one every time, never a random one", () => {
  const random = Math.random;
  Math.random = () => { throw Error("a new mark must not be chosen at random"); };
  try {
    let p = demonstration("marks");
    assert.deepEqual(p.openings.map((o) => o.tag), ["D01", "W01", "D02"]);
    assert.equal(unusedOpeningTag(p, "door"), "D03");
    assert.equal(unusedOpeningTag(p, "window"), "W02");
    // Delete D01: one door is left, so counting alone gives D02 again.
    p = removeEntity(p, idOf(p.openings, "D01"));
    assert.equal(unusedOpeningTag(p, "door"), "D03");
    p = drawOpening(p, "door", 1500);
    assert.deepEqual(p.openings.map((o) => o.tag), ["W01", "D02", "D03"]);
    assert.equal(unusedOpeningTag(p, "door"), "D04");
    assert.equal(unusedOpeningTag(p, "window"), "W02");
    // Doors and windows are counted apart: in a design with doors only, the first window is W01.
    let doorsOnly = demonstration("doors-only");
    doorsOnly.openings = doorsOnly.openings.filter((o) => o.kind === "door");
    doorsOnly = drawOpening(doorsOnly, "door", 1500);
    assert.deepEqual(doorsOnly.openings.map((o) => o.tag), ["D01", "D02", "D03"]);
    assert.equal(unusedOpeningTag(doorsOnly, "window"), "W01");
  } finally {
    Math.random = random;
  }
});

test("marks are compared without regard to case, as the design asks them to be unique that way", () => {
  const p = demonstration("case");
  p.openings[0]!.tag = "d03"; // D01 renamed: the two doors are d03 and D02, so D03 is next by count and "d03" holds it
  assert.equal(unusedOpeningTag(p, "door"), "D04");
  const q = drawOpening(p, "door", 1500);
  assert.equal(new Set(q.openings.map((o) => o.tag.toLowerCase())).size, q.openings.length);
});

test("a grid line drawn after a deletion gets the next free label on its axis", () => {
  let p = demonstration("grids");
  assert.deepEqual(p.grids.map((g) => g.label), ["A", "B", "1", "2"]);
  assert.equal(unusedGridLabel(p, "x"), "C");
  assert.equal(unusedGridLabel(p, "y"), "3");
  // Delete A and 1: one line is left on each axis, so counting alone gives B and 2 again.
  p = removeEntity(removeEntity(p, idOf(p.grids, "A")), idOf(p.grids, "1"));
  assert.equal(unusedGridLabel(p, "x"), "C");
  assert.equal(unusedGridLabel(p, "y"), "3");
  p = drawGrid(drawGrid(p, "x"), "y");
  assert.deepEqual(p.grids.map((g) => g.label), ["B", "2", "C", "3"]);
});

test("grid letters carry on past Z instead of running into punctuation", () => {
  let p = emptyProject("many");
  for (let i = 0; i < 28; i++) p = drawGrid(p, "x");
  assert.deepEqual(p.grids.slice(24).map((g) => g.label), ["Y", "Z", "AA", "AB"]);
  assert.equal(new Set(p.grids.map((g) => g.label)).size, 28);
});

test("the drawing workspace names what it draws with these helpers and holds no count-based name or random mark", () => {
  const source = readFileSync(new URL("./ArchitectWorkspace.tsx", import.meta.url), "utf8");
  for (const call of ["unusedBoundaryName(", "unusedOpeningTag(", "unusedGridLabel("]) assert.ok(source.includes(call), `ArchitectWorkspace.tsx calls ${call}`);
  assert.ok(!/Math\.random/.test(source), "no mark is chosen at random");
  assert.ok(!/(roofs|slabs)\.length \+ 1/.test(source), "no roof or slab is named by counting");
  assert.ok(!/fromCharCode\(65 \+/.test(source), "no grid label is built by counting");
});
