import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionItpStep,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, type IndustryProjectRecords, type ProjectSupportingDocument } from "../projectRecords.ts";

const step = (over = {}) => ({ ...createEmptyConstructionItpStep(), stepId: "S1", description: "Check formwork", kind: "surveillance" as const, ...over });
const hold = (over = {}) => step({ stepId: "H1", description: "Pre-pour hold", kind: "hold", completedAt: "2026-10-20T08:00:00+10:00", completedBy: "Foreman", releasedBy: "Engineer", releasedAt: "2026-10-20T09:00:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), itpPlanId: "ITP-1", itpReleasers: "Engineer", itpSteps: [hold(), step({ stepId: "S2", description: "Pour", completedAt: "2026-10-20T10:00:00+10:00", completedBy: "Foreman" })], ...over });

test("a released hold lets later work proceed with no issues", () => {
  const result = calculateConstructionForm(form());
  assert.deepEqual(result.inspectionTestPlan!.issues, []);
  assert.equal(result.inspectionTestPlan!.blockedAtHold, null);
  assert.equal(result.inspectionTestPlan!.holdCount, 1);
  assert.equal(result.inspectionTestPlan!.stepCount, 2);
  assert.equal(result.rfiRegister, null);
});

test("work past an unreleased hold, a release by someone not on the list, and a release before completion are reported and the hold stays", () => {
  const unreleased = calculateConstructionForm(form({ itpSteps: [hold({ releasedBy: "", releasedAt: "" }), step({ stepId: "S2", completedAt: "2026-10-20T10:00:00+10:00", completedBy: "Foreman" })] }));
  assert.deepEqual(unreleased.inspectionTestPlan!.issues.map((issue) => issue.kind), ["step-done-past-unreleased-hold"]);
  assert.equal(unreleased.inspectionTestPlan!.blockedAtHold, "H1");
  const stranger = calculateConstructionForm(form({ itpSteps: [hold({ releasedBy: "Stranger" })] }));
  assert.deepEqual(stranger.inspectionTestPlan!.issues.map((issue) => issue.kind), ["release-by-unauthorised-person"]);
  assert.equal(stranger.inspectionTestPlan!.blockedAtHold, "H1");
  const early = calculateConstructionForm(form({ itpSteps: [hold({ releasedAt: "2026-10-20T07:00:00+10:00" })] }));
  assert.deepEqual(early.inspectionTestPlan!.issues.map((issue) => issue.kind), ["released-before-completed"]);
});

test("times in different time zones are compared as moments", () => {
  // 10:00 at +10:00 is 00:00 UTC, before the 05:00 UTC completion although the text sorts after it.
  const result = calculateConstructionForm(form({ itpSteps: [hold({ completedAt: "2026-10-20T05:00:00Z", releasedAt: "2026-10-20T10:00:00+10:00" })] }));
  assert.deepEqual(result.inspectionTestPlan!.issues.map((issue) => issue.kind), ["released-before-completed"]);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ itpSteps: [] }, /Inspection test plan: enter at least one step/],
    [{ itpReleasers: "" }, /Inspection test plan people who may release a hold: enter at least one name/],
    [{ itpPlanId: " " }, /Inspection test plan id: enter the identifier/],
    [{ itpSteps: [step({ stepId: " " })] }, /Step 1 id: enter the identifier/],
    [{ itpSteps: [step({ description: "" })] }, /Step 1 description: enter the identifier/],
    [{ itpSteps: [step({ completedAt: "2026-10-20 08:00" , completedBy: "Foreman" })] }, /Step 1 completion time: enter a real date and time with its time zone/],
    [{ itpSteps: [step({ completedAt: "2026-02-30T08:00:00Z", completedBy: "Foreman" })] }, /Step 1 completion time: enter a real date and time with its time zone/],
    [{ itpSteps: [step({ completedAt: "2026-10-20T08:00:00Z", completedBy: "" })] }, /Step 1 completed by: enter the identifier/],
    [{ itpSteps: [step({ completedBy: "Foreman" })] }, /Step 1 completion time: enter the date and time with its time zone/],
    [{ itpSteps: [step({ releasedBy: "Engineer", releasedAt: "2026-10-20T09:00:00Z" })] }, /Step 1: only a hold point can be released/],
    [{ itpSteps: [hold({ releasedAt: "" })] }, /Step 1 release time: enter the date and time with its time zone/],
    [{ itpSteps: [hold({ releasedBy: "" })] }, /Step 1 released by: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank step rows are skipped and an older saved draft without them still opens", () => {
  assert.equal(calculateConstructionForm({ ...createEmptyConstructionForm(), itpSteps: [createEmptyConstructionItpStep()] }).inspectionTestPlan, null);
  const { itpPlanId, itpReleasers, itpSteps, ...older } = createEmptyConstructionForm();
  void itpPlanId; void itpReleasers; void itpSteps;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.itpPlanId, parsed.itpReleasers, parsed.itpSteps], ["", "", []]);
});

