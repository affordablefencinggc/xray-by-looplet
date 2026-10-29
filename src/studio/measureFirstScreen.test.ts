import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SET_SCALE_STEPS, measureNotice } from "./measureNotice.ts";
import { resolveCollapsed } from "./topRowPersistence.ts";

// Takeoff > Measure: the plan started at y 640 (115 px of it on the first screen at 1280x800) under three cards and a two-row tool bar.
const ISSUE = "Lock a calibration tied to the active source drawing and sheet.";

test("one notice says both things while the scale is unset and the drawing lineage needs attention", () => {
  const notice = measureNotice(ISSUE, true);
  assert.ok(notice);
  assert.equal(notice.title, "Set the scale to start measuring");
  assert.ok(notice.body.startsWith(SET_SCALE_STEPS), "the steps come first");
  assert.ok(notice.body.includes(ISSUE), "the lineage message is kept");
  assert.equal(notice.alert, true, "a lineage problem stays an alert");
  assert.equal(notice.review, true, "and still offers the drawing register");
});

test("each single situation keeps its own wording", () => {
  assert.deepEqual(measureNotice(null, true), { title: "Set the scale to start measuring", body: SET_SCALE_STEPS, alert: false, review: false, needsScale: true });
  const paused = measureNotice(ISSUE, false);
  assert.ok(paused);
  assert.equal(paused.body, ISSUE);
  assert.match(paused.title, /^Measurement paused/);
  assert.equal(paused.alert, true);
  assert.equal(measureNotice(null, false), null, "nothing to say once the scale is locked and the lineage is fine");
  assert.equal(measureNotice("   ", false), null, "a blank message is not a problem");
  assert.equal(measureNotice(undefined, true)?.review, false);
});

test("a saved collapsed or expanded choice wins; with nothing usable saved the row uses its default", () => {
  assert.equal(resolveCollapsed({ collapsed: false, height: 50 }, true), false, "the person expanded it");
  assert.equal(resolveCollapsed({ collapsed: true }, false), true, "the person collapsed it");
  for (const saved of [null, undefined, "x", 5, [], {}, { collapsed: "true" }, { collapsed: 1 }, { collapsed: null }]) {
    assert.equal(resolveCollapsed(saved, true), true, "default true: " + JSON.stringify(saved));
    assert.equal(resolveCollapsed(saved, false), false, "default false (every older row): " + JSON.stringify(saved));
  }
});

test("Takeoff > Measure uses one notice, keeps the printed-ratio card in the Calibration column and puts the tool row in a collapsible row", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const studio = read("./Studio.tsx");
  assert.match(studio, /<PrintedScaleAction part="ready" \/>/, "only the Scale set card stays above the plan");
  assert.match(studio, /<PrintedScaleAction part="apply" \/>/, "the ratio card is in the inspector");
  assert.match(studio, /<AdjustableTopRow id="measure-tools" label="Measurement tools" minHeight=\{34\} defaultCollapsed=\{!calibration\.locked\} contains="[^"]+">/);
  assert.match(studio, /measureNotice\(calibrationLineage\.measurementIssue, !calibration\.locked[,)]/);
  assert.doesNotMatch(studio, /<strong>Measurement paused · drawing lineage needs attention<\/strong>/, "the separate paused card is gone");
  assert.match(studio, /detail: "measure-tools"/, "locking the scale opens the tool row");
  const printed = read("./PrintedScaleAction.tsx");
  assert.match(printed, /part = "all"/, "the other pane keeps both cards");
  const css = read("./adjustableTopRow.css");
  assert.match(css, /\.measure-main-column > \.adjustable-top-row\[data-top-row="measure-tools"\] \{ position: sticky;/, "the row, not the fieldset, sticks");
});

// K-13 (2026-10-29): a newcomer walking the job from the screen alone found nothing on Measure after the scale was locked: no word
// on choosing Run or finishing a trace, and no word on where pricing is once the takeoff is named. The notice now carries each stage.
import { MEASURE_STEPS, ASSIGN_STEPS, PRICE_NEXT } from "./measureNotice.ts";
test("once the scale is locked the notice says the next stage: measure, then assign, then price in Estimate", () => {
  const measure = measureNotice(null, false, { measured: 0, assigned: 0 });
  assert.deepEqual(measure, { title: "Scale locked: measure", body: MEASURE_STEPS, alert: false, review: false, needsScale: false });
  assert.match(MEASURE_STEPS, /Run/); assert.match(MEASURE_STEPS, /Finish trace/); assert.match(MEASURE_STEPS, /Enter/);
  const assign = measureNotice(null, false, { measured: 2, assigned: 1 });
  assert.deepEqual(assign, { title: "Name it and assign it", body: ASSIGN_STEPS, alert: false, review: false, needsScale: false });
  assert.match(ASSIGN_STEPS, /Takeoff items/); assert.match(ASSIGN_STEPS, /Item column/);
  const price = measureNotice(null, false, { measured: 2, assigned: 2 });
  assert.deepEqual(price, { title: "Measured. Next: price it", body: PRICE_NEXT, alert: false, review: false, needsScale: false });
  assert.match(PRICE_NEXT, /Estimate > Costs & pricing/); assert.match(PRICE_NEXT, /draft quote PDF/);
});
test("the scale and lineage notices still come first, and Studio passes the measuring progress", () => {
  assert.equal(measureNotice(null, true, { measured: 3, assigned: 3 })?.title, "Set the scale to start measuring");
  assert.match(measureNotice(ISSUE, false, { measured: 0, assigned: 0 })?.title ?? "", /^Measurement paused/);
  const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
  assert.match(studio, /measureNotice\(calibrationLineage\.measurementIssue, !calibration\.locked, \{ measured: /);
});
