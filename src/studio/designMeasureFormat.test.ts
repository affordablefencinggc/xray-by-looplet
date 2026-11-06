import assert from "node:assert/strict";
import test from "node:test";
import { designMeasurementAccuracyMm } from "./designMeasurement.ts";
import { DISPLAY_STEP_MM, formatAccuracyMm, formatMetres, statedAccuracyMm } from "./designMeasureFormat.ts";

// R-09: "Picked distance reports coordinates and units with known accuracy". The accuracy the report states has to hold for the figures a person
// READS, not only for the numbers behind them: a distance shown to the nearest millimetre can be 0.5 mm from the design, so a report that shows
// millimetres cannot claim 0.17 mm. The report shows 0.1 mm (the step the design's own vertices are rounded to) and states the bound plus half that
// step, rounded up.

test("R-09 format: lengths are written in metres to 0.1 mm, and never as a negative zero", () => {
  assert.equal(DISPLAY_STEP_MM, 0.1);
  assert.equal(formatMetres(8.786352999), "8.7864 m");
  assert.equal(formatMetres(2.71377), "2.7138 m");
  assert.equal(formatMetres(6.099999904632568), "6.1000 m", "a Float32 6.1 reads as 6.1");
  assert.equal(formatMetres(910), "910.0000 m");
  assert.equal(formatMetres(-5.8), "-5.8000 m");
  assert.equal(formatMetres(-0.00004), "0.0000 m");
  assert.equal(formatMetres(-0), "0.0000 m");
  assert.equal(formatMetres(0), "0.0000 m");
});

test("R-09 format: the stated accuracy is the bound plus half the display step, rounded up", () => {
  assert.equal(statedAccuracyMm(0.17392), 0.23, "a 9 m design: 0.1739 + 0.05 = 0.2239, up to 0.23");
  assert.equal(formatAccuracyMm(0.17392), "0.23");
  assert.equal(statedAccuracyMm(0.2595), 0.31, "a design 910 m across: 0.2595 + 0.05 = 0.3095, up to 0.31");
  assert.equal(formatAccuracyMm(3), "3.1", "from 1 mm up the statement is in tenths of a millimetre: 3 + 0.05 up to 3.1");
  assert.equal(statedAccuracyMm(0.95), 1, "0.95 + 0.05 is exactly 1");
  for (let bound = 0.001; bound < 60; bound *= 1.07) {
    const stated = statedAccuracyMm(bound), exact = bound + DISPLAY_STEP_MM / 2;
    assert.ok(stated >= exact - 1e-9, `the stated ${stated} is never below the truth ${exact}`);
    assert.ok(stated - exact < (exact < 1 ? 0.0100001 : 0.1000001), `and rounds up by less than one step: ${stated} for ${exact}`);
  }
});

test("R-09 format: the figure a person reads is within the stated accuracy of the design, for any two points", () => {
  // The design is drawn in millimetres with any fraction; the scene stores every coordinate rounded to 0.1 mm in Float32 (designedScene.ts); the
  // viewer measures between those stored points. A pseudo-random walk over designs up to 40 m across.
  let seed = 20261105;
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  const stored = (millimetres: number) => Math.fround(Math.round(millimetres * 10) / 1e4);
  let oldWrong = 0, newWrong = 0, worstNew = 0;
  for (let n = 0; n < 4000; n++) {
    const designMm = Array.from({ length: 6 }, (_, i) => (i % 3 === 1 ? next() * 9000 : (next() - 0.5) * 80000));
    const a = designMm.slice(0, 3), b = designMm.slice(3);
    const truth = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) / 1000;
    const sa = a.map(stored), sb = b.map(stored);
    const shown = Math.hypot(sb[0]! - sa[0]!, sb[1]! - sa[1]!, sb[2]! - sa[2]!);
    const bound = designMeasurementAccuracyMm([{ positions: [...sa, ...sb] }])!, stated = statedAccuracyMm(bound) / 1000;
    const readNew = Number(formatMetres(shown).replace(" m", "")), readOld = Number(shown.toFixed(3));
    const errNew = Math.abs(readNew - truth), errOld = Math.abs(readOld - truth);
    if (errNew > stated) newWrong++;
    if (errOld > bound / 1000) oldWrong++;
    worstNew = Math.max(worstNew, errNew / stated);
  }
  assert.equal(newWrong, 0, `no distance read at 0.1 mm is further from the design than the stated accuracy (worst ${worstNew.toFixed(3)} of it)`);
  assert.ok(oldWrong > 100, `the same walk read to the millimetre, against the old statement (the bound alone), is wrong ${oldWrong} times in 4000: that is why the report now shows 0.1 mm`);
});
