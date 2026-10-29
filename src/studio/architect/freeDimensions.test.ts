import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, removeEntity, validateProject, type ArchitectProject } from "./model.ts";
import { primitives } from "./drawing.ts";
import { anchorAt, describeAnchor, detachAnchors, dimensionsFollowing, followAnchors, resolveAnchor, type AnchorGeometry, type Followable } from "./dimensionAnchors.ts";

// C-12: a free-standing linear dimension between two picked points: stored, validated, drawn with its measured length, and removable.
const withDim = (a: [number, number], b: [number, number], over: Record<string, unknown> = {}): ArchitectProject => {
  const p = demonstration("job-c12");
  return { ...p, freeDimensions: [{ id: "00000000-0000-4000-8000-0000000000f1", revision: 1, levelId: p.levels[0].id, a, b, offset: 650, ...over }] } as ArchitectProject;
};
const texts = (p: ArchitectProject, view: "plan" | "north" = "plan") => primitives(p, p.levels[0].id, view).filter(i => i.kind === "text").map(i => i.text);

test("records without free dimensions stay valid, and a free dimension validates and round-trips through the model", () => {
  assert.doesNotThrow(() => validateProject(emptyProject("job-c12")));
  const p = validateProject(withDim([0, 0], [3000, 4000]));
  assert.equal(p.freeDimensions?.length, 1);
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(p))).freeDimensions, p.freeDimensions);
});

test("a free dimension must span at least 1 mm, sit on a real level, and have a unique identity", () => {
  assert.throws(() => validateProject(withDim([100, 100], [100.5, 100])), /at least 1 mm/);
  assert.throws(() => validateProject(withDim([0, 0], [10, 0], { levelId: "00000000-0000-4000-8000-00000000dead" })), /missing level/);
  const p = demonstration("job-c12");
  assert.throws(() => validateProject({ ...p, freeDimensions: [{ id: p.walls[0].id, revision: 1, levelId: p.levels[0].id, a: [0, 0], b: [10, 0], offset: 100 }] }), /Duplicate physical identity/);
});

test("the plan draws the measured length between the two points, along the line, not the wall length", () => {
  assert.ok(texts(withDim([0, 0], [3000, 4000])).includes("5000"), "a 3-4-5 diagonal reads 5000");
  assert.ok(texts(withDim([1000, 1000], [1000, 3500])).includes("2500"), "a vertical run reads 2500");
  assert.ok(!texts(withDim([0, 0], [3000, 4000])).includes("5001"));
  const pr = withDim([0, 0], [4000, 0]);
  const lines = primitives(pr, pr.levels[0].id, "plan").filter(i => i.kind === "line" && i.id === "00000000-0000-4000-8000-0000000000f1");
  assert.equal(lines.length, 2 + 1 + 2, "two extension lines, the dimension line and two ticks");
});

test("deleting the dimension removes it and leaves everything else", () => {
  const p = withDim([0, 0], [2000, 0]);
  const q = removeEntity(p, "00000000-0000-4000-8000-0000000000f1");
  assert.equal((q.freeDimensions ?? []).length, 0);
  assert.equal(q.walls.length, p.walls.length);
});

// ---- C-12 part 1: a dimension end follows the element it was picked on (the module that resolves the references; model.ts and the editor use it) --------------------------------------------------------

const L1 = "level-1", L2 = "level-2";
const geometry = (): AnchorGeometry => ({
  walls: [{ id: "wall-1", levelId: L1, name: "Wall 1", a: [0, 0], b: [4000, 0] }, { id: "wall-2", levelId: L1, name: "Wall 2", a: [4000, 0], b: [4000, 3000] }, { id: "wall-up", levelId: L2, name: "Upper wall", a: [0, 0], b: [0, 2000] }],
  lines: [{ id: "line-1", levelId: L1, a: [1000, 1000], b: [2500, 1000] }],
  circles: [{ id: "circle-1", levelId: L1, center: [6000, 1500] }],
  arcs: [{ id: "arc-1", levelId: L1, center: [1000, 2000], radius: 500, startAngle: 0, endAngle: Math.PI / 2 }],
});
const near = (point: [number, number] | undefined, x: number, y: number, message: string) => {
  assert.ok(point && Math.hypot(point[0] - x, point[1] - y) < 1e-6, `${message}: ${JSON.stringify(point)} is not [${x}, ${y}]`);
};

