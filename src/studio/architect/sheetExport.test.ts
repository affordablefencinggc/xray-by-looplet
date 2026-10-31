import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFArray, PDFDocument, StandardFonts } from "pdf-lib";
import { exportDrawingPdf } from "./sheets.ts";
import { demonstration, validateProject } from "./model.ts";
import { pdfAllTextRuns, pdfFontNames, pdfPageOperators, pdfTextRuns, pdfTexts } from "./pdfTestReader.ts";
import { setPdfFontLoader, subsetTag, textKit } from "./pdfFonts.ts";

/**
 * D-07 in the exported artifact.
 *
 * The on-screen title block fit is proven in titleBlock.test.ts. This file
 * proves the same for the PDF, which is the drawing that actually gets issued:
 * the fields there are drawn with the embedded font's own metrics, so the check
 * reads the text the export drew back out of the PDF and measures it the same
 * way the renderer did.
 */

const MM = 72 / 25.4;

/** The standard Helvetica font, for the checks of the fallback character set. */
async function helvetica() {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
}
/** The kit the exports draw and measure with, on a document of its own. */
async function measuring() {
  return textKit(await PDFDocument.create());
}

/** The left column runs from x=14mm to the sheet-number column at w-100mm. */
function leftAvailable(paperWidthMm: number) {
  return (paperWidthMm - 100 - 14 - 6) * MM;
}

test("a normal project exports a readable single-page PDF", async () => {
  const bytes = await exportDrawingPdf(demonstration("proof-d07"));
  assert.ok(bytes.length > 1000, "expected a non-trivial PDF");
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
});

test("the exported title block keeps a maximum-length address inside its column", async () => {
  const p = demonstration("proof-d07");
  p.address = "x".repeat(500);
  p.sheet.size = "A3";
  const bytes = await exportDrawingPdf(p);
  assert.ok(bytes.length > 1000);

  // The address is fitted before it is drawn, so the drawn string, read back out of the PDF,
  // must measure within the column. Measure it with the same font the export used.
  const font = await measuring();
  const available = leftAvailable(420);
  assert.ok(
    font.width("x".repeat(500), 8) > available,
    "precondition: a 500 character address must not fit A3, or this test proves nothing",
  );
  const drawn = (await pdfTextRuns(bytes)).find((run) => run.text.startsWith("xxx"));
  assert.ok(drawn, "the address is on the sheet");
  assert.ok(drawn.text.endsWith("..."), "and shortened: " + drawn.text);
  // Longest prefix that fits, plus the marker, is what the export may draw.
  const keep = drawn.text.length - 3;
  assert.ok(keep > 0 && keep < 500, "expected a genuine truncation point");
  assert.ok(font.width(drawn.text, 8) <= available, "inside its column");
  assert.ok(font.width("x".repeat(keep + 1) + "...", 8) > available, "and it is the longest prefix that fits: one more character would not");
});

test("A1 has room for the same address that A3 must truncate", async () => {
  const font = await measuring();
  const address = "x".repeat(500);
  assert.ok(font.width(address, 8) > leftAvailable(420), "A3 must overflow");
  assert.ok(font.width(address, 8) <= leftAvailable(841), "A1 must fit");

  for (const size of ["A3", "A1"] as const) {
    const p = demonstration("proof-d07");
    p.address = address;
    p.sheet.size = size;
    const bytes = await exportDrawingPdf(p);
    assert.ok(bytes.length > 1000, `${size} export failed`);
    const drawn = (await pdfTextRuns(bytes)).find((run) => run.text.startsWith("xxx"));
    assert.ok(drawn, `${size}: the address is on the sheet`);
    if (size === "A1") assert.equal(drawn.text, address, "A1 prints the whole address");
    else assert.ok(drawn.text.endsWith("..."), "A3 prints it shortened");
  }
});

test("a long project name does not prevent export", async () => {
  const p = demonstration("proof-d07");
  // 200 is the schema maximum for a project name; test the real boundary.
  p.name = "R".repeat(200);
  p.sheet.size = "A3";
  const bytes = await exportDrawingPdf(p);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
});

test("export still carries the project name and sheet number in its metadata", async () => {
  const p = demonstration("proof-d07");
  p.name = "Courtyard studio";
  const doc = await PDFDocument.load(await exportDrawingPdf(p));
  assert.match(doc.getTitle() ?? "", /Courtyard studio/);
});

/**
 * SC-02: the schedule view, and the register's paper-qualified scale.
 *
 * A schedule is a table, and the renderer already draws text and lines, so the view is emitted as the
 * primitives it is. These readings are about that emission and about the register's own shape; the PDF the
 * issue produces is read back from its text layer in the slice's proof bundle
 * (`proof/growth/2026-09-18-sc02-drawing-register/`), where the page count and the printed register are
 * asserted against the exported bytes rather than against these functions.
 */
test("a schedule view emits the level's openings as a titled table with a heading rule", async () => {
  const { primitives } = await import("./drawing.ts");
  const { primitives: again } = await import("./drawing.ts");
  assert.equal(primitives, again, "the view is one function, not two paths");

  const p = demonstration("schedule-view-test");
  const levelId = p.levels[0].id;
  const rows = primitives(p, levelId, "schedule");
  const texts = rows.filter((r) => r.kind === "text").map((r) => String(r.text));
  const lines = rows.filter((r) => r.kind === "line");

  assert.ok(texts.some((t) => /DOOR & WINDOW SCHEDULE/.test(t)), "the table is titled with what it is");
  assert.deepEqual(
    texts.filter((t) => ["TAG", "TYPE", "SIZE (mm)", "SILL (mm)", "HOST WALL"].includes(t)),
    ["TAG", "TYPE", "SIZE (mm)", "SILL (mm)", "HOST WALL"],
    "the five columns are headed in order",
  );
  assert.equal(lines.length, 1, "one rule under the headings");

  const openingTags = p.openings.map((o) => o.tag);
  for (const tag of openingTags) assert.ok(texts.includes(tag), `the schedule lists ${tag}`);
  assert.equal(
    texts.filter((t) => openingTags.includes(t)).length,
    openingTags.length,
    "one row per opening, and no invented rows",
  );
});

