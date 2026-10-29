import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { demonstration } from "./model.ts";
import { authoredSheets, changeAuthoredSheets } from "./authoredSheetSet.ts";
import { reviewIssueSet } from "./issueSet.ts";
import { addReference, type SheetReference } from "./sheetReferenceRules.ts";
import { CALLOUT_RADIUS_MM, calloutGlyph, calloutsForSheet } from "./sheetCallouts.ts";
import { CALLOUT_PLACEMENT_LIMIT, placeCallout, type CalloutPlacement } from "./sheetCalloutPlacements.ts";
import { FOOTPRINT_HEIGHT_MM, FOOTPRINT_WIDTH_MM, calloutLimits } from "./sheetCalloutGeometry.ts";
import { overlaps, shiftNote, spaceCallouts, type Spot } from "./sheetCalloutSpacing.ts";
import { exportDrawingPdf, exportIssueSetPdf } from "./sheets.ts";
import { pdfAllTextRuns } from "./pdfTestReader.ts";

/**
 * D-12: no two callouts print on top of each other. Where a callout is placed stays in the design exactly as it was clicked; where it prints (on the paper preview, in the
 * sheet PDF and in the links of an issue set, which all take their callouts from calloutsForSheet) is the nearest place that is clear of the callouts placed before it.
 */
const A3 = [420, 297] as const, A4 = [297, 210] as const, MM = 72 / 25.4;
const at = (x: number, y: number): Spot => ({ x, y });
const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y;
const printed = (spots: Spot[], paper: readonly [number, number] = A3) => spaceCallouts(spots, paper).map((s) => [s.x, s.y, s.moved ? "moved" : s.crowded ? "crowded" : "kept"]);
/** A pseudo-random generator that gives the same numbers every run. */
function seeded(seed: number) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

test("D-12 spacing: callouts that have room print exactly where they were placed, and footprints that only touch are not an overlap", () => {
  assert.deepEqual([FOOTPRINT_WIDTH_MM, FOOTPRINT_HEIGHT_MM], [20, 18], "the room a callout keeps: 20 mm across, 18 mm from the top of the bubble to below its last caption line");
  assert.equal(overlaps(at(0, 0), at(19.99, 0)), true);
  assert.equal(overlaps(at(0, 0), at(20, 0)), false, "side by side at exactly 20 mm: they touch, they do not overlap");
  assert.equal(overlaps(at(0, 0), at(0, 17.99)), true);
  assert.equal(overlaps(at(0, 0), at(0, 18)), false, "one above the other at exactly 18 mm");
  assert.equal(overlaps(at(0, 0), at(19.99, 17.99)), true, "close in both directions");
  assert.equal(overlaps(at(0, 0), at(20, 17.99)), false, "clear in one direction is clear");
  const grid = [at(100, 100), at(120, 100), at(100, 118), at(120, 118), at(250, 200), at(14, 14)];
  assert.deepEqual(spaceCallouts(grid, A3), grid.map((s) => ({ ...s, moved: false, crowded: false })), "every one stays where it was placed");
  assert.deepEqual(spaceCallouts([], A3), []);
});

