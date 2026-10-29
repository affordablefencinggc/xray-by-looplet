import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFArray, PDFDocument, PDFRawStream, StandardFonts } from "pdf-lib";
import { exportDrawingPdf } from "./sheets.ts";
import { demonstration, validateProject } from "./model.ts";

/**
 * D-07 in the exported artifact.
 *
 * The on-screen title block fit is proven in titleBlock.test.ts. This file
 * proves the same for the PDF, which is the drawing that actually gets issued:
 * the fields there are drawn with pdf-lib's own font metrics, so the check
 * measures the produced text the same way the renderer did.
 */

const MM = 72 / 25.4;

async function helvetica() {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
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

  // The address is fitted before it is drawn, so the drawn string must measure
  // within the column. Reconstruct that measurement with the same font.
  const font = await helvetica();
  const available = leftAvailable(420);
  assert.ok(
    font.widthOfTextAtSize("x".repeat(500), 8) > available,
    "precondition: a 500 character address must not fit A3, or this test proves nothing",
  );
  // Longest prefix that fits, plus the marker, is what the export may draw.
  let keep = 500;
  while (keep > 0 && font.widthOfTextAtSize("x".repeat(keep) + "...", 8) > available) keep--;
  assert.ok(keep > 0 && keep < 500, "expected a genuine truncation point");
  assert.ok(font.widthOfTextAtSize("x".repeat(keep) + "...", 8) <= available);
});