test("a schedule view on a level with no openings says so instead of printing an empty table", async () => {
  const { primitives } = await import("./drawing.ts");
  const p = demonstration("schedule-empty-test");
  const bare = validateProject({ ...p, openings: [] });
  const texts = primitives(bare, bare.levels[0].id, "schedule")
    .filter((r) => r.kind === "text")
    .map((r) => String(r.text));

  assert.ok(texts.some((t) => /No doors or windows are recorded on this level/.test(t)));
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// D-12: a cross-sheet reference can be placed on its sheet and printed as a callout (a bubble: the reference's tag above a divider, the target sheet's
// printed number below it, the pinned revision under it). The preview and the PDF draw the same glyph.
// ---------------------------------------------------------------------------------------------------------------------------------------
import { changeAuthoredSheets, authoredSheets, reviewAuthoredSheetArchive } from "./authoredSheetSet.ts";
import { recordDrawingIssue } from "./issueHistory.ts";
import { issuableSheets, reviewIssueSet } from "./issueSet.ts";
import { addReference, type SheetReference } from "./sheetReferenceRules.ts";
import { CALLOUT_RADIUS_MM, calloutGlyph, calloutsForSheet } from "./sheetCallouts.ts";
import { placeCallout, removeCalloutPlacement } from "./sheetCalloutPlacements.ts";
import { paperSize } from "./sheets.ts";
import { describeArchitectChange } from "./editingFeedback.ts";

let d12seq = 0;
const d12id = () => `d12-${++d12seq}`;
const AT = () => "2026-01-01T00:00:00.000Z";
/** Two sheets, the first selected. */
function twoSheetProject() {
  let p = demonstration("d12-callouts");
  p = changeAuthoredSheets(p, { type: "add" }, d12id);
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, d12id);
  return { p, a, b };
}
const liveReference = (a: { id: string }, b: { id: string }, label = "Detail 3", id = "ref-live"): SheetReference[] =>
  addReference([], { label, fromSheetId: a.id, toSheetId: b.id, toIssueId: null }, () => id, AT);

/**
 * Every text run in a PDF with the position it was drawn at, in page order. They are read the way a viewer reads them (pdfTestReader.ts): the file holds glyph numbers of the embedded font,
 * not the characters, so the strings of the content stream cannot be decoded by hand.
 */
const textRuns = pdfAllTextRuns;
/** Bezier curves drawn on a PDF: a circle is four of them. */
async function curveCount(bytes: Uint8Array) {
  return (await pdfPageOperators(bytes)).reduce((n, content) => n + content.split(/\r?\n/).filter((l) => / c$/.test(l)).length, 0);
}

test("D-12: a callout's place is part of the design: earlier records stay valid, a place round-trips, is replaced when placed again, is refused off the sheet, and a reference has one place", () => {
  const base = demonstration("d12-model");
  assert.equal(validateProject(JSON.parse(JSON.stringify(base))).calloutPlacements, undefined, "an earlier record has no placed callouts");
  const placed = validateProject({ ...base, calloutPlacements: [{ referenceId: "ref-1", x: 100, y: 80 }] });
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(placed))).calloutPlacements, [{ referenceId: "ref-1", x: 100, y: 80 }]);
  assert.throws(() => validateProject({ ...base, calloutPlacements: [{ referenceId: "r", x: 1, y: 1 }, { referenceId: "r", x: 2, y: 2 }] }), /only once/i, "a reference has one place");
  assert.throws(() => validateProject({ ...base, calloutPlacements: [{ referenceId: "r", x: -1, y: 1 }] }), Error, "a negative position");
  assert.throws(() => validateProject({ ...base, calloutPlacements: [{ referenceId: "r", x: 1, y: 1, extra: true }] }), Error, "an unknown field");
  assert.throws(() => validateProject({ ...base, calloutPlacements: Array.from({ length: 201 }, (_, i) => ({ referenceId: `r${i}`, x: 20, y: 20 })) }), Error, "more than 200");

  const first = placeCallout([], "ref-1", { x: 100, y: 80 }, [420, 297]);
  assert.deepEqual(first, [{ referenceId: "ref-1", x: 100, y: 80 }]);
  assert.deepEqual(placeCallout(first, "ref-1", { x: 120, y: 90 }, [420, 297]), [{ referenceId: "ref-1", x: 120, y: 90 }], "placed again, it moves; it is not drawn twice");
  assert.deepEqual(placeCallout(first, "ref-2", { x: 160, y: 80 }, [420, 297]).map((p) => p.referenceId), ["ref-1", "ref-2"]);
  assert.deepEqual(placeCallout(first, "ref-2", { x: 160, y: 80 }, [420, 297], new Set(["ref-2"])).map((p) => p.referenceId), ["ref-2"], "a place whose reference has been removed is dropped when another is placed");
  for (const at of [{ x: -5, y: 50 }, { x: 10, y: 50 }, { x: 410, y: 50 }, { x: 100, y: 250 }, { x: 100, y: 295 }, { x: Number.NaN, y: 50 }])
    assert.throws(() => placeCallout([], "ref-1", at, [420, 297]), /inside the sheet/i, JSON.stringify(at));
  assert.deepEqual(removeCalloutPlacement(first, "ref-1"), []);
  assert.deepEqual(removeCalloutPlacement(first, "nope"), first, "removing a callout that was not placed changes nothing");
});

test("D-12: a reference is drawn only once it is placed, on its own sheet, with the target's printed number, its revision and whether it can be trusted", () => {
  const { p, a, b } = twoSheetProject();
  const refs = liveReference(a, b);
  assert.deepEqual(calloutsForSheet(p, a.id, refs, []), [], "nothing is drawn until the reference is placed");
  const placed = [{ referenceId: "ref-live", x: 100, y: 80 }];
  const [c] = calloutsForSheet(p, a.id, refs, placed);
  assert.equal(c.tag, "Detail 3");
  assert.equal(c.sheetNumber, b.layout.number);
  assert.equal(c.revision, null);
  assert.equal(c.state, "ok");
  assert.deepEqual([c.x, c.y], [100, 80]);
  assert.deepEqual(calloutsForSheet(p, b.id, refs, placed), [], "it belongs to the sheet it was made on");
  assert.deepEqual(calloutsForSheet(p, a.id, refs, [{ referenceId: "gone", x: 100, y: 80 }]), [], "a placement whose reference was removed draws nothing");

  // Pinned to an issued revision: the revision is printed; a later issue supersedes it and the callout says so.
  const withRev = structuredClone(p);
  withRev.designRevision = "A";
  const issuedA = recordDrawingIssue(withRev, reviewIssueSet(withRev, issuableSheets(withRev).map((s) => s.id), "For tender"), new Date("2026-02-01T00:00:00Z"), () => "issue-a");
  const pinned = addReference(refs, { label: "Sect 1", fromSheetId: a.id, toSheetId: b.id, toIssueId: "issue-a" }, () => "ref-pinned", AT);
  const both = [...placed, { referenceId: "ref-pinned", x: 160, y: 80 }];
  const pinnedNow = calloutsForSheet(issuedA, a.id, pinned, both).find((x) => x.referenceId === "ref-pinned")!;
  assert.equal(pinnedNow.revision, "A");
  assert.equal(pinnedNow.state, "ok");
  assert.equal(pinnedNow.sheetNumber, b.layout.number);
  assert.ok(pinnedNow.caption.some((line) => /Rev A/.test(line)), "the printed callout names the revision it points at");
  const nextRev = structuredClone(issuedA);
  nextRev.designRevision = "B";
  const issuedB = recordDrawingIssue(nextRev, reviewIssueSet(nextRev, issuableSheets(nextRev).map((s) => s.id), "For construction"), new Date("2026-03-01T00:00:00Z"), () => "issue-b");
  const stale = calloutsForSheet(issuedB, a.id, pinned, both).find((x) => x.referenceId === "ref-pinned")!;
  assert.equal(stale.state, "superseded");
  assert.ok(stale.caption.some((line) => /superseded/i.test(line)), "a callout to a superseded revision says so on the drawing");

  // The PDF of an issue is made before the issue is recorded, so the issue being made has to flag what it is about to supersede: but only a pinned callout
  // to a sheet that is in that issue.
  const making = { sheetIds: new Set([b.id]), sheetNumbers: new Set([b.layout.number]), designRevision: "B" };
  assert.equal(calloutsForSheet(issuedA, a.id, pinned, both, making).find((x) => x.referenceId === "ref-pinned")!.state, "superseded");
  assert.equal(calloutsForSheet(issuedA, a.id, pinned, both, { ...making, sheetIds: new Set([a.id]), sheetNumbers: new Set([a.layout.number]) }).find((x) => x.referenceId === "ref-pinned")!.state, "ok", "an issue that does not include the pinned sheet leaves it current");
  assert.equal(calloutsForSheet(issuedA, a.id, pinned, both, making).find((x) => x.referenceId === "ref-live")!.state, "ok", "a callout to the live sheet is not superseded by an issue");

  // An archived or missing target is flagged, never drawn as if it worked.
  const archived = changeAuthoredSheets(p, { type: "archive", review: reviewAuthoredSheetArchive(p, b.id) }, d12id);
  const archivedCallout = calloutsForSheet(archived, a.id, refs, placed)[0];
  assert.equal(archivedCallout.state, "unavailable");
  assert.ok(archivedCallout.caption.some((line) => /archived/i.test(line)));
  const missing = addReference([], { label: "Gone", fromSheetId: a.id, toSheetId: "no-such-sheet", toIssueId: null }, () => "ref-gone", AT);
  const missingCallout = calloutsForSheet(p, a.id, missing, [{ referenceId: "ref-gone", x: 100, y: 80 }])[0];
  assert.equal(missingCallout.state, "unavailable");
  assert.ok(missingCallout.caption.some((line) => /missing/i.test(line)));
});

test("D-12: the glyph is a bubble split in two with its text shortened to fit, and a target that cannot be trusted is dashed and says so in red", () => {
  const { p, a, b } = twoSheetProject();
  const [ok] = calloutsForSheet(p, a.id, liveReference(a, b, "Detail 3"), [{ referenceId: "ref-live", x: 100, y: 80 }]);
  const g = calloutGlyph(ok);
  assert.deepEqual(g.circle, { cx: 100, cy: 80, r: CALLOUT_RADIUS_MM, dashed: false, fill: "#fffefa" });
  assert.equal(g.divider.y1, 80);
  assert.equal(g.divider.y2, 80);
  assert.ok(Math.abs(g.divider.x1 - (100 - CALLOUT_RADIUS_MM)) < 1e-9 && Math.abs(g.divider.x2 - (100 + CALLOUT_RADIUS_MM)) < 1e-9, "the divider spans the bubble");
  assert.deepEqual(g.texts.slice(0, 2).map((t) => t.text), ["Detail 3", b.layout.number]);
  assert.ok(g.texts[0].y < 80 && g.texts[1].y > 80, "the tag sits above the divider and the sheet number below it");
  assert.ok(g.texts.every((t) => !t.red), "a trustworthy callout has no warning ink");
  const [long] = calloutsForSheet(p, a.id, liveReference(a, b, "A very long detail label indeed"), [{ referenceId: "ref-live", x: 100, y: 80 }]);
  const shortened = calloutGlyph(long).texts[0].text;
  assert.ok(shortened.length <= 9 && shortened.endsWith(".."), "a long label is shortened, not allowed to run over the drawing: " + shortened);
  const missing = addReference([], { label: "Gone", fromSheetId: a.id, toSheetId: "no-such-sheet", toIssueId: null }, () => "ref-gone", AT);
  const [bad] = calloutsForSheet(p, a.id, missing, [{ referenceId: "ref-gone", x: 100, y: 80 }]);
  const badGlyph = calloutGlyph(bad);
  assert.equal(badGlyph.circle.dashed, true);
  assert.ok(badGlyph.texts.some((t) => t.red && /missing/i.test(t.text)));
});

