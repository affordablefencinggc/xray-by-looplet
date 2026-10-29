import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionAsBuiltRedline,
  createEmptyConstructionAsBuiltSource,
  createEmptyConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, projectDrawingObjects, type IndustryProjectRecords, type ProjectDrawingObject } from "../projectRecords.ts";

const source = (over = {}) => ({ ...createEmptyConstructionAsBuiltSource(), drawingId: "S-101", revision: "B", objectIds: "wall-1, wall-2, door-1", ...over });
const redline = (over = {}) => ({
  ...createEmptyConstructionAsBuiltRedline(), redlineId: "R1", drawingId: "S-101", revision: "B", change: "move" as const, targetObjectId: "wall-1",
  fromX: "0", fromY: "0", toX: "1.5", toY: "-2", capturedBy: "Foreman", capturedAt: "2026-10-20T09:00:00+10:00", ...over,
});
const add = (over = {}) => redline({ redlineId: "R2", change: "add", targetObjectId: "", fromX: "", fromY: "", toX: "4", toY: "5", ...over });
const remove = (over = {}) => redline({ redlineId: "R3", change: "remove", targetObjectId: "door-1", fromX: "", fromY: "", toX: "", toY: "", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), asBuiltSources: [source()], asBuiltRedlines: [redline(), add(), remove()], ...over });

test("redlines link to the current revision and an object in it, and zero and negative positions are accepted", () => {
  const result = calculateConstructionForm(form());
  assert.equal(result.asBuiltMarkup!.redlineCount, 3);
  assert.equal(result.asBuiltMarkup!.linkedRedlineCount, 3);
  assert.deepEqual(result.asBuiltMarkup!.issues, []);
  assert.equal(result.rfiRegister, null);
});

test("a redline on a superseded revision, an unknown drawing or an object not in the drawing is reported and not linked", () => {
  const result = calculateConstructionForm(form({ asBuiltRedlines: [redline({ revision: "A" }), redline({ redlineId: "R4", drawingId: "Z-9" }), redline({ redlineId: "R5", targetObjectId: "wall-9" })] }));
  assert.deepEqual(result.asBuiltMarkup!.issues.map((issue) => issue.kind), ["superseded-revision", "unknown-drawing", "target-not-in-drawing"]);
  assert.equal(result.asBuiltMarkup!.linkedRedlineCount, 0);
  assert.equal(result.asBuiltMarkup!.redlineCount, 3);
});

test("two redlines on one object are reported as conflicting, not merged", () => {
  const result = calculateConstructionForm(form({ asBuiltRedlines: [redline(), redline({ redlineId: "R6", toX: "9" })] }));
  assert.deepEqual(result.asBuiltMarkup!.issues, [{ kind: "conflicting-redlines", targetObjectId: "wall-1", redlineIds: ["R1", "R6"] }]);
  assert.equal(result.asBuiltMarkup!.linkedRedlineCount, 2);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ asBuiltSources: [] }, /As-built markup: enter at least one drawing before listing redlines/],
    [{ asBuiltSources: [source(), source()] }, /As-built drawing 2: S-101 is listed more than once/],
    [{ asBuiltSources: [source({ revision: "" })] }, /As-built drawing 1 revision: enter the identifier/],
    [{ asBuiltRedlines: [redline({ targetObjectId: "" })] }, /Redline 1: a move or remove redline must name the object it changes/],
    [{ asBuiltRedlines: [add({ targetObjectId: "wall-1" })] }, /Redline 1: an add redline creates a new object and cannot name an existing one/],
    [{ asBuiltRedlines: [add({ toX: "", toY: "" })] }, /Redline 1 position: an add redline needs a position/],
    [{ asBuiltRedlines: [redline({ fromX: "", fromY: "" })] }, /Redline 1: a move redline needs both a from and a to position/],
    [{ asBuiltRedlines: [remove({ toX: "1", toY: "1" })] }, /Redline 1: a remove redline carries no positions/],
    [{ asBuiltRedlines: [redline({ toX: "abc" })] }, /Redline 1 to x: enter an explicit decimal value/],
    [{ asBuiltRedlines: [redline({ toY: "" })] }, /Redline 1 to y: enter the value/],
    [{ asBuiltRedlines: [redline({ capturedBy: " " })] }, /Redline 1 captured by: enter the identifier/],
    [{ asBuiltRedlines: [redline({ capturedAt: "2026-10-20 09:00" })] }, /Redline 1 capture time: enter a real date and time with its time zone/],
    [{ asBuiltRedlines: [redline({ redlineId: "" })] }, /Redline 1 id: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without as-built fields still opens", () => {
  assert.equal(calculateConstructionForm({ ...createEmptyConstructionForm(), asBuiltSources: [createEmptyConstructionAsBuiltSource()], asBuiltRedlines: [createEmptyConstructionAsBuiltRedline()] }).asBuiltMarkup, null);
  const { asBuiltSources, asBuiltRedlines, ...older } = createEmptyConstructionForm();
  void asBuiltSources; void asBuiltRedlines;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.asBuiltSources, parsed.asBuiltRedlines], [[], []]);
});

