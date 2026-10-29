import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionPunchEvidence,
  createEmptyConstructionPunchTask,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, type IndustryProjectRecords, type ProjectDrawingObject, type ProjectPhoto } from "../projectRecords.ts";

const hash = "a".repeat(64);
const task = (over = {}) => ({ ...createEmptyConstructionPunchTask(), taskId: "T1", title: "Patch plaster", area: "Level 1", assignee: "Sam", status: "open" as const, ...over });
const closed = (over = {}) => task({ taskId: "T9", title: "Fix door", status: "closed" as const, closedBy: "Foreman", closedAt: "2026-10-20T15:00:00+10:00", ...over });
const evidence = (over = {}) => ({ ...createEmptyConstructionPunchEvidence(), taskId: "T9", attachmentId: "P1", sha256: hash, authorName: "Foreman", capturedAt: "2026-10-20T14:50:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), punchAsOf: "2026-10-22", punchTasks: [task(), closed()], punchEvidence: [evidence()], ...over });

test("tasks are counted by status, and a closed task keeps who closed it, when, and its evidence", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task(), task({ taskId: "T2", status: "in-progress" }), closed()] }));
  assert.deepEqual(result.punchList!.counts, { open: 1, "in-progress": 1, closed: 1 });
  assert.deepEqual(result.punchList!.issues, []);
  assert.equal(result.punchList!.status, "draft-unverified");
  assert.equal(result.rfiRegister, null);
});

test("an open task past its due date is overdue by whole days, due today is not, and a closed task is never overdue", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ dueDate: "2026-10-12" }), task({ taskId: "T2", dueDate: "2026-10-22" }), closed({ dueDate: "2026-10-01" })] }));
  assert.deepEqual(result.punchList!.issues, [{ kind: "overdue", taskId: "T1", dueDate: "2026-10-12", daysOverdue: 10 }]);
});

test("an open task with no one assigned is reported", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ assignee: "" }), closed({ assignee: "" })] }));
  assert.deepEqual(result.punchList!.issues, [{ kind: "unassigned-open-task", taskId: "T1" }]);
});

test("a closed task needs who closed it, when, and at least one piece of evidence; an open one may carry none of them", () => {
  assert.throws(() => calculateConstructionForm(form({ punchEvidence: [] })), /Task 2: a closed task needs at least one piece of evidence/);
  assert.throws(() => calculateConstructionForm(form({ punchTasks: [task(), closed({ closedBy: "", closedAt: "" })] })), /Task 2: a closed task needs who closed it and when/);
  assert.throws(() => calculateConstructionForm(form({ punchTasks: [task({ closedBy: "Foreman" }), closed()] })), /Task 1: only a closed task may carry a closure or evidence/);
  assert.throws(() => calculateConstructionForm(form({ punchEvidence: [evidence(), evidence({ taskId: "T1", attachmentId: "P2" })] })), /Task 1: only a closed task may carry a closure or evidence/);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ punchAsOf: "" }, /Punch list as-of date: enter the date as YYYY-MM-DD/],
    [{ punchTasks: [], punchEvidence: [] }, /Punch list: enter at least one task/],
    [{ punchTasks: [task(), task()], punchEvidence: [] }, /Task 2: T1 is listed more than once/],
    [{ punchTasks: [task({ title: "" }), closed()] }, /Task 1 title: enter the identifier/],
    [{ punchTasks: [task({ area: " " }), closed()] }, /Task 1 area: enter the identifier/],
    [{ punchTasks: [task({ dueDate: "2026-02-30" }), closed()] }, /Task 1 due date: that is not a real calendar date/],
    [{ punchTasks: [task({ planX: "3" }), closed()] }, /Task 1 plan point: enter both x and y, or neither/],
    [{ punchTasks: [task({ planX: "abc", planY: "1" }), closed()] }, /Task 1 plan x: enter an explicit decimal value/],
    [{ punchTasks: [task(), closed({ closedAt: "2026-10-20 15:00" })] }, /Task 2 closing time: enter a real date and time with its time zone/],
    [{ punchEvidence: [evidence({ taskId: "T7" })] }, /Evidence 1 task: T7 is not in the list of tasks/],
    [{ punchEvidence: [evidence({ sha256: "nope" })] }, /Evidence 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ punchEvidence: [evidence({ authorName: "" })] }, /Evidence 1 author: enter the identifier/],
    [{ punchEvidence: [evidence({ capturedAt: "" })] }, /Evidence 1 capture time: enter the date and time with its time zone/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("a plan point may be zero or negative, and blank rows are skipped", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ planX: "0", planY: "-2.5" }), closed(), createEmptyConstructionPunchTask()] }));
  assert.deepEqual(result.punchList!.counts, { open: 1, "in-progress": 0, closed: 1 });
});

