import assert from "node:assert/strict";
import test from "node:test";
import { checkProtectionDraft } from "./protectionCheck.ts";

const op = (value: number) => ({ value, sourceReference: "Synthetic data sheet, revision A" });
const circuit = (circuitId: string, design = 16, cable = 25, fault = 6) => ({ circuitId, designCurrentA: op(design), cableCapacityA: op(cable), prospectiveFaultKa: op(fault) });
const device = (deviceId: string, circuitId: string, rating = 20, breaking = 10, upstreamDeviceId?: string) => ({ deviceId, circuitId, ratingA: op(rating), breakingCapacityKa: op(breaking), ...(upstreamDeviceId ? { upstreamDeviceId } : {}) });
const faultAssumptionSet = {
  setId: "SYNTHETIC-FAULT-ASSUMPTIONS",
  revision: "A",
  sourceReference: "SYNTHETIC TEST FAULT ASSUMPTIONS - not a design reference",
};
const input = (circuits: unknown[], devices: unknown[]) => ({ circuits, devices, faultAssumptionSet });

test("a device between design current and cable capacity with enough breaking capacity raises nothing", () => {
  const result = checkProtectionDraft(input([circuit("C1")], [device("D1", "C1")]));
  assert.deepEqual(result.issues, []);
  assert.equal(result.consistent, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("time-current curves"));
});

test("rating below design current and above cable capacity are each reported; equal to either is fine", () => {
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 10)])).issues, [{ kind: "rating-below-design-current", deviceId: "D1", ratingA: 10, designCurrentA: 16 }]);
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 32)])).issues, [{ kind: "rating-above-cable-capacity", deviceId: "D1", ratingA: 32, cableCapacityA: 25 }]);
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 16)])).issues, []);
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 25)])).issues, []);
});

test("breaking capacity below the stated fault level is reported; equal is adequate", () => {
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 20, 4.5)])).issues, [{ kind: "breaking-capacity-below-fault-level", deviceId: "D1", breakingCapacityKa: 4.5, prospectiveFaultKa: 6 }]);
  assert.deepEqual(checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 20, 6)])).issues, []);
});

test("a downstream device must be rated strictly below its upstream device", () => {
  const ok = checkProtectionDraft(input([circuit("C1", 16, 63), circuit("C2")], [device("U", "C1", 63, 10), device("D", "C2", 20, 10, "U")]));
  assert.deepEqual(ok.issues, []);
  const equal = checkProtectionDraft(input([circuit("C1", 16, 63), circuit("C2")], [device("U", "C1", 20, 10), device("D", "C2", 20, 10, "U")]));
  assert.deepEqual(equal.issues, [{ kind: "downstream-rating-not-below-upstream", deviceId: "D", ratingA: 20, upstreamDeviceId: "U", upstreamRatingA: 20 }]);
});

test("unknown upstream, self upstream and an upstream loop are reported", () => {
  const unknown = checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 20, 10, "X")]));
  assert.deepEqual(unknown.issues, [{ kind: "unknown-upstream-device", deviceId: "D1", upstreamDeviceId: "X" }]);
  const self = checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", 20, 10, "D1")]));
  assert.deepEqual(self.issues, [{ kind: "device-is-its-own-upstream", deviceId: "D1" }]);
  const loop = checkProtectionDraft(input([circuit("C1"), circuit("C2", 16, 63)], [device("A", "C1", 20, 10, "B"), device("B", "C2", 40, 10, "A")]));
  assert.deepEqual(loop.issues.map((issue) => issue.kind).sort(), ["downstream-rating-not-below-upstream", "upstream-chain-loops", "upstream-chain-loops"].sort());
});

test("a device for an unknown circuit and a circuit with no device are reported", () => {
  const result = checkProtectionDraft(input([circuit("C1"), circuit("C2")], [device("D1", "C1"), device("D2", "C9")]));
  assert.deepEqual(result.issues, [{ kind: "device-for-unknown-circuit", deviceId: "D2", circuitId: "C9" }, { kind: "circuit-has-no-device", circuitId: "C2" }]);
});

test("duplicate circuit and device ids are reported, ids match as exact text", () => {
  const result = checkProtectionDraft(input([circuit("C1"), circuit("C1")], [device("D1", "C1"), device("D1", "C1")]));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-circuit-id", "duplicate-device-id"]);
  const exact = checkProtectionDraft(input([circuit("C1")], [device("D1", "c1")]));
  assert.deepEqual(exact.issues.map((issue) => issue.kind), ["device-for-unknown-circuit", "circuit-has-no-device"]);
});