test("D-12 spacing: a callout that would print on top of one placed before it prints at the nearest clear place; the first keeps its place and the same places always give the same result", () => {
  assert.deepEqual(printed([at(100, 100), at(100, 100)]), [[100, 100, "kept"], [100, 118, "moved"]], "on the same spot: the later one goes 18 mm lower, the nearest clear place (the tie with 18 mm higher goes to the foot of the paper)");
  assert.deepEqual(printed([at(100, 100), at(100, 100), at(100, 100)]), [[100, 100, "kept"], [100, 118, "moved"], [100, 82, "moved"]], "the third takes the nearest place clear of both");
  assert.deepEqual(printed([at(100, 100), at(119.9, 100)]), [[100, 100, "kept"], [120, 100, "moved"]], "0.1 mm inside the footprint: 0.1 mm further right is clear");
  assert.deepEqual(printed([at(100, 100), at(105, 112)]), [[100, 100, "kept"], [105, 118, "moved"]], "6 mm lower is nearer than 15 mm to the right");
  assert.deepEqual(printed([at(100, 100), at(114, 100)]), [[100, 100, "kept"], [120, 100, "moved"]], "6 mm to the right is nearer than 18 mm down");
  // 79.6 + 18 and 79.6 - 18 are 18.000000000000014 and 17.999999999999993 from 79.6 in floating point: it is still a tie, and the tie goes to the foot of the paper.
  assert.deepEqual(printed([at(99.6, 79.6), at(99.6, 79.6)]), [[99.6, 79.6, "kept"], [99.6, 97.6, "moved"]], "a tie is a tie whatever the rounding of the sums");
  assert.deepEqual(printed([at(99.9, 79.5), at(99.9, 79.5)]), [[99.9, 79.5, "kept"], [99.9, 97.5, "moved"]]);
  assert.deepEqual(printed([at(33.3, 66.7), at(33.3, 66.7)]), [[33.3, 66.7, "kept"], [33.3, 84.7, "moved"]]);
  assert.deepEqual(printed([at(100, 100), at(100, 100), at(100, 100)]), printed([at(100, 100), at(100, 100), at(100, 100)]), "the same places, the same result");
  // The order is the order they were placed: the first keeps its place, whichever it is.
  const a = at(100, 100), b = at(105, 100);
  assert.deepEqual(printed([a, b]), [[100, 100, "kept"], [120, 100, "moved"]]);
  assert.deepEqual(printed([b, a]), [[105, 100, "kept"], [85, 100, "moved"]], "placed the other way round, the other one gives way");
  // Boxed in above and below, a callout goes sideways: 20 mm either way is the same distance, and the tie goes to the left.
  assert.deepEqual(printed([at(100, 100), at(100, 118), at(100, 82), at(100, 100)]), [[100, 100, "kept"], [100, 118, "kept"], [100, 82, "kept"], [80, 100, "moved"]]);
  // The input is not changed, and a kept callout is the very place that was given.
  const input = [at(10 + 90, 100), at(100, 100)];
  const copy = structuredClone(input);
  spaceCallouts(input, A3);
  assert.deepEqual(input, copy);
});

test("D-12 spacing: the nearest clear place is the nearest, nothing printed overlaps another or leaves the frame, and a callout that has room never moves (seeded layouts on A3 and A4 against a 0.5 mm grid)", () => {
  let moved = 0;
  for (const paper of [A3, A4]) {
    const limits = calloutLimits(paper);
    for (let trial = 0; trial < 14; trial++) {
      const random = seeded(1000 * paper[0] + trial + 1), n = 2 + Math.floor(random() * 7);
      const centre = at(limits.minX + 40 + random() * 60, limits.minY + 30 + random() * 40);
      const spots = Array.from({ length: n }, () => at(Math.round((centre.x + (random() - 0.5) * 50) * 10) / 10, Math.round((centre.y + (random() - 0.5) * 40) * 10) / 10));
      const out = spaceCallouts(spots, paper);
      for (const [i, o] of out.entries()) {
        assert.ok(o.x >= limits.minX && o.x <= limits.maxX && o.y >= limits.minY && o.y <= limits.maxY, `trial ${trial}: callout ${i} is inside the frame, above the title block`);
        for (let j = 0; j < i; j++) assert.equal(overlaps(o, out[j]), false, `trial ${trial}: callouts ${i} and ${j} do not overlap`);
        if (!o.moved) assert.ok(same(o, spots[i]), `trial ${trial}: callout ${i} had room and stayed where it was placed`);
        else {
          moved++;
          // Every place of a 0.5 mm grid round the callout that is clear of the ones before it is no nearer than the place it was given.
          let best = Infinity;
          for (let x = spots[i].x - 45; x <= spots[i].x + 45; x += 0.5) for (let y = spots[i].y - 45; y <= spots[i].y + 45; y += 0.5) {
            if (x < limits.minX || x > limits.maxX || y < limits.minY || y > limits.maxY || out.slice(0, i).some((f) => overlaps(at(x, y), f))) continue;
            best = Math.min(best, Math.hypot(x - spots[i].x, y - spots[i].y));
          }
          assert.ok(Math.hypot(o.x - spots[i].x, o.y - spots[i].y) <= best + 1e-6, `trial ${trial}: callout ${i} is at the nearest clear place (grid best ${best.toFixed(2)} mm)`);
        }
      }
    }
  }
  assert.ok(moved >= 30, `the layouts made callouts move often enough to be a test (${moved})`);
});

