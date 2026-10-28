import assert from "node:assert/strict";
import test from "node:test";
import {
  measureModelSegment,
  measurementCalibrationIdentity,
  measurementScaleForModel,
  modelMeshPrecisionMm,
} from "./modelMeasurement.ts";

const printedScale = {
  mmPerPt: 35.27777778,
  value: "1:100",
  verified: true,
  source: "xray-engine",
};

test("measurement scale requires a verified supported calibration and metric model units", () => {
  assert.equal(measurementScaleForModel(undefined, "m"), null);
  assert.equal(measurementScaleForModel({ ...printedScale, verified: false }, "m"), null);
  assert.equal(measurementScaleForModel({ ...printedScale, source: "paper-size" }, "m"), null);
  assert.equal(measurementScaleForModel(printedScale, "ft"), null);

  assert.deepEqual(measurementScaleForModel(printedScale, "m"), {
    label: "1:100",
    source: "xray-engine",
    mmPerPt: 35.27777778,
    millimetresPerModelUnit: 1000,
    units: "m",
    accuracyEvidence: "No matched printed overall dimension is attached; source-scale and plan-reading uncertainty are not quantified.",
  });

  const userCalibration = measurementScaleForModel({ ...printedScale, source: "manual-calibration" }, "m");
  assert.equal(userCalibration?.source, "manual-calibration");
  assert.match(userCalibration?.accuracyEvidence ?? "", /scale is user-supplied/);
});

test("a two-point result reports both coordinates, signed components, distance and scale provenance", () => {
  const scale = measurementScaleForModel(printedScale, "m");
  assert.ok(scale);

  const result = measureModelSegment([1, 2, 3], [4, 6, 15], scale, 0.02);
  assert.ok(result);
  assert.deepEqual(result.start, [1, 2, 3]);
  assert.deepEqual(result.end, [4, 6, 15]);
  assert.deepEqual(result.components, [3, 4, 12]);
  assert.equal(result.distance, 13);
  assert.equal(result.units, "m");
  assert.equal(result.accuracyMm, 0.02);
  assert.equal(result.scaleLabel, "1:100");
  assert.equal(result.scaleSource, "xray-engine");
  assert.match(result.scaleAccuracyEvidence, /source-scale and plan-reading uncertainty are not quantified/);
});

test("mesh precision is bounded from float32 vertex spacing and converted using project units", () => {
  const positions = [
    0, 0, 0,
    16, 8, 4,
    -16, -8, -4,
  ];

  const metres = modelMeshPrecisionMm([{ positions }], 1000);
  const millimetres = modelMeshPrecisionMm([{ positions }], 1);

  assert.ok(metres !== null && metres > 0);
  assert.ok(millimetres !== null && millimetres > 0);
  assert.equal(metres / millimetres, 1000);
  assert.equal(modelMeshPrecisionMm([], 1000), null);
  assert.equal(modelMeshPrecisionMm([{ positions: [0, Number.NaN, 0] }], 1000), null);
});

test("a segment cannot be measured from invalid coordinates or a missing scale", () => {
  const scale = measurementScaleForModel(printedScale, "m");
  assert.ok(scale);

  assert.equal(measureModelSegment([0, 0, 0], [1, 1, 1], null, 0.01), null);
  assert.equal(measureModelSegment([0, 0, 0], [1, 1, 1], scale, Number.NaN), null);
  assert.equal(measureModelSegment([0, 0, 0], [Infinity, 1, 1], scale, 0.01), null);
});

test("matched printed dimensions are shown as scale checks, not survey accuracy", () => {
  const scale = measurementScaleForModel({
    ...printedScale,
    dimensionCheck: {
      checked: 2,
      agree: [
        { axis: "width", modelMm: 22579, sheetMm: 22580, text: "22580" },
        { axis: "depth", modelMm: 15523, sheetMm: 15520, text: "15520" },
      ],
    },
  }, "m");
  assert.ok(scale);
  assert.equal(scale.accuracyEvidence, "Matched printed dimensions: width 22580 mm on sheet vs 22579 mm in model (1 mm difference); depth 15520 mm on sheet vs 15523 mm in model (3 mm difference). These checks are scale comparisons, not survey accuracy.");
});

test("measurement calibration identity changes when scale or dimension evidence changes", () => {
  const original = {
    ...printedScale,
    dimensionCheck: { checked: 1, agree: [{ axis: "width" as const, modelMm: 22579, sheetMm: 22580, text: "22580" }] },
  };
  const copied = { ...original, dimensionCheck: { ...original.dimensionCheck, agree: [...original.dimensionCheck.agree] } };
  assert.equal(measurementCalibrationIdentity(original), measurementCalibrationIdentity(copied));
  assert.notEqual(measurementCalibrationIdentity(original), measurementCalibrationIdentity({ ...original, mmPerPt: 0.35 }));
  assert.notEqual(measurementCalibrationIdentity(original), measurementCalibrationIdentity({ ...original, dimensionCheck: { checked: 0, agree: [] } }));
});

test("the 440-point synthetic plan wall length matches its printed 1:100 scale within mesh precision", () => {
  const scale = measurementScaleForModel(printedScale, "m");
  assert.ok(scale);
  const drawnPoints = 440;
  const drawnDimensionM = drawnPoints * scale.mmPerPt / 1000;
  const wallVertices = [
    0, 0, 0,
    drawnDimensionM, 0, 0,
    drawnDimensionM, 0, 3,
    0, 0, 3,
  ];
  const precisionMm = modelMeshPrecisionMm([{ positions: wallVertices }], scale.millimetresPerModelUnit);
  assert.ok(precisionMm !== null && precisionMm > 0);
  const result = measureModelSegment([0, 0, 0], [drawnDimensionM, 0, 0], scale, precisionMm);
  assert.ok(result);
  assert.ok(Math.abs(result.distance * 1000 - drawnPoints * scale.mmPerPt) <= result.accuracyMm);
  assert.equal(result.distance, 15.5222222232);
});
