import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionReview,
  createEmptyConstructionSubmission,
  createEmptyConstructionSubmittal,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const h1 = "a".repeat(64);
const h2 = "b".repeat(64);
const submittal = (over = {}) => ({ ...createEmptyConstructionSubmittal(), submittalId: "SUB-1", title: "Window shop drawings", reviewRoute: "Architect, Engineer", ...over });
const submission = (over = {}) => ({ ...createEmptyConstructionSubmission(), submittalId: "SUB-1", revisionNumber: "0", submittedOn: "2026-10-01", fileSha256: h1, ...over });
const review = (over = {}) => ({ ...createEmptyConstructionReview(), submittalId: "SUB-1", revisionNumber: "0", reviewer: "Architect", reviewedOn: "2026-10-03", outcome: "approved" as const, ...over });
const sform = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), submittalAsOf: "2026-10-20", submittals: [submittal()], submissions: [submission()],
  reviews: [review(), review({ reviewer: "Engineer", reviewedOn: "2026-10-04" })], ...over,
});

test("a submittal reviewed and approved by everyone on its route reads as approved", () => {
  const result = calculateConstructionForm(sform());
  assert.deepEqual(result.submittalRegister!.submittals, [{ submittalId: "SUB-1", status: "approved", submissionCount: 1 }]);
  assert.deepEqual(result.submittalRegister!.issues, []);
  assert.equal(result.rfiRegister, null);
});

test("one reviewer short reads as in review and goes overdue by the typed date", () => {
  const result = calculateConstructionForm(sform({ submittals: [submittal({ reviewDueOn: "2026-10-10" })], reviews: [review()] }));
  assert.equal(result.submittalRegister!.submittals[0].status, "in-review");
  assert.deepEqual(result.submittalRegister!.issues, [{ kind: "overdue", submittalId: "SUB-1", dueOn: "2026-10-10", daysOverdue: 10 }]);
});

test("a resubmission follows a failed review, and the same file, an out-of-order reviewer and an early review are reported", () => {
  const result = calculateConstructionForm(sform({
    submissions: [submission(), submission({ revisionNumber: "1", submittedOn: "2026-10-08", fileSha256: h1 })],
    reviews: [
      review({ outcome: "revise-and-resubmit" }),
      review({ revisionNumber: "1", reviewer: "Engineer", reviewedOn: "2026-10-07" }),
      review({ revisionNumber: "1", reviewer: "Architect", reviewedOn: "2026-10-09" }),
      review({ revisionNumber: "1", reviewer: "Stranger", reviewedOn: "2026-10-09" }),
    ],
  }));
  const kinds: string[] = result.submittalRegister!.issues.map((issue) => issue.kind);
  for (const kind of ["same-file-resubmitted", "reviewed-before-submitted", "review-out-of-route-order", "reviewer-not-on-route"]) assert.ok(kinds.includes(kind), kind);
  assert.ok(!kinds.includes("resubmitted-without-a-failed-review"));
});

test("a resubmission after an approval is reported, and revision 0 is accepted", () => {
  const result = calculateConstructionForm(sform({ submissions: [submission(), submission({ revisionNumber: "1", submittedOn: "2026-10-08", fileSha256: h2 })] }));
  const kinds: string[] = result.submittalRegister!.issues.map((issue) => issue.kind);
  assert.ok(kinds.includes("resubmitted-after-final-approval"));
});

