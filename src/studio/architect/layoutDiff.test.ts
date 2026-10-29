// X-07: the AI layout review shows what the proposal changes on the level, overlaid: walls and openings kept, removed and added.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demonstration, uuid, type ArchitectProject } from "./model.ts";
import { layoutChanges } from "./layoutDiff.ts";

const BASE = demonstration("x07-current");
const current = () => structuredClone(BASE);
/** The proposal the X-07 journey's fixture returns: the four outer walls of the demonstration, no openings, one room. */
function outerOnly(): ArchitectProject {
  const p = structuredClone(current());
  const level = p.levels[0].id;
  const renamed = new Map(p.walls.slice(0, 4).map((w) => [w.id, uuid()]));
  p.walls = p.walls.slice(0, 4).map((w) => ({ ...w, id: renamed.get(w.id)! }));
  p.dimensions = p.dimensions.filter((d) => renamed.has(d.wallId)).map((d) => ({ ...d, wallId: renamed.get(d.wallId)! }));
  p.openings = [];
  p.roomTags = [{ id: uuid(), revision: 1, levelId: level, point: [4500, 3000], name: "Studio" }];
  return p;
}

test("walls are matched by where they are, not by id: the four outer walls are kept, the inner wall removed", () => {
  const changes = layoutChanges(current(), outerOnly(), current().levels[0].id);
  assert.deepEqual(changes.walls, { kept: 4, removed: 1, added: 0 });
  assert.deepEqual(changes.openings, { kept: 0, removed: 3, added: 0 });
  assert.equal(changes.summary, "4 walls kept, 1 wall removed, 3 openings removed, no walls added.");
});

test("a wall drawn the other way round is the same wall; a wall moved by more than 1 mm is a removal and an addition", () => {
  const p = outerOnly();
  p.walls[0] = { ...p.walls[0], a: p.walls[0].b, b: p.walls[0].a };
  p.walls[1] = { ...p.walls[1], a: [p.walls[1].a[0] + 300, p.walls[1].a[1]], b: [p.walls[1].b[0] + 300, p.walls[1].b[1]] };
  const changes = layoutChanges(current(), p, current().levels[0].id);
  assert.deepEqual(changes.walls, { kept: 3, removed: 2, added: 1 });
});

test("the overlay draws kept elements as they are, removed ones red and dashed from the current design, added ones green", () => {
  const p = outerOnly();
  p.walls.push({ ...p.walls[0], id: uuid(), a: [3000, 0], b: [3000, 6000] });
  const level = current().levels[0].id;
  const changes = layoutChanges(current(), p, level);
  const removedWall = current().walls[4].id, addedWall = p.walls[4].id, keptWall = p.walls[0].id;
  const of = (id: string) => changes.items.filter((i) => i.id === id && i.kind === "path");
  assert.ok(of(removedWall).length > 0 && of(removedWall).every((i) => i.dash && i.stroke === "#b42318"), "the removed inner wall is red and dashed");
  assert.ok(of(addedWall).length > 0 && of(addedWall).every((i) => i.stroke === "#0f7a3d"), "the added wall is green");
  assert.ok(of(keptWall).length > 0 && of(keptWall).every((i) => i.stroke !== "#0f7a3d" && !i.dash), "a kept wall is drawn as it is");
  assert.deepEqual(changes.walls, { kept: 4, removed: 1, added: 1 });
});

test("an opening is kept when its host wall is kept and it sits at the same place with the same size and kind", () => {
  const p = structuredClone(current());
  p.openings[1] = { ...p.openings[1], width: p.openings[1].width + 200 };
  const changes = layoutChanges(current(), p, current().levels[0].id);
  assert.deepEqual(changes.openings, { kept: 2, removed: 1, added: 1 });
  assert.equal(layoutChanges(current(), current(), current().levels[0].id).summary, "No change to walls or openings on this level.");
});

test("the review pane shows the changes overlay with its summary, beside the two drawings", () => {
  const source = readFileSync(new URL("./ArchitectAi.tsx", import.meta.url), "utf8");
  assert.match(source, /const changes = activeProposal \? layoutChanges\(p, activeProposal\.design, levelId\) : null;/);
  assert.match(source, /aria-label="Changes on this level: kept, removed and added"/);
  assert.match(source, /data-layout-changes=\{changes\.summary\}/);
  assert.match(source, /\n\s+\{changes && \(\n\s+<figure className="arch-ai-changes"/, "the overlay is rendered whenever there is a proposal");
});
