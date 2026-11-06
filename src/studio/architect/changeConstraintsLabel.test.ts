import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { addRectangleRoom, addRoomOutline, addWallRelation, releaseRoomOutline, removeConstraint } from "./parameters.ts";
import { RELATION_WALLS as W, relationDesign } from "./wallRelations.fixture.ts";

// C-11: Undo and Redo name a constraint that changed in place (a room let go of its floor slab or its roof: no object was added or removed, only the room's constraint) "change constraints", not the general
// "change design settings". Every other name keeps what it was.
let seq = 0;
const nid = () => `label-${++seq}`;

/** The demonstration with a room at (20000, 0): bare, with its floor slab, and with its floor slab and roof. */
function room() {
  const base = validateProject(demonstration("change-constraints-label")), level = base.levels[0]!.id;
  const made = addRectangleRoom(base, { levelId: level, origin: [20000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 }, nid);
  const withSlab = addRoomOutline(made.project, made.constraintId, "slab", nid);
  const withRoof = addRoomOutline(withSlab.project, made.constraintId, "roof", nid);
  return { bare: made.project, withSlab: withSlab.project, both: withRoof.project, constraintId: made.constraintId };
}
const label = (before: ArchitectProject, after: ArchitectProject) => describeArchitectChange(before, after);

test("letting a room go of its floor slab or its roof is named change constraints: the objects stay and only the room's constraint changes", () => {
  const { both, constraintId } = room();
  const noSlab = releaseRoomOutline(both, constraintId, "slab"), noRoof = releaseRoomOutline(both, constraintId, "roof"), neither = releaseRoomOutline(noSlab, constraintId, "roof");
  assert.equal(noSlab.slabs.length, both.slabs.length, "the slab is still in the design");
  assert.equal(noRoof.roofs.length, both.roofs.length, "the roof is still in the design");
  assert.equal(label(both, noSlab), "change constraints", "Release floor slab");
  assert.equal(label(both, noRoof), "change constraints", "Release roof");
  assert.equal(label(noSlab, neither), "change constraints", "Release roof after the slab");
});

test("the names that were already there keep what they were: add slab, add roof, add constraint, remove constraint, change design settings", () => {
  const { bare, withSlab, both } = room();
  assert.equal(label(bare, withSlab), "add slab", "a room given a floor slab adds an object");
  assert.equal(label(withSlab, both), "add roof");
  const free = relationDesign("change-constraints-label-relations");
  const made = addWallRelation(free, { wallId: W.B.id, baseWallId: W.A.id, relation: "parallel" }, nid);
  assert.equal(label(free, made.project), "add constraint");
  assert.equal(label(made.project, removeConstraint(made.project, made.constraintId)), "remove constraint");
  // Something else about the design changed and the constraints did not: the general name stays.
  assert.equal(label(both, { ...both, address: "elsewhere" }), "change design settings", "a room with a slab and a roof, an address changed");
  assert.equal(label(free, { ...free, address: "elsewhere" }), "change design settings", "no constraints, an address changed");
});
