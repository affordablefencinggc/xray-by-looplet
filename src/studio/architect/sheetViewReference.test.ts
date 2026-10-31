import test from "node:test";
import assert from "node:assert/strict";
import { authoredSheets, changeAuthoredSheets, editActiveSheet, reviewAuthoredSheetArchive } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { addReference, referenceStatus, SHEET_REFERENCE_LIMIT } from "./sheetReferenceRules.ts";
import { calloutsForSheet } from "./sheetCallouts.ts";
import { defaultFromSheet, fromSheetOptions, nextDetailLabel, referenceToView } from "./sheetViewReference.ts";

/**
 * D-12 (3): a reference is made by clicking a view on the paper. The click names the view (a viewport of the sheet being shown); the person names the sheet the reference is made from and its label. This module
 * is what the click asks: which sheets a reference can be made from, the label the next one gets, and the design with the new reference in it.
 */
let seq = 0;
const nid = () => `vr-${++seq}`;
const AT = () => "2026-10-31T00:00:00.000Z";

function twoSheets() {
  let p = changeAuthoredSheets(demonstration("view-reference"), { type: "add" }, nid);
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, nid);
  return { p, a: a!, b: b! };
}
const refs = (p: ArchitectProject) => p.sheetReferences ?? [];

test("a reference can be made from any live sheet; an archived sheet is not offered", () => {
  const { p, a, b } = twoSheets();
  assert.deepEqual(fromSheetOptions(p).map((s) => s.id), [a.id, b.id]);
  assert.deepEqual(fromSheetOptions(p).map((s) => s.name), [a.name, b.name]);
  const archived = changeAuthoredSheets(p, { type: "archive", review: reviewAuthoredSheetArchive(p, b.id) }, nid);
  assert.deepEqual(fromSheetOptions(archived).map((s) => s.id), [a.id], "the archived sheet is left out");
});

test("the label of the next reference is Detail 1, Detail 2 and so on, the first not used on the sheet it is made from, whatever the case", () => {
  const { p, a, b } = twoSheets();
  assert.equal(nextDetailLabel(p, b.id), "Detail 1");
  const made = (label: string, from: string) => addReference(refs(p), { label, fromSheetId: from, toSheetId: a.id, toIssueId: null, toViewportId: "default-plan" }, nid, AT);
  const one = { ...p, sheetReferences: made("Detail 1", b.id) };
  assert.equal(nextDetailLabel(one, b.id), "Detail 2");
  assert.equal(nextDetailLabel(one, a.id), "Detail 1", "another sheet's references do not count");
  const gap = { ...p, sheetReferences: [...made("Detail 1", b.id), ...addReference(made("Detail 1", b.id), { label: "detail 2", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, toViewportId: "default-plan" }, nid, AT).slice(1)] };
  assert.equal(nextDetailLabel(gap, b.id), "Detail 3", "an existing detail 2 in another case is used");
  const hole = { ...p, sheetReferences: made("Detail 2", b.id) };
  assert.equal(nextDetailLabel(hole, b.id), "Detail 1", "a gap is filled first");
});

test("the sheet a reference is made from by default is the first other live sheet, or the sheet itself when it is the only one", () => {
  const { p, a, b } = twoSheets();
  assert.equal(defaultFromSheet(p, a.id), b.id);
  assert.equal(defaultFromSheet(p, b.id), a.id);
  const single = demonstration("view-reference-single"), [only] = authoredSheets(single).sheets;
  assert.equal(defaultFromSheet(single, only!.id), only!.id);
  const archived = changeAuthoredSheets(p, { type: "archive", review: reviewAuthoredSheetArchive(p, b.id) }, nid);
  assert.equal(defaultFromSheet(archived, a.id), a.id, "an archived sheet is not a default");
});

