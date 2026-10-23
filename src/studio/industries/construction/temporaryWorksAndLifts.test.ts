import assert from "node:assert/strict";
import test from "node:test";
import { checkTemporaryWorksAndLifts } from "./temporaryWorksAndLifts.ts";

const item = (over: Record<string, unknown> = {}) => ({
  itemId: "TW-1", description: "Slab edge propping", designedBy: "Synthetic Designer", checkedBy: "Synthetic Checker",
  approvedBy: "Synthetic Engineer", approvedOn: "2026-10-18", inUseFrom: "2026-10-20", ...over,
});
const crane = (over: Record<string, unknown> = {}) => ({ craneId: "C1", chart: [{ radiusM: 10, capacityKg: 8000 }, { radiusM: 20, capacityKg: 4000 }, { radiusM: 30, capacityKg: 2000 }], ...over });
const lift = (over: Record<string, unknown> = {}) => ({ liftId: "L1", craneId: "C1", radiusM: 18, loadKg: 3000, riggingKg: 200, hookBlockKg: 300, ...over });
const input = (over: Record<string, unknown> = {}) => ({ temporaryWorks: [item()], cranes: [crane()], lifts: [lift()], ...over });

test("a checked, approved item and a lift within capacity raise nothing and stay draft", () => {
  const result = checkTemporaryWorksAndLifts(input());
  assert.deepEqual(result.issues, []);
  assert.equal(result.lifts[0].hookLoadKg, 3500);
  assert.equal(result.lifts[0].capacityKg, 4000);
  assert.equal(result.lifts[0].utilisationPercent, 87.5);
  assert.equal(result.lifts[0].withinCapacity, true);
  assert.equal(result.status, "draft-unverified");
});

test("capacity is read at the next tabulated radius at or beyond the planned one, never interpolated", () => {
  // 18 m reads the 20 m figure (4000); exactly 20 m reads 4000; 20.01 m reads the 30 m figure (2000).
  assert.equal(checkTemporaryWorksAndLifts(input({ lifts: [lift({ radiusM: 18 })] })).lifts[0].capacityKg, 4000);
  assert.equal(checkTemporaryWorksAndLifts(input({ lifts: [lift({ radiusM: 20 })] })).lifts[0].capacityKg, 4000);
  assert.equal(checkTemporaryWorksAndLifts(input({ lifts: [lift({ radiusM: 20.01 })] })).lifts[0].capacityKg, 2000);
});

test("chart order does not matter", () => {
  const shuffled = crane({ chart: [{ radiusM: 30, capacityKg: 2000 }, { radiusM: 10, capacityKg: 8000 }, { radiusM: 20, capacityKg: 4000 }] });
  assert.equal(checkTemporaryWorksAndLifts(input({ cranes: [shuffled] })).lifts[0].capacityKg, 4000);
});

test("a hook load equal to capacity is within it, one kilogram more is over", () => {
  const equal = checkTemporaryWorksAndLifts(input({ lifts: [lift({ loadKg: 3500, riggingKg: 0, hookBlockKg: 500 })] }));
  assert.equal(equal.lifts[0].withinCapacity, true);
  assert.equal(equal.lifts[0].utilisationPercent, 100);
  assert.deepEqual(equal.issues, []);
  const over = checkTemporaryWorksAndLifts(input({ lifts: [lift({ loadKg: 3501, riggingKg: 0, hookBlockKg: 500 })] }));
  assert.deepEqual(over.issues, [{ kind: "lift-over-capacity", liftId: "L1", hookLoadKg: 4001, capacityKg: 4000 }]);
  assert.equal(over.lifts[0].withinCapacity, false);
});

