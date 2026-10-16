import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  angleAt, arcThrough, circleRing, CIRCLE_SIDES, isShapeTool, polygonArea, rectangleFromCorners, ringLength, SHAPE_CLICKS,
} from "./shapes.ts";

const close = (a: number, b: number, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

describe("rectangle", () => {
  it("is the four corners of the box, whichever way the corners were clicked", () => {
    for (const [a, b] of [[{ x: 0, y: 0 }, { x: 40, y: 30 }], [{ x: 40, y: 30 }, { x: 0, y: 0 }], [{ x: 40, y: 0 }, { x: 0, y: 30 }]] as const) {
      const r = rectangleFromCorners(a, b)!;
      assert.equal(r.length, 4);
      close(polygonArea(r), 1200);
      close(ringLength(r), 140);
    }
  });
  it("is nothing when it has no width or no height", () => {
    assert.equal(rectangleFromCorners({ x: 5, y: 5 }, { x: 5, y: 50 }), null);
    assert.equal(rectangleFromCorners({ x: 5, y: 5 }, { x: 50, y: 5 }), null);
    assert.equal(rectangleFromCorners({ x: 5, y: 5 }, { x: 5, y: 5 }), null);
  });
  it("keeps precision far from the origin", () => {
    const r = rectangleFromCorners({ x: 1e6, y: 1e6 }, { x: 1e6 + 2, y: 1e6 + 3 })!;
    close(polygonArea(r), 6, 1e-6);
  });
});

describe("circle", () => {
  it("has exactly the area of the circle, and a perimeter within 0.02%", () => {
    for (const radius of [0.5, 3, 250, 12345]) {
      const c = circleRing({ x: 10, y: -4 }, { x: 10 + radius, y: -4 }, CIRCLE_SIDES)!;
      close(polygonArea(c.ring), Math.PI * radius * radius, 1e-9);
      assert.ok(Math.abs(ringLength(c.ring) / (2 * Math.PI * radius) - 1) < 2e-4, `${ringLength(c.ring)} vs ${2 * Math.PI * radius}`);
      close(c.radius, radius);
    }
  });
  it("starts at the clicked edge direction and goes round once", () => {
    const c = circleRing({ x: 0, y: 0 }, { x: 0, y: 5 })!;
    assert.equal(c.ring.length, CIRCLE_SIDES);
    close(Math.atan2(c.ring[0].y, c.ring[0].x), Math.PI / 2, 1e-12);
    assert.equal(new Set(c.ring.map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`)).size, CIRCLE_SIDES);
  });
  it("needs a radius and a sensible side count", () => {
    assert.equal(circleRing({ x: 1, y: 1 }, { x: 1, y: 1 }), null);
    assert.equal(circleRing({ x: 1, y: 1 }, { x: 2, y: 1 }, 4), null);
    assert.equal(circleRing({ x: 1, y: 1 }, { x: 2, y: 1 }, 9999), null);
    assert.equal(circleRing({ x: 1, y: 1 }, { x: 2, y: 1 }, 12.5), null);
  });
});

describe("arc through three points", () => {
  const onCircle = (r: ReturnType<typeof arcThrough>) => r!.points.every((p) => Math.abs(Math.hypot(p.x - r!.centre.x, p.y - r!.centre.y) - r!.radius) < 1e-9 * r!.radius);

  it("a quarter circle has the right radius, sweep and length", () => {
    const r = arcThrough({ x: 10, y: 0 }, { x: Math.SQRT1_2 * 10, y: Math.SQRT1_2 * 10 }, { x: 0, y: 10 })!;
    close(r.radius, 10); close(Math.abs(r.sweepRad), Math.PI / 2); close(r.length, 5 * Math.PI);
    assert.ok(onCircle(r));
  });
  it("starts and ends exactly at the clicked end points", () => {
    const a = { x: 3.3, y: 1.1 }, c = { x: -4.2, y: 9.9 };
    const r = arcThrough(a, { x: 7, y: 8 }, c)!;
    assert.deepEqual(r.points[0], a);
    assert.deepEqual(r.points.at(-1), c);
  });
  it("goes the way that passes through the middle point, in both directions", () => {
    const a = { x: 10, y: 0 }, c = { x: -10, y: 0 };
    const over = arcThrough(a, { x: 0, y: 10 }, c)!, under = arcThrough(a, { x: 0, y: -10 }, c)!;
    close(over.length, 10 * Math.PI); close(under.length, 10 * Math.PI);
    assert.ok(over.points.some((p) => p.y > 9.9)); assert.ok(!over.points.some((p) => p.y < -0.1));
    assert.ok(under.points.some((p) => p.y < -9.9)); assert.ok(!under.points.some((p) => p.y > 0.1));
  });
  it("the middle point is on the drawn arc", () => {
    const b = { x: 6, y: 8 };
    const r = arcThrough({ x: 10, y: 0 }, b, { x: -6, y: 8 })!;
    assert.ok(r.points.some((p) => Math.hypot(p.x - b.x, p.y - b.y) < 0.2));
  });
  it("a major arc (more than a half circle) is the long way round", () => {
    const r = arcThrough({ x: 10, y: 0 }, { x: 0, y: -10 }, { x: 0, y: 10 })!;
    close(r.length, 15 * Math.PI);
  });
  it("the polyline length is within 0.01% of the true arc length", () => {
    const r = arcThrough({ x: 100, y: 0 }, { x: 0, y: 100 }, { x: -100, y: 0 })!;
    let poly = 0;
    for (let i = 1; i < r.points.length; i++) poly += Math.hypot(r.points[i].x - r.points[i - 1].x, r.points[i].y - r.points[i - 1].y);
    assert.ok(Math.abs(poly / r.length - 1) < 1e-4, `${poly} vs ${r.length}`);
  });
  it("points in a line, or on top of each other, are not an arc", () => {
    assert.equal(arcThrough({ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 10 }), null);
    assert.equal(arcThrough({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 }), null);
    assert.equal(arcThrough({ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 4, y: 4 }), null);
    assert.equal(arcThrough({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }), null);
  });
  it("a nearly straight arc stays finite and long", () => {
    const r = arcThrough({ x: 0, y: 0 }, { x: 50, y: 0.001 }, { x: 100, y: 0 })!;
    assert.ok(Number.isFinite(r.length)); close(r.length, 100, 1e-6);
    assert.ok(r.points.length <= 400);
  });
  it("is stable far from the origin", () => {
    const o = 5e5;
    const r = arcThrough({ x: o + 10, y: o }, { x: o, y: o + 10 }, { x: o - 10, y: o })!;
    close(r.radius, 10, 1e-6); close(r.length, 10 * Math.PI, 1e-6);
  });
});

describe("angle", () => {
  it("measures the angle at the middle point", () => {
    close(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 })!, 90);
    close(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 })!, 45);
    close(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: -10, y: 0 })!, 180);
    close(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 20, y: 0 })!, 0);
    close(angleAt({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: Math.cos(Math.PI / 3), y: Math.sin(Math.PI / 3) })!, 60);
  });
  it("is the same whichever arm was clicked first", () => {
    const a = { x: 7, y: 2 }, v = { x: 1, y: 1 }, b = { x: -3, y: 9 };
    close(angleAt(a, v, b)!, angleAt(b, v, a)!);
  });
  it("is never over 180 degrees", () => {
    for (let k = 0; k < 360; k += 7) {
      const a = (angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: Math.cos((k * Math.PI) / 180), y: Math.sin((k * Math.PI) / 180) }))!;
      assert.ok(a >= 0 && a <= 180.0000001, `${k} -> ${a}`);
    }
  });
  it("needs both arms to have length", () => {
    assert.equal(angleAt({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 5, y: 5 }), null);
    assert.equal(angleAt({ x: 5, y: 5 }, { x: 1, y: 1 }, { x: 1, y: 1 }), null);
  });
});

describe("tool table", () => {
  it("says how many clicks each shape tool needs", () => {
    assert.deepEqual(SHAPE_CLICKS, { rect: 2, circle: 2, arc: 3, angle: 3 });
    assert.equal(isShapeTool("arc"), true);
    assert.equal(isShapeTool("length"), false);
  });
});
