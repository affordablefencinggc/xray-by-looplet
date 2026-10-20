import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  buildLineIndex, constrainAngle, emptyLinework, resolveLinePoint, sanitizeLinework,
  segmentIntersection, snapToLinework, MAX_SEGMENTS, type Linework,
} from "./linework.ts";
import { lineworkKey, lineworkSourceScope, lineworkSourceScopeMatches } from "./lineworkSource.ts";

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

/** A 100 x 60 rectangle drawn as four lines, plus a diagonal across it. */
const box: Linework = {
  lines: [0, 0, 100, 0, 100, 0, 100, 60, 100, 60, 0, 60, 0, 60, 0, 0, 0, 0, 100, 60],
  points: [],
  truncated: false,
};
const index = buildLineIndex(box);
const lineworkProviderSource = readFileSync(new URL("./LineworkProvider.tsx", import.meta.url), "utf8");

describe("linework project source scope", () => {
  const sourceSha256 = "a".repeat(64);
  const documentId = "synthetic-shared-document";
  const binary = { documentId, sha256: sourceSha256, kind: "pdf" };
  const projectA = {
    job: {
      id: "synthetic-project-a",
      activeDocumentId: documentId,
      documents: [{ id: documentId, sha256: sourceSha256, kind: "pdf" }],
    },
    activePlanProjectId: "synthetic-project-a",
    activePlanBinary: binary,
  };

  it("uses a different in-memory key for copied project sources", () => {
    assert.notEqual(
      lineworkKey("synthetic-project-a", documentId, sourceSha256, 0),
      lineworkKey("synthetic-project-b", documentId, sourceSha256, 0),
    );
  });

  it("does not accept Project A bytes after Project B becomes active", () => {
    const scopeA = lineworkSourceScope(projectA);
    assert.deepEqual(scopeA, { projectId: "synthetic-project-a", documentId, sourceSha256 });
    const projectBWithABytes = {
      ...projectA,
      job: { ...projectA.job, id: "synthetic-project-b" },
    };
    assert.equal(lineworkSourceScope(projectBWithABytes), null);
    assert.equal(lineworkSourceScopeMatches(projectBWithABytes, scopeA!), false);
  });

  it("requires the active document and its exact source revision as well as project ownership", () => {
    const scopeA = lineworkSourceScope(projectA)!;
    assert.equal(
      lineworkSourceScope({ ...projectA, job: { ...projectA.job, activeDocumentId: "other-document" } }),
      null,
    );
    assert.equal(
      lineworkSourceScope({
        ...projectA,
        activePlanBinary: { ...binary, sha256: "b".repeat(64) },
      }),
      null,
    );
    assert.equal(lineworkSourceScopeMatches(projectA, scopeA), true);
  });

  it("uses the project source gate before loading and before accepting PDF results", () => {
    assert.match(lineworkProviderSource, /lineworkSourceScope\(\{ job, activePlanProjectId, activePlanBinary \}\)/);
    assert.match(
      lineworkProviderSource,
      /lineworkKey\(sourceScope\.projectId, sourceScope\.documentId, sourceScope\.sourceSha256, sheet\)/,
    );
    const rechecks = lineworkProviderSource.match(/lineworkSourceScopeMatches\(useStudio\.getState\(\), sourceScope\)/g) ?? [];
    assert.equal(rechecks.length, 1, "one shared current-source guard must protect every settled result path");
  });
});

