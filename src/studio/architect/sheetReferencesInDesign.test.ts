import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { authoredSheets } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { migrateLegacyReferences, saveSheetReferences, readSheetReferences, type SheetReference } from "./sheetReferenceRules.ts";
import { savedCalloutData } from "./useSheetCallouts.ts";
import { calloutsForSheet } from "./sheetCallouts.ts";

// D-12: the cross-sheet references are part of the design. They were a record in this browser only, so a backup or a project opened in another browser carried the places but no callouts.
const here = dirname(fileURLToPath(import.meta.url));
const store = (initial: Record<string, string> = {}) => { const m = new Map(Object.entries(initial)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), keys: () => [...m.keys()] }; };
const design = () => validateProject(demonstration("refs-in-design"));
const two = (p: ArchitectProject) => { const a = authoredSheets(p).activeId; return { a, b: `${a}-other` }; };
const ref = (p: ArchitectProject, over: Partial<SheetReference> = {}): SheetReference => ({ id: "r1", label: "Detail 3", fromSheetId: authoredSheets(p).activeId, toSheetId: "s-target", toIssueId: null, createdAt: "2026-10-30T00:00:00.000Z", ...over });
const legacyKey = (id: string) => `xray:sheet-references:v1:${encodeURIComponent(id)}`;
const legacy = (p: ArchitectProject, refs: SheetReference[]) => store({ [legacyKey(p.id)]: JSON.stringify({ projectId: p.id, references: refs }) });

test("the design holds its references, and a design saved and read back keeps them, in order", () => {
  const p = design();
  const withRefs = validateProject({ ...p, sheetReferences: [ref(p), ref(p, { id: "r2", label: "Section A" })] });
  assert.deepEqual(withRefs.sheetReferences?.map((r) => r.label), ["Detail 3", "Section A"]);
  const back = validateProject(JSON.parse(JSON.stringify(withRefs)));
  assert.deepEqual(back.sheetReferences, withRefs.sheetReferences, "a backup of the design carries the references");
  assert.equal(validateProject(p).sheetReferences, undefined, "a design with none has no key, so an earlier design is exactly what it was");
});

test("a design with a bad reference is refused with a sentence: a repeated id, a repeated label on one sheet, a blank or long label, an unknown field, more than 200", () => {
  const p = design();
  assert.throws(() => validateProject({ ...p, sheetReferences: [ref(p), ref(p, { label: "Other" })] }), /reference.*once|repeated/i, "the same id twice");
  assert.throws(() => validateProject({ ...p, sheetReferences: [ref(p), ref(p, { id: "r2", label: "detail 3" })] }), /already has a reference labelled/);
  assert.doesNotThrow(() => validateProject({ ...p, sheetReferences: [ref(p), ref(p, { id: "r2", fromSheetId: "another-sheet" })] }), "the same label on another sheet is fine");
  assert.throws(() => validateProject({ ...p, sheetReferences: [ref(p, { label: "  " })] }));
  assert.throws(() => validateProject({ ...p, sheetReferences: [ref(p, { label: "x".repeat(61) })] }));
  assert.throws(() => validateProject({ ...p, sheetReferences: [{ ...ref(p), extra: 1 }] }));
  assert.throws(() => validateProject({ ...p, sheetReferences: Array.from({ length: 201 }, (_, i) => ref(p, { id: `r${i}`, label: `L${i}` })) }));
});

test("callouts take their references from the design: the same design in another browser prints the same callouts", () => {
  const p = validateProject({ ...design(), sheetReferences: [ref(design())] });
  const sheet = authoredSheets(p).activeId;
  const withRefs = { ...p, sheetReferences: [ref(p, { toSheetId: authoredSheets(p).sheets[0].id, toIssueId: null, fromSheetId: sheet, id: "r1" })], calloutPlacements: [{ referenceId: "r1", x: 100, y: 100 }] };
  const data = savedCalloutData(withRefs);
  assert.equal(data.problem, null);
  assert.deepEqual(data.references.map((r) => r.id), ["r1"]);
  assert.deepEqual(data.placements, withRefs.calloutPlacements);
  assert.equal(calloutsForSheet(withRefs, sheet, data.references, data.placements).length, 1);
  assert.deepEqual(savedCalloutData({ ...withRefs, sheetReferences: undefined }).references, [], "a design with none prints none");
});

test("references saved in this browser before the move are copied into the design once, and the saved record is left as it was", () => {
  const p = design();
  const refs = [ref(p), ref(p, { id: "r2", label: "Section A" })];
  const s = legacy(p, refs);
  const before = s.getItem(legacyKey(p.id));
  const moved = migrateLegacyReferences(p, s);
  assert.equal(moved.problem, null);
  assert.equal(moved.moved, 2);
  assert.deepEqual(moved.project.sheetReferences, refs);
  assert.equal(s.getItem(legacyKey(p.id)), before, "the old record is preserved, not rewritten or deleted");
  // A design that already has its own list is never overwritten by the old record, even an empty one.
  const own = { ...p, sheetReferences: [] as SheetReference[] };
  const kept = migrateLegacyReferences(own, s);
  assert.equal(kept.moved, 0);
  assert.equal(kept.project, own, "the same object: nothing changed");
  // Nothing saved, nothing to move; another project's record is not read.
  assert.equal(migrateLegacyReferences(p, store()).project, p);
  assert.equal(migrateLegacyReferences({ ...p, id: "other-project" }, s).moved, 0);
});

