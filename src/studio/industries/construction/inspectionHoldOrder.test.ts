import assert from "node:assert/strict";
import test from "node:test";
import { checkInspectionTestPlan } from "./inspectionTestPlan.ts";
import {
  calculateConstructionForm,
  createEmptyConstructionForm,
  createEmptyConstructionItpStep,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

// F-06 (2026-11-08): two defects found by the 500-step journey in proof/growth/2026-11-07-f06-itp-rules.
// 1. The "completed before the hold was released" issue carried an empty hold id whenever that release counted, so the sentence did not name the hold.
// 2. A later hold that was released (or a later unreleased hold) took over from the first unreleased hold, so the plan stopped saying work after the
//    first unreleased hold is blocked. Its release is on the hold itself, so no later step can lift it.

const at = (hour: number, minute = 0) => `2026-10-20T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+10:00`;
const step = (stepId: string, kind: "hold" | "witness" | "surveillance", over: Record<string, unknown> = {}) => ({ stepId, description: `Step ${stepId}`, kind, ...over });
const done = (when: string) => ({ completedAt: when, completedBy: "Synthetic Foreman" });
const release = (when: string, by = "Synthetic Engineer") => ({ release: { releasedBy: by, releasedAt: when } });
const plan = (steps: unknown[]) => ({ planId: "ITP-HO", authorisedReleasers: ["Synthetic Engineer"], steps });
const kinds = (result: ReturnType<typeof checkInspectionTestPlan>) => result.issues.map((issue) => `${issue.kind}:${issue.stepId}:${"holdStepId" in issue ? issue.holdStepId : ""}`);

test("a later hold that is released does not lift the block of an earlier unreleased hold", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", done(at(8))),
    step("S2", "witness", done(at(9))),
    step("H3", "hold", { ...done(at(10)), ...release(at(11)) }),
    step("S4", "witness", done(at(12))),
    step("S5", "surveillance", done(at(13))),
  ]));
  assert.equal(result.blockedAtHold, "H1");
  assert.deepEqual(kinds(result), [
    "step-done-past-unreleased-hold:S2:H1",
    "step-done-past-unreleased-hold:H3:H1",
    "step-done-past-unreleased-hold:S4:H1",
    "step-done-past-unreleased-hold:S5:H1",
  ]);
});

test("a later unreleased hold does not take over from the first one", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", done(at(8))),
    step("H2", "hold", done(at(9))),
    step("S3", "witness", done(at(10))),
  ]));
  assert.equal(result.blockedAtHold, "H1");
  assert.deepEqual(kinds(result), [
    "step-done-past-unreleased-hold:H2:H1",
    "step-done-past-unreleased-hold:S3:H1",
  ]);
});

test("a hold that is not done yet still blocks, and a released hold before it does not matter", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(9)) }),
    step("H2", "hold"),
    step("S3", "witness", done(at(10))),
  ]));
  assert.equal(result.blockedAtHold, "H2");
  assert.deepEqual(kinds(result), ["step-done-past-unreleased-hold:S3:H2"]);
});

test("a release that does not count (unauthorised, or before completion) keeps blocking even after a later released hold", () => {
  const stranger = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(9), "Synthetic Foreman") }),
    step("H2", "hold", { ...done(at(10)), ...release(at(11)) }),
    step("S3", "witness", done(at(12))),
  ]));
  assert.equal(stranger.blockedAtHold, "H1");
  assert.deepEqual(kinds(stranger), [
    "release-by-unauthorised-person:H1:",
    "step-done-past-unreleased-hold:H2:H1",
    "step-done-past-unreleased-hold:S3:H1",
  ]);
  const premature = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(9)), ...release(at(8)) }),
    step("H2", "hold", { ...done(at(10)), ...release(at(11)) }),
    step("S3", "witness", done(at(12))),
  ]));
  assert.equal(premature.blockedAtHold, "H1");
});

test("when every hold is released the plan is not blocked", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(9)) }),
    step("S2", "witness", done(at(10))),
    step("H3", "hold", { ...done(at(11)), ...release(at(12)) }),
    step("S4", "witness", done(at(13))),
  ]));
  assert.equal(result.blockedAtHold, null);
  assert.deepEqual(result.issues, []);
});

test("work done before a hold's release names that hold", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(11)) }),
    step("S2", "witness", done(at(9))),
  ]));
  assert.deepEqual(kinds(result), ["step-completed-before-previous-hold-release:S2:H1"]);
  assert.equal(result.blockedAtHold, null);
});