describe("snapping to linework", () => {
  it("snaps to an endpoint", () => {
    const hit = snapToLinework(index, { x: 98, y: 2 }, { radius: 6 })!;
    assert.equal(hit.kind, "endpoint");
    assert.deepEqual(hit.point, { x: 100, y: 0 });
  });

  it("snaps to a midpoint", () => {
    const hit = snapToLinework(index, { x: 52, y: 2 }, { radius: 6 })!;
    assert.equal(hit.kind, "midpoint");
    assert.deepEqual(hit.point, { x: 50, y: 0 });
  });

  it("snaps to the crossing of two lines that do not end there", () => {
    const crossing = buildLineIndex({ lines: [0, 0, 100, 100, 0, 100, 100, 0], points: [], truncated: false });
    const hit = snapToLinework(crossing, { x: 52, y: 49 }, { radius: 8 })!;
    assert.equal(hit.kind, "intersection");
    near(hit.point.x, 50); near(hit.point.y, 50);
  });

  it("snaps to the nearest point on a line when nothing else is close", () => {
    const hit = snapToLinework(index, { x: 30, y: 3 }, { radius: 6 })!;
    assert.equal(hit.kind, "nearest");
    assert.deepEqual(hit.point, { x: 30, y: 0 });
  });

  it("slides onto a line only when clearly on it, but takes real points from further away", () => {
    // 5 away from the top edge, mid-way along it: beyond half the radius of 8.
    assert.equal(snapToLinework(index, { x: 30, y: 5 }, { radius: 8 }), null);
    assert.equal(snapToLinework(index, { x: 30, y: 3 }, { radius: 8 })?.kind, "nearest");
    // An endpoint 6 away is still offered at the same radius.
    assert.equal(snapToLinework(index, { x: 94, y: 0 }, { radius: 8 })?.kind, "endpoint");
  });

  it("returns nothing outside the radius or on an empty sheet", () => {
    assert.equal(snapToLinework(index, { x: 20, y: 45 }, { radius: 5 }), null);
    assert.equal(snapToLinework(buildLineIndex(emptyLinework()), { x: 1, y: 1 }, { radius: 50 }), null);
  });

  it("prefers an endpoint to a nearest-point on the same line", () => {
    const hit = snapToLinework(index, { x: 3, y: 1 }, { radius: 8 })!;
    assert.equal(hit.kind, "endpoint");
    assert.deepEqual(hit.point, { x: 0, y: 0 });
  });

  it("a midpoint under the cursor beats a far endpoint, and a close endpoint beats a midpoint", () => {
    const hit = snapToLinework(index, { x: 50, y: 0 }, { radius: 60 })!;
    assert.equal(hit.kind, "midpoint");
    const hit2 = snapToLinework(index, { x: 2, y: 0 }, { radius: 60 })!;
    assert.equal(hit2.kind, "endpoint");
  });

  it("offers the foot of a perpendicular from the previous point", () => {
    const hit = snapToLinework(index, { x: 33, y: 2 }, { radius: 8, from: { x: 30, y: 30 }, kinds: new Set(["perpendicular"]) })!;
    assert.equal(hit.kind, "perpendicular");
    assert.deepEqual(hit.point, { x: 30, y: 0 });
  });

  it("only offers the kinds that are allowed", () => {
    const hit = snapToLinework(index, { x: 98, y: 2 }, { radius: 6, kinds: new Set(["midpoint"]) });
    assert.equal(hit, null);
  });

  it("snaps to the ends of arcs and curves (points), not to their flattened pieces", () => {
    const arc = buildLineIndex({ lines: [], points: [10, 10, 40, 10], truncated: false });
    const hit = snapToLinework(arc, { x: 41, y: 9 }, { radius: 5 })!;
    assert.equal(hit.kind, "endpoint");
    assert.deepEqual(hit.point, { x: 40, y: 10 });
  });

  it("ignores a non finite pointer and a bad radius", () => {
    assert.equal(snapToLinework(index, { x: NaN, y: 0 }, { radius: 5 }), null);
    assert.equal(snapToLinework(index, { x: 0, y: 0 }, { radius: 0 }), null);
    assert.equal(snapToLinework(index, { x: 0, y: 0 }, { radius: -3 }), null);
  });

  it("copes with a long diagonal that spans most of the grid", () => {
    const long = buildLineIndex({ lines: [0, 0, 100000, 90000, 5, 5, 6, 6], points: [], truncated: false });
    const hit = snapToLinework(long, { x: 50000, y: 45000.4 }, { radius: 3 })!;
    assert.equal(hit.kind, "midpoint");
  });

  it("finds geometry in a large sheet quickly", () => {
    const lines: number[] = [];
    for (let i = 0; i < 100_000; i += 1) {
      const x = (i % 500) * 10, y = Math.floor(i / 500) * 10;
      lines.push(x, y, x + 8, y + 3);
    }
    const big = buildLineIndex({ lines, points: [], truncated: false });
    const started = performance.now();
    for (let k = 0; k < 200; k += 1) snapToLinework(big, { x: 2500 + k, y: 500 }, { radius: 12 });
    const perQuery = (performance.now() - started) / 200;
    assert.ok(perQuery < 5, `${perQuery.toFixed(3)} ms per query`);
    const hit = snapToLinework(big, { x: 2501, y: 501 }, { radius: 12 })!;
    assert.equal(hit.kind, "endpoint");
  });
});

describe("segment intersection", () => {
  const seg = (ax: number, ay: number, bx: number, by: number) => ({ id: 0, ax, ay, bx, by });
  it("finds a crossing, rejects parallels and segments that miss", () => {
    assert.deepEqual(segmentIntersection(seg(0, 0, 10, 10), seg(0, 10, 10, 0)), { x: 5, y: 5 });
    assert.equal(segmentIntersection(seg(0, 0, 10, 0), seg(0, 1, 10, 1)), null);
    assert.equal(segmentIntersection(seg(0, 0, 4, 4), seg(0, 10, 10, 0)), null);
  });
  it("counts a touching end as an intersection", () => {
    assert.deepEqual(segmentIntersection(seg(0, 0, 10, 0), seg(5, 0, 5, 9)), { x: 5, y: 0 });
  });
});

