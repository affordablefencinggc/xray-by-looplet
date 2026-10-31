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
  assert.match(sheets, /openReference\(c\.toSheetId, c\.toIssueId, c\.toViewportId \?\? null\)/);
});

// ---- D-12 remaining: a sheet with no viewport of its own (the first demonstration sheet) offers the plan it draws as a detail ---------------------------------------------------------------------------------
import { sheetViewports } from "./sheets.ts";

/** The demonstration as the page opens it: one sheet, A-101, with no viewport of its own (it draws a default plan), and a second sheet S-002 that has an explicit one. */
function firstSheetWithoutViewports() {
  const p = changeAuthoredSheets(demonstration("default-viewports"), { type: "add" }, nid);
  p.address = "Issued address"; p.designRevision = "A";
  const [first, second] = authoredSheets(p).sheets;
  return { p: changeAuthoredSheets(p, { type: "select", sheetId: first.id }, nid), first, second };
}

test("a sheet with no viewport of its own offers the plan it draws as its detail, named as the paper names it", () => {
  const { p, first } = firstSheetWithoutViewports();
  assert.equal(first.layout.viewports.length, 0, "the first demonstration sheet has no explicit viewport");
  const options = targetViewports(p, first.id, null);
  assert.deepEqual(options, [{ id: "default-plan", label: `PLAN / ${p.levels[0].name} / 1:${first.layout.scale}` }]);
  const drawn = sheetViewports(p)[0]!;
  assert.equal(options[0].id, drawn.id, "it is the viewport the paper draws, so the outline on the paper finds it");
  assert.equal(options[0].label, viewportLabel(drawn, p.levels), "and it is named as the paper names it");
});

test("a sheet with viewports of its own offers those and no default plan", () => {
  const { p, second } = firstSheetWithoutViewports();
  const own = authoredSheets(p).sheets.find((s) => s.id === second.id)!.layout.viewports;
  assert.ok(own.length >= 1);
  assert.deepEqual(targetViewports(p, second.id, null).map((o) => o.id), own.map((v) => v.id));
  assert.ok(!targetViewports(p, second.id, null).some((o) => o.id === "default-plan"));
  assert.deepEqual(targetViewports(p, "no-such-sheet", null), [], "a sheet that is not there offers nothing, as before");
});

test("a reference to the default plan is ok, its callout says which detail it is, and it is the detail 'gone' when the sheet's viewports no longer include the default plan", () => {
  const { p, first, second } = firstSheetWithoutViewports();
  const ref = referenceTo(p, second, first, "default-plan");
  const label = targetViewports(p, first.id, null)[0]!.label;
  const ok = referenceStatus(p, ref[0]!);
  assert.equal(ok.state, "ok");
  assert.ok(ok.text.includes(`, ${label}`), ok.text);
  const [callout] = calloutsForSheet(p, second.id, ref, [{ referenceId: "ref-1", x: 100, y: 80 }]);
  assert.equal(callout!.state, "ok");
  assert.equal(callout!.detail, label);
  // The edge: the sheet's viewports no longer include the default plan (in the page this is Remove viewport on it; Add viewport keeps it, saved as an explicit viewport under the same id).
  const edited = structuredClone(p);
  const layout = edited.sheetSet!.sheets.find((s) => s.id === first.id)!.layout;
  layout.viewports = [{ id: "explicit-1", view: "plan", levelId: p.levels[0].id, x: 12, y: 12, width: 100, height: 100, scale: layout.scale }];
  edited.sheet = structuredClone(layout);
  const gone = referenceStatus(edited, ref[0]!);
  assert.equal(gone.state, "missing");
  assert.match(gone.text, /The detail this points to is no longer on that sheet\./);
  assert.deepEqual(targetViewports(edited, first.id, null).map((o) => o.id), ["explicit-1"]);
});

test("a reference pinned to an issued revision of the first sheet finds the default plan in the frozen layout, not in the live sheet", () => {
  const { p, first, second } = firstSheetWithoutViewports();
  const issued = recordDrawingIssue(p, reviewIssueSet(p, [first.id], "Tender"), new Date("2026-10-31T00:00:00Z"), () => "issue-1");
  assert.deepEqual(targetViewports(issued, first.id, "issue-1").map((o) => o.id), ["default-plan"]);
  assert.equal(referenceStatus(issued, referenceTo(issued, second, first, "default-plan", "issue-1")[0]!).state, "ok");
  // The live sheet's viewports later no longer include the default plan: the pinned reference still finds it in the issue; a live one does not.
  const live = structuredClone(issued);
  const layout = live.sheetSet!.sheets.find((s) => s.id === first.id)!.layout;
  layout.viewports = [{ id: "explicit-1", view: "plan", levelId: p.levels[0].id, x: 12, y: 12, width: 100, height: 100, scale: layout.scale }];
  live.sheet = structuredClone(layout);
  assert.equal(referenceStatus(live, referenceTo(live, second, first, "default-plan", "issue-1")[0]!).state, "ok", "pinned: the frozen layout decides");
  assert.equal(referenceStatus(live, referenceTo(live, second, first, "default-plan", null)[0]!).state, "missing", "live: the live layout decides");
});

test("the default plan is named with the scale of the sheet, whatever it is", () => {
  const { p, first } = firstSheetWithoutViewports();
  const other = structuredClone(p);
  other.sheetSet!.sheets.find((s) => s.id === first.id)!.layout.scale = "200";
  other.sheet = structuredClone(other.sheetSet!.sheets.find((s) => s.id === first.id)!.layout);
  assert.equal(targetViewports(other, first.id, null)[0]!.label, `PLAN / ${p.levels[0].name} / 1:200`);
  assert.equal(viewportLabel(sheetViewports(other)[0]!, other.levels), targetViewports(other, first.id, null)[0]!.label, "as the paper names it");
});