test("each as-built issue reads as one plain sentence, and RFI sentences are not disturbed", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-redline-id", redlineId: "R1" }), "Redline R1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "unknown-drawing", redlineId: "R4", drawingId: "Z-9" }), "Redline R4 marks up drawing Z-9, which is not in the list of drawings. It is not linked.");
  assert.equal(constructionIssueSentence({ kind: "superseded-revision", redlineId: "R1", drawingId: "S-101", markedRevision: "A", currentRevision: "B" }), "Redline R1 marks up drawing S-101 revision A, but the current revision is B. It is not linked.");
  assert.equal(constructionIssueSentence({ kind: "target-not-in-drawing", redlineId: "R5", targetObjectId: "wall-9" }), "Redline R5 changes object wall-9, which is not in that drawing. It is not linked.");
  assert.equal(constructionIssueSentence({ kind: "conflicting-redlines", targetObjectId: "wall-1", redlineIds: ["R1", "R6"] }), "Redlines R1, R6 all change object wall-1. They are reported, not merged.");
  assert.equal(constructionIssueSentence({ kind: "unknown-drawing", rfiId: "RFI-2", drawingId: "Z-9" }), "RFI RFI-2 is about drawing Z-9, which is not in the list of current drawings.");
  assert.equal(constructionIssueSentence({ kind: "superseded-revision", rfiId: "RFI-1", drawingId: "A-101", askedRevision: "B", currentRevision: "C" }), "RFI RFI-1 was asked on drawing A-101 revision B, but the current revision is C.");
});

// F-08: a redline linked to the project's drawing register, the object it changes picked from what is recorded on that drawing
// issue, and its position taken from a mark drawn on the plan.
const SHA1 = "1".repeat(64), SHA2 = "2".repeat(64);
const object = (over: Partial<ProjectDrawingObject>): ProjectDrawingObject => ({ key: "run:r1", kind: "run", label: "Run 01", sheet: 0, first: { x: 100, y: 50 }, ...over });
const P2_OBJECTS = [
  object({}),
  object({ key: "marker:m1", kind: "marker", label: "Marker 1", first: { x: 140, y: 75 } }),
  object({ key: "sketch:s1", kind: "sketch", label: "Manual trace", first: { x: 10, y: 20 } }),
];
const registerRecords = (over: { currentDocumentId?: string | null } = {}): IndustryProjectRecords => {
  const drawing = {
    id: "drw-1", title: "Ground floor", drawingNumber: "A-101", discipline: null, currentDocumentId: over.currentDocumentId === undefined ? "doc-p2" : over.currentDocumentId,
    revisions: [
      { documentId: "doc-p1", sourceSha256: SHA1, sourceName: "A101-P1.pdf", revisionLabel: "P1", issueDateText: null, supersedesDocumentId: null, metadataConfirmed: true },
      { documentId: "doc-p2", sourceSha256: SHA2, sourceName: "A101-P2.pdf", revisionLabel: "P2", issueDateText: null, supersedesDocumentId: "doc-p1", metadataConfirmed: true },
    ],
  };
  const records = industryProjectRecordsFrom({
    sourceDrawingRegister: { schemaVersion: 1, drawings: [drawing] } as never,
    documents: [{ id: "doc-p1", name: "A101-P1.pdf", sha256: SHA1 }, { id: "doc-p2", name: "A101-P2.pdf", sha256: SHA2 }],
  });
  // The objects recorded on each issue are read from the project by the host; here they are given directly.
  return { ...records, drawings: records.drawings.map((d) => ({ ...d, revisions: d.revisions.map((r) => ({ ...r, objects: r.documentId === "doc-p2" ? P2_OBJECTS : [object({ key: "run:old", label: "Run 09" })] })) })) };
};
const linkedRedline = (over: Record<string, unknown> = {}) => ({
  ...createEmptyConstructionAsBuiltRedline(), redlineId: "R1", change: "move" as const, capturedBy: "Site", capturedAt: "2026-10-20T08:00:00+10:00",
  sourceDocumentId: "doc-p2", targetEntityKey: "run:r1", markupEntityKey: "marker:m1", ...over,
});
const asBuiltOnly = (redlines: unknown[]): ConstructionForm => ({ ...createEmptyConstructionForm(), asBuiltRedlines: redlines as ConstructionForm["asBuiltRedlines"] });

