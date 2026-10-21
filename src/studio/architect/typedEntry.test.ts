import test from "node:test";
import assert from "node:assert/strict";
import { parseTypedEntry } from "./precision.ts";
import type { Point } from "./model.ts";

const anchor: Point = [1000, 2000];
const near = (a: Point, b: Point) => assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6, `${a} vs ${b}`);

test("C-04: a bare number is a length along the aim", () => {
  assert.deepEqual(parseTypedEntry("4500", anchor), { kind: "length", length: 4500 });
  assert.deepEqual(parseTypedEntry(" 1250.5 ", null), { kind: "length", length: 1250.5 });
});

test("C-04: length and angle give the exact vector from the last point", () => {
  const east = parseTypedEntry("4500<0", anchor), north = parseTypedEntry("@3000<90", anchor), diagonal = parseTypedEntry("4500<30", anchor);
  assert.ok(east.kind === "point" && north.kind === "point" && diagonal.kind === "point");
  near(east.point, [5500, 2000]);
  near(north.point, [1000, 5000]);
  near(diagonal.point, [1000 + 4500 * Math.cos(Math.PI / 6), 2000 + 4500 * Math.sin(Math.PI / 6)]);
  assert.equal(Math.hypot(diagonal.point[0] - 1000, diagonal.point[1] - 2000).toFixed(6), "4500.000000");
  const negative = parseTypedEntry("1000<-90", anchor);
  assert.ok(negative.kind === "point");
  near(negative.point, [1000, 1000]);
});

test("C-04: absolute and relative coordinates keep their sign", () => {
  const absolute = parseTypedEntry("-1200,3400.5", null), relative = parseTypedEntry("@-800,600", anchor);
  assert.ok(absolute.kind === "point" && relative.kind === "point");
  assert.deepEqual(absolute.point, [-1200, 3400.5]);
  assert.deepEqual(relative.point, [200, 2600]);
  assert.equal(absolute.form, "absolute"); assert.equal(relative.form, "relative");
});

test("C-04: refusals say what to type and nothing is guessed", () => {
  assert.throws(() => parseTypedEntry("", anchor), /Type a length/);
  assert.throws(() => parseTypedEntry("abc", anchor), /Type a length/);
  assert.throws(() => parseTypedEntry("0", anchor), /greater than 0/);
  assert.throws(() => parseTypedEntry("0<30", anchor), /greater than 0/);
  assert.throws(() => parseTypedEntry("@0,0", anchor), /places nothing/);
  assert.throws(() => parseTypedEntry("4500<30", null), /first point/);
  assert.throws(() => parseTypedEntry("@10,10", null), /first point/);
  assert.throws(() => parseTypedEntry("99999999", anchor), /1,000,000/);
  assert.throws(() => parseTypedEntry("1e6,5", anchor), /Type a length/);
  assert.throws(() => parseTypedEntry("12,", anchor), /Type a length/);
});