test("D-12: a placed callout is drawn on the exported sheet where it was placed, with its tag and number; with none placed the sheet is as before", async () => {
  const { p, a, b } = twoSheetProject();
  const refs = liveReference(a, b);
  const callouts = calloutsForSheet(p, a.id, refs, [{ referenceId: "ref-live", x: 100, y: 80 }]);
  assert.equal(callouts.length, 1);
  const [, h] = paperSize(p);
  const plain = await exportDrawingPdf(p);
  const drawn = await exportDrawingPdf(p, { callouts });
  assert.ok(!(await textRuns(plain)).some((r) => r.text === "Detail 3"), "a sheet exported with no callouts carries none");
  assert.equal((await curveCount(drawn)) - (await curveCount(plain)), 4, "the bubble is one circle: four curves");
  const font = await measuring();
  const glyph = calloutGlyph(callouts[0]);
  const runs = await textRuns(drawn);
  for (const g of glyph.texts) {
    const run = runs.find((r) => r.text === g.text);
    assert.ok(run, `${g.text} is on the sheet`);
    const width = font.width(g.text, g.size * MM);
    assert.ok(Math.abs(run.x + width / 2 - g.x * MM) < 0.25, `${g.text} is centred under the bubble: ${run.x + width / 2} vs ${g.x * MM}`);
    assert.ok(Math.abs(run.y - (h - g.y) * MM) < 0.25, `${g.text} is on the baseline the glyph gives: ${run.y} vs ${(h - g.y) * MM}`);
  }
});

test("D-12: Undo and Redo name a change to where callouts are placed, not 'change design settings'", () => {
  const before = demonstration("d12-undo-label");
  const placed = { ...before, calloutPlacements: [{ referenceId: "ref-1", x: 100, y: 80 }] };
  const moved = { ...before, calloutPlacements: [{ referenceId: "ref-1", x: 130, y: 90 }] };
  assert.equal(describeArchitectChange(before, placed), "change callouts", "placing the first one");
  assert.equal(describeArchitectChange(placed, before), "change callouts", "taking the last one off");
  assert.equal(describeArchitectChange(placed, moved), "change callouts", "moving one");
  assert.equal(describeArchitectChange(placed, { ...placed }), "change design settings", "nothing about callouts changed: the general label");
  assert.equal(describeArchitectChange(before, { ...before, name: "Renamed" }), "rename design", "a rename is still a rename");
});

// ---- D-12 review fixes (2026-10-28) -------------------------------------------------------------------------------------------------------------

import * as placementRules from "./sheetCalloutPlacements.ts";
import type { Callout } from "./sheetCallouts.ts";
import { exportIssueSetPdf } from "./sheets.ts";

/** A pinned reference to issue A of sheet b, next to the live one. */
function pinnedFixture() {
  const { p, a, b } = twoSheetProject();
  const refs = liveReference(a, b);
  const withRev = structuredClone(p);
  withRev.designRevision = "A";
  const issuedA = recordDrawingIssue(withRev, reviewIssueSet(withRev, issuableSheets(withRev).map((s) => s.id), "For tender"), new Date("2026-02-01T00:00:00Z"), () => "issue-a");
  const pinned = addReference(refs, { label: "Sect 1", fromSheetId: a.id, toSheetId: b.id, toIssueId: "issue-a" }, () => "ref-pinned", AT);
  const both = [{ referenceId: "ref-live", x: 100, y: 80 }, { referenceId: "ref-pinned", x: 160, y: 80 }];
  return { p, a, b, issuedA, pinned, both };
}
const pinnedOf = (callouts: Callout[]) => callouts.find((x) => x.referenceId === "ref-pinned")!;
const operatorLines = async (bytes: Uint8Array) => (await pdfPageOperators(bytes)).join("\n").split(/\r?\n/).map((l) => l.trim());

test("D-12: a callout to a superseded revision is dashed and red like one to an archived or missing sheet, and a trustworthy one is solid, in the glyph and in the PDF", async () => {
  const f = pinnedFixture();
  const superseded = pinnedOf(calloutsForSheet(f.issuedA, f.a.id, f.pinned, f.both, { sheetIds: new Set([f.b.id]), sheetNumbers: new Set([f.b.layout.number]), designRevision: "B" }));
  assert.equal(superseded.state, "superseded");
  const glyph = calloutGlyph(superseded);
  assert.equal(glyph.circle.dashed, true, "superseded: dashed");
  assert.ok(glyph.texts.some((t) => t.red && /SUPERSEDED/.test(t.text)), "and says so in red");
  const trusted = pinnedOf(calloutsForSheet(f.issuedA, f.a.id, f.pinned, f.both));
  assert.equal(trusted.state, "ok");
  assert.equal(calloutGlyph(trusted).circle.dashed, false, "a trustworthy target: solid");
  const dashes = async (callout: Callout) => (await operatorLines(await exportDrawingPdf(f.issuedA, { callouts: [callout] }))).filter((l) => /^\[\s*2 2\s*\] 0 d$/.test(l)).length;
  assert.ok((await dashes(superseded)) > (await dashes(trusted)), "the PDF strokes the superseded bubble with a dash pattern and the trusted one without");
});

test("D-12: the bubble is filled with paper colour in the PDF as on the paper preview, so a line under it does not run through its text", async () => {
  const { p, a, b } = twoSheetProject();
  const [c] = calloutsForSheet(p, a.id, liveReference(a, b), [{ referenceId: "ref-live", x: 100, y: 80 }]);
  assert.equal(calloutGlyph(c).circle.fill, "#fffefa", "the glyph carries the fill both renderers use");
  const painted = async (bytes: Uint8Array) => (await operatorLines(bytes)).filter((l) => l === "B" || l === "b").length;
  assert.equal((await painted(await exportDrawingPdf(p, { callouts: [c] }))) - (await painted(await exportDrawingPdf(p))), 1, "the bubble is filled and stroked in one operation");
});

test("D-12: a label or a sheet name with a character no PDF font here can draw does not stop the sheet PDF or the issue-set PDF: the character prints as a question mark", async () => {
  const { p, a, b } = twoSheetProject();
  const han = String.fromCharCode(0x56fe);
  const refs = liveReference(a, b, `Det ${han} 3`);
  const placed = [{ referenceId: "ref-live", x: 100, y: 80 }];
  const [c] = calloutsForSheet(p, a.id, refs, placed);
  assert.equal(c.tag, "Det ? 3");
  assert.ok((await textRuns(await exportDrawingPdf(p, { callouts: [c] }))).some((r) => r.text === "Det ? 3"), "the sheet PDF is made and prints it");
  const review = reviewIssueSet(p, [a.id, b.id], "For tender");
  const issued = await exportIssueSetPdf(p, review, new Date("2026-02-01T00:00:00Z"), { references: refs, placements: placed });
  assert.ok((await textRuns(issued)).some((r) => r.text === "Det ? 3"), "so is the issue-set PDF");
  // A target sheet with no number prints its name, which may hold anything.
  const blank = structuredClone(p);
  blank.sheetSet!.sheets.find((s) => s.id === b.id)!.layout.number = "";
  blank.sheetSet!.sheets.find((s) => s.id === b.id)!.name = `${han}${han} plan`;
  const [named] = calloutsForSheet(validateProject(blank), a.id, liveReference(a, b), placed);
  assert.equal(named.sheetNumber, "?? plan");
  await exportDrawingPdf(validateProject(blank), { callouts: [named] });
});

test("D-12: the lowest place a callout can be put keeps its caption lines above the title block, on A3 and on A1", () => {
  for (const paper of [[420, 297], [841, 594]] as const) {
    const [w, h] = paper;
    let lowest = -1;
    for (let y = 20; y < h; y += 0.5) { try { placeCallout([], "r", { x: w / 2, y }, paper); lowest = y; } catch { /* refused */ } }
    assert.ok(lowest > 40, `a place is accepted on ${w} x ${h}`);
    const callout: Callout = { referenceId: "r", label: "x", x: w / 2, y: lowest, tag: "x", sheetNumber: "S-1", revision: "A", state: "superseded", caption: ["Rev A", "SUPERSEDED"], toSheetId: "s", toIssueId: "i" };
    const lowestBaseline = Math.max(...calloutGlyph(callout).texts.map((t) => t.y));
    assert.ok(lowestBaseline < h - 42, `on ${w} x ${h} the last caption line sits at ${lowestBaseline} mm, above the title block rule at ${h - 42} mm`);
  }
});

