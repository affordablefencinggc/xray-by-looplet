import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { issuedDrawing } from "./issuedDrawing.ts";
import { compareDrawingRevisions, extractProjectModel } from "./revisionDelta.ts";
import { addNote, changeNote } from "./notes.ts";
import { addLayer, moveToLayer, setLayerVisible } from "./drawingLayers.ts";
import { primitives } from "./drawing.ts";
import { checkIssuedDrawings } from "../consistency.ts";
import { exportIssuedDrawingPdf } from "./issuedDrawingPdf.ts";
import { pdfTexts } from "./pdfTestReader.ts";

/**
 * C-12 (b): a note is part of what a sheet prints, so an issued drawing set must keep the notes the design had when it was issued, the earlier issue must be re-created with them, a comparison of two
 * issues must report them, and the issued-versus-model check must notice a note that was added, edited or removed since. A note leaves nothing to the person reading an issued sheet but its text, so a
 * drawing that quietly lost its notes would still look complete.
 */

const NOTE_A = "00000000-0000-4000-8000-0000000000a1", NOTE_B = "00000000-0000-4000-8000-0000000000a2", NOTE_C = "00000000-0000-4000-8000-0000000000a3", LAYER = "00000000-0000-4000-8000-000000000901";
const POINT_A: Point = [4500, -800], POINT_B: Point = [1000, 7000], LEADER_B: Point = [1000, 6200];

/** A design with two notes: A (two lines, 3.5 mm letters) and B (a leader to the bin store). Ids are fixed so a test can name them. */
function withNotes(name: string) {
  const base = validateProject(demonstration(name));
  base.address = "Issued address";
  base.designRevision = "A";
  const level = base.levels[0].id;
  let d = addNote(base, { levelId: level, point: POINT_A, text: "Fire-rated wall\n60 min", heightMm: 3.5 });
  d = addNote(d, { levelId: level, point: POINT_B, text: "Bin store", leaderTo: LEADER_B });
  d = validateProject({ ...d, placedNotes: d.placedNotes!.map((n, i) => ({ ...n, id: i === 0 ? NOTE_A : NOTE_B })) });
  return { design: d, level };
}
const sheetOf = (p: ArchitectProject) => authoredSheets(p).activeId;
const issue = (p: ArchitectProject, id: string, at: string, purpose = "Tender") => recordDrawingIssue(p, reviewIssueSet(p, [sheetOf(p)], purpose), new Date(at), () => id);
const marksOf = (p: ArchitectProject, level: string) => new Set(primitives(p, level).map((m) => m.id).filter((id): id is string => Boolean(id)));
const itemsOf = (report: ReturnType<typeof compareDrawingRevisions>, category: string, status: string) => report.annotations.items.filter((i) => i.category === category && i.status === status);

test("an issue records the design's notes with the rest of its geometry, the saved record reads back as it was recorded, and editing the design afterwards does not touch the record", () => {
  const { design } = withNotes("issued-notes-carry");
  const before = structuredClone(design.placedNotes);
  const issued = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  const snapshot = issued.issues![0].snapshot!;
  assert.deepEqual(snapshot.placedNotes, before, "both notes, with their text, height and leader");
  const reread = validateProject(JSON.parse(JSON.stringify(issued)));
  assert.deepEqual(reread.issues![0].snapshot!.placedNotes, before);
  design.placedNotes![0].text = "Edited after the issue";
  issued.placedNotes![1].leaderTo![0] += 500;
  assert.deepEqual(snapshot.placedNotes, before, "the record holds copies");
});

test("an issue made on a design with no notes records an empty list, so a missing list can only mean an issue made before notes were kept", () => {
  const plain = validateProject(demonstration("issued-notes-none"));
  plain.address = "Issued address";
  plain.designRevision = "A";
  const snapshot = issue(plain, "plain", "2026-11-01T00:00:00Z").issues![0].snapshot!;
  assert.deepEqual(snapshot.placedNotes, []);
});

test("a re-created earlier issue draws the notes it was issued with, whatever the live design has done to them since", () => {
  const { design, level } = withNotes("issued-notes-recreate");
  const issued = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  let live = revise(issued, changeNote(issued, NOTE_A, { text: "Rewritten", point: [9000, 9000] }));
  live = removeEntity(live, NOTE_B);
  const reread = validateProject(JSON.parse(JSON.stringify(live)));
  const historic = issuedDrawing(reread.issues![0], sheetOf(design));
  assert.deepEqual(historic.placedNotes, design.placedNotes, "the notes as issued: A's old text and place, B back");
  const then = marksOf(historic, level), now = marksOf(reread, level);
  assert.ok(then.has(NOTE_A) && then.has(NOTE_B), "the issued sheet draws both notes");
  assert.equal(now.has(NOTE_B), false, "the live design no longer has note B");
  const texts = primitives(historic, level).filter((m) => m.id === NOTE_A && m.kind === "text").map((m) => (m as { text: string }).text);
  assert.deepEqual(texts, ["Fire-rated wall", "60 min"]);
});