test("the move happens once for a project in this browser: after an Undo takes it back the next reload does not copy the old references in again, and nothing else is remembered", () => {
  const p = design();
  const refs = [ref(p)];
  const s = legacy(p, refs);
  const before = s.getItem(legacyKey(p.id));
  assert.equal(migrateLegacyReferences(p, s).moved, 1, "the first reading moves them");
  // Undo restores the design to what it was, with no list; the page loads it again.
  const again = migrateLegacyReferences(p, s);
  assert.equal(again.moved, 0, "the references are not copied in a second time");
  assert.equal(again.project, p, "the design is untouched");
  assert.equal(again.problem, null);
  assert.equal(s.getItem(legacyKey(p.id)), before, "the old record is still exactly as it was");
  // Another project in the same browser is moved on its own.
  const other = { ...p, id: "other-project" };
  const both = store({ [legacyKey(p.id)]: before!, [legacyKey(other.id)]: JSON.stringify({ projectId: other.id, references: [ref(other)] }) });
  assert.equal(migrateLegacyReferences(p, both).moved, 1);
  assert.equal(migrateLegacyReferences(other, both).moved, 1, "its own mark, not the first project's");
  // A reading that moved nothing leaves no mark: nothing saved, an unreadable record, or one a design would refuse.
  const none = store();
  assert.equal(migrateLegacyReferences(p, none).moved, 0);
  assert.deepEqual(none.keys(), [], "no mark for a project with nothing to move");
  const bad = store({ [legacyKey(p.id)]: '{"projectId":"x","references":"nope"}' });
  migrateLegacyReferences(p, bad);
  assert.deepEqual(bad.keys(), [legacyKey(p.id)], "an unreadable record is reported again each time and leaves no mark");
  const dup = legacy(p, [ref(p), ref(p, { id: "r2", label: "DETAIL 3" })]);
  migrateLegacyReferences(p, dup);
  assert.deepEqual(dup.keys(), [legacyKey(p.id)], "a record a design would refuse leaves no mark");
});

test("an unreadable old record is not moved, is not touched, and is reported", () => {
  const p = design();
  const bytes = '{"projectId":"x","references":"nope"}';
  const s = store({ [legacyKey(p.id)]: bytes });
  const result = migrateLegacyReferences(p, s);
  assert.equal(result.project, p);
  assert.equal(result.moved, 0);
  assert.match(result.problem ?? "", /could not be read.*preserved in this browser/);
  assert.equal(s.getItem(legacyKey(p.id)), bytes);
  assert.equal(readSheetReferences(s, p.id).blocked, true, "the old reader still refuses it too");
  assert.equal(typeof saveSheetReferences, "function", "the old record's rules stay for the migration and its tests");
});

test("an old record with more references than a design may hold, or one a design would refuse, is not moved either", () => {
  const p = design();
  const dup = [ref(p), ref(p, { id: "r2", label: "DETAIL 3" })];
  const result = migrateLegacyReferences(p, legacy(p, dup));
  assert.equal(result.moved, 0);
  assert.equal(result.project, p);
  assert.match(result.problem ?? "", /could not be moved into the design.*already has a reference labelled/);
});

test("the references editor changes the design, so Undo, Redo and a backup cover them; the sheets panel moves old references in once", () => {
  const editor = readFileSync(join(here, "SheetReferences.tsx"), "utf8"), sheets = readFileSync(join(here, "ArchitectSheets.tsx"), "utf8"), hook = readFileSync(join(here, "useSheetCallouts.ts"), "utf8");
  assert.doesNotMatch(editor, /saveSheetReferences|localStorage|readSheetReferences/, "the editor no longer writes the browser-local record");
  assert.match(editor, /onChange\(/);
  assert.match(sheets, /migrateLegacyReferences\(/);
  assert.doesNotMatch(hook, /setInterval|addEventListener\("storage"|localStorage/, "the callouts no longer watch a saved record");
  const model = readFileSync(join(here, "model.ts"), "utf8");
  assert.match(model, /sheetReferences: z\.array\(sheetReferenceSchema\)\.max\(200\)\.optional\(\)/);
});

void two;

test("Undo and Redo name a change of the references: adding, removing or moving one is \"change cross-sheet references\", and the first move-in of old references too", async () => {
  const { describeArchitectChange } = await import("./editingFeedback.ts");
  const p = design();
  const one = { ...p, sheetReferences: [ref(p)] };
  assert.equal(describeArchitectChange(p, one), "change cross-sheet references");
  assert.equal(describeArchitectChange(one, p), "change cross-sheet references");
  assert.equal(describeArchitectChange(one, { ...one, sheetReferences: [ref(p, { label: "Renamed" })] }), "change cross-sheet references");
  assert.equal(describeArchitectChange(p, { ...p, calloutPlacements: [{ referenceId: "r1", x: 10, y: 10 }] }), "change callouts", "a place is still a change of callouts");
});