test("with several released holds, the work names the most recent released hold it preceded", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(9)) }),
    step("H2", "hold", { ...done(at(10)), ...release(at(12)) }),
    step("S3", "witness", done(at(11))),
  ]));
  assert.deepEqual(kinds(result), ["step-completed-before-previous-hold-release:S3:H2"]);
});

const formStep = (over = {}) => ({ ...createEmptyConstructionItpStep(), stepId: "S1", description: "Check formwork", kind: "surveillance" as const, ...over });
const formHold = (stepId: string, completedAt: string, over = {}) => formStep({ stepId, description: `Hold ${stepId}`, kind: "hold", completedAt, completedBy: "Foreman", ...over });
const formWork = (stepId: string, completedAt: string) => formStep({ stepId, completedAt, completedBy: "Foreman" });
const form = (itpSteps: unknown[]): ConstructionForm => ({ ...createEmptyConstructionForm(), itpPlanId: "ITP-HO", itpReleasers: "Engineer", itpSteps: itpSteps as ConstructionForm["itpSteps"] });

test("the sentences the worksheet shows name the hold in both cases", () => {
  const early = calculateConstructionForm(form([
    formHold("H1", at(8), { releasedBy: "Engineer", releasedAt: at(11) }),
    formWork("S2", at(9)),
  ]));
  assert.deepEqual(early.inspectionTestPlan!.issues.map(constructionIssueSentence), ["Step S2 was completed before hold point H1 was released."]);
  const blocked = calculateConstructionForm(form([
    formHold("H1", at(8)),
    formHold("H3", at(10), { releasedBy: "Engineer", releasedAt: at(11) }),
    formWork("S4", at(12)),
  ]));
  assert.equal(blocked.inspectionTestPlan!.blockedAtHold, "H1");
  assert.deepEqual(blocked.inspectionTestPlan!.issues.map(constructionIssueSentence), [
    "Step H3 is recorded as done while hold point H1 before it has not been released.",
    "Step S4 is recorded as done while hold point H1 before it has not been released.",
  ]);
});

// F-06 third gap (chief's go, 2026-11-08): work is compared with the LATEST release time among all earlier holds, not only with the most recent hold's.
test("work done before an earlier hold's later release is reported against that hold, although a later hold was released sooner", () => {
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done(at(8)), ...release(at(12)) }),
    step("H2", "hold", { ...done(at(9)), ...release(at(10)) }),
    step("S3", "witness", done(at(11))),
    step("S4", "witness", done(at(13))),
  ]));
  assert.equal(result.blockedAtHold, null);
  assert.deepEqual(kinds(result), [
    "step-completed-before-previous-hold-release:H2:H1",
    "step-completed-before-previous-hold-release:S3:H1",
  ]);
});

test("the latest release is judged as a moment, so a release written in another zone that is earlier does not hide the later one", () => {
  // H1 is released at 09:00Z. H2 is released at 15:00+10:00, which is 05:00Z: later as text, earlier as a moment. Work at 07:00Z is before H1's release.
  const result = checkInspectionTestPlan(plan([
    step("H1", "hold", { ...done("2026-10-20T06:00:00Z"), ...release("2026-10-20T09:00:00Z") }),
    step("H2", "hold", { ...done("2026-10-20T14:00:00+10:00"), ...release("2026-10-20T15:00:00+10:00") }),
    step("S3", "witness", done("2026-10-20T07:00:00Z")),
    step("S4", "witness", done("2026-10-20T09:30:00Z")),
  ]));
  assert.deepEqual(kinds(result), [
    "step-completed-before-previous-hold-release:H2:H1",
    "step-completed-before-previous-hold-release:S3:H1",
  ]);
});

test("the sentences the worksheet shows name the hold whose release was latest", () => {
  const result = calculateConstructionForm(form([
    formHold("H1", at(8), { releasedBy: "Engineer", releasedAt: at(12) }),
    formHold("H2", at(9), { releasedBy: "Engineer", releasedAt: at(10) }),
    formWork("S3", at(11)),
  ]));
  assert.equal(result.inspectionTestPlan!.blockedAtHold, null);
  assert.deepEqual(result.inspectionTestPlan!.issues.map(constructionIssueSentence), [
    "Step H2 was completed before hold point H1 was released.",
    "Step S3 was completed before hold point H1 was released.",
  ]);
});
