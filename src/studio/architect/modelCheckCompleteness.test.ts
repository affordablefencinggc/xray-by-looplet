import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall, type ArchitectProject, type Opening, type Wall } from "./model.ts";
import { checkDesignCompleteness, checkModel } from "./modelCheck.ts";

function roomFixture(): ArchitectProject {
  const p = emptyProject("proj-100");
  const l = p.levels[0].id;
  const layer = [
    {
      id: "layer-1",
      name: "Brick",
      thickness: 110,
      kind: "solid" as const,
      hatch: "brick" as const,
      densityKgM3: null,
      rateM2: null,
      supplierReference: "",
      rateRevision: "",
      wastePercent: 0,
    },
  ];
  const pts: [number, number][] = [[0, 0], [5000, 0], [5000, 4000], [0, 4000]];
  for (let i = 0; i < 4; i++) {
    p.walls.push(newWall(p, l, pts[i], pts[(i + 1) % 4], layer));
  }
  p.roomTags.push({ id: "room-1", revision: 1, levelId: l, name: "Studio", point: [2500, 2000] });
  return p;
}

test("#100: reports missing slab and roof when walls exist without them", () => {
  const p = roomFixture();
  const issues = checkModel(p, { includeAdvisories: true });
  const codes = issues.map((i) => i.code);
  assert.ok(codes.includes("no-slab"));
  assert.ok(codes.includes("no-roof"));
  assert.ok(codes.includes("room-no-door"));
  assert.ok(codes.includes("external-wall-no-openings"));
});

test("#100: checks door leaf width limits (> 1200 mm single hinged and < 600 mm)", () => {
  const p = roomFixture();
  p.slabs.push({
    id: "slab-1",
    revision: 1,
    levelId: p.levels[0].id,
    name: "Slab",
    points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]],
    thickness: 150,
    offset: 0,
    material: "Concrete",
  });
  p.roofs.push({
    id: "roof-1",
    revision: 1,
    levelId: p.levels[0].id,
    name: "Roof",
    points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]],
    offset: 2700,
    eaves: 450,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: [0, 1, 2, 3].map(() => ({ pitch: 22.5, gable: false })),
  });
  const door = (id: string, wallId: string, tag: string, width: number, openingType: Opening["openingType"]): Opening => ({
    id,
    revision: 1,
    wallId,
    tag,
    kind: "door",
    openingType,
    offset: 2000,
    width,
    height: 2100,
    sill: 0,
    hinge: "left",
    swing: "in",
  });
  // Wall 0 has oversized single hinged door; Wall 1 has narrow <600 mm door; Wall 2 has double door (ok); Wall 3 has window
  p.openings.push(
    door("d-wide", p.walls[0].id, "D01", 1500, "hinged"),
    door("d-narrow", p.walls[1].id, "D02", 520, "hinged"),
    door("d-double", p.walls[2].id, "D03", 1800, "double"),
    {
      id: "w-1",
      revision: 1,
      wallId: p.walls[3].id,
      tag: "W01",
      kind: "window",
      openingType: "sliding-window",
      offset: 2000,
      width: 1200,
      height: 1200,
      sill: 900,
      hinge: "left",
      swing: "in",
    },
  );

  const issues = checkDesignCompleteness(p);
  const widthIssues = issues.filter((i) => i.code === "door-width-limit");
  assert.equal(widthIssues.length, 2);
  assert.ok(widthIssues.some((i) => i.elements.includes("d-wide")));
  assert.ok(widthIssues.some((i) => i.elements.includes("d-narrow")));
  assert.ok(!issues.some((i) => i.code === "no-slab" || i.code === "no-roof" || i.code === "room-no-door" || i.code === "external-wall-no-openings"));
});

test("#100: distinguishes external walls without openings from internal partitions without openings", () => {
  const p = roomFixture();
  p.slabs.push({
    id: "slab-1",
    revision: 1,
    levelId: p.levels[0].id,
    name: "Slab",
    points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]],
    thickness: 150,
    offset: 0,
    material: "Concrete",
  });
  p.roofs.push({
    id: "roof-1",
    revision: 1,
    levelId: p.levels[0].id,
    name: "Roof",
    points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]],
    offset: 2700,
    eaves: 450,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: [0, 1, 2, 3].map(() => ({ pitch: 22.5, gable: false })),
  });
  // Internal partition splitting room into two rooms; NO openings on internal partition
  const internal: Wall = newWall(p, p.levels[0].id, [2500, 0], [2500, 4000], p.walls[0].layers);
  internal.id = "wall-internal";
  p.walls.push(internal);
  p.roomTags[0].point = [1250, 2000];
  p.roomTags.push({ id: "room-2", revision: 1, levelId: p.levels[0].id, name: "East", point: [3750, 2000] });
  // Put doors/windows on all 4 external walls, leaving internal partition with 0 openings
  for (let i = 0; i < 4; i++) {
    p.openings.push({
      id: `d-${i}`,
      revision: 1,
      wallId: p.walls[i].id,
      tag: `D0${i + 1}`,
      kind: "door",
      openingType: "hinged",
      offset: 1500,
      width: 870,
      height: 2100,
      sill: 0,
      hinge: "left",
      swing: "in",
    });
  }
  const issues = checkDesignCompleteness(p);
  assert.deepEqual(issues, [], "internal partition with 0 openings must not trigger external-wall-no-openings");
});