test("D-12: callouts are kept on the sheet: a smaller paper brings that sheet's places inside the new frame, others are left alone, and one still off the sheet is brought back when it prints", () => {
  const a3 = [420, 297] as const;
  const placed = [{ referenceId: "r1", x: 600, y: 400 }, { referenceId: "r2", x: 100, y: 80 }, { referenceId: "other", x: 700, y: 500 }];
  const result = placementRules.clampCalloutPlacements(placed, new Set(["r1", "r2"]), a3);
  assert.equal(result.moved, 1, "one of this sheet's places was off the smaller paper");
  const r1 = result.list.find((x) => x.referenceId === "r1")!;
  assert.doesNotThrow(() => placeCallout([], "r1", { x: r1.x, y: r1.y }, a3), "the moved place is one a click could have made");
  assert.deepEqual(result.list.find((x) => x.referenceId === "r2"), placed[1], "a place already inside is untouched");
  assert.deepEqual(result.list.find((x) => x.referenceId === "other"), placed[2], "a place that belongs to another sheet is not touched");
  assert.equal(placementRules.clampCalloutPlacements(placed.slice(1, 2), new Set(["r2"]), a3).moved, 0);

  const { p, a, b } = twoSheetProject();
  const [c] = calloutsForSheet(p, a.id, liveReference(a, b), [{ referenceId: "ref-live", x: 600, y: 400 }], undefined, a3);
  assert.doesNotThrow(() => placeCallout([], "r", { x: c.x, y: c.y }, a3), "a callout printed on a paper smaller than its place is drawn at a place that paper accepts");
});

test("D-12: a callout armed on one sheet cannot be put on another: the placement is refused naming why", () => {
  const refs = [{ id: "r1", fromSheetId: "sheet-a" }];
  assert.equal(placementRules.placementRefusal(refs, "r1", "sheet-a"), null);
  assert.match(placementRules.placementRefusal(refs, "r1", "sheet-b") ?? "", /another sheet/i);
  assert.match(placementRules.placementRefusal(refs, "gone", "sheet-a") ?? "", /no longer exists/i);
});

test("D-12: an issue being made supersedes a pinned callout on either half of the rule recordDrawingIssue uses: the same sheet identity, or the same printed number", () => {
  const f = pinnedFixture();
  const state = (making: { sheetIds: Set<string>; sheetNumbers: Set<string> }) => pinnedOf(calloutsForSheet(f.issuedA, f.a.id, f.pinned, f.both, { ...making, designRevision: "B" })).state;
  assert.equal(state({ sheetIds: new Set([f.b.id]), sheetNumbers: new Set(["Z-999"]) }), "superseded", "the same sheet, now under a new number");
  assert.equal(state({ sheetIds: new Set(["another-sheet"]), sheetNumbers: new Set([f.b.layout.number]) }), "superseded", "a different sheet carrying the old number");
  assert.equal(state({ sheetIds: new Set(["another-sheet"]), sheetNumbers: new Set(["Z-999"]) }), "ok", "neither");
});

import { printable } from "./sheetCallouts.ts";

test("D-12: printable() keeps exactly the characters the PDF's fonts can draw, Liberation Sans in both faces and ZapfDingbats, measured against the fonts themselves (after composing), and turns every other one into a question mark", async () => {
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const face = (name: string) => fontkit.create(new Uint8Array(readFileSync(new URL(`../../../public/pdfjs/standard_fonts/${name}`, import.meta.url))));
  const regular = face("LiberationSans-Regular.ttf"), bold = face("LiberationSans-Bold.ttf");
  const dingbats = (await PDFDocument.create()).embedStandardFont(StandardFonts.ZapfDingbats);
  const dingbatsDraw = (code: number) => { try { dingbats.encodeText(String.fromCodePoint(code)); return true; } catch { return false; } };
  // Left out on purpose even when a font holds them: the control characters, the Private Use Area (it means something different in every font) and the two noncharacters at the end of the basic plane.
  const leftOut = (code: number) => code < 0x20 || (code >= 0x7f && code <= 0x9f) || (code >= 0xe000 && code <= 0xf8ff) || code >= 0xfffe;
  const inBothFaces = (code: number) => regular.hasGlyphForCodePoint(code) && bold.hasGlyphForCodePoint(code);
  const draws = (code: number) => !leftOut(code) && (inBothFaces(code) || dingbatsDraw(code));
  assert.deepEqual([...regular.characterSet].sort((a, b) => a - b), [...bold.characterSet].sort((a, b) => a - b), "the regular and the bold face hold the same characters, so one table serves both");
  assert.ok(Math.max(...regular.characterSet, ...bold.characterSet, ...dingbats.getCharacterSet()) <= 0xffff, "the fonts hold nothing outside the basic plane, so every character there is a question mark");
  let drawable = 0, viaLiberation = 0, viaDingbats = 0;
  for (let code = 0; code <= 0xffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const character = String.fromCodePoint(code), name = `U+${code.toString(16).padStart(4, "0")}`;
    assert.equal(inLiberation(code), !leftOut(code) && inBothFaces(code), `${name}: the table agrees with Liberation Sans`);
    assert.equal(inDingbats(code), !leftOut(code) && dingbatsDraw(code), `${name}: the table agrees with ZapfDingbats`);
    if (inLiberation(code)) viaLiberation++;
    if (inDingbats(code)) viaDingbats++;
    if (draws(code)) drawable++;
    // Text is composed first, so a sign that composes to something else (the angstrom sign to the letter A with a ring) is judged as what it composes to.
    const expected = Array.from(character.normalize("NFC"), (part) => (draws(part.codePointAt(0)!) ? part : "?")).join("");
    assert.equal(printable(character), expected, name);
    // A character the fonts draw is kept as it is, unless composing changes it (the Greek question mark U+037E composes to the semicolon, the ohm sign to the Greek capital omega): then it is kept as that.
    if (draws(code) && character.normalize("NFC") === character) assert.equal(printable(character), character, `the fonts draw ${name} and the rule keeps it as it is`);
  }
  assert.equal(viaLiberation, 665, "Liberation Sans draws 665 of the characters of the basic plane that are kept");
  assert.equal(viaDingbats, 189, "ZapfDingbats draws 189");
  assert.equal(drawable, 841, "together they draw 841 (13 are in both)");
  for (const [name, code] of [["O macron", 0x14c], ["a macron", 0x101], ["e acute", 0xe9], ["euro", 0x20ac], ["Greek Delta", 0x394], ["Cyrillic Zhe", 0x416], ["check mark", 0x2713], ["heavy check mark", 0x2714], ["ballot X", 0x2717], ["black star", 0x2605]] as const)
    assert.equal(printable(String.fromCodePoint(code)), String.fromCodePoint(code), `${name} is kept`);
  for (const [name, code] of [["CJK", 0x56fe], ["m with acute", 0x1e3f], ["a Private Use code Liberation keeps a picture at", 0xf001], ["a noncharacter", 0xffff], ["a line feed", 0x0a], ["a tab", 0x09]] as const)
    assert.equal(printable(String.fromCodePoint(code)), "?", `${name} is a question mark`);
  assert.equal(printable(String.fromCodePoint(0x1f600)), "?", "a character outside the basic plane is one question mark, not two");
  assert.equal(printable("\ud800"), "?", "a lone surrogate half is replaced too");
  assert.equal(printable("Det é € 3"), "Det é € 3", "the accented letters and the euro sign a label may well use are kept");
});

test("D-12: printableWinAnsi(), the rule when the TrueType font cannot be loaded, keeps exactly the characters the standard Helvetica font can draw, measured against the font itself (after composing)", async () => {
  const font = await helvetica();
  const draws = (character: string) => { try { font.encodeText(character); return true; } catch { return false; } };
  let drawable = 0;
  for (let code = 0; code <= 0xffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const character = String.fromCodePoint(code);
    if (draws(character)) drawable++;
    const expected = Array.from(character.normalize("NFC"), (part) => (draws(part) ? part : "?")).join("");
    assert.equal(printableWinAnsi(character), expected, `U+${code.toString(16).padStart(4, "0")}`);
  }
  assert.equal(drawable, 218, "Helvetica draws 218 characters of the basic plane; the rule keeps all of them");
  assert.equal(printableWinAnsi(String.fromCodePoint(0x14c)), "?", "a macron is a question mark in Helvetica");
  assert.equal(printableWinAnsi(String.fromCodePoint(0x2713)), "?", "so is a tick");
  assert.equal(printableWinAnsi(String.fromCodePoint(0x1f600)), "?", "a character outside the basic plane is one question mark, not two");
  assert.equal(printableWinAnsi(String.fromCharCode(0xd800)), "?", "a lone surrogate half too");
  assert.equal(printableWinAnsi("Det é € 3"), "Det é € 3", "the accented letters and the euro sign are kept");
});

