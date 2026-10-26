import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseWallThickness, strokedWallsNote, wallThicknessHint } from "./wallThickness.ts";

test("a typed wall thickness is a plain number from 60 to 400 mm and nothing else", () => {
  for (const [text, value] of [["212", 212], ["60", 60], ["400", 400], [" 212 ", 212], ["212.5", 212.5], ["99.99", 99.99], ["060", 60]] as const)
    assert.equal(parseWallThickness(text), value, text);
  for (const text of ["", "  ", "59", "59.99", "401", "400.01", "abc", "2e2", "-5", "212.555", "1,5", "212 mm", "0x40", "1000", "２１２"])
    assert.equal(parseWallThickness(text), null, JSON.stringify(text));
});

test("the hint offers the drawn line weight as something to check, and says so when there is none", () => {
  const offered = wallThicknessHint(212);
  assert.match(offered, /drawn about 212 mm wide at the sheet's scale/);
  assert.match(offered, /not always the wall thickness, so check it/);
  assert.match(wallThicknessHint(null), /hairlines or very heavy, so they do not say how thick the walls are/);
  assert.doesNotMatch(wallThicknessHint(null), /\d+ mm wide/);
});

test("the note under a model built from single lines says what it rests on", () => {
  const note = strokedWallsNote(150);
  assert.match(note, /Built from single lines with the 150 mm wall thickness you typed/);
  assert.match(note, /every long straight line on the sheet counts as a wall/);
});

test("the viewer asks once, keeps looking for the plan sheet, sends the answer and runs the trace again when it changes", () => {
  const source = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /if \(!\(cause instanceof PlanTraceNeedsWallThickness\)\) markDiscovered\(\);/, "asking is not an answer about the sheet, so discovery is not used up");
  assert.match(source, /if \(cause instanceof PlanTraceNeedsWallThickness\) setThicknessAsk\(cause\);/);
  assert.match(source, /lockedTraceScales\(useStudio\.getState\(\)\.job\.calibrations\),\s+wallThicknessMm,\s+floors,\s+\)\);/, "the typed thickness goes with the trace request");
  assert.match(source, /lockedScaleKey, wallThicknessMm, floorsKey\]\);/, "a changed thickness runs the trace again");
  assert.match(source, /typedThickness\.sha256 === source\.sha256/, "the answer belongs to this drawing only");
  assert.match(source, /cachedThickness\.current === wallThicknessMm/, "a trace built with one thickness never stands in for another");
  assert.match(source, /cachedThickness\.current = wallThicknessMm;/);
  assert.match(source, /setTracedWithThickness\(currentTrace\.scene\.summary\.readMode === "stroke" \? wallThicknessMm : undefined\)/, "the note describes the model on screen");
  assert.match(source, /readMode === "stroke"/, "a model built from single lines carries a note and a way to change the thickness");
});
