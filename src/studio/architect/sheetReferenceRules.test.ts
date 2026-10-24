import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authoredSheets } from "./authoredSheetSet.ts";
import { emptyProject, type ArchitectProject } from "./model.ts";
import { addReference, readSheetReferences, referenceStatus, saveSheetReferences, sheetReferencesKey, type SheetReference } from "./sheetReferenceRules.ts";

// D-12: references between sheets are explicit records that open the intended sheet or issued revision and say when the target has moved on.
const store = (initial: Record<string, string> = {}) => { const m = new Map(Object.entries(initial)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), dump: () => Object.fromEntries(m) }; };
const base = emptyProject("job-d12");
const sheetId = authoredSheets(base).activeId;
const withIssues = (status: "current" | "superseded", by?: string): ArchitectProject => ({ ...base, issues: [{ id: "iss-1", issuedAt: "2026-10-22T00:00:00.000Z", purpose: "For tender", designRevision: "B", modelRevision: 1, projectName: "P", status, sheets: [{ sheetId: "s-target", number: "A-102", name: "Details", size: "A3", scale: "50", viewports: 1, layoutHash: "h", layout: base.sheet, status, ...(by ? { supersededByRevision: by } : {}) }] }] } as unknown as ArchitectProject);
const ref = (over: Partial<SheetReference> = {}): SheetReference => ({ id: "r1", label: "Detail 3", fromSheetId: sheetId, toSheetId: "s-target", toIssueId: "iss-1", createdAt: "2026-10-22T00:00:00.000Z", ...over });

test("adding a reference needs a label, refuses a self-reference to the live sheet and a repeated label, and keeps order", () => {
  const ids = ["a", "b"]; const make = () => ids.shift()!;
  const one = addReference([], { label: " Detail 3 ", fromSheetId: "s1", toSheetId: "s2", toIssueId: null }, make, () => "t");
  assert.deepEqual(one, [{ id: "a", label: "Detail 3", fromSheetId: "s1", toSheetId: "s2", toIssueId: null, createdAt: "t" }]);
  assert.throws(() => addReference(one, { label: "  ", fromSheetId: "s1", toSheetId: "s2", toIssueId: null }), /Give the reference a label/);
  assert.throws(() => addReference(one, { label: "x", fromSheetId: "s1", toSheetId: "s1", toIssueId: null }), /does nothing/);
  assert.throws(() => addReference(one, { label: "detail 3", fromSheetId: "s1", toSheetId: "s3", toIssueId: null }), /already has a reference labelled/);
  assert.equal(addReference(one, { label: "Detail 3", fromSheetId: "s9", toSheetId: "s3", toIssueId: null }, make, () => "t").length, 2, "the same label on another sheet is fine");
  assert.equal(addReference([], { label: "Self at an old revision", fromSheetId: "s1", toSheetId: "s1", toIssueId: "iss-1" }).length, 1, "a sheet may point at its own earlier revision");
});

test("status: current issued revision is ok; a superseded one says so and by which revision; a missing issue or sheet cannot be opened", () => {
  assert.deepEqual(referenceStatus(withIssues("current"), ref()).state, "ok");
  const sup = referenceStatus(withIssues("superseded", "C"), ref());
  assert.equal(sup.state, "superseded");
  assert.match(sup.text, /Points to A-102 Details at Rev B, which has been superseded by Rev C\. Check whether this reference should point to the newer revision\./);
  assert.equal(referenceStatus(base, ref()).state, "missing", "no such issue");
  assert.equal(referenceStatus(base, ref({ toIssueId: null, toSheetId: "gone" })).state, "missing", "no such live sheet");
  assert.equal(referenceStatus(base, ref({ toIssueId: null, toSheetId: sheetId })).state, "ok");
});

test("a store round-trips, a stale writer is refused, and hostile bytes block without being touched", () => {
  const s = store();
  const first = readSheetReferences(s, "job-d12");
  const saved = saveSheetReferences(s, first, [ref()]);
  assert.equal(saved.error, null);
  assert.deepEqual(readSheetReferences(s, "job-d12").value, [ref()]);
  const stale = saveSheetReferences(s, first, [ref({ label: "other" })]);
  assert.equal(stale.blocked, true, "the session that read before the write is refused");
  assert.deepEqual(readSheetReferences(s, "job-d12").value, [ref()], "the newer bytes survive");
  for (const bytes of ["nope", "[]", "null", JSON.stringify({ projectId: "x", references: [] }), JSON.stringify({ projectId: "job-d12", references: [{ label: "" }] })]) {
    const hostile = store({ [sheetReferencesKey("job-d12")]: bytes });
    const before = hostile.dump();
    const session = readSheetReferences(hostile, "job-d12");
    assert.equal(session.blocked, true, bytes);
    saveSheetReferences(hostile, session, [ref()]);
    assert.deepEqual(hostile.dump(), before, "a blocked store is never overwritten: " + bytes);
  }
});

test("the sheet panel shows the references and the Open buttons route to the live sheet or the issued revision", () => {
  const panel = readFileSync(new URL("./SheetReferences.tsx", import.meta.url), "utf8");
  assert.match(panel, /Cross-sheet references/);
  assert.match(panel, /Superseded target: /);
  const sheets = readFileSync(new URL("./ArchitectSheets.tsx", import.meta.url), "utf8");
  assert.match(sheets, /<SheetReferences project=\{p\}/);
  assert.match(sheets, /setInspectingIssueId\(toIssueId\); setHistoricalSheetId\(toSheetId\)/);
});
