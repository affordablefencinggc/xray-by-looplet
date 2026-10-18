import { test } from "node:test";
import assert from "node:assert/strict";
import { printedScaleMetresPerPoint, reviewedPrintedScale } from "./printedScale.ts";

test("reviewed scale does not apply a project-specific override", () => {
  assert.equal(reviewedPrintedScale("0".repeat(64), 11), null);
  assert.equal(reviewedPrintedScale("1".repeat(64), 1), null);
});

test("printed A3 1:250 maps a 40mm paper line to 10m, independently of screen zoom", () => {
  const points = 40 / 25.4 * 72;
  assert.ok(Math.abs(points * printedScaleMetresPerPoint(250) - 10) < 1e-10);
  for (const ratio of [0, -1, NaN, Infinity, 100001]) assert.throws(() => printedScaleMetresPerPoint(ratio));
});