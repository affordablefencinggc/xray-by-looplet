import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCALE_NEEDED_MESSAGE, STRETCHED_SHEET_TRACE_NOTE, lockedTraceScales, noModelStatusLine } from "./planTraceGate.ts";

describe("what the viewer says when there is no model", () => {
  it("only advises locking a scale when the tracer said it needs one", () => {
    assert.equal(noModelStatusLine(SCALE_NEEDED_MESSAGE), "No automatic 3D plan model is available yet.");
    assert.match(SCALE_NEEDED_MESSAGE, /Lock scale/);
    const other = noModelStatusLine("No calibrated plan sheet produced traceable wall geometry.");
    assert.doesNotMatch(other, /lock/i);
    assert.match(other, /reason is shown below/);
    assert.doesNotMatch(noModelStatusLine(null), /lock/i);
  });

  it("promises the 2D source lines only when the sheet has some", () => {
    assert.match(noModelStatusLine("No walls were found."), /2D source lines remain available/);
    assert.match(noModelStatusLine("No walls were found.", true), /2D source lines remain available/);
    const none = noModelStatusLine("No walls were found.", false);
    assert.doesNotMatch(none, /2D source lines/);
    assert.match(none, /reason is shown below/);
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
    assert.deepEqual(lockedTraceScales([{ ...locked, sheet: 2000 }]), []);
    assert.deepEqual(lockedTraceScales([{ ...locked, sheet: 119 }]), [{ page: 120, mmPerPt: 8.82, value: "locked in Takeoff" }]);
  });

  it("T-02: never sends one scale for a sheet locked with separate scales across and down", () => {
    const stretched = { ...locked, axisScales: { x: 0.00882, y: 0.00908, candidateIds: ["a", "b"] as [string, string] } };
    assert.deepEqual(lockedTraceScales([stretched, { ...locked, sheet: 2 }]), [{ page: 3, mmPerPt: 8.82, value: "locked in Takeoff" }]);
    assert.match(STRETCHED_SHEET_TRACE_NOTE, /takes one scale/);
  });

  it("sends one scale per page", () => {
    assert.equal(lockedTraceScales([locked, { ...locked, metresPerUnit: 0.01 }]).length, 1);
    assert.deepEqual(lockedTraceScales([locked, { ...locked, sheet: 2 }]).map((scale) => scale.page), [9, 3]);
  });
});
