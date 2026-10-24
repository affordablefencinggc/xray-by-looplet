import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCALE_NEEDED_MESSAGE, lockedTraceScales, planTraceScaleBasis } from "./planTraceGate.ts";

describe("plan trace gate", () => {
  it("does not ask the tracer until a scale is locked or a printed scale is detected, and says what to do", () => {
    assert.deepEqual(planTraceScaleBasis([]), { ready: false, message: SCALE_NEEDED_MESSAGE });
    assert.deepEqual(planTraceScaleBasis([{ locked: false, candidates: [] }, { locked: false }]), { ready: false, message: SCALE_NEEDED_MESSAGE });
    assert.match(SCALE_NEEDED_MESSAGE, /Lock scale/);
  });

  it("asks once any sheet has a locked scale or a detected candidate", () => {
    assert.deepEqual(planTraceScaleBasis([{ locked: true }]), { ready: true, message: null });
    assert.deepEqual(planTraceScaleBasis([{ locked: false, candidates: [] }, { locked: false, candidates: [{}] }]), { ready: true, message: null });
  });
});

describe("locked scales sent to the tracer", () => {
  const locked = { sheet: 8, locked: true, metresPerUnit: 0.00882, coordinateSpace: "source-page-v1" };

  it("sends a scale locked in Takeoff as millimetres per PDF point for that source page", () => {
    assert.deepEqual(lockedTraceScales([locked]), [{ page: 9, mmPerPt: 8.82, value: "locked in Takeoff" }]);
  });

  it("never sends an unlocked, legacy-coordinate or unusable scale", () => {
    assert.deepEqual(lockedTraceScales([{ ...locked, locked: false }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, coordinateSpace: "legacy-procedural-v0" }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, coordinateSpace: undefined }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, metresPerUnit: 0 }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, metresPerUnit: 100 }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, sheet: 100 }]), []);
  });

  it("sends one scale per page", () => {
    assert.equal(lockedTraceScales([locked, { ...locked, metresPerUnit: 0.01 }]).length, 1);
    assert.deepEqual(lockedTraceScales([locked, { ...locked, sheet: 2 }]).map((scale) => scale.page), [9, 3]);
  });
});
