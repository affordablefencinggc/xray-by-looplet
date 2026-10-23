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
