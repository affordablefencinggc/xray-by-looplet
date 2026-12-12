import test from "node:test";
import assert from "node:assert/strict";
import {
  readFeatures,
  parseRows,
  sitePose,
  bearingRotation,
  writeFeatures,
} from "./siteMeasurements.ts";
test("site objects use plan millimetres, negative coordinates and correct camera handedness", () => {
  const input =
    "fence,-1500,0,430,1850,90,1800\npath,2500,-4100,5000,6500,800,80\nbuilding,9000,12000,15000,26000,0,6200";
  const features = parseRows(input);
  assert.equal(features.length, 3);
  assert.equal(writeFeatures(readFeatures(JSON.stringify(features))), input);
  assert.deepEqual(
    sitePose({
      kind: "post",
      x: -1500,
      y: 3100,
      z: 975,
      length: 100,
      width: 80,
      height: 1800,
      angle: 1.27,
    }),
    { position: [-1.5, 0.975, 3.1], scale: [0.1, 1.8, 0.08], yaw: -1.27 },
  );
});
test("invalid rows never silently become zero or a different measurement", () => {
  for (const bad of [
    "path,1,,3,4,5,6",
    "fence,0,0,0,0,10,10",
    "tower,1,2,3,4,5,6",
    "path,1,2,3,4,-5,6",
    "path,1,2,3,4,NaN,6",
    "building,1,2,1,200,0,10",
    "building,0,0,1,9,45,10",
    "path,1,2,3,4,5,6,7",
    "fence,0,0,50,0,3,1e309",
    "path,1,2,3,4,0x50,3",
  ])
    assert.throws(() => parseRows(bad), bad);
  assert.throws(() => parseRows("path,1,2,3,4,5,6\n".repeat(257)));
  assert.deepEqual(parseRows("  "), []);
  assert.throws(() => readFeatures("{}"));
});
test("bearing is clockwise from plan up, without horizontal reflection at the seam", () => {
  for (const [angle, x, y] of [
    [0, 0, -1],
    [90, 1, 0],
    [180, 0, 1],
    [270, -1, 0],
    [360, 0, -1],
  ]) {
    const yaw = bearingRotation(angle);
    assert.ok(Math.abs(Math.cos(yaw) - x) < 1e-8 && Math.abs(-Math.sin(yaw) - y) < 1e-8);
  }
});