test("an older saved draft without punch list fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), punchTasks: [createEmptyConstructionPunchTask()], punchEvidence: [createEmptyConstructionPunchEvidence()] };
  assert.equal(calculateConstructionForm(blank).punchList, null);
  const { punchAsOf, punchTasks, punchEvidence, ...older } = createEmptyConstructionForm();
  void punchAsOf; void punchTasks; void punchEvidence;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.punchAsOf, parsed.punchTasks, parsed.punchEvidence], ["", [], []]);
});

test("each punch list issue reads as one plain sentence, and the RFI and submittal overdue sentences are unchanged", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-task-id", taskId: "T1" }), "Task T1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "unassigned-open-task", taskId: "T1" }), "Task T1 is still open and has no one assigned.");
  assert.equal(constructionIssueSentence({ kind: "overdue", taskId: "T1", dueDate: "2026-10-12", daysOverdue: 10 }), "Task T1 was due on 2026-10-12 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-10", daysOverdue: 10 }), "RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "overdue", submittalId: "SUB-1", dueOn: "2026-10-10", daysOverdue: 10 }), "Submittal SUB-1 had its review due on 2026-10-10 and is still in review, 10 days overdue.");
});

// F-05: a task located by a mark drawn on the project's drawing issue, and closed with a photo stored in the project.
const PHOTO_SHA = "b".repeat(64);
const photo = (over: Partial<ProjectPhoto> = {}): ProjectPhoto => ({ photoId: "ph-1", name: "Synthetic-door-fixed.png", sha256: PHOTO_SHA, capturedAt: null, addedAt: "2026-10-20T05:00:00.000Z", caption: "", ...over });
const mark = (over: Partial<ProjectDrawingObject> = {}): ProjectDrawingObject => ({ key: "marker:m1", kind: "marker", label: "Mark 01", sheet: 0, first: { x: 300, y: 200 }, ...over });
const SHA1 = "1".repeat(64), SHA2 = "2".repeat(64);
const projectRecords = (over: { photos?: ProjectPhoto[]; marks?: ProjectDrawingObject[]; currentDocumentId?: string } = {}): IndustryProjectRecords => {
  const records = industryProjectRecordsFrom({
    sourceDrawingRegister: { schemaVersion: 1, drawings: [{ id: "drw-1", title: "Ground floor", drawingNumber: "A-101", discipline: null, currentDocumentId: over.currentDocumentId ?? "doc-p2", revisions: [
      { documentId: "doc-p1", sourceSha256: SHA1, sourceName: "A101-P1.pdf", revisionLabel: "P1", issueDateText: null, supersedesDocumentId: null, metadataConfirmed: true },
      { documentId: "doc-p2", sourceSha256: SHA2, sourceName: "A101-P2.pdf", revisionLabel: "P2", issueDateText: null, supersedesDocumentId: "doc-p1", metadataConfirmed: true },
    ] }] } as never,
    documents: [{ id: "doc-p1", name: "A101-P1.pdf", sha256: SHA1 }, { id: "doc-p2", name: "A101-P2.pdf", sha256: SHA2 }],
  });
  return { ...records, photos: over.photos ?? [photo()], drawings: records.drawings.map((d) => ({ ...d, revisions: d.revisions.map((r) => ({ ...r, objects: over.marks ?? [mark()] })) })) };
};
const linkedEvidence = (over = {}) => evidence({ photoId: "ph-1", attachmentId: "Synthetic-door-fixed.png", sha256: PHOTO_SHA, ...over });
const locatedTask = (over = {}) => closed({ sourceDocumentId: "doc-p2", markupEntityKey: "marker:m1", ...over });