test("an anchor resolves to the end of a wall or a line, the centre of a circle, and the centre and ends of a curve, and to nothing for an end the element does not have", () => {
  const g = geometry();
  near(resolveAnchor(g, { id: "wall-1", end: "a" })?.point, 0, 0, "wall start");
  near(resolveAnchor(g, { id: "wall-1", end: "b" })?.point, 4000, 0, "wall end");
  near(resolveAnchor(g, { id: "line-1", end: "b" })?.point, 2500, 1000, "line end");
  near(resolveAnchor(g, { id: "circle-1", end: "center" })?.point, 6000, 1500, "circle centre");
  near(resolveAnchor(g, { id: "arc-1", end: "center" })?.point, 1000, 2000, "curve centre");
  near(resolveAnchor(g, { id: "arc-1", end: "start" })?.point, 1500, 2000, "curve start at angle 0");
  near(resolveAnchor(g, { id: "arc-1", end: "end" })?.point, 1000, 2500, "curve end at a quarter turn");
  assert.equal(resolveAnchor(g, { id: "wall-up", end: "a" })?.levelId, L2, "it says which level the element is on");
  assert.equal(resolveAnchor(g, { id: "wall-1", end: "center" }), null, "a wall has no centre");
  assert.equal(resolveAnchor(g, { id: "circle-1", end: "a" }), null, "a circle has no start");
  assert.equal(resolveAnchor(g, { id: "arc-1", end: "a" }), null, "a curve has no a end");
  assert.equal(resolveAnchor(g, { id: "no-such-element", end: "a" }), null);
});

test("a picked point is matched to the element end under it, on its own level only, wall first, and a point the editor rounded still matches", () => {
  const g = geometry();
  assert.deepEqual(anchorAt(g, L1, [4000, 0]), { id: "wall-1", end: "b" }, "a corner shared by two walls follows the wall that comes first in the design");
  assert.deepEqual(anchorAt(g, L1, [4000, 3000]), { id: "wall-2", end: "b" });
  assert.deepEqual(anchorAt(g, L1, [1000, 1000]), { id: "line-1", end: "a" });
  assert.deepEqual(anchorAt(g, L1, [6000, 1500]), { id: "circle-1", end: "center" });
  assert.deepEqual(anchorAt(g, L1, [1000, 2000]), { id: "arc-1", end: "center" });
  assert.deepEqual(anchorAt(g, L1, [1000, 2500]), { id: "arc-1", end: "end" }, "the end of a curve is computed from its angle");
  assert.deepEqual(anchorAt(g, L1, [1500.0004, 1999.9996]), { id: "arc-1", end: "start" }, "a point rounded to a thousandth of a millimetre still matches");
  assert.equal(anchorAt(g, L1, [4000.5, 0]), null, "half a millimetre away is a fixed point");
  assert.equal(anchorAt(g, L1, [2000, 0]), null, "the middle of a wall is not an end");
  assert.equal(anchorAt(g, L1, [0, 2000]), null, "the end of the wall on the other level is not on this level");
  assert.deepEqual(anchorAt(g, L2, [0, 2000]), { id: "wall-up", end: "b" });
});