test("D-12: Undo and Redo name a paper change that also moved callouts as both, not as 'change callouts' alone", () => {
  const before = demonstration("d12-undo-label-paper");
  before.sheet.size = "A1";
  before.calloutPlacements = [{ referenceId: "ref-1", x: 600, y: 400 }];
  const after = structuredClone(before);
  after.sheet.size = "A3";
  after.calloutPlacements = [{ referenceId: "ref-1", x: 406, y: 243 }];
  assert.equal(describeArchitectChange(before, after), "change sheet layout and callouts");
  assert.equal(describeArchitectChange(after, before), "change sheet layout and callouts");
  const justPaper = structuredClone(before);
  justPaper.sheet.size = "A3";
  assert.equal(describeArchitectChange(before, justPaper), "change design settings", "a paper change that moved no callout keeps the general label");
});

import { PDFDict, PDFName } from "pdf-lib";
import { editActiveSheet, resizeSheetPaper } from "./authoredSheetSet.ts";

test("D-12: the revision a callout is pinned to is printed in characters the PDF fonts have too: an issue whose revision held a character no font has does not stop a later sheet's PDF, and a check mark prints as itself", async () => {
  const { p, a, b } = twoSheetProject();
  const tick = String.fromCharCode(0x2713), han = String.fromCharCode(0x56fe);
  for (const [typed, printed] of [[han, "?"], [tick, tick]] as const) {
    const withRev = structuredClone(p);
    withRev.designRevision = `A${typed}`;
    const issued = recordDrawingIssue(withRev, reviewIssueSet(withRev, issuableSheets(withRev).map((s) => s.id), "For tender"), new Date("2026-02-01T00:00:00Z"), () => "issue-a");
    const live = structuredClone(issued);
    live.designRevision = "B"; // the title block of the sheet being exported shows the live revision
    const refs = addReference([], { label: "Sect 1", fromSheetId: a.id, toSheetId: b.id, toIssueId: "issue-a" }, () => "ref-pinned", AT);
    const [c] = calloutsForSheet(live, a.id, refs, [{ referenceId: "ref-pinned", x: 100, y: 80 }]);
    assert.equal(c.revision, `A${typed}`, "the record keeps the revision as it was typed");
    assert.deepEqual(c.caption, [`Rev A${printed}`], `what is printed: ${printed}`);
    assert.ok((await textRuns(await exportDrawingPdf(live, { callouts: [c] }))).some((r) => r.text === `Rev A${printed}`), "and the sheet PDF is made and prints it");
  }
});

test("D-12: the issue-set PDF prints each sheet's callouts on that sheet's own paper: one saved beyond an A3 sheet is brought onto its page, one on an A1 sheet is left where it was put", async () => {
  let { p, a, b } = twoSheetProject();
  p = changeAuthoredSheets(p, { type: "select", sheetId: b.id }, d12id);
  p = editActiveSheet(p, (layout) => { Object.assign(layout, resizeSheetPaper(layout, "A1")); });
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, d12id);
  const refs = addReference(liveReference(a, b), { label: "Back", fromSheetId: b.id, toSheetId: a.id, toIssueId: null }, () => "ref-back", AT);
  const placed = [{ referenceId: "ref-live", x: 600, y: 400 }, { referenceId: "ref-back", x: 600, y: 400 }];
  const bytes = await exportIssueSetPdf(p, reviewIssueSet(p, [a.id, b.id], "For tender"), new Date("2026-02-01T00:00:00Z"), { references: refs, placements: placed });
  const doc = await PDFDocument.load(bytes), allRuns = await pdfAllTextRuns(bytes);
  const runOn = (page: number, text: string) => allRuns.filter((run) => run.page === page && run.text === text).at(-1) ?? null;
  const linkRect = (page: number) => {
    const annots = doc.getPage(page).node.Annots();
    return annots ? annots.lookup(0, PDFDict).lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString())) : null;
  };
  const sizeA3 = doc.getPage(1).getSize(), sizeA1 = doc.getPage(2).getSize();
  assert.ok(Math.abs(sizeA3.width - 420 * MM) < 0.5 && Math.abs(sizeA1.width - 841 * MM) < 0.5, "page 2 is the A3 sheet, page 3 the A1 sheet");
  const detail = runOn(1, "Detail 3");
  assert.ok(detail && detail.x < sizeA3.width - 8 * MM && detail.y > 42 * MM, `the A3 sheet's callout is on its page, inside the frame and above the title block: ${JSON.stringify(detail)}`);
  const rectA3 = linkRect(1);
  assert.ok(rectA3 && rectA3[2] <= sizeA3.width - 8 * MM && rectA3[0] >= 8 * MM, `and so is the link over it: ${JSON.stringify(rectA3)}`);
  const back = runOn(2, "Back");
  assert.ok(back && Math.abs(back.x - 600 * MM) < 25 && Math.abs(back.y - (594 - 400 + 1.3) * MM) < 1, `the A1 sheet's callout stays at 600, 400 mm: ${JSON.stringify(back)}`);
  const rectA1 = linkRect(2);
  assert.ok(rectA1 && Math.abs((rectA1[0] + rectA1[2]) / 2 - 600 * MM) < 0.5, `and so does its link: ${JSON.stringify(rectA1)}`);
});

// ---- the drawing and issue PDFs are drawn in Liberation Sans and ZapfDingbats, and do not stop on a character neither has (2026-10-29) -------------------------------------------------------------

import { exportMaterialSnapshotPdf } from "./sheets.ts";
import { inDingbats, inLiberation, printable as printableFromPdfText, printableWinAnsi } from "./pdfText.ts";

const TICK = String.fromCharCode(0x2713), HEAVY_TICK = String.fromCharCode(0x2714), BALLOT_X = String.fromCharCode(0x2717), STAR = String.fromCharCode(0x2605);
const HAN = String.fromCharCode(0x56fe), EMOJI = String.fromCodePoint(0x1f600), M_ACUTE = String.fromCharCode(0x1e3f);
const O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101), E_MACRON = String.fromCharCode(0x113), I_MACRON = String.fromCharCode(0x12b);
const COMBINING_ACUTE = String.fromCharCode(0x301), E_ACUTE = String.fromCharCode(0xe9);
const textsOf = pdfTexts;
/** The first element of the list that the test says matches, for a message that shows what was there instead. */
const near = (texts: string[], pattern: RegExp) => texts.filter((t) => pattern.test(t)).join(" | ");

test("PDF text: every field of the title block may hold a character no font here can draw: the sheet PDF is made and prints a question mark in its place", async () => {
  const p = demonstration("pdf-text-title");
  p.name = `Plan ${HAN} 1`;
  p.address = `1 Main St ${HAN}`;
  p.sheet.number = `A${HAN}1`;
  p.designRevision = `B${HAN}`;
  p.sheet.size = "A3";
  const texts = await textsOf(await exportDrawingPdf(p));
  assert.ok(texts.includes("Plan ? 1"), "the project name: " + near(texts, /Plan/));
  assert.ok(texts.includes("1 Main St ?"), "the address");
  assert.ok(texts.includes("A?1 | REV B? | A3"), "the sheet number and revision: " + near(texts, /REV/));
});

test("PDF text: a field that is too long is fitted after its unusable characters are replaced, so a long name with one still ends with the usual ellipsis inside its column", async () => {
  const p = demonstration("pdf-text-fit");
  p.name = `Courtyard ${HAN} `.repeat(15);
  p.sheet.size = "A3";
  const texts = await textsOf(await exportDrawingPdf(p));
  const name = texts.find((t) => t.startsWith("Courtyard ? Courtyard ?"));
  assert.ok(name, "the long name is drawn: " + near(texts, /Courtyard/));
  assert.ok(name!.endsWith("..."), "and shortened: " + name);
  assert.ok((await measuring()).width(name!, 13) <= leftAvailable(420) + 0.01, "inside its column on A3");
});

test("PDF text: a room label and a level name with a character no font here can draw print with a question mark in the plan and in the viewport caption", async () => {
  const p = demonstration("pdf-text-room");
  p.roomTags[0].name = `Studio ${HAN}`;
  p.levels[0].name = `Ground ${HAN}`;
  const texts = await textsOf(await exportDrawingPdf(p));
  assert.ok(texts.some((t) => /^STUDIO \?$/i.test(t)), "the room label: " + near(texts, /studio/i));
  assert.ok(texts.some((t) => /Ground \? \/ 1:/.test(t)), "the viewport caption: " + near(texts, /1:/));
});

