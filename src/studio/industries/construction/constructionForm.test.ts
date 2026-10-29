import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionDrawing,
  createEmptyConstructionForm,
  createEmptyConstructionRfi,
  evaluateConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";

const drawing = (drawingId = "A-101", revision = "C") => ({ ...createEmptyConstructionDrawing(), drawingId, revision });
const rfi = (over = {}) => ({
  ...createEmptyConstructionRfi(), rfiId: "RFI-1", subject: "Slab edge detail", raisedBy: "Site", raisedOn: "2026-10-01",
  drawingId: "A-101", drawingRevision: "C", ...over,
});
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), asOf: "2026-10-20", currentRevisions: [drawing()], rfis: [rfi()], ...over });
const answered = { status: "answered" as const, answeredBy: "Architect", answeredOn: "2026-10-05", responseText: "See detail 4" };

test("an empty worksheet reports nothing at all, not a zero", () => {
  assert.deepEqual(calculateConstructionForm(createEmptyConstructionForm()), { rfiRegister: null, submittalRegister: null, inspectionTestPlan: null, asBuiltMarkup: null, deliveryReceiving: null, crewTimesheets: null, siteSafety: null, progressClaims: null, temporaryWorksAndLifts: null, offlinePackage: null, syncConflicts: null, fieldCopies: null, dailySiteReports: null, punchList: null });
});

test("RFIs are counted by status and an open one past its due date is overdue by whole days", () => {
  const result = calculateConstructionForm(form({ rfis: [rfi({ dueOn: "2026-10-10" }), rfi({ rfiId: "RFI-2", ...answered }), rfi({ rfiId: "RFI-3", ...answered, status: "closed", closedOn: "2026-10-08" })] }));
  assert.deepEqual(result.rfiRegister!.counts, { open: 1, answered: 1, closed: 1 });
  assert.deepEqual(result.rfiRegister!.issues, [{ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-10", daysOverdue: 10 }]);
  assert.equal(result.rfiRegister!.status, "draft-unverified");
});

test("a question on a superseded revision, an unknown drawing and out-of-order dates are reported", () => {
  const result = calculateConstructionForm(form({ rfis: [
    rfi({ drawingRevision: "B" }),
    rfi({ rfiId: "RFI-2", drawingId: "Z-9" }),
    rfi({ rfiId: "RFI-3", ...answered, answeredOn: "2026-09-30" }),
    rfi({ rfiId: "RFI-4", ...answered, status: "closed", closedOn: "2026-10-04" }),
  ] }));
  assert.deepEqual(result.rfiRegister!.issues.map((issue) => issue.kind), ["superseded-revision", "unknown-drawing", "answered-before-raised", "closed-before-answered"]);
});

test("the date is the one typed: an RFI due today is not overdue, and the clock is never read", () => {
  const today = calculateConstructionForm(form({ rfis: [rfi({ dueOn: "2026-10-20" })] }));
  assert.deepEqual(today.rfiRegister!.issues, []);
  const later = calculateConstructionForm(form({ asOf: "2026-10-21", rfis: [rfi({ dueOn: "2026-10-20" })] }));
  assert.deepEqual(later.rfiRegister!.issues.map((issue) => issue.kind), ["overdue"]);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ asOf: "" }, /RFI register as-of date: enter the date as YYYY-MM-DD/],
    [{ asOf: "20/10/2026" }, /RFI register as-of date: enter the date as YYYY-MM-DD/],
    [{ asOf: "2026-02-30" }, /RFI register as-of date: that is not a real calendar date/],
    [{ rfis: [] }, /RFI register: enter at least one RFI/],
    [{ rfis: [rfi({ rfiId: " " })] }, /RFI 1 id: enter the identifier/],
    [{ rfis: [rfi({ raisedOn: "2026-13-01" })] }, /RFI 1 raised date: that is not a real calendar date/],
    [{ rfis: [rfi({ drawingRevision: "" })] }, /RFI 1 drawing revision: enter the identifier/],
    [{ rfis: [rfi({ dueOn: "soon" })] }, /RFI 1 due date: enter the date as YYYY-MM-DD/],
    [{ rfis: [rfi({ answeredBy: "Architect" })] }, /RFI 1: an open RFI cannot carry a response or a closing date/],
    [{ rfis: [rfi({ status: "answered" })] }, /RFI 1: an answered RFI needs a response/],
    [{ rfis: [rfi({ ...answered, closedOn: "2026-10-08" })] }, /RFI 1: an answered RFI has no closing date/],
    [{ rfis: [rfi({ ...answered, status: "closed" })] }, /RFI 1 closing date: enter the date as YYYY-MM-DD/],
    [{ rfis: [rfi({ ...answered, responseText: "" })] }, /RFI 1 response: enter the identifier/],
    [{ currentRevisions: [drawing("A-101", "")] }, /Current drawing 1 revision: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped, and an RFI count is not changed by them", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [drawing(), createEmptyConstructionDrawing()], rfis: [rfi(), createEmptyConstructionRfi()] }));
  assert.deepEqual(result.rfiRegister!.counts, { open: 1, answered: 0, closed: 0 });
});

test("the stored form schema is strict, and the screen helper never throws", () => {
  assert.throws(() => constructionFormSchema.parse({ ...createEmptyConstructionForm(), extra: 1 }));
  assert.throws(() => constructionFormSchema.parse({ ...createEmptyConstructionForm(), asOf: 5 }));
  const good = evaluateConstructionForm(form());
  assert.equal(good.error, "");
  assert.equal(good.result!.rfiRegister!.counts.open, 1);
  const bad = evaluateConstructionForm(form({ asOf: "" }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /RFI register as-of date/);
});

test("calculating does not change the form it is given", () => {
  const given = form();
  const snapshot = JSON.stringify(given);
  calculateConstructionForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});

// F-02: an RFI bound to the project's own source drawing register, not typed text.
import { industryProjectRecordsFrom } from "../projectRecords.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const SHA = (n: number) => String(n).repeat(64).slice(0, 64);
const revision = (documentId: string, revisionLabel: string | null, n: number, supersedesDocumentId: string | null = null) => ({
  documentId, sourceSha256: SHA(n), revisionLabel, issueDateText: null, metadataConfirmed: true, supersedesDocumentId,
});
const register = {
  schemaVersion: 1 as const,
  drawings: [
    { id: "drw-1", title: "Ground floor plan", drawingNumber: "A-101", discipline: "Architectural", currentDocumentId: "doc-p2",
      revisions: [revision("doc-p1", "P1", 1), revision("doc-p2", "P2", 2, "doc-p1")] },
    { id: "drw-2", title: "Site plan", drawingNumber: null, discipline: null, currentDocumentId: null,
      revisions: [revision("doc-s1", "A", 3)] },
  ],
};
const records = industryProjectRecordsFrom({ sourceDrawingRegister: register, documents: [{ id: "doc-p1", name: "A101-P1.pdf" }, { id: "doc-p2", name: "A101-P2.pdf" }, { id: "doc-s1", name: "Site-A.pdf" }] });
const bound = (documentId: string, over = {}) => rfi({ drawingId: "", drawingRevision: "", sourceDocumentId: documentId, ...over });

test("the project records list each registered drawing with its revisions, their status and the confirmed current issue", () => {
  assert.deepEqual(records.drawings.map((d) => [d.drawingId, d.label, d.currentDocumentId, d.currentRevisionLabel]), [["drw-1", "A-101", "doc-p2", "P2"], ["drw-2", "Site plan", null, null]]);
  assert.deepEqual(records.drawings[0].revisions.map((r) => [r.documentId, r.revisionLabel, r.status, r.fileName]), [["doc-p1", "P1", "superseded", "A101-P1.pdf"], ["doc-p2", "P2", "current", "A101-P2.pdf"]]);
  assert.deepEqual(records.drawings[1].revisions.map((r) => r.status), ["needs-review"]);
  assert.deepEqual(industryProjectRecordsFrom({ sourceDrawingRegister: undefined, documents: [] }), { drawings: [], takeoff: null, supportingDocuments: [], photos: [] });
});

test("an RFI linked to a superseded register issue is reported against the register's current issue, with no typed drawing list", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [], rfis: [bound("doc-p1")] }), records);
  assert.deepEqual(result.rfiRegister!.issues, [{ kind: "superseded-revision", rfiId: "RFI-1", drawingId: "A-101", askedRevision: "P1", currentRevision: "P2" }]);
  assert.deepEqual(result.rfiRegister!.links, [{ rfiId: "RFI-1", documentId: "doc-p1", drawingLabel: "A-101", revisionLabel: "P1", revisionStatus: "superseded", fileName: "A101-P1.pdf" }]);
});