describe("sanitizing supplied linework", () => {
  it("drops non finite and zero length segments and odd trailing numbers", () => {
    const clean = sanitizeLinework({ lines: [0, 0, 1, 1, NaN, 0, 1, 1, 2, 2, 2, 2, 5, 5, 6, 6, 7], points: [1, 2, Infinity, 3, 4] });
    assert.deepEqual(Array.from(clean.lines), [0, 0, 1, 1, 5, 5, 6, 6]);
    assert.deepEqual(Array.from(clean.points), [1, 2]);
    assert.equal(clean.truncated, false);
  });
  it("caps the size and says so", () => {
    const lines = new Float64Array((MAX_SEGMENTS + 10) * 4);
    for (let i = 0; i < lines.length; i += 4) { lines[i + 2] = 1; lines[i + 3] = i + 1; }
    const clean = sanitizeLinework({ lines });
    assert.equal(clean.lines.length / 4, MAX_SEGMENTS);
    assert.equal(clean.truncated, true);
  });
});

describe("ortho and polar", () => {
  const o = { x: 10, y: 10 };
  it("ortho holds a near horizontal drag exactly horizontal", () => {
    const r = constrainAngle(o, { x: 60, y: 14 }, "ortho");
    assert.deepEqual(r.point, { x: 60, y: 10 });
    assert.equal(r.angleDeg, 0);
  });
  it("ortho holds a near vertical drag exactly vertical, both directions", () => {
    assert.deepEqual(constrainAngle(o, { x: 13, y: 70 }, "ortho").point, { x: 10, y: 70 });
    const up = constrainAngle(o, { x: 8, y: -40 }, "ortho");
    assert.deepEqual(up.point, { x: 10, y: -40 });
    assert.equal(up.angleDeg, -90);
    const left = constrainAngle(o, { x: -30, y: 12 }, "ortho");
    assert.deepEqual(left.point, { x: -30, y: 10 });
    assert.equal(left.angleDeg, 180);
  });
  it("ortho never flips the pointer to the other side of the origin", () => {
    const r = constrainAngle(o, { x: 40, y: 12 }, "ortho");
    assert.ok(r.point.x > o.x);
  });
  it("polar locks within a few degrees of a step and leaves other angles free", () => {
    const near45 = constrainAngle(o, { x: 60, y: 62 }, "polar", 45);
    near(near45.point.x - o.x, near45.point.y - o.y, 1e-9);
    assert.equal(near45.angleDeg, 45);
    const free = constrainAngle(o, { x: 60, y: 40 }, "polar", 45);
    assert.deepEqual(free.point, { x: 60, y: 40 });
    assert.equal(free.ray, null);
  });
  it("polar uses the chosen step", () => {
    const r = constrainAngle(o, { x: 10 + 100 * Math.cos(0.5236), y: 10 + 100 * Math.sin(0.5236) + 1 }, "polar", 30);
    assert.equal(r.angleDeg, 30);
  });
  it("does nothing when off, without an origin, or at zero length", () => {
    assert.equal(constrainAngle(o, { x: 5, y: 9 }, "off").ray, null);
    assert.equal(constrainAngle(null, { x: 5, y: 9 }, "ortho").ray, null);
    assert.equal(constrainAngle(o, { x: 10, y: 10 }, "ortho").ray, null);
  });
  it("a bad polar step falls back to 45 degrees", () => {
    assert.equal(constrainAngle(o, { x: 60, y: 61 }, "polar", NaN).angleDeg, 45);
    assert.equal(constrainAngle(o, { x: 60, y: 61 }, "polar", -5).angleDeg, 45);
  });
});