test("F-05: a closed task's evidence is a photo stored in the project, read by its fingerprint and file name", () => {
  const result = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords());
  assert.deepEqual(result.punchList!.issues, []);
  assert.deepEqual(result.punchList!.photos, [{ taskId: "T9", photoId: "ph-1", name: "Synthetic-door-fixed.png", sha256: PHOTO_SHA, capturedAt: "2026-10-20T14:50:00+10:00" }]);
});

test("F-05: a task's location is a mark drawn on the project's drawing issue, in the drawing's own units", () => {
  const result = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords());
  assert.deepEqual(result.punchList!.locations, [{ taskId: "T9", documentId: "doc-p2", drawingLabel: "A-101", revisionLabel: "P2", revisionStatus: "current", fileName: "A101-P2.pdf", mark: { key: "marker:m1", label: "Mark 01" }, point: { x: 300, y: 200 } }]);
  const old = calculateConstructionForm(form({ punchTasks: [locatedTask({ sourceDocumentId: "doc-p1" })], punchEvidence: [linkedEvidence()] }), projectRecords());
  const superseded = old.punchList!.issues.find((issue) => issue.kind === "punch-location-superseded");
  assert.deepEqual(superseded, { kind: "punch-location-superseded", taskId: "T9", drawingLabel: "A-101", revisionLabel: "P1" });
  assert.equal(constructionIssueSentence(superseded!), "Task T9 is located on drawing A-101 revision P1, which is not the current issue in the project's drawing register.");
});

test("F-05: a photo no longer in the project, a mark no longer on the issue and an issue no longer in the register are each said", () => {
  const noPhoto = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords({ photos: [] }));
  // Chief point 1 (2026-10-29): evidence that no longer exists proves nothing, so the fingerprint stored when it was chosen is not
  // used, and a task left with no evidence that counts is not closed.
  assert.deepEqual(noPhoto.punchList!.counts, { open: 1, "in-progress": 0, closed: 0 });
  assert.deepEqual(noPhoto.punchList!.photos, []);
  const missing = noPhoto.punchList!.issues.find((issue) => issue.kind === "evidence-photo-missing");
  assert.deepEqual(missing, { kind: "evidence-photo-missing", taskId: "T9", photoId: "ph-1", name: "Synthetic-door-fixed.png" });
  assert.equal(constructionIssueSentence(missing!), "Task T9's evidence photo Synthetic-door-fixed.png is no longer in the project, so it is not counted as evidence.");
  assert.deepEqual(noPhoto.punchList!.issues.find((issue) => issue.kind === "closed-task-without-counted-evidence"), { kind: "closed-task-without-counted-evidence", taskId: "T9" });
  const noMark = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords({ marks: [] }));
  assert.deepEqual(noMark.punchList!.issues.find((issue) => issue.kind === "punch-mark-missing"), { kind: "punch-mark-missing", taskId: "T9", markupEntityKey: "marker:m1" });
  assert.equal(constructionIssueSentence({ kind: "punch-mark-missing", taskId: "T9", markupEntityKey: "marker:m1" }), "Task T9 was located by a mark that is no longer on that drawing issue, so its plan point is not known.");
  const gone = calculateConstructionForm(form({ punchTasks: [locatedTask({ sourceDocumentId: "doc-gone" })], punchEvidence: [linkedEvidence()] }), projectRecords());
  assert.deepEqual(gone.punchList!.issues.find((issue) => issue.kind === "punch-revision-missing"), { kind: "punch-revision-missing", taskId: "T9", documentId: "doc-gone" });
  assert.equal(constructionIssueSentence({ kind: "punch-revision-missing", taskId: "T9", documentId: "doc-gone" }), "Task T9 was located on a drawing issue that is no longer in the project's drawing register.");
  assert.deepEqual(calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), EMPTY_PROJECT_RECORDS).punchList!.issues.map((issue) => issue.kind).sort(), ["closed-task-without-counted-evidence", "evidence-photo-missing", "punch-revision-missing"]);
});

