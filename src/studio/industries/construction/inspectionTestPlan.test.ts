import assert from "node:assert/strict";
import test from "node:test";
import { checkInspectionTestPlan } from "./inspectionTestPlan.ts";

const step = (stepId: string, kind: "hold" | "witness" | "surveillance", over: Record<string, unknown> = {}) => ({
  stepId, description: `Step ${stepId}`, kind, ...over,
});
const done = (at: string, by = "Synthetic Foreman") => ({ completedAt: at, completedBy: by });
const release = (at: string, by = "Synthetic Engineer") => ({ release: { releasedBy: by, releasedAt: at } });
const plan = (steps: unknown[]) => ({ planId: "ITP-1", authorisedReleasers: ["Synthetic Engineer"], steps });

const T1 = "2026-10-20T08:00:00+10:00";
const T2 = "2026-10-20T09:00:00+10:00";
const T3 = "2026-10-20T10:00:00+10:00";

test("a released hold lets later work proceed with no issues", () => {
  const result = checkInspectionTestPlan(plan([
    step("S1", "surveillance", done(T1)),
    step("S2", "hold", { ...done(T1), ...release(T2) }),
    step("S3", "witness", done(T3)),
  ]));
  assert.deepEqual(result.issues, []);
  assert.equal(result.blockedAtHold, null);
  assert.equal(result.holdCount, 1);
  assert.equal(result.status, "draft-unverified");
});

test("work done past an unreleased hold is reported and the plan stays blocked at it", () => {
  const result = checkInspectionTestPlan(plan([
    step("S1", "hold", done(T1)),
    step("S2", "witness", done(T2)),
  ]));
  assert.deepEqual(result.issues, [{ kind: "step-done-past-unreleased-hold", stepId: "S2", holdStepId: "S1" }]);
  assert.equal(result.blockedAtHold, "S1");
});

test("a not-yet-done step after an open hold is fine, the plan is just blocked", () => {
  const result = checkInspectionTestPlan(plan([step("S1", "hold", done(T1)), step("S2", "witness")]));
  assert.deepEqual(result.issues, []);
  assert.equal(result.blockedAtHold, "S1");
});

test("a release by someone not on the list does not lift the hold", () => {
  const result = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done(T1), ...release(T2, "Synthetic Foreman") }),
    step("S2", "witness", done(T3)),
  ]));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["release-by-unauthorised-person", "step-done-past-unreleased-hold"]);
  assert.equal(result.blockedAtHold, "S1");
});

test("a release before the hold was completed is reported and does not lift it", () => {
  const result = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done(T2), ...release(T1) }),
    step("S2", "witness", done(T3)),
  ]));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["released-before-completed", "step-done-past-unreleased-hold"]);
  assert.equal(result.blockedAtHold, "S1");
});

test("a release on a hold that was never completed is reported", () => {
  const result = checkInspectionTestPlan(plan([step("S1", "hold", release(T2))]));
  assert.deepEqual(result.issues, [{ kind: "released-but-not-completed-hold-is-open", stepId: "S1" }]);
  assert.equal(result.blockedAtHold, "S1");
});

test("a step completed before the previous hold was released is reported", () => {
  const result = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done(T1), ...release(T3) }),
    step("S2", "witness", done(T2)),
  ]));
  assert.deepEqual(result.issues, [{ kind: "step-completed-before-previous-hold-release", stepId: "S2", holdStepId: "S1" }]);
});

test("witness and surveillance steps never block", () => {
  const result = checkInspectionTestPlan(plan([step("S1", "witness"), step("S2", "surveillance", done(T1))]));
  assert.equal(result.blockedAtHold, null);
  assert.deepEqual(result.issues, []);
});

test("duplicate step ids are reported once; releaser names match as exact text", () => {
  const dup = checkInspectionTestPlan(plan([step("S1", "witness"), step("S1", "witness")]));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-step-id", stepId: "S1" }]);
  const exact = checkInspectionTestPlan(plan([step("S1", "hold", { ...done(T1), ...release(T2, "synthetic engineer") })]));
  assert.equal(exact.issues[0].kind, "release-by-unauthorised-person");
});

test("a completed step with no named person, a release on a non-hold, empty plans and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkInspectionTestPlan(plan([step("S1", "witness", { completedAt: T1 })])));
  assert.throws(() => checkInspectionTestPlan(plan([step("S1", "witness", release(T2))])));
  assert.throws(() => checkInspectionTestPlan(plan([])));
  assert.throws(() => checkInspectionTestPlan({ ...plan([step("S1", "witness")]), authorisedReleasers: [] }));
  assert.throws(() => checkInspectionTestPlan({ ...plan([step("S1", "witness")]), extra: 1 }));
  const input = plan([step("S1", "hold", { ...done(T1), ...release(T2) })]);
  const snapshot = JSON.stringify(input);
  checkInspectionTestPlan(input);
  assert.equal(JSON.stringify(input), snapshot);
});

test("times in different time zones are compared as moments, not as text", () => {
  // 10:00 at +10:00 is 00:00 UTC, which is BEFORE 05:00 UTC although the text "10:00" sorts after "05:00".
  const early = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done("2026-10-20T05:00:00Z"), ...release("2026-10-20T10:00:00+10:00") }),
  ]));
  assert.deepEqual(early.issues.map((issue) => issue.kind), ["released-before-completed"]);
  assert.equal(early.blockedAtHold, "S1");
  // 09:00 at +10:00 is 23:00 UTC the day before: later work at 00:30 UTC the same calendar day is after the release.
  const after = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done("2026-10-19T20:00:00Z"), ...release("2026-10-20T09:00:00+10:00") }),
    step("S2", "witness", done("2026-10-20T00:30:00Z")),
  ]));
  assert.deepEqual(after.issues, []);
  // Later work at 22:00 UTC the day before is before that release (23:00 UTC) although its text sorts after.
  const before = checkInspectionTestPlan(plan([
    step("S1", "hold", { ...done("2026-10-19T20:00:00Z"), ...release("2026-10-20T09:00:00+10:00") }),
    step("S2", "witness", done("2026-10-19T22:00:00Z")),
  ]));
  assert.deepEqual(before.issues.map((issue) => issue.kind), ["step-completed-before-previous-hold-release"]);
});
