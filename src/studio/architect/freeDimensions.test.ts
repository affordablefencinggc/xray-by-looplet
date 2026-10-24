import test from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, removeEntity, validateProject, type ArchitectProject } from "./model.ts";
import { primitives } from "./drawing.ts";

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
