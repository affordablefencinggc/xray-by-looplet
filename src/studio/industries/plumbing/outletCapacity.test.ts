import assert from "node:assert/strict";
import test from "node:test";
import { checkOutletCapacityDraft } from "./outletCapacity.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic design basis, revision A" });
const catchment = (catchmentId: string, areaM2: number) => ({ catchmentId, areaM2: operand(areaM2) });
const outlet = (outletId: string, capacityM3PerSecond: number, catchments: Array<Record<string, unknown>>) => ({
  outletId, capacityM3PerSecond: operand(capacityM3PerSecond), catchments,
});

test("a catchment area times the supplied intensity gives the flow into the outlet", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(45),
    outlets: [outlet("OUT-1", 0.002, [catchment("RC-1", 120)])],
  });
  // 120 m2 x 45 mm/h = 5400 L/h = 1.5 L/s = 0.0015 m3/s.
  assert.equal(result.outlets[0].flowM3PerSecond, 0.0015);
  assert.equal(result.outlets[0].withinCapacity, true);
  assert.equal(result.outlets[0].utilisationPercent, 75);
  assert.deepEqual(result.outlets[0].catchmentIds, ["RC-1"]);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.0015);
  assert.equal(result.formula.flow, "flow (m3/s) = catchment area (m2) x design rainfall intensity (mm/h) / 3,600,000 (m2 x mm/h is litres per hour; 1 m3/s is 3,600,000 L/h)");
  assert.equal(result.formula.utilisation, "utilisation (percent) = outlet flow (m3/s) / outlet capacity (m3/s) x 100");
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-outlet-capacity-v1");
  assert.equal(result.estimateLabel.length > 0, true);
  assert.ok(result.exclusions.length > 0);
  assert.deepEqual(result.issues, []);
});

test("catchments discharging to the same outlet are summed and the totals follow", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(36),
    outlets: [
      outlet("OUT-1", 0.002, [catchment("RC-1", 100), catchment("RC-2", 50)]),
      outlet("OUT-2", 0.001, [catchment("RC-3", 25)]),
    ],
  });
  assert.equal(result.outlets.length, 2);
  const out1 = result.outlets.find((entry) => entry.outletId === "OUT-1")!;
  const out2 = result.outlets.find((entry) => entry.outletId === "OUT-2")!;
  assert.deepEqual(out1.catchmentIds, ["RC-1", "RC-2"]);
  // 100 m2 and 50 m2 at 36 mm/h give 1.0 L/s and 0.5 L/s into OUT-1: 0.0015 m3/s.
  assert.equal(out1.flowM3PerSecond, 0.0015);
  assert.equal(out2.flowM3PerSecond, 0.00025);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.00175);
  assert.equal(result.totals.totalCapacityM3PerSecond, 0.003);
  assert.equal(result.totals.totalCatchmentAreaM2, 175);
  assert.equal(result.totals.outletCount, 2);
  assert.equal(result.totals.outletsOverCapacity, 0);
});

test("a flow equal to the stated capacity is within capacity", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(45),
    outlets: [outlet("OUT-1", 0.0015, [catchment("RC-1", 120)])],
  });
  assert.equal(result.outlets[0].flowM3PerSecond, 0.0015);
  assert.equal(result.outlets[0].withinCapacity, true);
  assert.equal(result.outlets[0].utilisationPercent, 100);
  assert.deepEqual(result.issues, []);
});

test("an outlet whose flow exceeds its capacity is reported with the flow, the capacity and the utilisation", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(45),
    outlets: [outlet("OUT-1", 0.00125, [catchment("RC-1", 120)])],
  });
  assert.equal(result.outlets[0].withinCapacity, false);
  assert.equal(result.outlets[0].utilisationPercent, 120);
  assert.deepEqual(result.issues, [{
    kind: "outlet-over-capacity",
    outletId: "OUT-1",
    flowM3PerSecond: 0.0015,
    capacityM3PerSecond: 0.00125,
    utilisationPercent: 120,
  }]);
});

test("a duplicated outlet id is reported and the outlet is counted once", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(36),
    outlets: [
      outlet("OUT-1", 0.002, [catchment("RC-1", 100)]),
      outlet("OUT-1", 0.002, [catchment("RC-2", 100)]),
    ],
  });
  assert.equal(result.outlets.length, 1);
  assert.deepEqual(result.outlets[0].catchmentIds, ["RC-1"]);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.001);
  assert.equal(result.totals.outletCount, 1);
  assert.deepEqual(result.issues, [{ kind: "duplicate-outlet-id", outletId: "OUT-1" }]);
});

