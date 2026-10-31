import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { authoredSheets, changeAuthoredSheets } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { addReference, referenceStatus, readSheetReferences, saveSheetReferences, sheetReferencesKey, type SheetReference } from "./sheetReferenceRules.ts";
import { validateSheetReferences } from "./sheetReferenceSchema.ts";
import { calloutsForSheet } from "./sheetCallouts.ts";

/**
 * D-12: the section line's target. A design has one section line (A-A); the Section tool stores no target of its own, so the target is a cross-sheet reference marked as the section line's (section: true): the sheet, and
 * the detail on it, that the section is drawn on. It is listed, opened, undone, backed up and frozen into an issue like any reference; there is at most one in a design.
 */
const here = dirname(fileURLToPath(import.meta.url));
let seq = 0;
const nid = () => `st-${++seq}`;
const AT = () => "2026-10-31T00:00:00.000Z";

function twoSheets() {
  let p = changeAuthoredSheets(demonstration("section-target"), { type: "add" }, nid);
  p.address = "Issued address"; p.designRevision = "A";
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, nid);
  return { p, a, b };
}
const sectionRef = (a: { id: string }, b: { id: string }, over: Partial<SheetReference> = {}): SheetReference[] =>
  addReference([], { label: "Section A-A", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, toViewportId: "default-plan", section: true, ...over }, () => "sec-1", AT);

test("a reference may be marked as the section line's target: the marker is optional, true or absent, and an earlier reference without it is exactly what it was", () => {
  const { p, a, b } = twoSheets();
  const marked = sectionRef(a, b);
  assert.equal(marked[0]!.section, true);
  assert.equal(validateProject({ ...p, sheetReferences: marked }).sheetReferences![0]!.section, true);
  const plain = addReference([], { label: "Detail 3", fromSheetId: b.id, toSheetId: a.id, toIssueId: null }, () => "r-1", AT);
  assert.equal("section" in plain[0]!, false, "an ordinary reference carries no marker at all");
  assert.equal(validateProject({ ...p, sheetReferences: plain }).sheetReferences![0]!.section, undefined);
  assert.throws(() => validateProject({ ...p, sheetReferences: [{ ...marked[0]!, section: false }] }), "false is not a marker: it is absent or true");
  assert.throws(() => validateProject({ ...p, sheetReferences: [{ ...marked[0]!, section: "yes" }] as never }));
  assert.throws(() => validateProject({ ...p, sheetReferences: [{ ...marked[0]!, sectionn: true }] as never }), "an unknown field is still refused");
});

test("the design has one section line, so at most one reference is its target: a second is refused when it is made and when a design is read, and removing the first lets another be made", () => {
  const { p, a, b } = twoSheets();
  const first = sectionRef(a, b);
  assert.throws(() => addReference(first, { label: "Section B-B", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, section: true }, () => "sec-2", AT), /one section line.*already/i);
  const ordinary = addReference(first, { label: "Detail 3", fromSheetId: b.id, toSheetId: a.id, toIssueId: null }, () => "r-2", AT);
  assert.equal(ordinary.length, 2, "an ordinary reference beside it is fine");
  const two = [...first, { ...first[0]!, id: "sec-2", label: "Section B-B" }];
  assert.throws(() => validateSheetReferences(two), /one section line/i);
  assert.throws(() => validateProject({ ...p, sheetReferences: two }), /one section line/i);
  const withOrdinary = addReference(ordinary.filter((r) => r.id !== "sec-1"), { label: "Section A-A", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, section: true }, () => "sec-4", AT);
  assert.deepEqual(withOrdinary.map((r) => [r.label, r.section ?? false]), [["Detail 3", false], ["Section A-A", true]], "an ordinary reference already there does not stop the section target being made");
  const after = addReference(first.filter((r) => r.id !== "sec-1"), { label: "Section C-C", fromSheetId: b.id, toSheetId: a.id, toIssueId: null, section: true }, () => "sec-3", AT);
  assert.equal(after.length, 1, "with the first gone another can be made");
});

test("a section reference is opened and trusted like any other: its sheet and detail decide, and it says so when its detail is gone", () => {
  const { p, a, b } = twoSheets();
  const refs = sectionRef(a, b);
  const ok = referenceStatus(p, refs[0]!);
  assert.equal(ok.state, "ok");
  assert.ok(ok.text.includes("PLAN / Ground / 1:50"), ok.text);
  assert.equal(referenceStatus(p, sectionRef(a, b, { toViewportId: "removed" })[0]!).state, "missing");
  const [callout] = calloutsForSheet(p, b.id, refs, [{ referenceId: "sec-1", x: 100, y: 80 }]);
  assert.equal(callout!.state, "ok", "it can be placed on its sheet as a callout like any reference");
});

test("the marker is saved with the design (read back as written), frozen into an issue, and the browser-only record of earlier references still reads", () => {
  const { p, a, b } = twoSheets();
  const design = validateProject({ ...p, sheetReferences: sectionRef(a, b) });
  assert.equal(validateProject(JSON.parse(JSON.stringify(design))).sheetReferences![0]!.section, true, "a backup read back keeps it");
  const issued = recordDrawingIssue(design, reviewIssueSet(design, [a.id], "Tender"), new Date("2026-10-31T00:00:00Z"), () => "issue-1");
  assert.equal(issued.issues![0]!.snapshot!.sheetReferences![0]!.section, true, "the issue froze the reference with its marker");
  assert.equal(validateProject(JSON.parse(JSON.stringify(issued))).issues![0]!.snapshot!.sheetReferences![0]!.section, true);
  // The record this browser kept before references moved into the design reads with and without the marker.
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  store.set(sheetReferencesKey(p.id), JSON.stringify({ projectId: p.id, references: sectionRef(a, b) }));
  assert.equal(readSheetReferences(storage, p.id).blocked, false);
  assert.equal(readSheetReferences(storage, p.id).value[0]!.section, true);
  const saved = saveSheetReferences(storage, readSheetReferences(storage, p.id), sectionRef(a, b));
  assert.equal(saved.blocked, false);
  assert.equal(saved.value[0]!.section, true);
  assert.equal(readSheetReferences({ getItem: () => JSON.stringify({ projectId: p.id, references: [{ ...sectionRef(a, b)[0]!, section: false }] }) }, p.id).blocked, true, "false is not a marker there either");
});

test("the references form lets the section line's target be made, shows which reference it is, and does not offer a second", () => {
  const form = readFileSync(join(here, "SheetReferences.tsx"), "utf8");
  assert.match(form, /aria-label="Reference is the section line's target"/);
  assert.match(form, /section: asSection \? true : undefined|section: asSection/);
  assert.match(form, /disabled=\{[^}]*hasSection/);
  assert.match(form, /ref\.section/);
});
