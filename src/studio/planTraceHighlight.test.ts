import assert from "node:assert/strict";
import test from "node:test";
import { planHighlightFor, planHighlightRect } from "./planTraceHighlight.ts";

test("a picked part with a source page and a real region offers a highlight", () => {
  assert.deepEqual(planHighlightFor({ page: 6, region: [100, 200, 180.5, 230] }, "Wall run 3"), { page: 6, region: [100, 200, 180.5, 230], label: "Wall run 3" });
});

test("a missing, malformed or empty source is not offered as a highlight", () => {
  assert.equal(planHighlightFor(undefined, "x"), null);
  assert.equal(planHighlightFor({}, "x"), null);
  assert.equal(planHighlightFor({ page: 0, region: [0, 0, 1, 1] }, "x"), null);
  assert.deepEqual(planHighlightFor({ page: 120, region: [0, 0, 1, 1] }, "x"), { page: 120, region: [0, 0, 1, 1], label: "x" });
  assert.equal(planHighlightFor({ page: 2001, region: [0, 0, 1, 1] }, "x"), null);
  assert.equal(planHighlightFor({ page: 1.5, region: [0, 0, 1, 1] }, "x"), null);
  assert.equal(planHighlightFor({ page: "6", region: [0, 0, 1, 1] }, "x"), null);
  assert.equal(planHighlightFor({ page: 6, region: [0, 0, 1] }, "x"), null);
  assert.equal(planHighlightFor({ page: 6, region: [0, 0, 1, Number.NaN] }, "x"), null);
  assert.equal(planHighlightFor({ page: 6, region: [0, 0, "1", 1] }, "x"), null);
  assert.equal(planHighlightFor({ page: 6, region: [10, 10, 10, 20] }, "x"), null);
  assert.equal(planHighlightFor({ page: 6, region: [10, 20, 30, 10] }, "x"), null);
});

test("the drawn rectangle stays inside the page and is never too small to see", () => {
  assert.deepEqual(planHighlightRect([100, 200, 180, 230], 1190, 842), { x: 100, y: 200, width: 80, height: 30 });
  assert.deepEqual(planHighlightRect([-20, -5, 40, 30], 1190, 842), { x: 0, y: 0, width: 40, height: 30 });
  assert.deepEqual(planHighlightRect([1150, 800, 1300, 900], 1190, 842), { x: 1150, y: 800, width: 40, height: 42 });
  const thin = planHighlightRect([100, 200, 101, 260], 1190, 842)!;
  assert.ok(thin.width >= 8 && thin.height === 60, JSON.stringify(thin));
  assert.equal(planHighlightRect([2000, 2000, 2100, 2100], 1190, 842), null);
  assert.equal(planHighlightRect([0, 0, 10, 10], 0, 842), null);
});