test("D-12 spacing: a callout near the lowest place goes up and never down into the title block, and one at the edge of the frame stays inside it", () => {
  assert.deepEqual(printed([at(100, 243), at(100, 243)]), [[100, 243, "kept"], [100, 225, "moved"]], "the lowest place on A3 is y 243: the later callout goes 18 mm higher");
  assert.deepEqual(printed([at(14, 14), at(14, 14), at(14, 14), at(14, 14)]), [[14, 14, "kept"], [14, 32, "moved"], [34, 14, "moved"], [34, 32, "moved"]], "in the top-left corner the four callouts make a block, none outside the frame");
  assert.deepEqual(printed([at(406, 243), at(406, 243)]), [[406, 243, "kept"], [406, 225, "moved"]], "and at the bottom-right corner");
  assert.deepEqual(printed([at(14, 100), at(14, 118), at(14, 82), at(14, 100)]), [[14, 100, "kept"], [14, 118, "kept"], [14, 82, "kept"], [34, 100, "moved"]], "boxed in at the left edge it goes right, not out of the frame");
  assert.deepEqual(printed([at(406, 100), at(406, 118), at(406, 82), at(406, 100)]), [[406, 100, "kept"], [406, 118, "kept"], [406, 82, "kept"], [386, 100, "moved"]], "and at the right edge it goes left");
  assert.deepEqual(printed([at(100, 14), at(100, 14)]), [[100, 14, "kept"], [100, 32, "moved"]], "at the top edge it goes down, not off the paper");
});

test("D-12 spacing: when the paper has no room the callout prints where it was placed and says so, and the callouts before it are not disturbed", () => {
  // A 40 x 90 mm paper has room for one footprint between the frame and the title block.
  assert.deepEqual(printed([at(20, 20), at(20, 20), at(24, 22)], [40, 90]), [[20, 20, "kept"], [20, 20, "crowded"], [24, 22, "crowded"]]);
  // A4 holds about a hundred; the rest of two hundred on one spot are crowded, and every one that was given a place is clear of every other.
  const piled = spaceCallouts(Array.from({ length: 200 }, () => at(150, 80)), A4), placed = piled.filter((s) => !s.crowded);
  assert.ok(placed.length >= 90 && placed.length < 200, `${placed.length} found a place on A4`);
  for (let i = 0; i < placed.length; i++) for (let j = 0; j < i; j++) assert.equal(overlaps(placed[i], placed[j]), false);
  assert.ok(piled.filter((s) => s.crowded).every((s) => s.x === 150 && s.y === 80 && !s.moved), "a crowded callout stays where it was placed");
  // Piling up the most the design allows is quick: the sheet panel and the paper both work it out on every change.
  const started = performance.now();
  spaceCallouts(Array.from({ length: CALLOUT_PLACEMENT_LIMIT }, () => at(150, 80)), A3);
  assert.ok(performance.now() - started < 500, "200 callouts on one spot are placed in well under half a second");
});

// ---- the callouts of a sheet ------------------------------------------------------------------------------------------------------------------

let seq = 0;
const nextId = () => `spacing-${++seq}`;
const AT = () => "2026-01-01T00:00:00.000Z";
function twoSheets() {
  let p = demonstration("d12-spacing");
  p = changeAuthoredSheets(p, { type: "add" }, nextId);
  const [a, b] = authoredSheets(p).sheets;
  p = changeAuthoredSheets(p, { type: "select", sheetId: a.id }, nextId);
  return { p, a, b };
}
function references(a: { id: string }, b: { id: string }): SheetReference[] {
  let refs: SheetReference[] = [];
  refs = addReference(refs, { label: "Detail 3", fromSheetId: a.id, toSheetId: b.id, toIssueId: null }, () => "ref-one", AT);
  refs = addReference(refs, { label: "Detail 4", fromSheetId: a.id, toSheetId: b.id, toIssueId: null }, () => "ref-two", AT);
  refs = addReference(refs, { label: "Back", fromSheetId: b.id, toSheetId: a.id, toIssueId: null }, () => "ref-back", AT);
  return refs;
}
const onTheSameSpot: CalloutPlacement[] = [{ referenceId: "ref-one", x: 100, y: 80 }, { referenceId: "ref-two", x: 100, y: 80 }];