// Chief point 1 (2026-10-29), after review finding 6: a stored photo counts on the bytes this device holds and has verified against
// its fingerprint, never on the fingerprint listed in the project's records alone.
test("F-05 point 1: an evidence photo counts only when this device holds its verified bytes; a task left with no evidence that counts is not closed", () => {
  const held = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords({ photos: [photo({ bytes: "verified" })] }));
  assert.deepEqual(held.punchList!.issues, []);
  assert.deepEqual(held.punchList!.counts, { open: 0, "in-progress": 0, closed: 1 });
  assert.equal(held.punchList!.photos.length, 1);
  const cases = [
    ["missing", "is not in this device's storage"],
    ["corrupt", "no longer matches the fingerprint recorded with it"],
    ["unreadable", "could not be read back and checked on this device"],
    ["unchecked", "has not yet been checked on this device"],
  ] as const;
  for (const [bytes, words] of cases) {
    const result = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence()] }), projectRecords({ photos: [photo({ bytes })] }));
    assert.deepEqual(result.punchList!.counts, { open: 1, "in-progress": 0, closed: 0 }, `${bytes}: the task is not closed`);
    assert.deepEqual(result.punchList!.photos, [], `${bytes}: the listed fingerprint is not used`);
    const unverified = result.punchList!.issues.find((issue) => issue.kind === "evidence-photo-unverified");
    assert.deepEqual(unverified, { kind: "evidence-photo-unverified", taskId: "T9", photoId: "ph-1", name: "Synthetic-door-fixed.png", bytes });
    assert.equal(constructionIssueSentence(unverified!), `Task T9's evidence photo Synthetic-door-fixed.png ${words}, so it is not counted as evidence.`);
    const notClosed = result.punchList!.issues.find((issue) => issue.kind === "closed-task-without-counted-evidence");
    assert.deepEqual(notClosed, { kind: "closed-task-without-counted-evidence", taskId: "T9" });
    assert.equal(constructionIssueSentence(notClosed!), "Task T9 is marked closed, but none of its evidence counts, so it is counted as open.");
  }
  // Typed evidence beside an unverified photo still closes the task; only the photo is not counted.
  const mixed = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence(), evidence({ attachmentId: "P2" })] }), projectRecords({ photos: [photo({ bytes: "corrupt" })] }));
  assert.deepEqual(mixed.punchList!.issues.map((issue) => issue.kind), ["evidence-photo-unverified"]);
  assert.deepEqual(mixed.punchList!.counts, { open: 0, "in-progress": 0, closed: 1 });
});

test("F-05: a photo with a recorded capture time uses it; without one the typed capture time is needed", () => {
  const timed = calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence({ capturedAt: "" })] }), projectRecords({ photos: [photo({ capturedAt: "2026-10-20T04:40:00.000Z" })] }));
  assert.equal(timed.punchList!.photos[0].capturedAt, "2026-10-20T04:40:00.000Z");
  assert.throws(() => calculateConstructionForm(form({ punchTasks: [locatedTask()], punchEvidence: [linkedEvidence({ capturedAt: "" })] }), projectRecords()), /Evidence 1 capture time: enter the date and time/);
});

test("F-05: an older draft opens with tasks unlocated and evidence typed", () => {
  const { sourceDocumentId, markupEntityKey, ...olderTask } = createEmptyConstructionPunchTask();
  void sourceDocumentId; void markupEntityKey;
  const { photoId, ...olderEvidence } = createEmptyConstructionPunchEvidence();
  void photoId;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), punchTasks: [olderTask], punchEvidence: [olderEvidence] });
  assert.deepEqual([parsed.punchTasks[0].sourceDocumentId, parsed.punchTasks[0].markupEntityKey, parsed.punchEvidence[0].photoId], ["", "", ""]);
  const typed = calculateConstructionForm(form());
  assert.deepEqual([typed.punchList!.photos, typed.punchList!.locations], [[], []]);
});