test("referenceToView makes a live reference from the chosen sheet to the view clicked, and the design given is not changed", () => {
  const { p, a, b } = twoSheets();
  const before = JSON.stringify(p);
  const { project, reference } = referenceToView(p, { fromSheetId: b.id, label: "Detail 1" }, a.id, "default-plan", nid, AT);
  assert.equal(JSON.stringify(p), before, "the design given is not changed");
  assert.equal(refs(project).length, 1);
  assert.deepEqual({ label: reference.label, fromSheetId: reference.fromSheetId, toSheetId: reference.toSheetId, toIssueId: reference.toIssueId, toViewportId: reference.toViewportId }, { label: "Detail 1", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, toViewportId: "default-plan" });
  assert.ok(!("section" in reference), "an ordinary reference carries no section marker");
  assert.doesNotThrow(() => validateProject(JSON.parse(JSON.stringify(project))));
  assert.equal(referenceStatus(project, reference).state, "ok", "it opens");
  assert.equal(calloutsForSheet(project, b.id, refs(project), []).length, 0, "it is not placed: it prints nothing until it is placed");
  assert.equal(calloutsForSheet(project, b.id, refs(project), [{ referenceId: reference.id, x: 100, y: 80 }]).length, 1, "placed, it is a callout");
});

test("the view can be one that was added to the sheet, and a reference may be made from the sheet to a view on itself", () => {
  const { p, a } = twoSheets();
  const added = editActiveSheet(p, (layout) => { layout.viewports.push({ id: "vp-north", view: "north", levelId: p.levels[0].id, x: 12, y: 12, width: 150, height: 100, scale: "100" }); });
  const { reference } = referenceToView(added, { fromSheetId: a.id, label: "Elevation" }, a.id, "vp-north", nid, AT);
  assert.ok(reference.fromSheetId === a.id && reference.toSheetId === a.id && reference.toViewportId === "vp-north");
});

test("a reference that cannot be made is refused in words: no sheet, an archived sheet, a view that is not on the sheet, no label, a label used on that sheet, a label too long, too many references", () => {
  const { p, a, b } = twoSheets();
  const make = (over: Partial<{ fromSheetId: string; label: string }> = {}, to = a.id, view = "default-plan", from: ArchitectProject = p) => referenceToView(from, { fromSheetId: b.id, label: "Detail 1", ...over }, to, view, nid, AT);
  assert.throws(() => make({ fromSheetId: "no-such-sheet" }), /Choose the sheet the reference is made from/);
  const archived = changeAuthoredSheets(p, { type: "archive", review: reviewAuthoredSheetArchive(p, b.id) }, nid);
  assert.throws(() => make({}, a.id, "default-plan", archived), /Choose the sheet the reference is made from/);
  assert.throws(() => make({}, a.id, "no-such-view"), /That view is not on this sheet/);
  assert.throws(() => make({}, "no-such-sheet"), /That view is not on this sheet/);
  assert.throws(() => make({ label: "   " }), /Give the reference a label/);
  assert.throws(() => make({ label: "x".repeat(61) }), /at most 60 characters/);
  const used = make().project;
  assert.throws(() => make({ label: "detail 1" }, a.id, "default-plan", used), /already has a reference labelled/);
  const full = { ...p, sheetReferences: Array.from({ length: SHEET_REFERENCE_LIMIT }, (_, i) => ({ id: `r-${i}`, label: `L${i}`, fromSheetId: b.id, toSheetId: a.id, toIssueId: null, createdAt: AT() })) } as ArchitectProject;
  assert.throws(() => make({ label: "One more" }, a.id, "default-plan", full), /maximum number of sheet references/);
});

test("the label is kept as typed apart from the blank space at its ends", () => {
  const { p, a, b } = twoSheets();
  assert.equal(referenceToView(p, { fromSheetId: b.id, label: "  See detail 3  " }, a.id, "default-plan", nid, AT).reference.label, "See detail 3");
});

test("the design returned is a copy of the one given, and the reference returned is the one just made when others already exist", () => {
  const { p, a, b } = twoSheets();
  const first = referenceToView(p, { fromSheetId: b.id, label: "Detail 1" }, a.id, "default-plan", nid, AT);
  first.project.levels[0]!.name = "Changed in the copy";
  assert.notEqual(p.levels[0]!.name, "Changed in the copy", "changing what was returned does not change the design given");
  const second = referenceToView(first.project, { fromSheetId: b.id, label: "Detail 2" }, a.id, "default-plan", nid, AT);
  assert.equal(second.reference.label, "Detail 2", "the reference returned is the new one, not the first");
  assert.deepEqual(refs(second.project).map((r) => r.label), ["Detail 1", "Detail 2"]);
  assert.equal(refs(second.project)[1]!.id, second.reference.id);
});
