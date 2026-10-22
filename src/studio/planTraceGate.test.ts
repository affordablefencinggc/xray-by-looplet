import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCALE_NEEDED_MESSAGE, planTraceScaleBasis } from "./planTraceGate.ts";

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