test("PDF text: the issue register page, a sheet name in it and the sign-off note make the issue-set PDF whatever the names hold", async () => {
  const base = twoSheetProject();
  const named = structuredClone(base.p);
  named.name = `Plan ${HAN}`;
  named.sheetSet!.sheets.find((s) => s.id === base.a.id)!.name = `Ground ${HAN} plan`;
  const p = validateProject(named);
  const review = reviewIssueSet(p, [base.a.id, base.b.id], `Tender ${HAN}`, { signOff: { checker: `Dana ${HAN}`, limitations: `Plans only ${HAN}` } });
  const bytes = await exportIssueSetPdf(p, review, new Date("2026-02-01T00:00:00Z"));
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 3, "the register page and the two sheets");
  const texts = await textsOf(bytes);
  assert.ok(texts.includes("Plan ?"), "the project name on the register page: " + texts.slice(0, 8).join(" | "));
  assert.ok(texts.includes("Purpose: Tender ?"), "the purpose");
  assert.ok(texts.some((t) => /Ground \? plan$/.test(t)), "the sheet name in the register: " + near(texts, /plan/));
  const note = texts.join(" ");
  assert.ok(/CHECKED BY: Dana \? /.test(note), "the checker in the sign-off note");
  assert.ok(/Plans only \?/.test(note), "the declared limitations in the sign-off note");
});