describe("resolving the point a click records", () => {
  it("returns the raw pointer when nothing applies", () => {
    const r = resolveLinePoint(null, { x: 5.5, y: 6.5 }, { radius: 5, snapEnabled: true });
    assert.deepEqual(r.point, { x: 5.5, y: 6.5 });
    assert.equal(r.snap, null);
  });
  it("snaps to an endpoint when snapping is on, and not when it is off", () => {
    assert.deepEqual(resolveLinePoint(index, { x: 98, y: 2 }, { radius: 6, snapEnabled: true }).point, { x: 100, y: 0 });
    assert.deepEqual(resolveLinePoint(index, { x: 98, y: 2 }, { radius: 6, snapEnabled: false }).point, { x: 98, y: 2 });
  });
  it("an endpoint under the cursor wins over the ortho lock", () => {
    const r = resolveLinePoint(index, { x: 99, y: 58 }, { radius: 6, snapEnabled: true, from: { x: 20, y: 20 }, lock: "ortho" });
    assert.deepEqual(r.point, { x: 100, y: 60 });
    assert.equal(r.snap?.kind, "endpoint");
  });
  it("with ortho on, a drag toward a wall ends on that wall, square to it", () => {
    const r = resolveLinePoint(index, { x: 97, y: 24 }, { radius: 8, snapEnabled: true, from: { x: 20, y: 25 }, lock: "ortho" });
    assert.deepEqual(r.point, { x: 100, y: 25 });
  });
  it("with ortho on, the point stays on the axis and stops exactly where the axis meets a line", () => {
    // Heading right from (20, 40): the diagonal y = 0.6 x is crossed at x = 66.67.
    const r = resolveLinePoint(index, { x: 66, y: 41 }, { radius: 5, snapEnabled: true, from: { x: 20, y: 40 }, lock: "ortho" });
    assert.equal(r.point.y, 40, "stays exactly on the horizontal");
    assert.equal(r.snap?.kind, "intersection");
    near(r.point.x, 40 / 0.6, 1e-9);
  });
  it("with ortho on and nothing to snap to, the point is exactly on the axis", () => {
    const r = resolveLinePoint(index, { x: 60, y: 31 }, { radius: 3, snapEnabled: true, from: { x: 20, y: 30 }, lock: "ortho" });
    assert.deepEqual(r.point, { x: 60, y: 30 });
    assert.equal(r.snap, null);
  });
  it("ortho works with snapping off", () => {
    const r = resolveLinePoint(index, { x: 60, y: 31 }, { radius: 3, snapEnabled: false, from: { x: 20, y: 30 }, lock: "ortho" });
    assert.deepEqual(r.point, { x: 60, y: 30 });
  });
  it("the first point of a trace is never angle locked", () => {
    const r = resolveLinePoint(index, { x: 60, y: 31 }, { radius: 3, snapEnabled: true, from: null, lock: "ortho" });
    assert.equal(r.lock.ray, null);
  });
});

describe("review regressions", () => {
  it("a long diagonal is found everywhere along it, including cells it only clips", () => {
    const lines: number[] = [0, 0, 1000, 970];
    for (let i = 0; i < 1100; i += 1) { const x = (i % 33) * 30, y = Math.floor(i / 33) * 30; lines.push(x, y, x + 1, y + 1); }
    const big = buildLineIndex({ lines, points: [], truncated: false });
    let missed = 0, probes = 0;
    for (let k = 1; k < 999; k += 0.7) {
      const p = { x: k, y: k * 0.97 };
      probes += 1;
      if (!snapToLinework(big, p, { radius: 6, kinds: new Set(["nearest", "midpoint", "endpoint"]) })) missed += 1;
    }
    assert.equal(missed, 0, `${missed} of ${probes} points on the line had no snap`);
  });

  it("a real endpoint is still found among dozens of crossing strokes", () => {
    const lines: number[] = [0, 0, 6, 0];                       // a wall ending at (6, 0)
    for (let i = 0; i < 60; i += 1) lines.push(-3 + (i % 5) * 0.2, -20, -3 + (i % 5) * 0.2, 20); // hatch-like verticals through the cursor
    const dense = buildLineIndex({ lines, points: [], truncated: false });
    const hit = snapToLinework(dense, { x: -3, y: 0 }, { radius: 24, kinds: new Set(["endpoint"]) });
    assert.ok(hit, "endpoint exists within the radius");
  });

  it("with an angle lock only hits on the locked direction count, never an off-axis crossing", () => {
    const cross = buildLineIndex({ lines: [100, 2, 108, 10, 100, 10, 108, 2], points: [], truncated: false });
    const r = resolveLinePoint(cross, { x: 100, y: 30 }, { radius: 10, snapEnabled: true, from: { x: 0, y: 0 }, lock: "ortho" });
    assert.equal(r.point.y, 0, "stays on the horizontal");
    assert.equal(r.lockHeld, true);
  });

  it("an object snap that leaves the held direction says the lock is not held", () => {
    const cross = buildLineIndex({ lines: [100, -4, 106, -8], points: [], truncated: false });
    const r = resolveLinePoint(cross, { x: 100, y: -3 }, { radius: 10, snapEnabled: true, from: { x: 0, y: 0 }, lock: "ortho" });
    assert.equal(r.snap?.kind, "endpoint");
    assert.equal(r.lockHeld, false);
  });

  it("a lock that holds reports so", () => {
    const r = resolveLinePoint(null, { x: 50, y: 3 }, { radius: 5, snapEnabled: true, from: { x: 0, y: 0 }, lock: "ortho" });
    assert.equal(r.lockHeld, true);
    const free = resolveLinePoint(null, { x: 50, y: 3 }, { radius: 5, snapEnabled: true, from: { x: 0, y: 0 }, lock: "off" });
    assert.equal(free.lockHeld, false);
  });
});
