import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall } from "./model.ts";
import { createAlterationBasis } from "./alterationStage.ts";
import { calculateRepairSchedule } from "./alterationSchedules.ts";

/**
 * PH-01: the repair schedule lists a repaired window, door, slab or roof on its own level. An opening has no level of its own: it stands on the level of the
 * wall that hosts it, so a repaired window on Level 1 is a Level 1 row. It used to read "General" because the schedule looked for a level on the opening itself.
 */
const layer = { id: "brick", name: "Brick", thickness: 110, kind: "solid" as const, hatch: "brick" as const, densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 };

function design() {
  const p = emptyProject("repair-schedule-level");
  p.levels.push({ id: "upper", name: "Level 1", elevation: 3000, height: 2700 });
  const ground = { ...newWall(p, p.levels[0].id, [0, 0], [4000, 0], [layer]), id: "ground-wall", name: "Ground wall", lifecycle: { status: "existing" as const, reference: "Survey 1" } };
  const upper = { ...newWall(p, "upper", [0, 0], [4000, 0], [{ ...layer, id: "brick-2" }]), id: "upper-wall", name: "Upper wall", lifecycle: { status: "existing" as const, reference: "Survey 2" } };
  p.walls.push(ground, upper);
  p.openings.push(
    { id: "window-ground", revision: 1, wallId: ground.id, tag: "W01", kind: "window", offset: 2000, width: 1200, height: 1000, sill: 900, hinge: "left", swing: "in", lifecycle: { status: "repaired", reference: "Survey 3" } },
    { id: "window-upper", revision: 1, wallId: upper.id, tag: "W02", kind: "window", offset: 2000, width: 1200, height: 1000, sill: 900, hinge: "left", swing: "in", lifecycle: { status: "repaired", reference: "Survey 4" } },
  );
  p.slabs.push({ id: "slab-upper", revision: 1, levelId: "upper", name: "Upper slab", points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]], thickness: 150, offset: 0, material: "Concrete", lifecycle: { status: "repaired", reference: "Survey 5" } });
  return p;
}

test("PH-01: a repaired window is listed on the level of its host wall, not as General", () => {
  const p = design();
  const schedule = calculateRepairSchedule(p, createAlterationBasis(p, "Reviewed survey"));
  assert.equal(schedule.ready, true);
  const ground = schedule.rows.find((row) => row.id === "window-ground"), upper = schedule.rows.find((row) => row.id === "window-upper");
  assert.deepEqual([ground?.levelName, ground?.levelId], ["Ground", p.levels[0].id]);
  assert.deepEqual([upper?.levelName, upper?.levelId], ["Level 1", "upper"]);
});

test("PH-01: a repaired slab keeps its own level and no row reads General", () => {
  const p = design();
  const schedule = calculateRepairSchedule(p, createAlterationBasis(p, "Reviewed survey"));
  assert.equal(schedule.rows.find((row) => row.id === "slab-upper")?.levelName, "Level 1");
  assert.deepEqual(schedule.rows.map((row) => row.levelName).sort(), ["Ground", "Level 1", "Level 1"]);
});