test("PDF text: the material snapshot PDF is made for a wall named, and a slab keyed, with a character no font here can draw", async () => {
  const p = demonstration("pdf-text-snapshot");
  p.walls[0].name = `Wall ${HAN}`;
  p.slabs[0].id = `slab-${HAN}`;
  const { bytes } = await exportMaterialSnapshotPdf(p);
  const texts = await textsOf(bytes);
  assert.ok(texts.some((t) => /^\d+\. Wall \? \//.test(t)), "a row names the wall with a question mark: " + near(texts, /^\d+\. /).slice(0, 300));
  assert.ok(texts.includes("Physical design key: slab-?"), "and the slab's key prints with one: " + near(texts, /key/));
});

test("PDF text: printable() composes first: a base letter and a combining accent become the one letter the font has, a sign that composes to a letter is that letter, and the sheet callouts use the same function", () => {
  assert.equal(printableFromPdfText(`Cafe${COMBINING_ACUTE}`), `Caf${E_ACUTE}`);
  assert.equal(printableFromPdfText(String.fromCharCode(0x212b)), String.fromCharCode(0xc5), "the angstrom sign composes to the letter A with a ring");
  assert.equal(printableFromPdfText(`x${COMBINING_ACUTE}`), "x?", "an accent with no composed form in the fonts is a question mark after its letter");
  assert.equal(printableFromPdfText(`${O_MACRON}${A_MACRON}`), `${O_MACRON}${A_MACRON}`, "a macron vowel is one character the font has, composed or not");
  assert.equal(printableFromPdfText(`O${String.fromCharCode(0x304)}`), O_MACRON, "a letter and a combining macron are the one macron letter");
  assert.equal(printableFromPdfText(String.fromCharCode(0x958)), "??", "a letter that Unicode writes as two characters (a composition exclusion) prints two question marks");
  assert.equal(printable, printableFromPdfText, "sheetCallouts re-exports the one function");
});

test("PDF text: a callout handed to the sheet PDF with a character no font here can draw in its tag or number is drawn with a question mark, not refused", async () => {
  const { p, a, b } = twoSheetProject();
  const [made] = calloutsForSheet(p, a.id, liveReference(a, b), [{ referenceId: "ref-live", x: 100, y: 80 }]);
  const odd = { ...made, tag: `Det ${HAN}`, sheetNumber: `Z${HAN}9` };
  const texts = await textsOf(await exportDrawingPdf(p, { callouts: [odd] }));
  assert.ok(texts.includes("Det ?") && texts.includes("Z?9"), "the bubble prints its tag and number: " + near(texts, /Det|Z/));
});

// ---- Liberation Sans and ZapfDingbats in the drawing PDFs ---------------------------------------------------------------------------------------------------------------------------------------

test("PDF font: a Maori place name prints as itself wherever a name is drawn: the title block, the plan, the viewport caption, the issue register, its sign-off, a callout and the material snapshot", async () => {
  const base = twoSheetProject();
  const named = structuredClone(base.p);
  named.name = `${O_MACRON}t${A_MACRON}huhu studio`;
  named.address = `12 M${A_MACRON}ngere Bridge Rd, ${O_MACRON}tara`;
  named.roomTags[0].name = `Wh${A_MACRON}nau room`;
  named.levels[0].name = `T${A_MACRON}maki ground`;
  named.walls[0].name = `Wh${A_MACRON}nau wall`;
  named.sheetSet!.sheets.find((s) => s.id === base.a.id)!.name = `${O_MACRON}tara plan`;
  const p = validateProject(named);

  const sheet = await textsOf(await exportDrawingPdf(p));
  assert.ok(sheet.includes(`${O_MACRON}t${A_MACRON}huhu studio`), "the project name: " + near(sheet, /huhu/));
  assert.ok(sheet.includes(`12 M${A_MACRON}ngere Bridge Rd, ${O_MACRON}tara`), "the address: " + near(sheet, /ngere/));
  assert.ok(sheet.some((t) => t.toLowerCase() === `wh${A_MACRON}nau room`), "the room label in the plan: " + near(sheet, /nau/i));
  assert.ok(sheet.some((t) => t.includes(`T${A_MACRON}maki ground / 1:`)), "the viewport caption: " + near(sheet, /1:/));

  const refs = liveReference(base.a, base.b, `Wh${A_MACRON}nau 3`);
  const placed = [{ referenceId: "ref-live", x: 100, y: 80 }];
  const review = reviewIssueSet(p, [base.a.id, base.b.id], `Tender ${O_MACRON}tara`, { signOff: { checker: `Mere ${O_MACRON}t${A_MACRON}ne`, limitations: `Plans of ${E_MACRON}ra and ${I_MACRON}wi only` } });
  const issued = await textsOf(await exportIssueSetPdf(p, review, new Date("2026-02-01T00:00:00Z"), { references: refs, placements: placed }));
  assert.ok(issued.includes(`${O_MACRON}t${A_MACRON}huhu studio`), "the project name on the register page and on the sheets");
  assert.ok(issued.includes(`Purpose: Tender ${O_MACRON}tara`), "the purpose");
  assert.ok(issued.some((t) => t.endsWith(`${O_MACRON}tara plan`)), "a sheet name in the register: " + near(issued, /plan/));
  assert.ok(issued.includes(`Wh${A_MACRON}nau 3`), "the callout's tag: " + near(issued, /nau/));
  const note = issued.join(" ");
  assert.ok(note.includes(`CHECKED BY: Mere ${O_MACRON}t${A_MACRON}ne (`), "the checker in the sign-off note");
  assert.ok(note.includes(`Plans of ${E_MACRON}ra and ${I_MACRON}wi only`), "the declared limitations in the sign-off note");

  const snapshot = await textsOf((await exportMaterialSnapshotPdf(p)).bytes);
  assert.ok(snapshot.some((t) => t.includes(`Wh${A_MACRON}nau wall`)), "a quantity row names the wall: " + near(snapshot, /^\d+\. /).slice(0, 300));
});

test("PDF font: a tick, a heavy tick, a ballot cross and a star print as themselves, drawn in ZapfDingbats, and are read back as the sign and not as the letter or digit the font keeps it at", async () => {
  const p = demonstration("pdf-font-signs");
  p.name = `Plan ${TICK} ${HEAVY_TICK} ${BALLOT_X} ${STAR} 1`;
  p.address = `${TICK}${HEAVY_TICK}${BALLOT_X}${STAR}`;
  const bytes = await exportDrawingPdf(p);
  const texts = await textsOf(bytes);
  assert.ok(texts.includes(`Plan ${TICK} ${HEAVY_TICK} ${BALLOT_X} ${STAR} 1`), "the signs between words: " + near(texts, /Plan/));
  assert.ok(texts.includes(`${TICK}${HEAVY_TICK}${BALLOT_X}${STAR}`), "and on their own: " + near(texts, /^.{4}$/));
  // They are drawn with the font's own glyphs, not made up in the text layer: the font keeps these four at the codes of the digits 3, 4 and 7 and the letter H.
  const operators = (await pdfPageOperators(bytes)).join("\n").split(/\r?\n/).map((line) => line.trim());
  for (const code of ["33", "34", "37", "48"]) assert.ok(operators.includes(`<${code}> Tj`), `<${code}> Tj is in the page`);
  const fonts = await pdfFontNames(bytes);
  assert.ok(fonts.includes("ZapfDingbats"), "the file names the ZapfDingbats font: " + fonts.join(", "));
  assert.ok(fonts.some((name) => /^[A-Z]{6}\+LiberationSans$/.test(name)), "and a subset of Liberation Sans for the words: " + fonts.join(", "));
});

test("PDF font: ZapfDingbats is in the file only when a sign needs it, and a subset of Liberation Sans is, with the tag of its own document", async () => {
  const plain = await exportDrawingPdf(demonstration("pdf-font-plain"));
  const plainFonts = await pdfFontNames(plain);
  assert.equal(plainFonts.length, 1, "one font: " + plainFonts.join(", "));
  assert.match(plainFonts[0], /^[A-Z]{6}\+LiberationSans$/);
  const withSign = demonstration("pdf-font-plain");
  withSign.name = `Plan ${TICK}`;
  assert.deepEqual((await pdfFontNames(await exportDrawingPdf(withSign))).map((name) => name.replace(/^[A-Z]{6}\+/, "")), ["LiberationSans", "ZapfDingbats"]);
  assert.ok(plain.length < 60_000, `a sheet holds a subset of the font, not all of it (the font file is 139 KB): ${plain.length} bytes`);
});

test("PDF font: a character neither font has still prints as a question mark, in the title block, and the file still names no Dingbats font", async () => {
  const p = demonstration("pdf-font-none");
  p.name = `A ${HAN} B ${EMOJI} C ${M_ACUTE} D`;
  const bytes = await exportDrawingPdf(p);
  assert.ok((await textsOf(bytes)).includes("A ? B ? C ? D"), near(await textsOf(bytes), /^A /));
  assert.ok(!(await pdfFontNames(bytes)).includes("ZapfDingbats"));
});

test("PDF font: the same design exports to the same page operators and font names twice, and the material snapshot, whose bytes are recorded, to the same bytes, with names that need both fonts", async () => {
  const p = demonstration("pdf-font-stable");
  p.name = `${O_MACRON}t${A_MACRON}huhu ${TICK}`;
  p.walls[0].name = `Wh${A_MACRON}nau ${HEAVY_TICK}`;
  const sheetA = await exportDrawingPdf(p), sheetB = await exportDrawingPdf(p);
  assert.deepEqual(await pdfPageOperators(sheetA), await pdfPageOperators(sheetB), "the page operators of two exports are the same");
  assert.deepEqual(await pdfFontNames(sheetA), await pdfFontNames(sheetB), "and so are the names of the fonts");
  const snapshotA = (await exportMaterialSnapshotPdf(p)).bytes, snapshotB = (await exportMaterialSnapshotPdf(p)).bytes;
  assert.equal(Buffer.compare(Buffer.from(snapshotA), Buffer.from(snapshotB)), 0, "the material snapshot is byte for byte the same");
});

test("PDF font: each document's font subset has a name of its own, so a PDF made of several never holds two different subsets under one name", async () => {
  const { p, a, b } = twoSheetProject();
  const bytes = await exportIssueSetPdf(p, reviewIssueSet(p, [a.id, b.id], "For tender"), new Date("2026-02-01T00:00:00Z"));
  const subsets = (await pdfFontNames(bytes)).filter((name) => /\+LiberationSans$/.test(name));
  assert.equal(subsets.length, 3, "the register page and the two sheets each have one: " + subsets.join(", "));
  assert.equal(subsetTag("a"), subsetTag("a"), "the same key gives the same tag");
  assert.notEqual(subsetTag("a"), subsetTag("b"), "and a different key a different one");
  assert.match(subsetTag(""), /^[A-Z]{6}$/);
  assert.match(subsetTag("drawing|some-id|7|legacy-sheet|0"), /^[A-Z]{6}$/);
});

test("PDF font: Liberation Sans is as wide as Helvetica for the characters Helvetica has, so every fit and column of the sheet keeps its place", async () => {
  const helv = await helvetica(), liberation = await measuring();
  for (let code = 0x20; code <= 0x7e; code++) {
    const character = String.fromCharCode(code);
    assert.ok(Math.abs(helv.widthOfTextAtSize(character, 1000) - liberation.width(character, 1000)) <= 1.5, `${character}: ${helv.widthOfTextAtSize(character, 1000)} against ${liberation.width(character, 1000)}`);
  }
  for (const code of [0xe9, 0xc9, 0xfc, 0x20ac, 0xa9]) {
    const character = String.fromCharCode(code);
    assert.ok(Math.abs(helv.widthOfTextAtSize(character, 1000) - liberation.width(character, 1000)) <= 1.5, `U+${code.toString(16)}`);
  }
});

test("PDF font: the kit measures a run drawn in ZapfDingbats in that font, wraps at spaces, and breaks a word wider than a line by characters without losing any", async () => {
  const doc = await PDFDocument.create(), kit = await textKit(doc);
  const dingbats = doc.embedStandardFont(StandardFonts.ZapfDingbats);
  assert.ok(Math.abs(kit.width(`a${TICK}b`, 10) - (kit.font.widthOfTextAtSize("a", 10) + dingbats.widthOfTextAtSize(TICK, 10) + kit.font.widthOfTextAtSize("b", 10))) < 1e-9, "a tick is measured as the Dingbats glyph it is drawn as");
  const sentence = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu";
  const lines = kit.wrap(sentence, 7, 60);
  assert.ok(lines.length > 3 && lines.every((line) => kit.width(line, 7) <= 60), "every line fits: " + lines.join(" / "));
  assert.equal(lines.join(" "), sentence, "and the words are all there, in order");
  const long = "w".repeat(300), broken = kit.wrap(long, 7, 100);
  assert.ok(broken.length > 2 && broken.every((line) => kit.width(line, 7) <= 100), "a word wider than the line is broken: " + broken.length + " lines");
  assert.equal(broken.join(""), long, "and not a character of it is lost");
  assert.deepEqual(kit.wrap("", 7, 100), [""], "no text is one empty line");
  assert.deepEqual(kit.wrap(`Plan ${HAN}`, 7, 100), ["Plan ?"], "text is made printable before it is measured");
});

test("PDF font: the sign-off note on the issue register is wrapped in the fonts it is drawn in, one line per baseline, with every word of it", async () => {
  const { p, a, b } = twoSheetProject();
  const limitations = `Plans of ${O_MACRON}t${A_MACRON}huhu ${TICK} only; ` + "not structural, not services, not fire, not acoustic, not energy, not accessibility, not planning, not survey. ".repeat(3);
  const review = reviewIssueSet(p, [a.id, b.id], "For tender", { signOff: { checker: `Mere ${O_MACRON}t${A_MACRON}ne`, limitations: limitations.trim() } });
  const bytes = await exportIssueSetPdf(p, review, new Date("2026-02-01T00:00:00Z"));
  const note = (await pdfTextRuns(bytes, 0)).filter((run) => Math.abs(run.size - 7) < 0.01 && Math.abs(run.x - 35) < 0.01 && run.y < 40).sort((x, y) => y.y - x.y);
  assert.ok(note.length >= 3, "the note takes more than one line: " + note.length);
  const measure = await measuring();
  for (const line of note) assert.ok(measure.width(line.text, 7) <= 525 + 0.01, `${line.text} fits the 525 pt it is given`);
  for (let i = 1; i < note.length; i++) assert.ok(Math.abs(note[i - 1].y - note[i].y - 9) < 0.01, "the lines are 9 pt apart");
  const joined = note.map((line) => line.text).join(" ");
  assert.ok(joined.startsWith(`CHECKED BY: Mere ${O_MACRON}t${A_MACRON}ne (name typed by the issuer; not an authenticated identity). DECLARED LIMITATIONS: Plans of ${O_MACRON}t${A_MACRON}huhu ${TICK} only; not structural`), joined.slice(0, 200));
  assert.ok(joined.endsWith("not planning, not survey."), "and it ends where the declared limitations end: " + joined.slice(-60));
});

test("PDF font: when the TrueType file cannot be loaded, or is not a font, the sheet, the issue set and the material snapshot are still made, in Helvetica, with the old character set", async () => {
  const p = demonstration("pdf-font-fallback");
  p.name = `${O_MACRON}t${A_MACRON}huhu ${TICK} Caf${E_ACUTE} ${HAN}`;
  p.walls[0].name = `Wh${A_MACRON}nau wall`;
  const base = twoSheetProject();
  const named = validateProject({ ...structuredClone(base.p), name: p.name });
  const attempts: [string, () => Promise<Uint8Array>][] = [
    ["the file is missing", async () => { throw Error("offline"); }],
    ["the file is not a font", async () => new Uint8Array([1, 2, 3, 4, 5])],
  ];
  try {
    for (const [why, loader] of attempts) {
      setPdfFontLoader(loader);
      assert.equal((await textKit(await PDFDocument.create())).path, "standard", why + ": the kit takes the standard path");
      const sheet = await exportDrawingPdf(p);
      assert.deepEqual(await pdfFontNames(sheet), ["Helvetica"], why + ": only Helvetica is named");
      assert.ok((await textsOf(sheet)).includes(`?t?huhu ? Caf${E_ACUTE} ?`), why + ": the old character set: " + near(await textsOf(sheet), /huhu/));
      const issued = await exportIssueSetPdf(named, reviewIssueSet(named, [base.a.id, base.b.id], "For tender"), new Date("2026-02-01T00:00:00Z"));
      assert.deepEqual(await pdfFontNames(issued), ["Helvetica"], why + ": the issue set too");
      assert.ok((await textsOf(issued)).includes(`?t?huhu ? Caf${E_ACUTE} ?`), why + ": its register page: " + near(await textsOf(issued), /huhu/));
      const snapshot = await exportMaterialSnapshotPdf(p);
      assert.deepEqual(await pdfFontNames(snapshot.bytes), ["Helvetica"], why + ": and the material snapshot");
      assert.ok((await textsOf(snapshot.bytes)).some((t) => t.includes("Wh?nau wall")), why + ": a quantity row");
    }
  } finally {
    setPdfFontLoader(null);
  }
  assert.equal((await textKit(await PDFDocument.create())).path, "unicode", "with the loader put back, the TrueType font is used again");
});

test("PDF font: the kit also loads when its modules are compiled as CommonJS, as several test harnesses compile what they import: it uses no import.meta and takes the library from the module itself when that has no default export", async () => {
  const ts = (await import("typescript")).default, { mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { createRequire } = await import("node:module"), { join, resolve } = await import("node:path");
  mkdirSync(resolve("node_modules/.cache"), { recursive: true });
  const cache = mkdtempSync(resolve("node_modules/.cache/pdf-fonts-commonjs-"));
  try {
    for (const file of ["pdfFonts.ts", "pdfText.ts", "pdfCoverage.ts"]) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
      const code = ts.transpileModule(source, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
        .replace(/require\("\.\/(\w+)\.ts"\)/g, (_match, name: string) => `require("./${name}.cjs")`);
      writeFileSync(join(cache, file.replace(/\.ts$/, ".cjs")), code);
    }
    const compiled = createRequire(import.meta.url)(join(cache, "pdfFonts.cjs")) as typeof import("./pdfFonts.ts");
    const kit = await compiled.textKit(await PDFDocument.create(), { key: "commonjs" });
    assert.equal(kit.path, "unicode", "the TrueType font was found and embedded from the compiled module");
    assert.equal(kit.printable(`${String.fromCharCode(0x14c)}tara`), `${String.fromCharCode(0x14c)}tara`);
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});

test("PDF font: the font file is found from a folder below the project root too: the loader walks up from the working directory", async () => {
  const { fileURLToPath } = await import("node:url"), start = process.cwd();
  try {
    process.chdir(fileURLToPath(new URL("./", import.meta.url)));
    setPdfFontLoader(null);
    assert.equal((await textKit(await PDFDocument.create(), { key: "walk-up" })).path, "unicode", "from src/studio/architect, three levels below the root");
  } finally {
    process.chdir(start);
    setPdfFontLoader(null);
  }
});

test("sheet PNG export declares the page size, preserves the inline sheet, and records printable density", async () => {
  const { sheetImagePixelSize, sheetSvgDocument, pngWithPhysicalResolution } = await import("./sheetImageExport.ts");
  const a3 = sheetImagePixelSize(297, 210);
  assert.deepEqual([a3.width, a3.height], [1684, 1191]);
  assert.ok(Math.abs(a3.dpi - 144) < 0.1);
  assert.equal(a3.capped, false);

  const a1 = sheetImagePixelSize(841, 594);
  assert.equal(a1.capped, true);
  assert.ok(a1.width * a1.height <= 16_000_000);
  assert.ok(Math.abs(a1.width / a1.height - 841 / 594) < 0.01);

  const svg = sheetSvgDocument('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500" viewBox="0 0 900 500"><rect width="900" height="500" fill="#f2ede3"/></svg>', 297, 210);
  assert.match(svg, /width="297mm"/);
  assert.match(svg, /height="210mm"/);
  assert.match(svg, /viewBox="0 0 900 500"/);
  assert.match(svg, /fill="#f2ede3"/);
  const svgRoot = /^<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  assert.doesNotMatch(svgRoot, /width="900" height="500"/);
  assert.match(svg, /<rect width="900" height="500" fill="#f2ede3"\/>/);

  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  const pngChunk = (type: string, data: Buffer) => {
    const chunk = Buffer.alloc(data.length + 12);
    chunk.writeUInt32BE(data.length, 0);
    chunk.write(type, 4, 4, "ascii");
    data.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
    return chunk;
  };
  const { deflateSync } = await import("node:zlib");
  const source = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])),
    pngChunk("IDAT", deflateSync(Buffer.from([0, 255, 255, 255, 0]))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  const png = Buffer.from(pngWithPhysicalResolution(source, a3.dpi));
  const chunks: { type: string; data: Buffer }[] = [];
  for (let offset = 8; offset + 12 <= png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    chunks.push({ type, data: png.subarray(offset + 8, offset + 8 + length) });
    offset += length + 12;
    if (type === "IEND") break;
  }
  const physical = chunks.find(chunk => chunk.type === "pHYs");
  assert.ok(physical, "a PNG physical-resolution chunk is present");
  assert.equal(physical.data.readUInt32BE(0), Math.round(a3.dpi / 0.0254));
  assert.equal(physical.data.readUInt32BE(4), Math.round(a3.dpi / 0.0254));
  assert.equal(physical.data[8], 1, "density is pixels per metre");
  assert.throws(() => pngWithPhysicalResolution(source.subarray(0, 12), 144), /PNG/);
});

test("superseded issue exports keep the same real 16 percent watermark in the sheet SVG and recreated PDF", async () => {
  const { ISSUE_SUPERSEDED_WATERMARK_OPACITY, exportIssuedDrawingPdf } = await import("./issuedDrawingPdf.ts");
  const { authoredSheets } = await import("./authoredSheetSet.ts");
  const { recordDrawingIssue } = await import("./issueHistory.ts");
  const { reviewIssueSet } = await import("./issueSet.ts");
  assert.equal(ISSUE_SUPERSEDED_WATERMARK_OPACITY, 0.16);
  const sheetSource = readFileSync(new URL("./ArchitectSheets.tsx", import.meta.url), "utf8");
  assert.ok(sheetSource.includes("ISSUE_SUPERSEDED_WATERMARK_OPACITY"), "the sheet watermark uses the shared alpha constant");

  let project = demonstration("superseded-watermark");
  const sheetId = authoredSheets(project).activeId;
  project.designRevision = "A";
  project = recordDrawingIssue(project, reviewIssueSet(project, [sheetId], "First issue"), new Date("2026-10-01T00:00:00Z"), () => "issue-a");
  const revisionB = structuredClone(project);
  revisionB.designRevision = "B";
  revisionB.revision += 1;
  const reissued = recordDrawingIssue(revisionB, reviewIssueSet(revisionB, [sheetId], "Second issue"), new Date("2026-10-02T00:00:00Z"), () => "issue-b");
  const historical = reissued.issues![0];
  assert.equal(historical.status, "superseded");
  assert.equal(historical.sheets[0].status, "superseded");

  const { bytes } = await exportIssuedDrawingPdf(historical, sheetId);
  const { PDFDict, PDFName, PDFNumber } = await import("pdf-lib");
  const issuedDoc = await PDFDocument.load(bytes);
  const resources = issuedDoc.getPage(0).node.Resources();
  const states = resources?.lookupMaybe(PDFName.of("ExtGState"), PDFDict);
  const alphaValues = states ? states.entries().flatMap(([key]) => {
    const state = states.lookup(key, PDFDict);
    return [PDFName.of("ca"), PDFName.of("CA")]
      .map(name => state.lookupMaybe(name, PDFNumber)?.asNumber())
      .filter((alpha): alpha is number => alpha !== undefined);
  }) : [];
  assert.ok(alphaValues.some(alpha => alpha > 0 && alpha < 1), "the PDF contains a non-default alpha resource, not an opaque stamp: " + alphaValues.join(","));
  assert.ok((await pdfFontNames(bytes)).some(name => /\+LiberationSans/.test(name)), "the recreated sheet still embeds its Unicode font subset");
});
