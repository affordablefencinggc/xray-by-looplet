import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { authoredSheets, changeAuthoredSheets } from "./authoredSheetSet.ts";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { addReference, referenceStatus } from "./sheetReferenceRules.ts";
import { calloutsForSheet } from "./sheetCallouts.ts";
import { calloutAriaLabel } from "./sheetCalloutAccess.ts";
import { targetViewports, viewportLabel } from "./sheetDetailTargets.ts";

// D-12: a reference can point at a detail on the target sheet (one of its viewports), not only at the sheet: opening it shows the sheet and outlines the detail, and it says when the detail is gone.
const here = dirname(fileURLToPath(import.meta.url));
let seq = 0;
const nid = () => `dt-${++seq}`;
const AT = () => "2026-10-30T00:00:00.000Z";

function twoSheets() {
  let p = demonstration("detail-targets");
  p.address = "Issued address"; p.designRevision = "A";
  p = changeAuthoredSheets(p, { type: "add" }, nid);
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, nid);
  return { p, a, b };
}
const referenceTo = (p: ArchitectProject, a: { id: string }, b: { id: string }, viewportId: string | null, toIssueId: string | null = null) =>
  addReference([], { label: "Detail 3", fromSheetId: a.id, toSheetId: b.id, toIssueId, toViewportId: viewportId }, () => "ref-1", AT);

test("the viewports of a sheet are the details a reference can point at, named as the paper names them", () => {
  const { p, b } = twoSheets();
  const viewports = authoredSheets(p).sheets.find((s) => s.id === b.id)!.layout.viewports;
  assert.ok(viewports.length >= 1);
  const options = targetViewports(p, b.id, null);
  assert.deepEqual(options.map((o) => o.id), viewports.map((v) => v.id));
  const level = p.levels.find((l) => l.id === viewports[0].levelId)!.name;
  assert.equal(options[0].label, `${viewports[0].view.toUpperCase()} / ${level} / 1:${viewports[0].scale}`);
  assert.equal(viewportLabel(viewports[0], p.levels), options[0].label);
  assert.deepEqual(targetViewports(p, "no-such-sheet", null), []);
  assert.deepEqual(targetViewports(p, b.id, "no-such-issue"), []);
});

test("a reference may name a detail; it is optional, validated with the design, and a detail on the sheet it is made on is allowed", () => {
  const { p, a, b } = twoSheets();
  const viewport = authoredSheets(p).sheets.find((s) => s.id === b.id)!.layout.viewports[0].id;
  const refs = referenceTo(p, a, b, viewport);
  assert.equal(refs[0].toViewportId, viewport);
  assert.equal(validateProject(JSON.parse(JSON.stringify({ ...p, sheetReferences: refs }))).sheetReferences![0].toViewportId, viewport);
  assert.equal(validateProject({ ...p, sheetReferences: [{ id: "r", label: "L", fromSheetId: a.id, toSheetId: b.id, toIssueId: null, createdAt: AT() }] }).sheetReferences![0].toViewportId, undefined, "an earlier reference has no detail");
  assert.throws(() => validateProject({ ...p, sheetReferences: [{ ...refs[0], toViewportId: 5 }] }));
  assert.throws(() => addReference([], { label: "Same", fromSheetId: a.id, toSheetId: a.id, toIssueId: null }), /does nothing/, "the whole of the same live sheet still does nothing");
  assert.equal(addReference([], { label: "Own detail", fromSheetId: b.id, toSheetId: b.id, toIssueId: null, toViewportId: viewport }).length, 1, "a detail on this same sheet is something to point at");
});

