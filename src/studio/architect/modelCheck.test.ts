import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject, type ArchitectProject, type Wall } from "./model.ts";
import { checkModel } from "./modelCheck.ts";

// Q-04: the model check names duplicate walls, overlapping walls and open rooms in words, and leaves a sound model alone.
const base = emptyProject("job-q04");
const L = base.levels[0].id;
const wall = (id: string, a: [number, number], b: [number, number], extra: Partial<Wall> = {}): Wall => ({
  id, levelId: L, name: id, a, b, height: 2700,
  layers: [{ id: "l-" + id, name: "Brickwork", thickness: 110, kind: "solid", hatch: "brick", densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 }],
  ...extra,
} as unknown as Wall);
const room = (id: string, name: string, point: [number, number]) => ({ id, levelId: L, name, point }) as ArchitectProject["roomTags"][number];
const box = (): Wall[] => [wall("n", [0, 4000], [5000, 4000]), wall("e", [5000, 4000], [5000, 0]), wall("s", [5000, 0], [0, 0]), wall("w", [0, 0], [0, 4000])];
const project = (walls: Wall[], roomTags: ArchitectProject["roomTags"] = []): ArchitectProject => ({ ...base, walls, roomTags });

test("a sound closed room reports nothing", () => {
  assert.deepEqual(checkModel(project(box(), [room("r", "Studio", [2500, 2000])])), []);
});

test("a wall drawn twice is a duplicate, in either direction, and says what that costs", () => {
  for (const second of [wall("dup", [0, 0], [5000, 0]), wall("dup", [5000, 0], [0, 0])]) {
    const issues = checkModel(project([wall("a", [0, 0], [5000, 0]), second]));
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, "duplicate-wall");
    assert.match(issues[0].message, /hidden duplicate surface and its wall area and cost count twice/);
  }
});

test("walls overlapping along one line are reported with the length; walls that only meet at an end are not", () => {
  const overlap = checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [3000, 0], [8000, 0])]));
  assert.deepEqual(overlap.map(i => i.code), ["overlapping-walls"]);
  assert.match(overlap[0].message, /overlap for 2000 mm/);
  assert.deepEqual(checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [5000, 0], [8000, 0])])), [], "end to end is fine");
  assert.deepEqual(checkModel(project([wall("a", [0, 0], [5000, 0]), wall("b", [0, 100], [5000, 100])])), [], "parallel but apart is fine");
});

test("a demolished wall and the new wall that replaces it may share a line", () => {
  const lifecycle = (status: string) => ({ status }) as unknown as Wall["lifecycle"];
  assert.deepEqual(checkModel(project([wall("old", [0, 0], [5000, 0], { lifecycle: lifecycle("demolished") }), wall("new", [0, 0], [5000, 0], { lifecycle: lifecycle("new") })])), []);
});

test("a room with a wall missing on one side is open and names the side; a room with no walls says so", () => {
  const open = checkModel(project(box().filter(w => w.id !== "e"), [room("r", "Studio", [2500, 2000])]));
  assert.deepEqual(open.map(i => i.code), ["open-room"]);
  assert.match(open[0].message, /Room "Studio" .* has no wall to its east, so it is not enclosed/);
  assert.match(checkModel(project([], [room("r", "Hall", [10, 10])]))[0].message, /has no walls on its level/);
});

test("a room on another level is not judged by this level's walls", () => {
  const p = project(box(), [{ ...room("r", "Upstairs", [2500, 2000]), levelId: "lvl-2" }]);
  p.levels = [...p.levels, { id: "lvl-2", name: "First", elevation: 2700, height: 2700 }];
  assert.match(checkModel(p)[0].message, /no walls on its level/);
});