test("D-12 spacing: the callouts of a sheet print apart when they were placed together, keep where they were placed in the record, and are left as placed when no paper is given or they are on different sheets", () => {
  const { p, a, b } = twoSheets(), refs = references(a, b);
  const [one, two] = calloutsForSheet(p, a.id, refs, onTheSameSpot, undefined, A3);
  assert.deepEqual([one.x, one.y, one.placedAt], [100, 80, undefined], "the first stays where it was placed");
  assert.deepEqual([two.x, two.y, two.placedAt], [100, 98, { x: 100, y: 80 }], "the second prints 18 mm lower and records where it was placed");
  assert.equal(two.crowded, undefined);
  const [g1, g2] = [calloutGlyph(one), calloutGlyph(two)];
  assert.ok(Math.hypot(g1.circle.cx - g2.circle.cx, g1.circle.cy - g2.circle.cy) >= 2 * CALLOUT_RADIUS_MM, "the two bubbles do not touch");
  const bottomOfOne = Math.max(...g1.texts.map((t) => t.y)), topOfTwo = g2.circle.cy - g2.circle.r;
  assert.ok(bottomOfOne < topOfTwo, `the first one's last caption line (${bottomOfOne} mm) is above the second one's bubble (${topOfTwo} mm)`);
  // Without a paper nothing is moved: the callouts are as placed.
  assert.deepEqual(calloutsForSheet(p, a.id, refs, onTheSameSpot).map((c) => [c.x, c.y, c.placedAt]), [[100, 80, undefined], [100, 80, undefined]]);
  // A callout on another sheet is not a neighbour.
  const there = calloutsForSheet(p, b.id, refs, [...onTheSameSpot, { referenceId: "ref-back", x: 100, y: 80 }], undefined, A3);
  assert.deepEqual(there.map((c) => [c.referenceId, c.x, c.y, c.placedAt]), [["ref-back", 100, 80, undefined]]);
  // A callout whose reference is gone takes no room.
  const gone = calloutsForSheet(p, a.id, refs.filter((r) => r.id !== "ref-one"), onTheSameSpot, undefined, A3);
  assert.deepEqual(gone.map((c) => [c.referenceId, c.x, c.y, c.placedAt]), [["ref-two", 100, 80, undefined]], "the one that is left stays where it was placed");
  // On a paper with no room for a second footprint (a frame 12 mm across and 2 mm deep), the second prints on top of the first and says so.
  const tiny = calloutsForSheet(p, a.id, refs, onTheSameSpot, undefined, [40, 70]);
  assert.deepEqual(tiny.map((c) => [c.x, c.y, c.crowded, c.placedAt]), [[26, 16, undefined, undefined], [26, 16, true, undefined]], "both are brought inside the small frame; there is no clear place for the second");
});

test("D-12 spacing: placing a callout again puts it last in the list, so it is the one that gives way; the limit still counts only new callouts", () => {
  const list: CalloutPlacement[] = [{ referenceId: "r1", x: 60, y: 60 }, { referenceId: "r2", x: 100, y: 100 }, { referenceId: "r3", x: 200, y: 100 }];
  const moved = placeCallout(list, "r1", { x: 100, y: 100 }, A3);
  assert.deepEqual(moved.map((p) => [p.referenceId, p.x, p.y]), [["r2", 100, 100], ["r3", 200, 100], ["r1", 100, 100]], "r1 was moved onto r2 and is now last");
  assert.deepEqual(printed(moved), [[100, 100, "kept"], [200, 100, "kept"], [100, 118, "moved"]], "so r1, the one just placed, is the one that prints beside r2");
  assert.deepEqual(placeCallout([{ referenceId: "r1", x: 60, y: 60 }], "r1", { x: 70, y: 70 }, A3), [{ referenceId: "r1", x: 70, y: 70 }], "a callout placed again is still one entry");
  const full = Array.from({ length: CALLOUT_PLACEMENT_LIMIT }, (_, i) => ({ referenceId: `r${i}`, x: 20 + i, y: 20 }));
  assert.equal(placeCallout(full, "r7", { x: 50, y: 50 }, A3).length, CALLOUT_PLACEMENT_LIMIT, "moving one of the 200 is allowed");
  assert.throws(() => placeCallout(full, "new", { x: 50, y: 50 }, A3), /maximum number/i, "a 201st is not");
});