test("opening status: a detail that is on the sheet is ok and named; one that is gone cannot be trusted; no detail changes nothing", () => {
  const { p, a, b } = twoSheets();
  const viewport = authoredSheets(p).sheets.find((s) => s.id === b.id)!.layout.viewports[0];
  const ok = referenceStatus({ ...p, sheetReferences: [] }, referenceTo(p, a, b, viewport.id)[0]);
  assert.equal(ok.state, "ok");
  assert.match(ok.text, new RegExp(`, ${viewportLabel(viewport, p.levels).replace(/[/]/g, "\\/")}`));
  const gone = referenceStatus(p, referenceTo(p, a, b, "removed-detail")[0]);
  assert.equal(gone.state, "missing");
  assert.match(gone.text, /The detail this points to is no longer on that sheet\./);
  assert.equal(referenceStatus(p, referenceTo(p, a, b, null)[0]).state, "ok");
  assert.doesNotMatch(referenceStatus(p, referenceTo(p, a, b, null)[0]).text, /PLAN/);
});

test("a reference pinned to an issued revision finds its detail in the frozen layout, not in the live sheet", () => {
  const { p, a, b } = twoSheets();
  const viewport = authoredSheets(p).sheets.find((s) => s.id === b.id)!.layout.viewports[0];
  const issued = recordDrawingIssue(p, reviewIssueSet(p, [b.id], "Tender"), new Date("2026-10-30T00:00:00Z"), () => "issue-1");
  assert.deepEqual(targetViewports(issued, b.id, "issue-1").map((o) => o.id), [viewport.id]);
  assert.equal(referenceStatus(issued, referenceTo(issued, a, b, viewport.id, "issue-1")[0]).state, "ok");
  // The live sheet loses the viewport afterwards: the pinned reference still finds it in the issue.
  const edited = changeAuthoredSheets(issued, { type: "select", sheetId: b.id }, nid);
  const live = structuredClone(edited);
  live.sheetSet!.sheets.find((s) => s.id === b.id)!.layout.viewports = [];
  assert.equal(referenceStatus(live, referenceTo(live, a, b, viewport.id, "issue-1")[0]).state, "ok", "pinned: the frozen layout decides");
  assert.equal(referenceStatus(live, referenceTo(live, a, b, viewport.id, null)[0]).state, "missing", "live: the live layout decides");
  assert.equal(referenceStatus(issued, referenceTo(issued, a, b, "never-existed", "issue-1")[0]).state, "missing");
});

test("a callout carries its detail, speaks it, and a detail that is gone makes the callout unavailable", () => {
  const { p, a, b } = twoSheets();
  const viewport = authoredSheets(p).sheets.find((s) => s.id === b.id)!.layout.viewports[0];
  const placed = [{ referenceId: "ref-1", x: 100, y: 80 }];
  const [c] = calloutsForSheet(p, a.id, referenceTo(p, a, b, viewport.id), placed);
  assert.equal(c.state, "ok");
  assert.equal(c.detail, viewportLabel(viewport, p.levels));
  assert.match(calloutAriaLabel(c), new RegExp(`opens .*, ${viewportLabel(viewport, p.levels).replace(/[/]/g, "\\/")}`));
  const [lost] = calloutsForSheet(p, a.id, referenceTo(p, a, b, "removed-detail"), placed);
  assert.equal(lost.state, "unavailable");
  assert.ok(lost.caption.includes("TARGET MISSING"));
  const [whole] = calloutsForSheet(p, a.id, referenceTo(p, a, b, null), placed);
  assert.equal(whole.detail ?? null, null);
  assert.doesNotMatch(calloutAriaLabel(whole), /PLAN/);
});

test("the references form offers the target's details and the paper outlines the one an opened reference points at", () => {
  const form = readFileSync(join(here, "SheetReferences.tsx"), "utf8"), sheets = readFileSync(join(here, "ArchitectSheets.tsx"), "utf8");
  assert.match(form, /aria-label="Reference target detail"/);
  assert.match(form, /targetViewports\(/);
  assert.match(form, /toViewportId:/);
  assert.match(sheets, /data-reference-target=\{v\.id\}/);
  assert.match(sheets, /openReference\(c\.toSheetId, c\.toIssueId, c\.toViewportId\)|openReference\(toSheetId, toIssueId, toViewportId\)/);
});
