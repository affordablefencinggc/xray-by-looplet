import assert from "node:assert/strict";
import test from "node:test";
import { checkSubmittalRegister } from "./submittalRegister.ts";

const H = (c: string) => c.repeat(64);
const review = (reviewer: string, outcome: string, reviewedOn = "2026-10-12") => ({ reviewer, reviewedOn, outcome });
const sub = (revisionNumber: number, hash: string, reviews: unknown[], submittedOn = "2026-10-10") => ({ revisionNumber, submittedOn, fileSha256: H(hash), reviews });
const item = (over: Record<string, unknown> = {}) => ({
  submittalId: "SUB-1", title: "Steel shop drawings", reviewRoute: ["Builder", "Engineer"], submissions: [sub(0, "a", [])], ...over,
});
const reg = (submittals: unknown[], asOf = "2026-10-22") => ({ asOf, submittals });

test("status is read from the latest submission: in review, needs resubmission, approved", () => {
  const result = checkSubmittalRegister(reg([
    item(),
    item({ submittalId: "SUB-2", submissions: [sub(0, "a", [review("Builder", "approved"), review("Engineer", "revise-and-resubmit")])] }),
    item({ submittalId: "SUB-3", submissions: [sub(0, "a", [review("Builder", "approved"), review("Engineer", "approved-as-noted")])] }),
  ]));
  assert.deepEqual(result.submittals.map((entry) => entry.status), ["in-review", "needs-resubmission", "approved"]);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("a half-reviewed route is not approved, even when the reviews so far are approvals", () => {
  const result = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved")])] })]));
  assert.equal(result.submittals[0].status, "in-review");
});

test("approval needs each reviewer on the route to have approved, not just as many approvals as the route has reviewers", () => {
  // Two approvals, but from Engineer and a stranger: the Builder never reviewed, so this is not approved.
  const stranger = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Engineer", "approved"), review("Stranger", "approved")])] })]));
  assert.equal(stranger.submittals[0].status, "in-review");
  // The same reviewer twice does not make up for a missing one.
  const twice = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved"), review("Builder", "approved")])] })]));
  assert.equal(twice.submittals[0].status, "in-review");
  // Both route reviewers approving is approved.
  const both = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved"), review("Engineer", "approved-as-noted", "2026-10-13")])] })]));
  assert.equal(both.submittals[0].status, "approved");
  // Both route reviewers approved but another review rejected: not approved.
  const rejected = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved"), review("Engineer", "approved", "2026-10-13"), review("Stranger", "rejected", "2026-10-14")])] })]));
  assert.equal(rejected.submittals[0].status, "needs-resubmission");
  // A resubmission after an approval by strangers is not "after final approval".
  const resub = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Engineer", "approved"), review("Stranger", "approved")]), sub(1, "b", [], "2026-10-14")] })]));
  assert.ok(!resub.issues.some((issue) => issue.kind === "resubmitted-after-final-approval"));
});

test("a proper resubmission history after a failed review has no issues", () => {
  const result = checkSubmittalRegister(reg([item({ submissions: [
    sub(0, "a", [review("Builder", "approved"), review("Engineer", "rejected")]),
    sub(1, "b", [review("Builder", "approved", "2026-10-15"), review("Engineer", "approved", "2026-10-16")], "2026-10-14"),
  ] })]));
  assert.deepEqual(result.issues, []);
  assert.equal(result.submittals[0].status, "approved");
  assert.equal(result.submittals[0].submissionCount, 2);
});

test("resubmitting after a final approval, or without any failed review, or the same file, is reported", () => {
  const afterApproval = checkSubmittalRegister(reg([item({ submissions: [
    sub(0, "a", [review("Builder", "approved"), review("Engineer", "approved")]), sub(1, "b", []),
  ] })]));
  assert.deepEqual(afterApproval.issues, [{ kind: "resubmitted-after-final-approval", submittalId: "SUB-1", revisionNumber: 1 }]);
  const noFail = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved")]), sub(1, "b", [])] })]));
  assert.deepEqual(noFail.issues, [{ kind: "resubmitted-without-a-failed-review", submittalId: "SUB-1", revisionNumber: 1 }]);
  const same = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "rejected")]), sub(1, "a", [])] })]));
  assert.deepEqual(same.issues, [{ kind: "same-file-resubmitted", submittalId: "SUB-1", revisionNumber: 1 }]);
});

test("revision numbers must be consecutive from zero", () => {
  const result = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "rejected")]), sub(2, "b", [])] })]));
  assert.deepEqual(result.issues, [{ kind: "revision-numbers-not-consecutive", submittalId: "SUB-1" }]);
});

test("a reviewer off the route, a review out of route order and a review before submission are reported", () => {
  const off = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Stranger", "approved")])] })]));
  assert.deepEqual(off.issues, [{ kind: "reviewer-not-on-route", submittalId: "SUB-1", revisionNumber: 0, reviewer: "Stranger" }]);
  const order = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Engineer", "approved"), review("Builder", "approved")])] })]));
  assert.deepEqual(order.issues, [{ kind: "review-out-of-route-order", submittalId: "SUB-1", revisionNumber: 0, reviewer: "Builder" }]);
  const early = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("Builder", "approved", "2026-10-09")])] })]));
  assert.deepEqual(early.issues, [{ kind: "reviewed-before-submitted", submittalId: "SUB-1", revisionNumber: 0, reviewer: "Builder" }]);
});

test("reviewer names match as exact text", () => {
  const result = checkSubmittalRegister(reg([item({ submissions: [sub(0, "a", [review("builder", "approved")])] })]));
  assert.equal(result.issues[0].kind, "reviewer-not-on-route");
});

test("overdue applies only to submittals still in review; due today is not overdue", () => {
  const result = checkSubmittalRegister(reg([
    item({ reviewDueOn: "2026-10-20" }),
    item({ submittalId: "SUB-2", reviewDueOn: "2026-10-22" }),
    item({ submittalId: "SUB-3", reviewDueOn: "2026-10-01", submissions: [sub(0, "a", [review("Builder", "approved"), review("Engineer", "approved")])] }),
  ]));
  assert.deepEqual(result.issues, [{ kind: "overdue", submittalId: "SUB-1", dueOn: "2026-10-20", daysOverdue: 2 }]);
});

test("duplicate ids, impossible dates, bad hashes, empty routes and extra keys are rejected or reported, input unchanged", () => {
  assert.deepEqual(checkSubmittalRegister(reg([item(), item({ title: "Other" })])).issues, [{ kind: "duplicate-submittal-id", submittalId: "SUB-1" }]);
  assert.throws(() => checkSubmittalRegister(reg([item({ reviewDueOn: "2026-02-30" })])));
  assert.throws(() => checkSubmittalRegister(reg([item({ submissions: [{ ...sub(0, "a", []), fileSha256: "xyz" }] })])));
  assert.throws(() => checkSubmittalRegister(reg([item({ reviewRoute: [] })])));
  assert.throws(() => checkSubmittalRegister(reg([])));
  assert.throws(() => checkSubmittalRegister({ ...reg([item()]), extra: 1 }));
  const input = reg([item({ reviewDueOn: "2026-10-20" })]);
  const snapshot = JSON.stringify(input);
  checkSubmittalRegister(input);
  assert.equal(JSON.stringify(input), snapshot);
});