test("D-12 spacing: the sheet panel says how far and which way a callout prints from where it was placed", () => {
  assert.equal(shiftNote(at(100, 100), at(100, 118)), "Printed 18 mm lower than where it was placed, to keep clear of another callout.");
  assert.equal(shiftNote(at(100, 100), at(100, 82)), "Printed 18 mm higher than where it was placed, to keep clear of another callout.");
  assert.equal(shiftNote(at(100, 100), at(120, 100)), "Printed 20 mm further right than where it was placed, to keep clear of another callout.");
  assert.equal(shiftNote(at(100, 100), at(79.5, 96.2)), "Printed 3.8 mm higher and 20.5 mm further left than where it was placed, to keep clear of another callout.");
  assert.equal(shiftNote(at(100, 100), at(100.04, 100)), "Printed a fraction of a millimetre from where it was placed, to keep clear of another callout.");
});

// ---- the PDFs -----------------------------------------------------------------------------------------------------------------------------------

test("D-12 spacing: the sheet PDF and the issue-set PDF print the second callout beside the first, and the link over each is where its bubble is printed", async () => {
  const { p, a, b } = twoSheets(), refs = references(a, b);
  const callouts = calloutsForSheet(p, a.id, refs, onTheSameSpot, undefined, A3);
  // The sheet PDF: the tag of each bubble is drawn 1.3 mm above its centre, so the tags are 18 mm apart.
  const sheet = (await pdfAllTextRuns(await exportDrawingPdf(p, { callouts }))).filter((r) => r.text === "Detail 3" || r.text === "Detail 4");
  assert.equal(sheet.length, 2);
  const tagY = (text: string) => sheet.find((r) => r.text === text)!.y, tagX = (text: string) => sheet.find((r) => r.text === text)!.x;
  assert.ok(Math.abs((tagY("Detail 3") - tagY("Detail 4")) - 18 * MM) < 0.05, `the tags are 18 mm apart: ${(tagY("Detail 3") - tagY("Detail 4")) / MM} mm`);
  assert.ok(Math.abs(tagY("Detail 3") - (297 - 80 + 1.3) * MM) < 0.05, "the first is where it was placed");
  assert.ok(Math.abs(tagX("Detail 3") - tagX("Detail 4")) < 0.05, "and the second is straight below it, not beside it");

  // The issue-set PDF: the same two callouts on sheet A; each is a link to sheet B whose box is over its own bubble.
  const bytes = await exportIssueSetPdf(p, reviewIssueSet(p, [a.id, b.id], "For tender"), new Date("2026-02-01T00:00:00Z"), { references: refs, placements: onTheSameSpot });
  const runs = await pdfAllTextRuns(bytes), page = runs.find((r) => r.text === "Detail 3")!.page;
  assert.equal(runs.find((r) => r.text === "Detail 4")!.page, page, "both on the page of sheet A");
  const doc = await PDFDocument.load(bytes), annots = doc.getPage(page).node.Annots();
  assert.ok(annots && annots.size() === 2, `two links on the page (${annots?.size()})`);
  const rects = Array.from({ length: annots!.size() }, (_, i) => annots!.lookup(i, PDFDict).lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString())));
  const centreY = (r: number[]) => (r[1] + r[3]) / 2, centreX = (r: number[]) => (r[0] + r[2]) / 2;
  const [upper, lower] = [...rects].sort((x, y) => centreY(y) - centreY(x));
  assert.ok(Math.abs(centreY(upper) - (297 - 80) * MM) < 0.1 && Math.abs(centreX(upper) - 100 * MM) < 0.1, `the first link is over the bubble placed at 100, 80: ${JSON.stringify(upper)}`);
  assert.ok(Math.abs(centreY(lower) - (297 - 98) * MM) < 0.1 && Math.abs(centreX(lower) - 100 * MM) < 0.1, `the second link is over the bubble printed at 100, 98: ${JSON.stringify(lower)}`);
  assert.ok(upper[1] >= lower[3], "the two link boxes do not overlap");
});