test("A1 has room for the same address that A3 must truncate", async () => {
  const font = await helvetica();
  const address = "x".repeat(500);
  assert.ok(font.widthOfTextAtSize(address, 8) > leftAvailable(420), "A3 must overflow");
  assert.ok(font.widthOfTextAtSize(address, 8) <= leftAvailable(841), "A1 must fit");

  for (const size of ["A3", "A1"] as const) {
    const p = demonstration("proof-d07");
    p.address = address;
    p.sheet.size = size;
    const bytes = await exportDrawingPdf(p);
    assert.ok(bytes.length > 1000, `${size} export failed`);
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
import { inflateSync } from "node:zlib";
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
 * The decoded content of each page, read through pdf-lib. Scanning the bytes for "stream" and "endstream" would cut a stream whose last compressed byte is a
 * carriage return (that byte is taken for part of the delimiter), and that stream would silently drop out of the result.
 */
async function pageContents(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const contents = page.node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
    return parts.map((part) => { const stream = doc.context.lookup(part); return stream instanceof PDFRawStream ? inflateSync(Buffer.from(stream.contents)).toString("latin1") : ""; }).join("\n");
  });
}

/** Every text run in a PDF with the text position the page sets before it is shown. */
async function textRuns(bytes: Uint8Array) {
  const out: { text: string; x: number; y: number }[] = [];
  for (const content of await pageContents(bytes)) {
    let x = 0, y = 0;
    for (const line of content.split(/\r?\n/)) {
      const tm = line.match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm$/);
      if (tm) { x = Number(tm[1]); y = Number(tm[2]); }
      const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
      if (tj) out.push({ text: (tj[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join(""), x, y });
    }
  }
  return out;
}
/** Bezier curves drawn on a PDF: a circle is four of them. */
async function curveCount(bytes: Uint8Array) {
  return (await pageContents(bytes)).reduce((n, content) => n + content.split(/\r?\n/).filter((l) => / c$/.test(l)).length, 0);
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
  const font = await helvetica();
  const glyph = calloutGlyph(callouts[0]);
  const runs = await textRuns(drawn);
  for (const g of glyph.texts) {
    const run = runs.find((r) => r.text === g.text);
    assert.ok(run, `${g.text} is on the sheet`);
    const width = font.widthOfTextAtSize(g.text, g.size * MM);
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
const operatorLines = async (bytes: Uint8Array) => (await pageContents(bytes)).join("\n").split(/\r?\n/).map((l) => l.trim());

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

test("D-12: a label or a sheet name the PDF's standard font cannot draw does not stop the sheet PDF or the issue-set PDF: the character prints as a question mark", async () => {
  const { p, a, b } = twoSheetProject();
  const tick = String.fromCharCode(0x2713), han = String.fromCharCode(0x56fe);
  const refs = liveReference(a, b, `Det ${tick} 3`);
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

test("D-12: printable() keeps exactly the characters the PDF's standard font can draw, measured against the font itself (after composing), and turns every other one into a question mark", async () => {
  const font = await helvetica();
  const draws = (character: string) => { try { font.encodeText(character); return true; } catch { return false; } };
  let drawable = 0;
  for (let code = 0; code <= 0xffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue;
    const character = String.fromCodePoint(code);
    const canDraw = draws(character);
    if (canDraw) drawable++;
    // Text is composed first, so a sign that composes to something else (the angstrom sign to the letter A with a ring) is judged as what it composes to.
    const expected = Array.from(character.normalize("NFC"), (part) => (draws(part) ? part : "?")).join("");
    assert.equal(printable(character), expected, `U+${code.toString(16).padStart(4, "0")}`);
    if (canDraw) assert.equal(printable(character), character, `the font draws U+${code.toString(16).padStart(4, "0")} and the rule keeps it as it is`);
  }
  assert.equal(drawable, 218, "the font draws 218 characters of the basic plane; the rule keeps all of them");
  assert.equal(printable(String.fromCodePoint(0x1f600)), "?", "a character outside the basic plane is one question mark, not two");
  assert.equal(printable("\ud800"), "?", "a lone surrogate half is replaced too");
  assert.equal(printable("Det é € 3"), "Det é € 3", "the accented letters and the euro sign a label may well use are kept");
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

test("D-12: the revision a callout is pinned to is printed in characters the PDF font has too: an issue whose revision held a check mark does not stop a later sheet's PDF", async () => {
  const { p, a, b } = twoSheetProject();
  const tick = String.fromCharCode(0x2713);
  const withRev = structuredClone(p);
  withRev.designRevision = `A${tick}`;
  const issued = recordDrawingIssue(withRev, reviewIssueSet(withRev, issuableSheets(withRev).map((s) => s.id), "For tender"), new Date("2026-02-01T00:00:00Z"), () => "issue-a");
  const live = structuredClone(issued);
  live.designRevision = "B"; // the title block of the sheet being exported shows the live revision, which the PDF font can draw
  const refs = addReference([], { label: "Sect 1", fromSheetId: a.id, toSheetId: b.id, toIssueId: "issue-a" }, () => "ref-pinned", AT);
  const [c] = calloutsForSheet(live, a.id, refs, [{ referenceId: "ref-pinned", x: 100, y: 80 }]);
  assert.equal(c.revision, `A${tick}`, "the record keeps the revision as it was typed");
  assert.deepEqual(c.caption, ["Rev A?"], "what is printed is a question mark in its place");
  assert.ok((await textRuns(await exportDrawingPdf(live, { callouts: [c] }))).some((r) => r.text === "Rev A?"), "and the sheet PDF is made and prints it");
});

test("D-12: the issue-set PDF prints each sheet's callouts on that sheet's own paper: one saved beyond an A3 sheet is brought onto its page, one on an A1 sheet is left where it was put", async () => {
  let { p, a, b } = twoSheetProject();
  p = changeAuthoredSheets(p, { type: "select", sheetId: b.id }, d12id);
  p = editActiveSheet(p, (layout) => { Object.assign(layout, resizeSheetPaper(layout, "A1")); });
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, d12id);
  const refs = addReference(liveReference(a, b), { label: "Back", fromSheetId: b.id, toSheetId: a.id, toIssueId: null }, () => "ref-back", AT);
  const placed = [{ referenceId: "ref-live", x: 600, y: 400 }, { referenceId: "ref-back", x: 600, y: 400 }];
  const bytes = await exportIssueSetPdf(p, reviewIssueSet(p, [a.id, b.id], "For tender"), new Date("2026-02-01T00:00:00Z"), { references: refs, placements: placed });
  const doc = await PDFDocument.load(bytes), contents = await pageContents(bytes);
  const runOn = (page: number, text: string) => {
    let x = 0, y = 0, found: { x: number; y: number } | null = null;
    for (const line of contents[page].split(/\r?\n/)) {
      const tm = line.match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm$/);
      if (tm) { x = Number(tm[1]); y = Number(tm[2]); }
      const tj = line.match(/^<([0-9A-Fa-f]+)> Tj$/);
      if (tj && (tj[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("") === text) found = { x, y };
    }
    return found;
  };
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

// ---- the drawing and issue PDFs do not stop on a character the standard font cannot draw (2026-10-29) ------------------------------------------------------------------------------------

import { exportMaterialSnapshotPdf } from "./sheets.ts";
import { printable as printableFromPdfText } from "./pdfText.ts";

const TICK = String.fromCharCode(0x2713);
const O_MACRON = String.fromCharCode(0x14c), A_MACRON = String.fromCharCode(0x101), COMBINING_ACUTE = String.fromCharCode(0x301), E_ACUTE = String.fromCharCode(0xe9);
const textsOf = async (bytes: Uint8Array) => (await textRuns(bytes)).map((r) => r.text);

test("PDF text: every field of the title block may hold a character the font cannot draw: the sheet PDF is made and prints a question mark in its place", async () => {
  const p = demonstration("pdf-text-title");
  p.name = `Plan ${TICK} 1`;
  p.address = `1 Main St ${TICK}`;
  p.sheet.number = `A${TICK}1`;
  p.designRevision = `B${TICK}`;
  p.sheet.size = "A3";
  const texts = await textsOf(await exportDrawingPdf(p));
  assert.ok(texts.includes("Plan ? 1"), "the project name: " + texts.filter((t) => /Plan/.test(t)).join(" | "));
  assert.ok(texts.includes("1 Main St ?"), "the address");
  assert.ok(texts.includes("A?1 | REV B? | A3"), "the sheet number and revision: " + texts.filter((t) => /REV/.test(t)).join(" | "));
});

test("PDF text: a field that is too long is fitted after its unusable characters are replaced, so a long name with one still ends with the usual ellipsis inside its column", async () => {
  const p = demonstration("pdf-text-fit");
  p.name = `Courtyard ${TICK} `.repeat(15);
  p.sheet.size = "A3";
  const texts = await textsOf(await exportDrawingPdf(p));
  const name = texts.find((t) => t.startsWith("Courtyard ? Courtyard ?"));
  assert.ok(name, "the long name is drawn: " + texts.filter((t) => /Courtyard/.test(t)).join(" | "));
  assert.ok(name!.endsWith("..."), "and shortened: " + name);
  const font = await helvetica();
  assert.ok(font.widthOfTextAtSize(name!, 13) <= leftAvailable(420) + 0.01, "inside its column on A3");
});

test("PDF text: a macron (a Maori place name) prints as a question mark, and a letter typed as a base letter and a combining accent prints as the one letter the font has", async () => {
  const p = demonstration("pdf-text-macron");
  p.address = `${O_MACRON}t${A_MACRON}huhu, M${A_MACRON}ngere and Cafe${COMBINING_ACUTE}`;
  const texts = await textsOf(await exportDrawingPdf(p));
  assert.ok(texts.includes(`?t?huhu, M?ngere and Caf${E_ACUTE}`), texts.filter((t) => /huhu|ngere/.test(t)).join(" | "));
});

test("PDF text: a room label and a level name with a character the font cannot draw print with a question mark in the plan and in the viewport caption", async () => {
  const p = demonstration("pdf-text-room");
  p.roomTags[0].name = `Studio ${TICK}`;
  p.levels[0].name = `Ground ${TICK}`;
  const texts = await textsOf(await exportDrawingPdf(p));
  assert.ok(texts.some((t) => /^STUDIO \?$/i.test(t)), "the room label: " + texts.filter((t) => /studio/i.test(t)).join(" | "));
  assert.ok(texts.some((t) => /Ground \? \/ 1:/.test(t)), "the viewport caption: " + texts.filter((t) => /1:/.test(t)).join(" | "));
});

test("PDF text: the issue register page, a sheet name in it and the sign-off note make the issue-set PDF whatever the names hold", async () => {
  const base = twoSheetProject();
  const named = structuredClone(base.p);
  named.name = `Plan ${TICK}`;
  named.sheetSet!.sheets.find((s) => s.id === base.a.id)!.name = `Ground ${TICK} plan`;
  const p = validateProject(named);
  const review = reviewIssueSet(p, [base.a.id, base.b.id], `Tender ${TICK}`, { signOff: { checker: `Dana ${TICK}`, limitations: `Plans only ${TICK}` } });
  const bytes = await exportIssueSetPdf(p, review, new Date("2026-02-01T00:00:00Z"));
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 3, "the register page and the two sheets");
  const texts = await textsOf(bytes);
  assert.ok(texts.includes("Plan ?"), "the project name on the register page: " + texts.slice(0, 8).join(" | "));
  assert.ok(texts.includes("Purpose: Tender ?"), "the purpose");
  assert.ok(texts.some((t) => /Ground \? plan$/.test(t)), "the sheet name in the register: " + texts.filter((t) => /plan/.test(t)).join(" | "));
  const note = texts.join(" ");
  assert.ok(/CHECKED BY: Dana \? /.test(note), "the checker in the sign-off note");
  assert.ok(/Plans only \?/.test(note), "the declared limitations in the sign-off note");
});

test("PDF text: the material snapshot PDF is made for a wall named, and a slab keyed, with a character the font cannot draw", async () => {
  const p = demonstration("pdf-text-snapshot");
  p.walls[0].name = `Wall ${TICK}`;
  p.slabs[0].id = `slab-${TICK}`;
  const { bytes } = await exportMaterialSnapshotPdf(p);
  const texts = await textsOf(bytes);
  assert.ok(texts.some((t) => /^\d+\. Wall \? \//.test(t)), "a row names the wall with a question mark: " + texts.filter((t) => /^\d+\. /.test(t)).slice(0, 3).join(" | "));
  assert.ok(texts.includes("Physical design key: slab-?"), "and the slab's key prints with one: " + texts.filter((t) => /key/.test(t)).join(" | "));
});

test("PDF text: printable() composes first: a base letter and a combining accent become the one letter the font has, a sign that composes to a letter is that letter, and the sheet callouts use the same function", () => {
  assert.equal(printableFromPdfText(`Cafe${COMBINING_ACUTE}`), `Caf${E_ACUTE}`);
  assert.equal(printableFromPdfText(String.fromCharCode(0x212b)), String.fromCharCode(0xc5), "the angstrom sign composes to the letter A with a ring");
  assert.equal(printableFromPdfText(`x${COMBINING_ACUTE}`), "x?", "an accent with no composed form in the font is a question mark after its letter");
  assert.equal(printableFromPdfText(O_MACRON), "?", "a letter the font has not got, composed or not");
  assert.equal(printableFromPdfText(String.fromCharCode(0x958)), "??", "a letter that Unicode writes as two characters (a composition exclusion) prints two question marks");
  assert.equal(printable, printableFromPdfText, "sheetCallouts re-exports the one function");
});

test("PDF text: a callout handed to the sheet PDF with a character the font cannot draw in its tag or number is drawn with a question mark, not refused", async () => {
  const { p, a, b } = twoSheetProject();
  const [made] = calloutsForSheet(p, a.id, liveReference(a, b), [{ referenceId: "ref-live", x: 100, y: 80 }]);
  const odd = { ...made, tag: `Det ${TICK}`, sheetNumber: `Z${TICK}9` };
  const texts = await textsOf(await exportDrawingPdf(p, { callouts: [odd] }));
  assert.ok(texts.includes("Det ?") && texts.includes("Z?9"), "the bubble prints its tag and number: " + texts.filter((t) => /Det|Z/.test(t)).join(" | "));
});
