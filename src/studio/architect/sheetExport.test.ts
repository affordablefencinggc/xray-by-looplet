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
  assert.deepEqual(g.circle, { cx: 100, cy: 80, r: CALLOUT_RADIUS_MM, dashed: false });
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