test("F-08: a linked move redline takes its drawing and revision from the register, its object from the issue and its positions from the plan", () => {
  const result = calculateConstructionForm(asBuiltOnly([linkedRedline()]), registerRecords());
  assert.deepEqual(result.asBuiltMarkup!.issues, []);
  assert.equal(result.asBuiltMarkup!.linkedRedlineCount, 1);
  assert.deepEqual(result.asBuiltMarkup!.links, [{
    redlineId: "R1", documentId: "doc-p2", drawingLabel: "A-101", revisionLabel: "P2", revisionStatus: "current", fileName: "A101-P2.pdf",
    change: "move", target: { key: "run:r1", label: "Run 01" }, markup: { key: "marker:m1", label: "Marker 1" }, from: { x: 100, y: 50 }, to: { x: 140, y: 75 },
  }]);
});

test("F-08: two linked redlines on one object conflict, and a redline on a superseded issue is reported against the register's current one", () => {
  const twice = calculateConstructionForm(asBuiltOnly([linkedRedline(), linkedRedline({ redlineId: "R2", change: "remove", markupEntityKey: "" })]), registerRecords());
  // A linked object is named by its label in the sentence, never by its internal key.
  assert.deepEqual(twice.asBuiltMarkup!.issues, [{ kind: "conflicting-redlines", targetObjectId: "run:r1", redlineIds: ["R1", "R2"], targetLabel: "Run 01" }]);
  assert.equal(constructionIssueSentence(twice.asBuiltMarkup!.issues[0]), "Redlines R1, R2 all change Run 01. They are reported, not merged.");
  const old = calculateConstructionForm(asBuiltOnly([linkedRedline({ sourceDocumentId: "doc-p1", targetEntityKey: "run:old", markupEntityKey: "", change: "remove" })]), registerRecords());
  assert.deepEqual(old.asBuiltMarkup!.issues, [{ kind: "superseded-revision", redlineId: "R1", drawingId: "A-101", markedRevision: "P1", currentRevision: "P2" }]);
});

test("F-08: a drawing with no confirmed current issue, a mark or object no longer on the issue and a link no longer in the register are each said", () => {
  const unconfirmed = calculateConstructionForm(asBuiltOnly([linkedRedline()]), registerRecords({ currentDocumentId: null }));
  assert.deepEqual(unconfirmed.asBuiltMarkup!.issues, [{ kind: "current-revision-unconfirmed", redlineId: "R1", drawingId: "A-101" }]);
  assert.equal(constructionIssueSentence(unconfirmed.asBuiltMarkup!.issues[0]), "Redline R1 marks up drawing A-101, which has no confirmed current issue in the project's drawing register, so it is not linked.");
  const noMark = calculateConstructionForm(asBuiltOnly([linkedRedline({ markupEntityKey: "marker:gone" })]), registerRecords());
  assert.deepEqual(noMark.asBuiltMarkup!.issues, [{ kind: "redline-mark-missing", redlineId: "R1", markupEntityKey: "marker:gone" }]);
  assert.equal(constructionIssueSentence(noMark.asBuiltMarkup!.issues[0]), "Redline R1 takes its position from a mark that is no longer on that drawing issue, so it is not linked.");
  const noObject = calculateConstructionForm(asBuiltOnly([linkedRedline({ targetEntityKey: "run:gone" })]), registerRecords());
  assert.deepEqual(noObject.asBuiltMarkup!.issues, [{ kind: "redline-object-missing", redlineId: "R1", targetEntityKey: "run:gone" }]);
  assert.equal(constructionIssueSentence(noObject.asBuiltMarkup!.issues[0]), "Redline R1 changes an object that is no longer recorded on that drawing issue, so it is not linked.");
  assert.equal(noObject.asBuiltMarkup!.linkedRedlineCount, 0);
  const gone = calculateConstructionForm(asBuiltOnly([linkedRedline({ sourceDocumentId: "doc-gone" })]), registerRecords());
  assert.deepEqual(gone.asBuiltMarkup!.issues, [{ kind: "redline-revision-missing", redlineId: "R1", documentId: "doc-gone" }]);
  assert.equal(constructionIssueSentence(gone.asBuiltMarkup!.issues[0]), "Redline R1 was linked to a drawing issue that is no longer in the project's drawing register, so it is not linked.");
  assert.deepEqual(calculateConstructionForm(asBuiltOnly([linkedRedline()]), EMPTY_PROJECT_RECORDS).asBuiltMarkup!.issues.map((issue) => issue.kind), ["redline-revision-missing"]);
});