test("zero or negative figures, a missing source, empty lists and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkProtectionDraft(input([circuit("C1", 0)], [device("D1", "C1")])));
  assert.throws(() => checkProtectionDraft(input([circuit("C1")], [device("D1", "C1", -5)])));
  assert.throws(() => checkProtectionDraft(input([{ ...circuit("C1"), cableCapacityA: { value: 25 } }], [device("D1", "C1")])));
  assert.throws(() => checkProtectionDraft(input([], [device("D1", "C1")])));
  assert.throws(() => checkProtectionDraft({ ...input([circuit("C1")], [device("D1", "C1")]), extra: 1 }));
  const given = input([circuit("C1")], [device("D1", "C1")]);
  const snapshot = JSON.stringify(given);
  checkProtectionDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});

test("a supplied device-curve table is source-bound and the result names its id and revision", () => {
  const curveTable = {
    tableId: "SYNTHETIC-CURVES",
    revision: "A",
    sourceReference: "SYNTHETIC TEST CURVE TABLE - not manufacturer data",
    deviceCurves: [{
      deviceId: "D1",
      points: [{ faultCurrentKa: op(2), tripTimeMs: op(100) }],
    }],
  };
  const result = checkProtectionDraft({
    ...input([circuit("C1")], [device("D1", "C1")]),
    curveTable,
  });
  assert.equal(result.curveTable?.tableId, "SYNTHETIC-CURVES");
  assert.equal(result.curveTable?.revision, "A");
  assert.equal(result.curveTable?.sourceReference, "SYNTHETIC TEST CURVE TABLE - not manufacturer data");
  assert.equal(result.curveTable?.deviceCount, 1);
  assert.equal(result.curveTable?.pointCount, 1);
  assert.deepEqual(result.issues, []);
  assert.ok(result.exclusions.includes("time-current curves"));
});

test("a supplied curve table reports devices without a curve and rejects unsourced curve points", () => {
  const result = checkProtectionDraft({
    ...input([circuit("C1"), circuit("C2")], [device("D1", "C1"), device("D2", "C2")]),
    curveTable: {
      tableId: "SYNTHETIC-CURVES",
      revision: "A",
      sourceReference: "SYNTHETIC TEST CURVE TABLE - not manufacturer data",
      deviceCurves: [{ deviceId: "D1", points: [{ faultCurrentKa: op(2), tripTimeMs: op(100) }] }],
    },
  });
  assert.deepEqual(result.issues, [{ kind: "curve-not-recorded-for-device", deviceId: "D2", tableId: "SYNTHETIC-CURVES" }]);
  assert.throws(() => checkProtectionDraft({
    ...input([circuit("C1")], [device("D1", "C1")]),
    curveTable: {
      tableId: "SYNTHETIC-CURVES",
      revision: "A",
      sourceReference: "SYNTHETIC TEST CURVE TABLE - not manufacturer data",
      deviceCurves: [{ deviceId: "D1", points: [{ faultCurrentKa: { value: 2 }, tripTimeMs: op(100) }] }],
    },
  }));
});

test("fault assumptions are attached to a sourced set id and revision", () => {
  const result = checkProtectionDraft({
    ...input([circuit("C1")], [device("D1", "C1")]),
    faultAssumptionSet: {
      setId: "SYNTHETIC-FAULT-ASSUMPTIONS",
      revision: "B",
      sourceReference: "SYNTHETIC TEST FAULT ASSUMPTIONS - not a design reference",
    },
  });

  assert.equal(result.faultAssumptionSet?.setId, "SYNTHETIC-FAULT-ASSUMPTIONS");
  assert.equal(result.faultAssumptionSet?.revision, "B");
  assert.equal(result.faultAssumptionSet?.sourceReference, "SYNTHETIC TEST FAULT ASSUMPTIONS - not a design reference");
  assert.equal(result.faultAssumptionSet?.circuitCount, 1);
  assert.equal(result.consistent, true);
  assert.deepEqual(result.issues, []);
});

test("missing a revisioned fault assumption set is reported instead of passing as consistent", () => {
  const result = checkProtectionDraft({ circuits: [circuit("C1")], devices: [device("D1", "C1")] });

  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues, [{ kind: "fault-assumption-set-not-recorded" }]);
});