test("an issue with no note list is re-created without notes, never with the live design's", () => {
  const { design } = withNotes("issued-notes-old");
  const old = structuredClone(issue(design, "issue-a", "2026-11-01T00:00:00Z").issues![0]);
  delete old.snapshot!.placedNotes;
  assert.equal(extractProjectModel(old).placedNotes, undefined);
});

test("a note on a hidden layer is hidden in the re-created issue, and an issue that kept the note but not the layer table is refused with a sentence", () => {
  const { design, level } = withNotes("issued-notes-layer");
  let d = revise(design, addLayer(design, "Annotation", () => LAYER).draft);
  d = revise(d, moveToLayer(d, [NOTE_A], LAYER));
  d = revise(d, setLayerVisible(d, LAYER, false));
  const issued = issue(d, "issue-a", "2026-11-01T00:00:00Z");
  const historic = issuedDrawing(issued.issues![0], sheetOf(d));
  assert.equal(marksOf(historic, level).has(NOTE_A), false, "the issued sheet did not print the note on the hidden layer");
  assert.equal(marksOf(historic, level).has(NOTE_B), true, "and still printed the other one");
  assert.equal(historic.drawingLayers!.find((l) => l.id === LAYER)!.visible, false);
  const shown = revise(issued, setLayerVisible(issued, LAYER, true));
  assert.equal(marksOf(shown, level).has(NOTE_A), true, "the live design with the layer shown does draw it: it is the re-created issue that must not");
  assert.equal(marksOf(issuedDrawing(validateProject(JSON.parse(JSON.stringify(shown))).issues![0], sheetOf(d)), level).has(NOTE_A), false);
  const old = structuredClone(issued.issues![0]);
  delete old.snapshot!.drawingLayers;
  assert.throws(() => issuedDrawing(old, sheetOf(d)), /before the drawing layers were kept/);
  // A note alone on a layer is enough: nothing else in the design is on one.
  const onlyNote = structuredClone(old);
  for (const key of ["walls", "openings", "slabs", "roofs"] as const) onlyNote.snapshot![key] = onlyNote.snapshot![key].map((e: object) => ({ ...e, layerId: undefined }));
  assert.throws(() => extractProjectModel(onlyNote), /before the drawing layers were kept/);
});