test("each inspection issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-step-id", stepId: "S1" }), "Step S1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "step-done-past-unreleased-hold", stepId: "S2", holdStepId: "H1" }), "Step S2 is recorded as done while hold point H1 before it has not been released.");
  assert.equal(constructionIssueSentence({ kind: "release-by-unauthorised-person", stepId: "H1", releasedBy: "Stranger" }), "Hold point H1 was released by Stranger, who is not on the list of people who may release a hold. The hold stays in force.");
  assert.equal(constructionIssueSentence({ kind: "released-before-completed", stepId: "H1" }), "Hold point H1 is dated as released before it was completed. The hold stays in force.");
  assert.equal(constructionIssueSentence({ kind: "released-but-not-completed-hold-is-open", stepId: "H1" }), "Hold point H1 has a release recorded but no completion time. The hold stays in force.");
  assert.equal(constructionIssueSentence({ kind: "step-completed-before-previous-hold-release", stepId: "S2", holdStepId: "H1" }), "Step S2 was completed before hold point H1 was released.");
});

// F-06: a hold point's release rests on an inspection record in the project's supporting documents.
const record = (over: Partial<ProjectSupportingDocument> = {}): ProjectSupportingDocument => ({
  entryId: "sup-h1", documentId: "doc-h1", title: "H1 pre-pour inspection record", type: "approval", reviewState: "confirmed-current",
  sha256: "d".repeat(64), fileName: "Synthetic-H1-release.pdf", fileMatches: true, ...over,
});
const withRecords = (...documents: ProjectSupportingDocument[]): IndustryProjectRecords => ({ ...EMPTY_PROJECT_RECORDS, supportingDocuments: documents });
const pour = () => step({ stepId: "S2", description: "Pour", completedAt: "2026-10-20T10:00:00+10:00", completedBy: "Foreman" });
const recorded = (over = {}) => form({ itpSteps: [hold({ releaseRecordEntryId: "sup-h1", ...over }), pour()] });

test("F-06: a release resting on a confirmed, unchanged inspection record lets later work proceed, and the record is listed", () => {
  const result = calculateConstructionForm(recorded(), withRecords(record()));
  assert.deepEqual(result.inspectionTestPlan!.issues, []);
  assert.equal(result.inspectionTestPlan!.blockedAtHold, null);
  assert.deepEqual(result.inspectionTestPlan!.releaseRecords, [{ stepId: "H1", entryId: "sup-h1", title: "H1 pre-pour inspection record", fileName: "Synthetic-H1-release.pdf", sha256: "d".repeat(64), status: "confirmed" }]);
});

test("F-06: a release whose record is not confirmed, is marked older, has changed or is gone does not count, so later work is past an unreleased hold", () => {
  const cases: Array<[IndustryProjectRecords, string, string]> = [
    [withRecords(record({ reviewState: "needs-review" })), "release-record-not-confirmed", "not-confirmed"],
    [withRecords(record({ reviewState: "superseded" })), "release-record-not-confirmed", "not-confirmed"],
    [withRecords(record({ fileMatches: false })), "release-record-file-changed", "file-changed"],
    [withRecords(), "release-record-missing", "missing"],
    [EMPTY_PROJECT_RECORDS, "release-record-missing", "missing"],
  ];
  for (const [records, kind, status] of cases) {
    const result = calculateConstructionForm(recorded(), records);
    const kinds: string[] = result.inspectionTestPlan!.issues.map((issue) => issue.kind);
    assert.ok(kinds.includes(kind), `${kind}: ${kinds}`);
    assert.ok(kinds.includes("step-done-past-unreleased-hold"), `${kind}: later work is past an unreleased hold`);
    assert.equal(result.inspectionTestPlan!.blockedAtHold, "H1");
    assert.equal(result.inspectionTestPlan!.releaseRecords[0].status, status);
  }
  assert.equal(constructionIssueSentence({ kind: "release-record-not-confirmed", stepId: "H1", title: "H1 pre-pour inspection record" }), "Hold point H1's release rests on H1 pre-pour inspection record, which is not confirmed as current in the project's supporting documents, so the release is not counted.");
  assert.equal(constructionIssueSentence({ kind: "release-record-file-changed", stepId: "H1", title: "H1 pre-pour inspection record" }), "Hold point H1's release rests on H1 pre-pour inspection record, whose file no longer matches the fingerprint recorded when it was added, so the release is not counted.");
  assert.equal(constructionIssueSentence({ kind: "release-record-missing", stepId: "H1", entryId: "sup-h1" }), "Hold point H1's release rests on an inspection record that is no longer in the project's supporting documents, so the release is not counted.");
});