test("F-08: an add redline needs a mark and names no object; a remove redline needs an object and no mark", () => {
  const add = calculateConstructionForm(asBuiltOnly([linkedRedline({ change: "add", targetEntityKey: "" })]), registerRecords());
  assert.deepEqual(add.asBuiltMarkup!.issues, []);
  assert.deepEqual(add.asBuiltMarkup!.links[0].to, { x: 140, y: 75 });
  assert.throws(() => calculateConstructionForm(asBuiltOnly([linkedRedline({ change: "add", targetEntityKey: "", markupEntityKey: "" })]), registerRecords()), /Redline 1 position: an add redline needs a mark drawn on the plan/);
  assert.throws(() => calculateConstructionForm(asBuiltOnly([linkedRedline({ change: "move", targetEntityKey: "" })]), registerRecords()), /Redline 1: a move or remove redline must name the object it changes/);
  assert.throws(() => calculateConstructionForm(asBuiltOnly([linkedRedline({ change: "remove" })]), registerRecords()), /Redline 1: a remove redline carries no position. Clear the mark/);
});

test("F-08: typed redlines and typed drawings still work beside linked ones, and an older draft opens unlinked", () => {
  const typed = calculateConstructionForm({ ...asBuiltOnly([linkedRedline(), { ...createEmptyConstructionAsBuiltRedline(), redlineId: "T1", drawingId: "S-101", revision: "B", change: "remove", targetObjectId: "wall-1", capturedBy: "Site", capturedAt: "2026-10-20T08:00:00+10:00" }]),
    asBuiltSources: [{ ...createEmptyConstructionAsBuiltSource(), drawingId: "S-101", revision: "B", objectIds: "wall-1, wall-2" }] }, registerRecords());
  assert.deepEqual(typed.asBuiltMarkup!.issues, []);
  assert.equal(typed.asBuiltMarkup!.linkedRedlineCount, 2);
  const { sourceDocumentId, targetEntityKey, markupEntityKey, ...older } = createEmptyConstructionAsBuiltRedline();
  void sourceDocumentId; void targetEntityKey; void markupEntityKey;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), asBuiltRedlines: [older] });
  assert.deepEqual([parsed.asBuiltRedlines[0].sourceDocumentId, parsed.asBuiltRedlines[0].targetEntityKey, parsed.asBuiltRedlines[0].markupEntityKey], ["", "", ""]);
});

test("F-08: the objects on a drawing issue are read only from that exact issue's workspace, open or saved", () => {
  const ref = (documentId: string, sourceSha256: string) => ({ documentId, sourceSha256 });
  const workspaces = {
    activeDocumentId: "doc-p2",
    runs: [
      { id: "r1", label: "Run 01", sheet: 0, points: [{ x: 100, y: 50 }, { x: 200, y: 50 }], sourceRef: ref("doc-p2", SHA2) },
      { id: "r-other", label: "Run 99", sheet: 0, points: [{ x: 1, y: 1 }, { x: 2, y: 2 }], sourceRef: ref("doc-p2", SHA1) },
    ],
    gates: [],
    annotations: [{ id: "m1", kind: "marker", label: "", sheet: 0, points: [{ x: 140, y: 75 }], documentId: "doc-p2", sourceSha256: SHA2 }],
    documentWorkspaces: {
      "doc-p1": { documentId: "doc-p1", sourceSha256: SHA1, runs: [{ id: "old", label: "Run 09", sheet: 0, points: [{ x: 5, y: 5 }, { x: 6, y: 6 }], sourceRef: ref("doc-p1", SHA1) }], gates: [], annotations: [] },
      "doc-p3": { documentId: "doc-p3", sourceSha256: "9".repeat(64), runs: [{ id: "x", label: "Run 77", sheet: 0, points: [{ x: 5, y: 5 }, { x: 6, y: 6 }], sourceRef: ref("doc-p3", "9".repeat(64)) }], gates: [], annotations: [] },
    },
  };
  assert.deepEqual(projectDrawingObjects(workspaces, "doc-p2", SHA2), [
    { key: "run:r1", kind: "run", label: "Run 01", sheet: 0, first: { x: 100, y: 50 } },
    { key: "marker:m1", kind: "marker", label: "Marker", sheet: 0, first: { x: 140, y: 75 } },
  ]);
  assert.deepEqual(projectDrawingObjects(workspaces, "doc-p1", SHA1).map((object) => object.key), ["run:old"]);
  assert.deepEqual(projectDrawingObjects(workspaces, "doc-p3", SHA2), [], "a saved workspace for another file fingerprint is not used");
  assert.deepEqual(projectDrawingObjects(undefined, "doc-p2", SHA2), []);
});