test("a catchment id repeated anywhere in the input is reported and its area counted once", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(36),
    outlets: [
      outlet("OUT-1", 2, [catchment("RC-1", 100)]),
      outlet("OUT-2", 2, [catchment("RC-1", 100), catchment("RC-2", 50)]),
    ],
  });
  assert.deepEqual(result.issues, [{ kind: "duplicate-catchment-id", catchmentId: "RC-1" }]);
  const out2 = result.outlets.find((entry) => entry.outletId === "OUT-2")!;
  assert.deepEqual(out2.catchmentIds, ["RC-2"]);
  // The repeated area is not carried a second time: OUT-2 holds RC-2 only.
  assert.equal(out2.flowM3PerSecond, 0.0005);
  assert.equal(result.totals.totalCatchmentAreaM2, 150);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.0015);
});

test("the design event is carried with the citation the user gave for it", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: { value: 45, sourceReference: "Synthetic storm basis, revision B" },
    outlets: [outlet("OUT-1", 2, [catchment("RC-1", 120)])],
  });
  assert.equal(result.designEvent.designRainfallIntensityMmPerHour, 45);
  assert.equal(result.designEvent.sourceReference, "Synthetic storm basis, revision B");
  assert.equal(result.designRainfallIntensityMmPerHour, 45);
});

test("the totals count every checked outlet and the ones over capacity", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(45),
    outlets: [
      outlet("OUT-1", 0.002, [catchment("RC-1", 120)]),
      outlet("OUT-2", 0.0005, [catchment("RC-2", 60)]),
    ],
  });
  assert.equal(result.totals.outletCount, 2);
  assert.equal(result.totals.outletsOverCapacity, 1);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.00225);
  assert.equal(result.totals.totalCapacityM3PerSecond, 0.0025);
  assert.equal(result.totals.totalCatchmentAreaM2, 180);
  assert.equal(result.issues.length, 1);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(0), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(-5), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(45), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 0)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(45), outlets: [outlet("OUT-1", 2, [catchment("RC-1", -10)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(45), outlets: [outlet("OUT-1", 0, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(45), outlets: [outlet("OUT-1", -1, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(Number.MAX_SAFE_INTEGER + 10), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(Number.POSITIVE_INFINITY), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(Number.NaN), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(45), outlets: [outlet("OUT-1", 2, [catchment("RC-1", Number.MAX_SAFE_INTEGER + 10)])] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty lists", () => {
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: { value: 36 }, outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: { value: 36, sourceReference: "   " }, outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [{ ...outlet("OUT-1", 2, [catchment("RC-1", 100)]), colour: "blue" }] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [{ ...outlet("OUT-1", 2, [catchment("RC-1", 100)]), catchments: [{ ...catchment("RC-1", 100), colour: "blue" }] }] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])], extra: true }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [outlet("OUT-1", 2, [])] }));
});

test("a missing capacity, area or design event is rejected rather than read as zero", () => {
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [{ outletId: "OUT-1", catchments: [catchment("RC-1", 100)] }] }));
  assert.throws(() => checkOutletCapacityDraft({ designRainfallIntensityMmPerHour: operand(36), outlets: [outlet("OUT-1", 2, [{ catchmentId: "RC-1" }])] }));
  assert.throws(() => checkOutletCapacityDraft({ outlets: [outlet("OUT-1", 2, [catchment("RC-1", 100)])] }));
});

test("the input is not mutated", () => {
  const input = {
    designRainfallIntensityMmPerHour: operand(45),
    outlets: [outlet("OUT-1", 2, [catchment("RC-1", 120)])],
  };
  const snapshot = JSON.stringify(input);
  checkOutletCapacityDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});

// Physical anchor: 1 m2 under 1 mm/h is 1 L/h. 100 m2 under 36 mm/h is 1 L/s = 0.001 m3/s,
// so an outlet stated at 0.002 m3/s (2 L/s) runs at 50 per cent, and one stated at
// 0.0005 m3/s (0.5 L/s) is over capacity at 200 per cent.
test("the outlet flow is in cubic metres per second and the utilisation compares like with like", () => {
  const result = checkOutletCapacityDraft({
    designRainfallIntensityMmPerHour: operand(36),
    outlets: [
      outlet("OUT-1", 0.002, [catchment("RC-1", 100)]),
      outlet("OUT-2", 0.0005, [catchment("RC-2", 100)]),
    ],
  });
  const out1 = result.outlets.find((entry) => entry.outletId === "OUT-1")!;
  const out2 = result.outlets.find((entry) => entry.outletId === "OUT-2")!;
  assert.equal(out1.flowM3PerSecond, 0.001);
  assert.equal(out1.utilisationPercent, 50);
  assert.equal(out1.withinCapacity, true);
  assert.equal(out2.flowM3PerSecond, 0.001);
  assert.equal(out2.utilisationPercent, 200);
  assert.equal(out2.withinCapacity, false);
  assert.equal(result.totals.totalFlowM3PerSecond, 0.002);
});
