import assert from "node:assert/strict";
import test from "node:test";
import { DESIGNED_SOURCE_NAME } from "./architect/designedScene.ts";
import { DESIGN_VERTEX_ROUNDING_MM, designMeasurementAccuracyMm, designMeasurementScale, isDesignedScene, snapVertexOnScreen } from "./designMeasurement.ts";
import { measureModelSegment, modelMeshPrecisionMm } from "./modelMeasurement.ts";

const designed = { source: { name: DESIGNED_SOURCE_NAME }, units: "m", coordinateSystem: "Designed project metres, Y up, origin at project origin." };

test("R-09 design: only an authored design is measured by construction, in metres", () => {
  assert.equal(isDesignedScene(designed), true);
  assert.equal(isDesignedScene({ ...designed, source: { name: "ruffles.pdf" } }), false, "a reconstruction needs a verified scale instead");
  assert.equal(isDesignedScene({ ...designed, coordinateSystem: "Plan X/Y, Z up" }), false);
  assert.equal(designMeasurementScale({ ...designed, units: "ft" }), null);
  assert.equal(designMeasurementScale({ ...designed, source: { name: "ruffles.pdf" } }), null);
  const scale = designMeasurementScale(designed)!;
  assert.equal(scale.source, "authored-design");
  assert.equal(scale.units, "m");
  assert.equal(scale.millimetresPerModelUnit, 1000);
  assert.match(scale.label, /authored design/i);
  assert.match(scale.accuracyEvidence, /0\.1 mm/);
  assert.match(scale.accuracyEvidence, /not a survey/i);
});

test("R-09 design: the accuracy bound is the Float32 bound plus the 0.1 mm rounding of every endpoint coordinate", () => {
  const meshes = [{ positions: [0, 0, 0, 9.5, 3.9, 6.5, 9.5, 0, 0] }];
  const float = modelMeshPrecisionMm(meshes, 1000)!;
  const total = designMeasurementAccuracyMm(meshes)!;
  assert.equal(DESIGN_VERTEX_ROUNDING_MM, 0.05);
  assert.ok(Math.abs(total - (float + 2 * 0.05 * Math.sqrt(3))) < 1e-9, `bound ${total} = float ${float} + 0.1732`);
  assert.ok(total > 0.17 && total < 0.2, `a design in metres is good to a fifth of a millimetre: ${total}`);
  assert.equal(designMeasurementAccuracyMm([]), null);
  assert.equal(designMeasurementAccuracyMm([{ positions: [0, 0] }]), null);
});

test("R-09 design: two corners 3 m by 4 m apart on plan measure 5 m with the design's scale and signed components", () => {
  const scale = designMeasurementScale(designed)!;
  const result = measureModelSegment([0, 0, 0], [3, 0, 4], scale, 0.2)!;
  assert.equal(result.distance, 5);
  assert.deepEqual(result.components, [3, 0, 4]);
  assert.equal(result.units, "m");
  assert.equal(result.scaleSource, "authored-design");
  const up = measureModelSegment([1, 0, 1], [1, 2.7, 1], scale, 0.2)!;
  assert.equal(up.distance, 2.7, "a storey height is a distance along Y, the vertical axis of a design");
});

test("R-09 design: a click snaps to the nearest corner of the face it hit only when that corner is close on screen", () => {
  const corners: [number, number, number][] = [[0, 0, 0], [4, 0, 0], [0, 0, 3]];
  const project = (v: readonly number[]): [number, number] => [100 + v[0] * 50, 200 - v[2] * 50];
  const near = snapVertexOnScreen(corners, project, [304, 203], 14);
  assert.deepEqual(near?.vertex, [4, 0, 0]);
  assert.ok(near!.pixels < 6);
  assert.equal(snapVertexOnScreen(corners, project, [200, 150], 14), null, "mid-face: no snap, the surface point is kept");
  assert.equal(snapVertexOnScreen([], project, [0, 0], 14), null);
});