test("F-06: a typed release with no record behaves as before, and an older draft opens without records", () => {
  const typed = calculateConstructionForm(form(), withRecords(record()));
  assert.deepEqual(typed.inspectionTestPlan!.issues, []);
  assert.deepEqual(typed.inspectionTestPlan!.releaseRecords, []);
  const { releaseRecordEntryId, ...older } = createEmptyConstructionItpStep();
  void releaseRecordEntryId;
  assert.equal(constructionFormSchema.parse({ ...createEmptyConstructionForm(), itpSteps: [older] }).itpSteps[0].releaseRecordEntryId, "");
  assert.throws(() => calculateConstructionForm(form({ itpSteps: [step({ releaseRecordEntryId: "sup-h1" })] }), withRecords(record())), /Step 1: only a hold point can be released/);
});

// Review finding 6 (2026-10-29): a release rests on a file this device holds, read back and hash-checked; metadata alone never releases a hold.
test("F-06 finding 6: a confirmed inspection record whose file is missing, changed or not yet checked on this device does not release the hold", () => {
  const H = "d".repeat(64);
  const records = (files?: ReadonlyMap<string, { state: "missing" } | { state: "present"; sha256: string }>) => industryProjectRecordsFrom({
    documents: [{ id: "doc-h1", name: "Synthetic-H1-release.pdf", sha256: H }],
    supportingDocumentRegister: { schemaVersion: 1, requirements: [], entries: [{ id: "sup-h1", documentId: "doc-h1", sourceSha256: H, type: "approval", title: "H1 pre-pour inspection record", reviewState: "confirmed-current", scope: { kind: "project" }, drawingReferences: [], note: "" }] },
    ...(files ? { documentFiles: files } : {}),
  });
  const cases: Array<[ReadonlyMap<string, { state: "missing" } | { state: "present"; sha256: string }> | undefined, string, string]> = [
    [new Map([["doc-h1", { state: "missing" as const }]]), "missing", "Hold point H1's release rests on H1 pre-pour inspection record, whose file is not in this device's storage, so the release is not counted."],
    [new Map([["doc-h1", { state: "present" as const, sha256: "a".repeat(64) }]]), "changed", "Hold point H1's release rests on H1 pre-pour inspection record, whose file no longer matches the fingerprint recorded when it was added, so the release is not counted."],
    [undefined, "unchecked", "Hold point H1's release rests on H1 pre-pour inspection record, whose file has not yet been read back and checked on this device, so the release is not counted."],
  ];
  for (const [files, fileState, sentence] of cases) {
    const result = calculateConstructionForm(recorded(), records(files));
    assert.equal(result.inspectionTestPlan!.releaseRecords[0].status, "file-changed", fileState);
    assert.equal(result.inspectionTestPlan!.blockedAtHold, "H1", `${fileState}: later work is past an unreleased hold`);
    assert.equal(constructionIssueSentence(result.inspectionTestPlan!.issues.find((issue) => issue.kind === "release-record-file-changed")!), sentence);
  }
  const verified = calculateConstructionForm(recorded(), records(new Map([["doc-h1", { state: "present" as const, sha256: H }]])));
  assert.equal(verified.inspectionTestPlan!.releaseRecords[0].status, "confirmed");
  assert.equal(verified.inspectionTestPlan!.blockedAtHold, null);
});
