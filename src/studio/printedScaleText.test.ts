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
});

test("the Apply printed scale card reads the sheet, fills the field, names what it found, and says why the button is off", () => {
  const source = readFileSync(new URL("./PrintedScaleAction.tsx", import.meta.url), "utf8");
  assert.match(source, /readSheetScales\(source, s\.sheet\)/);
  assert.match(source, /if \(scales\[0\]\) setRatio\(String\(scales\[0\]\.denominator\)\)/);
  assert.match(source, /data-testid="printed-scale-found"/);
  assert.match(source, /data-testid="printed-scale-needs-ratio"/);
  assert.match(source, /disabled=\{needsRatio\}/);
  // The scale is applied only by the person's click: reading the sheet never calls apply.
  assert.equal((source.match(/applyPrintedSheetScale/g) ?? []).length, 1);
});
