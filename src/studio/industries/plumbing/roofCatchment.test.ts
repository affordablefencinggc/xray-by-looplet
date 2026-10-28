import assert from "node:assert/strict";
import test from "node:test";
import { calculateRoofCatchmentDraft } from "./roofCatchment.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic rainfall basis, revision A" });
const catchment = (catchmentId: string, areaM2: number, outletId?: string) => ({
  catchmentId, areaM2: operand(areaM2), ...(outletId === undefined ? {} : { outletId }),
});

test("a catchment area times the supplied intensity gives the design flow", () => {
  const result = calculateRoofCatchmentDraft({
    designRainfallIntensityMmPerHour: operand(45),
    catchments: [catchment("RC-1", 120, "OUT-1")],
  });
  // 120 m2 x 45 mm/h = 5400 L/h = 1.5 L/s = 0.0015 m3/s.
  assert.equal(result.catchments[0].flowM3PerS, 0.0015);
  assert.equal(result.outlets[0].flowM3PerS, 0.0015);
  assert.equal(result.totalFlowM3PerS, 0.0015);
  assert.equal(result.catchments[0].areaM2, 120);
  assert.equal(result.catchments[0].outletId, "OUT-1");
  assert.equal(result.designRainfallIntensityMmPerHour, 45);
  assert.equal(result.formula, "flow (m3/s) = catchment area (m2) x design rainfall intensity (mm/h) / 3,600,000 (m2 x mm/h is litres per hour; 1 m3/s is 3,600,000 L/h)");
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-roof-catchment-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.ok(result.exclusions.length > 0);
  assert.deepEqual(result.issues, []);
});

test("catchments discharging to the same outlet are summed", () => {
  const result = calculateRoofCatchmentDraft({
    designRainfallIntensityMmPerHour: operand(36),
    catchments: [
      catchment("RC-1", 100, "OUT-1"),
      catchment("RC-2", 50, "OUT-1"),
      catchment("RC-3", 25, "OUT-2"),
    ],
  });
  assert.equal(result.outlets.length, 2);
  const out1 = result.outlets.find((outlet) => outlet.outletId === "OUT-1")!;
  const out2 = result.outlets.find((outlet) => outlet.outletId === "OUT-2")!;
  assert.deepEqual(out1.catchmentIds, ["RC-1", "RC-2"]);
  assert.deepEqual(out2.catchmentIds, ["RC-3"]);
  // The outlet flow is the sum of the catchment flows it carries, weighted by area.
  assert.equal(out1.flowM3PerS, result.catchments[0].flowM3PerS + result.catchments[1].flowM3PerS);
  assert.equal(out1.flowM3PerS / out2.flowM3PerS, 6);
  assert.equal(result.totalFlowM3PerS, out1.flowM3PerS + out2.flowM3PerS);
});

test("a catchment with no outlet is reported and keeps its flow in the total", () => {
  const result = calculateRoofCatchmentDraft({
    designRainfallIntensityMmPerHour: operand(36),
    catchments: [catchment("RC-1", 100), catchment("RC-2", 50, "OUT-1")],
  });
  assert.deepEqual(result.issues, [{ kind: "unassigned-catchment", catchmentId: "RC-1" }]);
  assert.equal(result.catchments[0].outletId, null);
  assert.equal(result.outlets.length, 1);
  assert.equal(result.outlets[0].catchmentIds.length, 1);
  assert.equal(result.totalFlowM3PerS, result.catchments[0].flowM3PerS + result.catchments[1].flowM3PerS);
});

test("a duplicated catchment id is counted once and reported", () => {
  const result = calculateRoofCatchmentDraft({
    designRainfallIntensityMmPerHour: operand(36),
    catchments: [catchment("RC-1", 100, "OUT-1"), catchment("RC-1", 200, "OUT-1")],
  });
  assert.equal(result.catchments.length, 1);
  assert.deepEqual(result.issues, [{ kind: "duplicate-catchment-id", catchmentId: "RC-1" }]);
  assert.equal(result.totalFlowM3PerS, result.catchments[0].flowM3PerS);
  assert.deepEqual(result.outlets[0].catchmentIds, ["RC-1"]);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [catchment("RC-1", 0, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [catchment("RC-1", -10, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(0), catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(-5), catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(Number.MAX_SAFE_INTEGER + 10), catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(Number.POSITIVE_INFINITY), catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(Number.NaN), catchments: [catchment("RC-1", 100, "OUT-1")] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty catchments", () => {
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: { value: 36 }, catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: { value: 36, sourceReference: "" }, catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [{ ...catchment("RC-1", 100, "OUT-1"), areaM2: { value: 100 } }] }));
  assert.throws(() => calculateRoofCatchmentDraft({ catchments: [catchment("RC-1", 100, "OUT-1")] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [catchment("RC-1", 100, "OUT-1")], extra: true }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [{ ...catchment("RC-1", 100, "OUT-1"), colour: "blue" }] }));
  assert.throws(() => calculateRoofCatchmentDraft({ designRainfallIntensityMmPerHour: operand(36), catchments: [] }));
});

test("the input is not mutated", () => {
  const input = { designRainfallIntensityMmPerHour: operand(45), catchments: [catchment("RC-1", 120, "OUT-1")] };
  const snapshot = JSON.stringify(input);
  calculateRoofCatchmentDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});

// Physical anchor, independent of the module's own formula text: one square metre under
// rain falling 1 mm per hour collects 1 litre per hour, which is 1 / 3,600,000 m3/s.
// 100 m2 under 36 mm/h therefore collects 3600 L/h = 1 L/s = 0.001 m3/s.
test("the flow is in cubic metres per second: 100 m2 under 36 mm/h is 1 L/s, which is 0.001 m3/s", () => {
  const result = calculateRoofCatchmentDraft({
    designRainfallIntensityMmPerHour: operand(36),
    catchments: [catchment("RC-1", 100, "OUT-1")],
  });
  assert.equal(result.catchments[0].flowM3PerS, 0.001);
  assert.equal(result.outlets[0].flowM3PerS, 0.001);
  assert.equal(result.totalFlowM3PerS, 0.001);
});
