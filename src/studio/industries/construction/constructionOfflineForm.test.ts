import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionOfflineBundled,
  createEmptyConstructionOfflineExpected,
  createEmptyConstructionOfflineRequired,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { offlineProjectItems } from "./constructionForm.ts";
import { industryProjectRecordsFrom, type IndustryProjectRecords } from "../projectRecords.ts";

const h = (c: string) => c.repeat(64);
const required = (over = {}) => ({ ...createEmptyConstructionOfflineRequired(), itemId: "A-101", kind: "drawing" as const, revision: "B", ...over });
const bundled = (over = {}) => ({ ...createEmptyConstructionOfflineBundled(), itemId: "A-101", revision: "B", sha256: h("a"), sizeBytes: "1000", ...over });
const expected = (over = {}) => ({ ...createEmptyConstructionOfflineExpected(), itemId: "A-101", sha256: h("a"), ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), offlineRequired: [required(), required({ itemId: "CL-1", kind: "checklist", revision: "A" })],
  offlineBundled: [bundled(), bundled({ itemId: "CL-1", revision: "A", sha256: h("b"), sizeBytes: "500" })],
  offlineExpected: [expected(), expected({ itemId: "CL-1", sha256: h("b") })], ...over,
});

test("a complete package is complete and totals its bytes", () => {
  const result = calculateConstructionForm(form());
  assert.equal(result.offlinePackage!.complete, true);
  assert.equal(result.offlinePackage!.totalBytes, 1500);
  assert.deepEqual([result.offlinePackage!.requiredCount, result.offlinePackage!.bundledCount], [2, 2]);
  assert.equal(result.rfiRegister, null);
});

test("a missing item, the wrong revision, a changed file, no assembly fingerprint and an extra are each reported", () => {
  const result = calculateConstructionForm(form({
    offlineRequired: [required(), required({ itemId: "A-102", revision: "C" }), required({ itemId: "CL-1", kind: "checklist", revision: "A" }), required({ itemId: "A-103", revision: "A" })],
    offlineBundled: [bundled({ revision: "A" }), bundled({ itemId: "CL-1", revision: "A", sha256: h("b"), sizeBytes: "500" }), bundled({ itemId: "A-103", revision: "A", sha256: h("d"), sizeBytes: "7" }), bundled({ itemId: "EXTRA", revision: "A", sha256: h("c"), sizeBytes: "200" })],
    offlineExpected: [expected(), expected({ itemId: "CL-1", sha256: h("e") })],
  }));
  const kinds: string[] = result.offlinePackage!.issues.map((issue) => issue.kind);
  for (const kind of ["wrong-revision", "missing-from-package", "hash-mismatch", "no-expected-hash", "not-required"]) assert.ok(kinds.includes(kind), kind);
  assert.equal(result.offlinePackage!.complete, false);
});

test("two different assembly fingerprints for one item are a conflict, not settled by order", () => {
  const result = calculateConstructionForm(form({ offlineExpected: [expected(), expected({ sha256: h("c") }), expected({ itemId: "CL-1", sha256: h("b") })] }));
  assert.deepEqual(result.offlinePackage!.issues, [{ kind: "conflicting-expected-hashes", itemId: "A-101" }]);
});