test("the register decides the current issue of a linked drawing: a typed current revision for it is not used", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [drawing("A-101", "Z")], rfis: [bound("doc-p2")] }), records);
  assert.deepEqual(result.rfiRegister!.issues, []);
  assert.equal(result.rfiRegister!.links[0].revisionStatus, "current");
});

test("a link to an issue no longer in the register, and a drawing with no confirmed current issue, are reported in words", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [], rfis: [bound("doc-gone", { drawingId: "A-101", drawingRevision: "P2" }), bound("doc-s1", { rfiId: "RFI-2" })] }), records);
  assert.deepEqual(result.rfiRegister!.issues.map((issue) => issue.kind), ["linked-revision-missing", "current-revision-unconfirmed"]);
  assert.match(constructionIssueSentence(result.rfiRegister!.issues[0]), /RFI-1 .*no longer in the project's drawing register/);
  assert.match(constructionIssueSentence(result.rfiRegister!.issues[1]), /RFI-2 .*Site plan.*no confirmed current issue/);
});

test("without the project records a linked RFI is not trusted: it is reported as missing from the register", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [], rfis: [bound("doc-p2", { drawingId: "A-101", drawingRevision: "P2" })] }));
  assert.deepEqual(result.rfiRegister!.issues.map((issue) => issue.kind), ["linked-revision-missing", "unknown-drawing"]);
});

test("a draft saved before RFIs could be linked still opens, unlinked", () => {
  const { sourceDocumentId: _drop, ...old } = { ...rfi(), sourceDocumentId: "" };
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), rfis: [old] });
  assert.equal(parsed.rfis[0].sourceDocumentId, "");
});