test("bad submittal values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ submittalAsOf: "" }, /Submittal register as-of date: enter the date as YYYY-MM-DD/],
    [{ submittals: [] }, /Submittal register: enter at least one submittal/],
    [{ submittals: [submittal(), submittal()] }, /Submittal 2: SUB-1 is listed more than once/],
    [{ submittals: [submittal({ reviewRoute: "" })] }, /Submittal 1 review route: enter the reviewers in order/],
    [{ submittals: [submittal({ reviewRoute: "A, A" })] }, /Submittal 1 review route: A is listed more than once/],
    [{ submissions: [], reviews: [] }, /Submittal 1: add at least one submission for SUB-1/],
    [{ submissions: [submission({ submittalId: "ZZ" })] }, /Submission 1 submittal: ZZ is not in the list of submittals/],
    [{ submissions: [submission({ revisionNumber: "" })] }, /Submission 1 revision: enter the revision number/],
    [{ submissions: [submission({ revisionNumber: "1.5" })] }, /Submission 1 revision: enter a whole number, 0 or more/],
    [{ submissions: [submission({ fileSha256: "ABC" })] }, /Submission 1 file fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ submissions: [submission({ submittedOn: "2026-13-01" })] }, /Submission 1 submitted date: that is not a real calendar date/],
    [{ reviews: [review({ revisionNumber: "7" })] }, /Review 1: SUB-1 has no submission with revision 7/],
    [{ reviews: [review({ reviewer: " " })] }, /Review 1 reviewer: enter the identifier/],
    [{ reviews: [review({ reviewedOn: "yesterday" })] }, /Review 1 date: enter the date as YYYY-MM-DD/],
    [{ submittals: [submittal({ reviewDueOn: "soon" })] }, /Submittal 1 review due date: enter the date as YYYY-MM-DD/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(sform(over)), message);
});

test("blank submittal rows are skipped and an older saved draft without them still opens", () => {
  const blank = { ...createEmptyConstructionForm(), submittals: [createEmptyConstructionSubmittal()], submissions: [createEmptyConstructionSubmission()], reviews: [createEmptyConstructionReview()] };
  assert.equal(calculateConstructionForm(blank).submittalRegister, null);
  const { submittalAsOf, submittals, submissions, reviews, ...older } = createEmptyConstructionForm();
  void submittalAsOf; void submittals; void submissions; void reviews;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.submittalAsOf, parsed.submittals, parsed.submissions, parsed.reviews], ["", [], [], []]);
});

test("each submittal issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "overdue", submittalId: "SUB-1", dueOn: "2026-10-10", daysOverdue: 10 }), "Submittal SUB-1 had its review due on 2026-10-10 and is still in review, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-submittal-id", submittalId: "SUB-1" }), "Submittal SUB-1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "revision-numbers-not-consecutive", submittalId: "SUB-1" }), "Submittal SUB-1: the submissions are not numbered 0, 1, 2 in the order entered.");
  assert.equal(constructionIssueSentence({ kind: "resubmitted-after-final-approval", submittalId: "SUB-1", revisionNumber: 1 }), "Submittal SUB-1 was resubmitted as revision 1 after every reviewer had finally approved the earlier one.");
  assert.equal(constructionIssueSentence({ kind: "resubmitted-without-a-failed-review", submittalId: "SUB-1", revisionNumber: 1 }), "Submittal SUB-1 revision 1 followed a submission that was not marked revise-and-resubmit or rejected.");
  assert.equal(constructionIssueSentence({ kind: "same-file-resubmitted", submittalId: "SUB-1", revisionNumber: 1 }), "Submittal SUB-1 revision 1 has the same file fingerprint as the one before it, so the file did not change.");
  assert.equal(constructionIssueSentence({ kind: "reviewer-not-on-route", submittalId: "SUB-1", revisionNumber: 1, reviewer: "Stranger" }), "Submittal SUB-1 revision 1 was reviewed by Stranger, who is not on the review route.");
  assert.equal(constructionIssueSentence({ kind: "review-out-of-route-order", submittalId: "SUB-1", revisionNumber: 1, reviewer: "Architect" }), "Submittal SUB-1 revision 1: Architect reviewed out of the route order.");
  assert.equal(constructionIssueSentence({ kind: "reviewed-before-submitted", submittalId: "SUB-1", revisionNumber: 1, reviewer: "Engineer" }), "Submittal SUB-1 revision 1 is dated as reviewed by Engineer before it was submitted.");
});