test("following sets the dimension's points from the elements, leaves a fixed end alone, changes nothing a second time, and refuses a missing element or one on another level", () => {
  const g = geometry();
  const make = (): AnchorGeometry & { freeDimensions: Followable[] } => ({ ...g, freeDimensions: [{ id: "d-1", levelId: L1, a: [10, 10], b: [20, 20], aRef: { id: "wall-1", end: "b" }, bRef: { id: "circle-1", end: "center" } }, { id: "d-2", levelId: L1, a: [7, 8], b: [9, 9], aRef: { id: "wall-2", end: "a" } }] });
  const p = make();
  followAnchors(p);
  near(p.freeDimensions[0].a, 4000, 0, "end a follows the wall's end");
  near(p.freeDimensions[0].b, 6000, 1500, "end b follows the circle's centre");
  near(p.freeDimensions[1].a, 4000, 0, "the second dimension follows the wall that starts at the corner");
  assert.deepEqual(p.freeDimensions[1].b, [9, 9], "an end with no reference stays where it was picked");
  const once = structuredClone(p);
  followAnchors(p);
  assert.deepEqual(p, once, "following again changes nothing");
  // the wall moves: the dimension's point moves with it
  const moved = make();
  moved.walls[0].b = [4500, 0];
  followAnchors(moved);
  near(moved.freeDimensions[0].a, 4500, 0, "the end of the wall moved, so did the dimension's point");
  const missing = make();
  missing.freeDimensions[0].aRef = { id: "gone", end: "a" };
  assert.throws(() => followAnchors(missing), /not in the design/);
  const otherLevel = make();
  otherLevel.freeDimensions[0].aRef = { id: "wall-up", end: "a" };
  assert.throws(() => followAnchors(otherLevel), /another level/);
  const noEnd = make();
  noEnd.freeDimensions[0].aRef = { id: "wall-1", end: "center" };
  assert.throws(() => followAnchors(noEnd), /not in the design/, "an end the element does not have is refused the same way");
});

test("what an end follows is told in words, the dimensions that follow an element are found, and detaching keeps the points and drops the references", () => {
  const g = geometry();
  assert.equal(describeAnchor(g, { id: "wall-1", end: "a" }), "start of Wall 1");
  assert.equal(describeAnchor(g, { id: "wall-2", end: "b" }), "end of Wall 2");
  assert.equal(describeAnchor(g, { id: "line-1", end: "b" }), "end of a reference line");
  assert.equal(describeAnchor(g, { id: "circle-1", end: "center" }), "centre of a reference circle");
  assert.equal(describeAnchor(g, { id: "arc-1", end: "center" }), "centre of a curve");
  assert.equal(describeAnchor(g, { id: "arc-1", end: "end" }), "end of a curve");
  assert.match(describeAnchor(g, { id: "gone", end: "a" }), /no longer in the design/);
  const dims: Followable[] = [{ id: "d-1", levelId: L1, a: [0, 0], b: [4000, 0], aRef: { id: "wall-1", end: "a" }, bRef: { id: "wall-1", end: "b" } }, { id: "d-2", levelId: L1, a: [1, 1], b: [2, 2] }, { id: "d-3", levelId: L1, a: [3, 3], b: [4, 4], bRef: { id: "circle-1", end: "center" } }];
  assert.deepEqual(dimensionsFollowing({ freeDimensions: dims }, new Set(["wall-1"])), ["d-1"]);
  assert.deepEqual(dimensionsFollowing({ freeDimensions: dims }, new Set(["circle-1", "wall-1"])), ["d-1", "d-3"]);
  assert.deepEqual(dimensionsFollowing({ freeDimensions: dims }, new Set(["wall-2"])), []);
  assert.deepEqual(dimensionsFollowing({}, new Set(["wall-1"])), [], "a design with no free dimensions has none");
  const detached = detachAnchors({ freeDimensions: dims }, "d-1");
  assert.deepEqual(detached.freeDimensions[0], { id: "d-1", levelId: L1, a: [0, 0], b: [4000, 0] }, "the points stay, the references go");
  assert.ok(!("aRef" in detached.freeDimensions[0]) && !("bRef" in detached.freeDimensions[0]), "no undefined-valued keys are left behind");
  assert.deepEqual(detached.freeDimensions[2].bRef, { id: "circle-1", end: "center" }, "another dimension is untouched");
  assert.ok(dims[0].aRef, "and the design it was made from is not changed");
});