test("a revision delta reports the notes added, removed and changed between two issues, each in a sentence", () => {
  const { design, level } = withNotes("issued-notes-delta");
  const a = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  let d = revise(a, changeNote(a, NOTE_A, { text: "Fire-rated wall\n90 min" }));
  d = removeEntity(d, NOTE_B);
  d = addNote(d, { levelId: level, point: [200, 300], text: "Verify on site", heightMm: 5 });
  d = validateProject({ ...d, designRevision: "B", placedNotes: d.placedNotes!.map((n) => (n.text === "Verify on site" ? { ...n, id: NOTE_C } : n)) });
  const b = issue(d, "issue-b", "2026-11-02T00:00:00Z", "Revision B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  assert.deepEqual(itemsOf(report, "Note", "added").map((i) => [i.id, i.changes]), [[`placedNotes:${NOTE_C}`, ['"Verify on site", at 200, 300, 5 mm letters']]]);
  assert.deepEqual(itemsOf(report, "Note", "removed").map((i) => [i.id, i.changes]), [[`placedNotes:${NOTE_B}`, ['"Bin store", at 1000, 7000, 2.5 mm letters, with a leader']]]);
  const [changed] = itemsOf(report, "Note", "changed");
  assert.equal(changed.id, `placedNotes:${NOTE_A}`);
  assert.deepEqual(changed.changes, ['text: "Fire-rated wall / 60 min" → "Fire-rated wall / 90 min"'], "the lines of a note are read as lines, not as an escape sequence");
  assert.equal(report.summary.hasChanges, true);
  assert.deepEqual(report.annotations.unavailable, []);
});

test("two issues of the same notes report nothing about them", () => {
  const { design } = withNotes("issued-notes-same");
  const a = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  const b = issue(revise(a, { ...a, designRevision: "B" }), "issue-b", "2026-11-02T00:00:00Z", "B");
  const report = compareDrawingRevisions(a.issues![0], b.issues![1]);
  assert.deepEqual(report.annotations.items.filter((i) => i.category === "Note"), []);
  assert.deepEqual(report.annotations.unavailable, []);
});

test("a comparison with an issue that kept no note list says so in one line and never calls the notes added", () => {
  const { design } = withNotes("issued-notes-unrecorded");
  const a = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  const old = structuredClone(a.issues![0]);
  delete old.snapshot!.placedNotes;
  const b = issue(revise(a, { ...a, designRevision: "B" }), "issue-b", "2026-11-02T00:00:00Z", "B");
  const report = compareDrawingRevisions(old, b.issues![1]);
  assert.deepEqual(report.annotations.items.filter((i) => i.category === "Note"), []);
  assert.ok(report.annotations.unavailable.some((line) => /^Notes were not recorded in Rev A/.test(line)), report.annotations.unavailable.join(" | "));
  assert.equal(report.annotations.unavailable.filter((line) => /Notes/.test(line)).length, 1);
});

test("the issued-versus-model check counts a note added, edited or removed since the issue as a change of the sheets", () => {
  const { design, level } = withNotes("issued-notes-check");
  const issued = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  assert.equal(checkIssuedDrawings(issued).status, "agree", "nothing changed");
  const edited = revise(issued, changeNote(issued, NOTE_A, { text: "Different words" }));
  const one = checkIssuedDrawings(edited);
  assert.equal(one.status, "differ");
  assert.equal(one.findings[0].numbers!.changedElements, 1);
  const removed = checkIssuedDrawings(removeEntity(issued, NOTE_B));
  assert.equal(removed.status, "differ");
  assert.equal(removed.findings[0].numbers!.removedElements, 1);
  const added = checkIssuedDrawings(addNote(issued, { levelId: level, point: [10, 10], text: "New" }));
  assert.equal(added.status, "differ");
  assert.equal(added.findings[0].numbers!.addedElements, 1);
});

test("an issue that kept no note list is not measured for notes: its design's notes are not called added, and the check says so", () => {
  const { design } = withNotes("issued-notes-check-old");
  const issued = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  const old = structuredClone(issued);
  delete old.issues![0].snapshot!.placedNotes;
  const model = revise(old, { ...old, designRevision: "B" });
  const section = checkIssuedDrawings(model);
  assert.equal(section.status, "agree", "geometry unchanged for what could be measured");
  assert.ok(section.findings.some((f) => f.code === "issue-notes-not-measured"), section.findings.map((f) => f.code).join(","));
  assert.match(section.summary, /notes were not recorded/);
});

test("the issued PDF prints the notes the issue was made with, not the live design's", async () => {
  const { design } = withNotes("issued-notes-pdf");
  const issued = issue(design, "issue-a", "2026-11-01T00:00:00Z");
  const live = revise(issued, changeNote(issued, NOTE_A, { text: "Rewritten after issue" }));
  const text = (await pdfTexts((await exportIssuedDrawingPdf(live.issues![0], sheetOf(design))).bytes)).join("\n");
  assert.match(text, /Fire-rated wall/);
  assert.match(text, /60 min/);
  assert.match(text, /Bin store/);
  assert.doesNotMatch(text, /Rewritten after issue/);
});

test("an issue keeps as many notes as a design can hold, and a saved note that breaks the note rules is refused when the record is read back", () => {
  const { design, level } = withNotes("issued-notes-many");
  let many = design;
  for (let i = 0; i < 40; i++) many = addNote(many, { levelId: level, point: [i * 100, 0], text: `Note ${i}` });
  const issued = issue(many, "issue-a", "2026-11-01T00:00:00Z");
  assert.equal(validateProject(JSON.parse(JSON.stringify(issued))).issues![0].snapshot!.placedNotes!.length, 42);
  const tampered = JSON.parse(JSON.stringify(issued));
  tampered.issues[0].snapshot.placedNotes[0].text = "   ";
  assert.throws(() => validateProject(tampered), /needs some text/);
  const stray = JSON.parse(JSON.stringify(issued));
  stray.issues[0].snapshot.placedNotes[0].colour = "red";
  assert.throws(() => validateProject(stray));
});

test("a note that was removed or added is told with every line of its text and a long text is cut with an ellipsis", () => {
  const { design, level } = withNotes("issued-notes-told");
  const long = "A very long note that goes on and on about the finish of the wall and everything else that matters";
  const a = issue(addNote(design, { levelId: level, point: [10, 20], text: long }), "issue-a", "2026-11-01T00:00:00Z");
  const longId = a.placedNotes!.find((n) => n.text === long)!.id;
  let d = removeEntity(a, NOTE_A);
  d = removeEntity(d, longId);
  d = revise(d, { ...d, designRevision: "B" });
  const b = issue(d, "issue-b", "2026-11-02T00:00:00Z", "B");
  const removed = itemsOf(compareDrawingRevisions(a.issues![0], b.issues![1]), "Note", "removed");
  const said = (id: string) => removed.find((i) => i.id === `placedNotes:${id}`)!.changes;
  assert.deepEqual(said(NOTE_A), ['"Fire-rated wall / 60 min", at 4500, -800, 3.5 mm letters']);
  assert.deepEqual(said(longId), [`"${long.slice(0, 59)}…", at 10, 20, 2.5 mm letters`]);
});

test("a note on a layer in an issue that kept no layer table is not measured against the layers, and the check says so", () => {
  const { design } = withNotes("issued-notes-check-layer");
  let d = revise(design, addLayer(design, "Annotation", () => LAYER).draft);
  d = revise(d, moveToLayer(d, [NOTE_A], LAYER));
  const issued = issue(d, "issue-a", "2026-11-01T00:00:00Z");
  const old = structuredClone(issued);
  delete old.issues![0].snapshot!.drawingLayers;
  const section = checkIssuedDrawings(revise(old, { ...old, designRevision: "B" }));
  assert.ok(section.findings.some((f) => f.code === "issue-layers-not-measured"), section.findings.map((f) => f.code).join(","));
});
