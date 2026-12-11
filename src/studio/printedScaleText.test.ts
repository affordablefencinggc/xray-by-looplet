import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { printedScaleFoundNote, printedScalesIn } from "./printedScaleText.ts";

test("scales written on a sheet are found, the most frequent first, and look-alikes are not scales", () => {
  assert.deepEqual(printedScalesIn("GROUND FLOOR PLAN  SCALE 1:100 @ A3"), [{ denominator: 100, count: 1 }]);
  assert.deepEqual(printedScalesIn("SITE 1 : 200   FLOOR 1:50   SECTION 1:50   DETAIL 1:5"), [{ denominator: 50, count: 2 }, { denominator: 5, count: 1 }, { denominator: 200, count: 1 }]);
  // Times, ratios that are not 1:n, decimals, 1:1 and out-of-range denominators are not printed scales.
  for (const text of ["Meeting at 11:30", "Ratio 2:100", "Level 1:1", "Plot 1:0.5", "Ref 21:50", "Scale 1:100000000", "1:100:5", "http://x/1:100/y", ""]) assert.deepEqual(printedScalesIn(text), [], text);
});

test("the note says where the number in the field came from, or that nothing was found", () => {
  assert.equal(printedScaleFoundNote([]), "No scale text was found on this sheet. Type the ratio printed on the drawing.");
  assert.equal(printedScaleFoundNote([{ denominator: 100, count: 1 }]), "Scale text found on this sheet: 1:100. It is in the field; check it against the drawing, then apply it.");
  assert.equal(printedScaleFoundNote([{ denominator: 50, count: 2 }, { denominator: 5, count: 1 }]), "Scale text found on this sheet: 1:50, 1:5. The field has 1:50, the one printed most; check it against the drawing.");
  // #259: nothing is pre-filled when two or more scales are printed, so the note must not say the field has a number.
  assert.equal(printedScaleFoundNote([{ denominator: 75, count: 1 }, { denominator: 325, count: 1 }], false),
    "Scale text found on this sheet: 1:75, 1:325. Nothing is in the field yet: pick the scale of the view you are about to measure, or type the ratio printed on the drawing.");
  const card = readFileSync(new URL("./PrintedScaleAction.tsx", import.meta.url), "utf8");
  assert.match(card, /printedScaleFoundNote\(found\.scales, ratio\.trim\(\)\.length > 0\)/);
});

test("the Apply printed scale card reads the sheet, fills the field, names what it found, and says why the button is off", () => {
  const source = readFileSync(new URL("./PrintedScaleAction.tsx", import.meta.url), "utf8");
  assert.match(source, /readSheetScales\(source, s\.sheet\)/);
  // #249: a single printed scale is pre-filled; with two or more distinct scales nothing is pre-filled.
  assert.match(source, /if \(scales\[0\] && distinctFound\.size <= 1\) setRatio\(String\(scales\[0\]\.denominator\)\)/);
  assert.match(source, /data-testid="printed-scale-multiple"/);
  assert.match(source, /data-testid="printed-scale-found"/);
  assert.match(source, /data-testid="printed-scale-needs-ratio"/);
  assert.match(source, /disabled=\{needsRatio\}/);
  // The scale is applied only by the person's click: reading the sheet never calls apply.
  assert.equal((source.match(/applyPrintedSheetScale/g) ?? []).length, 1);
});

// U-11 delivery 3: an imperial scale printed on a sheet is found too, and named as printed with its ratio.
test("imperial scales printed on a sheet are found as ratios: 1/4\" = 1'-0\" is 1:48", () => {
  assert.deepEqual(printedScalesIn("FLOOR PLAN  SCALE: 1/4\" = 1'-0\""), [{ denominator: 48, count: 1, printed: "1/4\" = 1'-0\"" }]);
  assert.deepEqual(printedScalesIn("SITE PLAN 1\" = 20'-0\"   DETAIL 3/4\"=1'-0\"   ELEVATION 1/4\" = 1'-0\"  SECTION 1/4\" = 1'-0\""),
    [{ denominator: 48, count: 2, printed: "1/4\" = 1'-0\"" }, { denominator: 16, count: 1, printed: "3/4\"=1'-0\"" }, { denominator: 240, count: 1, printed: "1\" = 20'-0\"" }]);
  // Metric and imperial on one sheet: each is kept with its own count.
  assert.deepEqual(printedScalesIn("1:100 and 1/8\" = 1'-0\""), [{ denominator: 96, count: 1, printed: "1/8\" = 1'-0\"" }, { denominator: 100, count: 1 }]);
  assert.equal(printedScaleFoundNote([{ denominator: 48, count: 1, printed: "1/4\" = 1'-0\"" }]),
    "Scale text found on this sheet: 1/4\" = 1'-0\" (1:48). It is in the field; check it against the drawing, then apply it.");
});

test("the ratio field reads 1:n and imperial scales as well as a plain number, and says what an imperial one reads as", () => {
  const source = readFileSync(new URL("./PrintedScaleAction.tsx", import.meta.url), "utf8");
  assert.match(source, /readPrintedScale\(ratio\)/);
  assert.match(source, /data-testid="printed-scale-reads-as"/);
});

test("typographic feet and inch marks in PDF text are read as ' and \"", () => {
  assert.deepEqual(printedScalesIn("SCALE: 1/4″ = 1′-0″"), [{ denominator: 48, count: 1, printed: "1/4\" = 1'-0\"" }]);
});
