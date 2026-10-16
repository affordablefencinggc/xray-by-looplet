import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { polygonProblem } from "./polygon.ts";

const p = (x: number, y: number) => ({ x, y });

describe("polygonProblem", () => {
  it("accepts a redundant vertex lying on a straight edge", () => {
    assert.equal(polygonProblem([p(0, 0), p(4, 0), p(8, 0), p(4, 4)]), null);
  });

  it("accepts simple outlines, convex or not, either winding", () => {
    assert.equal(polygonProblem([p(0, 0), p(4, 0), p(4, 3), p(0, 3)]), null);
    assert.equal(polygonProblem([p(0, 0), p(0, 3), p(4, 3), p(4, 0)]), null);
    // L shape
    assert.equal(polygonProblem([p(0, 0), p(6, 0), p(6, 2), p(2, 2), p(2, 5), p(0, 5)]), null);
    // triangle
    assert.equal(polygonProblem([p(0, 0), p(10, 0), p(5, 8)]), null);
  });

  it("accepts a very large and a very small outline alike", () => {
    assert.equal(polygonProblem([p(0, 0), p(5e6, 0), p(5e6, 4e6), p(0, 4e6)]), null);
    assert.equal(polygonProblem([p(0, 0), p(1e-4, 0), p(1e-4, 1e-4), p(0, 1e-4)]), null);
  });

  it("refuses a bow-tie, whose shoelace sum looks plausible and is wrong", () => {
    assert.equal(polygonProblem([p(0, 0), p(4, 4), p(4, 0), p(0, 4)]), "crosses itself");
  });

  it("refuses an outline that touches itself at a vertex", () => {
    // pinched at (2,2): two triangles sharing a point
    assert.equal(polygonProblem([p(0, 0), p(2, 2), p(4, 0), p(4, 4), p(2, 2), p(0, 4)]), "crosses itself");
  });

  it("refuses a vertex that lands on another edge", () => {
    assert.equal(polygonProblem([p(0, 0), p(6, 0), p(6, 6), p(3, 0), p(0, 6)]), "crosses itself");
  });

  it("refuses spikes, repeated points and zero area", () => {
    // walks out to (8,0) and straight back over its own edge
    assert.equal(polygonProblem([p(0, 0), p(8, 0), p(4, 0), p(4, 4)]), "folds back on itself");
    assert.equal(polygonProblem([p(0, 0), p(4, 0), p(4, 0), p(4, 4)]), "repeats a point");
    // three collinear points enclose nothing; the closing edge also runs back over the others
    assert.match(polygonProblem([p(0, 0), p(2, 0), p(5, 0)]) ?? "", /^(folds back on itself|encloses no area)$/);
    assert.equal(polygonProblem([p(1, 1), p(1, 1), p(1, 1)]), "has no size");
  });

  it("refuses too few points and non-finite coordinates", () => {
    assert.equal(polygonProblem([p(0, 0), p(1, 1)]), "needs at least three points");
    assert.equal(polygonProblem([p(0, 0), p(Number.NaN, 1), p(2, 2)]), "has a point that is not a number");
  });
});