test("a repeated required or bundled item is reported", () => {
  const result = calculateConstructionForm(form({ offlineRequired: [required(), required(), required({ itemId: "CL-1", kind: "checklist", revision: "A" })], offlineBundled: [bundled(), bundled(), bundled({ itemId: "CL-1", revision: "A", sha256: h("b"), sizeBytes: "500" })] }));
  const kinds: string[] = result.offlinePackage!.issues.map((issue) => issue.kind);
  assert.ok(kinds.includes("duplicate-required-item") && kinds.includes("duplicate-bundled-item"));
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ offlineRequired: [] }, /Offline package: enter at least one required item/],
    [{ offlineRequired: [required({ itemId: " " })] }, /Required item 1 id: enter the identifier/],
    [{ offlineRequired: [required({ revision: "" })] }, /Required item 1 revision: enter the identifier/],
    [{ offlineBundled: [bundled({ sizeBytes: "" })] }, /Bundled item 1 size: enter the size in bytes/],
    [{ offlineBundled: [bundled({ sizeBytes: "1.5" })] }, /Bundled item 1 size: enter a whole number of bytes/],
    [{ offlineBundled: [bundled({ sizeBytes: "-3" })] }, /Bundled item 1 size: enter a whole number of bytes/],
    [{ offlineBundled: [bundled({ sha256: "ABC" })] }, /Bundled item 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ offlineBundled: [bundled({ sha256: "" })] }, /Bundled item 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ offlineBundled: [bundled({ revision: "" })] }, /Bundled item 1 revision: enter the identifier/],
    [{ offlineExpected: [expected({ sha256: "nope" })] }, /Expected fingerprint 1: enter the 64-character lowercase hex SHA-256/],
    [{ offlineExpected: [expected({ itemId: "" })] }, /Expected fingerprint 1 item: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without offline fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), offlineRequired: [createEmptyConstructionOfflineRequired()], offlineBundled: [createEmptyConstructionOfflineBundled()], offlineExpected: [createEmptyConstructionOfflineExpected()] };
  assert.equal(calculateConstructionForm(blank).offlinePackage, null);
  const { offlineRequired, offlineBundled, offlineExpected, ...older } = createEmptyConstructionForm();
  void offlineRequired; void offlineBundled; void offlineExpected;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.offlineRequired, parsed.offlineBundled, parsed.offlineExpected], [[], [], []]);
});

test("each offline package issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-required-item", itemId: "A-101" }), "Required item A-101 is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-bundled-item", itemId: "A-101" }), "Bundled item A-101 is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "missing-from-package", itemId: "A-102" }), "A-102 is required offline but is not in the package.");
  assert.equal(constructionIssueSentence({ kind: "wrong-revision", itemId: "A-101", requiredRevision: "B", bundledRevision: "A" }), "A-101 is in the package at revision A, but revision B is required.");
  assert.equal(constructionIssueSentence({ kind: "hash-mismatch", itemId: "CL-1" }), "CL-1 in the package does not match the fingerprint recorded when the package was assembled, so the file has changed since.");
  assert.equal(constructionIssueSentence({ kind: "no-expected-hash", itemId: "A-103" }), "A-103 has no fingerprint recorded from when the package was assembled, so the bundled copy cannot be checked.");
  assert.equal(constructionIssueSentence({ kind: "conflicting-expected-hashes", itemId: "A-101" }), "A-101 has two different fingerprints recorded for assembly, so the bundled copy cannot be checked against either.");
  assert.equal(constructionIssueSentence({ kind: "not-required", itemId: "EXTRA" }), "EXTRA is in the package but is not on the required list.");
});

// F-01: the required list is the project's own current drawings and confirmed documents, and what is held is what this device's
// own storage holds, as checked.
const SHA_P2 = "2".repeat(64), SHA_DOC = "d".repeat(64);
const projectRecords = (over: { currentDocumentId?: string | null; docState?: "confirmed-current" | "needs-review" } = {}): IndustryProjectRecords => industryProjectRecordsFrom({
  sourceDrawingRegister: { schemaVersion: 1, drawings: [
    { id: "drw-1", title: "Ground floor", drawingNumber: "A-101", discipline: null, currentDocumentId: over.currentDocumentId === undefined ? "doc-p2" : over.currentDocumentId, revisions: [
      { documentId: "doc-p2", sourceSha256: SHA_P2, sourceName: "A101-P2.pdf", revisionLabel: "P2", issueDateText: null, supersedesDocumentId: null, metadataConfirmed: true },
    ] },
  ] } as never,
  supportingDocumentRegister: { schemaVersion: 1, requirements: [], entries: [
    { id: "sup-1", documentId: "doc-cl", sourceSha256: SHA_DOC, type: "specification", title: "Pre-pour checklist", reviewState: over.docState ?? "confirmed-current", scope: { kind: "project" }, drawingReferences: [], note: "" },
  ] },
  documents: [{ id: "doc-p2", name: "A101-P2.pdf", sha256: SHA_P2 }, { id: "doc-cl", name: "Checklist.pdf", sha256: SHA_DOC }],
});
const fromProject = (copies: Array<{ documentId: string; sha256: string; sizeBytes: string }>, checkedAt = "2026-10-29T10:00:00.000Z") => ({
  ...createEmptyConstructionForm(), offlineFromProject: true, offlineDeviceCheckedAt: checkedAt, offlineDeviceCopies: copies,
});
const both = [{ documentId: "doc-p2", sha256: SHA_P2, sizeBytes: "2048" }, { documentId: "doc-cl", sha256: SHA_DOC, sizeBytes: "512" }];

