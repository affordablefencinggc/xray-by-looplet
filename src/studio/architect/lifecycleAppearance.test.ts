import test from "node:test";
import assert from "node:assert/strict";
import { demonstration } from "./model.ts";
import { setElementLifecycle } from "./lifecycle.ts";
import { LIFECYCLE_APPEARANCE, LIFECYCLE_STATUSES, lifecycleElementCounts } from "./lifecycleAppearance.ts";

test("lifecycle appearance gives each classification a distinct labeled color", () => {
  const appearances = LIFECYCLE_STATUSES.map((status) => LIFECYCLE_APPEARANCE[status]);
  assert.deepEqual(appearances.map(({ label }) => label), [
    "Unassigned", "Existing", "Demolished", "New", "Repaired",
  ]);
  assert.equal(new Set(appearances.map(({ color }) => color)).size, LIFECYCLE_STATUSES.length);
});

test("visible lifecycle counts are source-element counts scoped to level and roof visibility", () => {
  let project = demonstration("lifecycle-appearance-counts");
  const assignments = [
    [project.walls[0].id, "demolished"],
    [project.openings[0].id, "new"],
    [project.slabs[0].id, "repaired"],
    [project.roofs[0].id, "existing"],
  ] as const;
  for (const [id, status] of assignments) project = setElementLifecycle(project, id, { status, reference: `Synthetic ${status}` });

  const all = lifecycleElementCounts(project, "all");
  assert.equal(all.demolished, 1);
  assert.equal(all.new, 1);
  assert.equal(all.repaired, 1);
  assert.equal(all.existing, 1);
  assert.ok(all.unassigned > 0, "unclassified authored elements remain visibly unassigned");
  assert.equal(Object.values(all).reduce((sum, count) => sum + count, 0),
    project.walls.length + project.openings.filter((opening) => opening.kind !== "void").length + project.slabs.length + project.roofs.length);

  const ground = lifecycleElementCounts(project, project.levels[0].id);
  const withoutRoofs = lifecycleElementCounts(project, "all", false);
  assert.ok(Object.values(ground).reduce((sum, count) => sum + count, 0) <= Object.values(all).reduce((sum, count) => sum + count, 0));
  assert.equal(Object.values(withoutRoofs).reduce((sum, count) => sum + count, 0),
    Object.values(all).reduce((sum, count) => sum + count, 0) - project.roofs.length);
});