test("rigging and hook block weigh against the capacity, not just the load", () => {
  const result = checkTemporaryWorksAndLifts(input({ lifts: [lift({ loadKg: 3600, riggingKg: 300, hookBlockKg: 200 })] }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["lift-over-capacity"]);
});

test("a radius beyond the chart and an unknown crane give no capacity, never a guess", () => {
  const beyond = checkTemporaryWorksAndLifts(input({ lifts: [lift({ radiusM: 31 })] }));
  assert.deepEqual(beyond.issues, [{ kind: "radius-beyond-chart", liftId: "L1", radiusM: 31 }]);
  assert.equal(beyond.lifts[0].capacityKg, null);
  assert.equal(beyond.lifts[0].withinCapacity, null);
  const unknown = checkTemporaryWorksAndLifts(input({ lifts: [lift({ craneId: "C9" })] }));
  assert.deepEqual(unknown.issues, [{ kind: "lift-for-unknown-crane", liftId: "L1", craneId: "C9" }]);
  assert.equal(unknown.lifts[0].withinCapacity, null);
});

test("an item needs a checker other than its designer", () => {
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ checkedBy: undefined })] })).issues, [{ kind: "not-independently-checked", itemId: "TW-1" }]);
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ checkedBy: "Synthetic Designer" })] })).issues, [{ kind: "not-independently-checked", itemId: "TW-1" }]);
});

test("approval: none, half recorded, after first use; approval on the first-use day is fine", () => {
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ approvedBy: undefined, approvedOn: undefined })] })).issues, [{ kind: "not-approved-before-use", itemId: "TW-1" }]);
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ approvedOn: undefined })] })).issues, [{ kind: "approval-missing-approver-or-date", itemId: "TW-1" }]);
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ approvedOn: "2026-10-21" })] })).issues, [{ kind: "approved-after-first-use", itemId: "TW-1", approvedOn: "2026-10-21", inUseFrom: "2026-10-20" }]);
  assert.deepEqual(checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ approvedOn: "2026-10-20" })] })).issues, []);
});

test("duplicate item, crane, chart radius and lift ids are reported", () => {
  const result = checkTemporaryWorksAndLifts(input({
    temporaryWorks: [item(), item()],
    cranes: [crane(), crane(), crane({ craneId: "C2", chart: [{ radiusM: 10, capacityKg: 1 }, { radiusM: 10, capacityKg: 2 }] })],
    lifts: [lift(), lift()],
  }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-item-id", "duplicate-crane-id", "duplicate-chart-radius", "duplicate-lift-id"]);
});

test("non-positive figures, negative rigging, empty charts, impossible dates and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkTemporaryWorksAndLifts(input({ lifts: [lift({ loadKg: 0 })] })));
  assert.throws(() => checkTemporaryWorksAndLifts(input({ lifts: [lift({ riggingKg: -1 })] })));
  assert.throws(() => checkTemporaryWorksAndLifts(input({ cranes: [crane({ chart: [] })] })));
  assert.throws(() => checkTemporaryWorksAndLifts(input({ temporaryWorks: [item({ inUseFrom: "2026-02-30" })] })));
  assert.throws(() => checkTemporaryWorksAndLifts({ ...input(), extra: 1 }));
  const given = input();
  const snapshot = JSON.stringify(given);
  checkTemporaryWorksAndLifts(given);
  assert.equal(JSON.stringify(given), snapshot);
});

test("a hook load made of decimal kilograms that adds up to the capacity is within it, with no floating-point drift", () => {
  // 1000.1 + 0.2 + 0.1 is 1000.4000000000001 in floating point, which would read as over a 1000.4 kg capacity.
  const smallCrane = crane({ chart: [{ radiusM: 20, capacityKg: 1000.4 }] });
  const equal = checkTemporaryWorksAndLifts(input({ cranes: [smallCrane], lifts: [lift({ loadKg: 1000.1, riggingKg: 0.2, hookBlockKg: 0.1 })] }));
  assert.deepEqual(equal.issues, []);
  assert.equal(equal.lifts[0].withinCapacity, true);
  assert.equal(equal.lifts[0].hookLoadKg, 1000.4);
  assert.equal(equal.lifts[0].utilisationPercent, 100);
  // One gram more is over.
  const over = checkTemporaryWorksAndLifts(input({ cranes: [smallCrane], lifts: [lift({ loadKg: 1000.101, riggingKg: 0.2, hookBlockKg: 0.1 })] }));
  assert.deepEqual(over.issues.map((issue) => issue.kind), ["lift-over-capacity"]);
  // More than three decimals of a kilogram is refused rather than rounded.
  assert.throws(() => checkTemporaryWorksAndLifts(input({ lifts: [lift({ loadKg: 1000.1234 })] })));
  assert.throws(() => checkTemporaryWorksAndLifts(input({ cranes: [crane({ chart: [{ radiusM: 20, capacityKg: 4000.0001 }] })] })));
});
