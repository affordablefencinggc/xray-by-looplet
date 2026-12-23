import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStarterTemplate } from "../templates/starterTemplates.ts";
import {
  buildProjectInteriorFitout,
  classifyRoomCategory,
  computeRoomWalkTargets,
} from "./interiorStaging.ts";

describe("Universal room-aware interior fit-out & Coastal Pavilion template", () => {
  it("builds the editable 2-storey Coastal Pavilion Residence with cantilevered balcony, balustrade, stair & services kit", () => {
    const design = buildStarterTemplate("coastal-pavilion-2storey");
    assert.equal(design.levels.length, 2);
    assert.ok(design.walls.length >= 16, "has ground podium + upper pavilion walls");
    assert.ok(design.slabs.length >= 2, "has ground slab + cantilevered upper balcony slab");
    assert.ok((design.balustrades?.length ?? 0) >= 3, "has front & side upper balcony balustrades");
    assert.ok((design.stairs?.length ?? 0) >= 1, "has internal entry stair");
    assert.ok((design.servicePoints?.length ?? 0) >= 8, "has house services kit");

    const targets = computeRoomWalkTargets(design);
    assert.ok(targets.some((t) => /Living/i.test(t.label)), "includes Living room jump");
    assert.ok(targets.some((t) => /Kitchen/i.test(t.label)), "includes Kitchen room jump");
    assert.ok(targets.some((t) => /Main Bedroom/i.test(t.label)), "includes Main Bedroom jump");

    const staged = buildProjectInteriorFitout(design, "all", true);
    assert.ok(staged.roomCount >= 4, "stages multiple living/sleeping rooms");
    assert.ok(staged.itemCount >= 25, "generates GPU-instanced furniture, lighting & plants");
  });

  it("stages the editable Office Fit-Out template with Studio, Desks, Meeting & Lounge zones matching OfficeViewport", () => {
    const office = buildStarterTemplate("office-fitout");
    const targets = computeRoomWalkTargets(office);
    assert.ok(targets.some((t) => t.category === "workstations"), "has workstations/studio zone");
    assert.ok(targets.some((t) => t.category === "meeting"), "has meeting room zone");
    assert.ok(targets.some((t) => t.category === "lounge"), "has lounge/breakout zone");

    const staged = buildProjectInteriorFitout(office, "all", true);
    assert.ok(staged.itemCount >= 40, "populates desks, chairs, monitors, pendants & plants");
  });

  it("provides a clean fallback walk target even for a from-scratch project with zero room labels yet", () => {
    const shed = buildStarterTemplate("steel-shed");
    shed.roomTags = [];
    const targets = computeRoomWalkTargets(shed);
    assert.equal(targets.length, 1);
    assert.equal(targets[0]!.id, "building-center");
    assert.equal(classifyRoomCategory("Open plan studio"), "workstations");
    assert.equal(classifyRoomCategory("Boardroom"), "meeting");
    assert.equal(classifyRoomCategory("Master Suite"), "bedroom");
  });
});