test("F-01: the project's current drawings and confirmed documents are what the crew needs offline", () => {
  assert.deepEqual(offlineProjectItems(projectRecords()), [
    { itemId: "A-101", kind: "drawing", revision: "P2", documentId: "doc-p2", sha256: SHA_P2, fileName: "A101-P2.pdf" },
    { itemId: "Pre-pour checklist", kind: "checklist", revision: "as registered", documentId: "doc-cl", sha256: SHA_DOC, fileName: "Checklist.pdf" },
  ]);
  assert.deepEqual(offlineProjectItems(projectRecords({ docState: "needs-review" })).map((item) => item.itemId), ["A-101"], "a document not confirmed current is not required");
});

test("F-01: when this device holds every required file with its registered fingerprint, the package is complete", () => {
  const result = calculateConstructionForm(fromProject(both), projectRecords());
  assert.equal(result.offlinePackage!.complete, true);
  assert.deepEqual(result.offlinePackage!.issues, []);
  assert.equal(result.offlinePackage!.totalBytes, 2560);
  assert.deepEqual(result.offlinePackage!.deviceCheck, { checkedAt: "2026-10-29T10:00:00.000Z", items: [
    { itemId: "A-101", kind: "drawing", revision: "P2", fileName: "A101-P2.pdf", onDevice: true },
    { itemId: "Pre-pour checklist", kind: "checklist", revision: "as registered", fileName: "Checklist.pdf", onDevice: true },
  ] });
});

test("F-01: a file this device does not hold, a stale copy and an unchecked device are each said", () => {
  const missing = calculateConstructionForm(fromProject([both[1]]), projectRecords());
  assert.deepEqual(missing.offlinePackage!.issues, [{ kind: "offline-not-on-device", itemId: "A-101", itemKind: "drawing", revision: "P2" }]);
  assert.equal(constructionIssueSentence(missing.offlinePackage!.issues[0]), "Drawing A-101 revision P2 is not held on this device, so it will not open without a connection.");
  assert.equal(missing.offlinePackage!.complete, false);
  const stale = calculateConstructionForm(fromProject([{ ...both[0], sha256: "9".repeat(64) }, both[1]]), projectRecords());
  assert.deepEqual(stale.offlinePackage!.issues.map((issue) => issue.kind), ["hash-mismatch"]);
  const unchecked = calculateConstructionForm(fromProject([], ""), projectRecords());
  assert.deepEqual(unchecked.offlinePackage!.issues.map((issue) => issue.kind), ["offline-device-not-checked"]);
  assert.equal(constructionIssueSentence(unchecked.offlinePackage!.issues[0]), "This device has not been checked yet: use Check what this device holds.");
  const unconfirmed = calculateConstructionForm(fromProject(both), projectRecords({ currentDocumentId: null }));
  assert.ok(unconfirmed.offlinePackage!.issues.some((issue) => issue.kind === "offline-drawing-unconfirmed"));
  assert.equal(constructionIssueSentence({ kind: "offline-drawing-unconfirmed", itemId: "A-101" }), "Drawing A-101 has no confirmed current issue in the project's drawing register, so which issue the crew needs offline is not known.");
});

test("F-01: the typed package works as before, and an older draft opens typed", () => {
  assert.equal(calculateConstructionForm(form(), projectRecords()).offlinePackage!.complete, true);
  assert.equal(calculateConstructionForm(form(), projectRecords()).offlinePackage!.deviceCheck, null);
  const { offlineFromProject, offlineDeviceCheckedAt, offlineDeviceCopies, ...older } = createEmptyConstructionForm();
  void offlineFromProject; void offlineDeviceCheckedAt; void offlineDeviceCopies;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.offlineFromProject, parsed.offlineDeviceCheckedAt, parsed.offlineDeviceCopies], [false, "", []]);
});
