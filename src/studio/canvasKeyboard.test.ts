import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYBOARD_LARGE_STEP_PX, KEYBOARD_STEP_PX, describeCursor, keyboardIntent, moveCursor } from "./canvasKeyboard.ts";

const idle = { cursor: null, movedSincePlace: false, placementActive: true };

test("U-05: arrows move the cross-hair, Shift moves further, Alt moves one pixel; Ctrl and other keys are left alone", () => {
  assert.deepEqual(keyboardIntent({ key: "ArrowRight" }, idle), { kind: "move", dx: KEYBOARD_STEP_PX, dy: 0 });
  assert.deepEqual(keyboardIntent({ key: "ArrowUp", shiftKey: true }, idle), { kind: "move", dx: 0, dy: -KEYBOARD_LARGE_STEP_PX });
  assert.deepEqual(keyboardIntent({ key: "ArrowLeft", altKey: true }, idle), { kind: "move", dx: -1, dy: 0 });
  assert.deepEqual(keyboardIntent({ key: "ArrowDown", ctrlKey: true }, idle), { kind: "none" });
  assert.deepEqual(keyboardIntent({ key: "l" }, idle), { kind: "none" }, "letters stay with the studio shortcuts");
  assert.ok(KEYBOARD_LARGE_STEP_PX > KEYBOARD_STEP_PX);
});

test("U-05: Enter places only after the cross-hair moved and where a point can be placed; a second Enter is left to finish the shape", () => {
  const cursor = { x: 10, y: 10 };
  assert.deepEqual(keyboardIntent({ key: "Enter" }, { cursor, movedSincePlace: true, placementActive: true }), { kind: "place" });
  assert.deepEqual(keyboardIntent({ key: "Enter" }, { cursor, movedSincePlace: false, placementActive: true }), { kind: "none" });
  assert.deepEqual(keyboardIntent({ key: "Enter" }, { cursor, movedSincePlace: true, placementActive: false }), { kind: "none" });
  assert.deepEqual(keyboardIntent({ key: "Enter" }, idle), { kind: "none" }, "no cross-hair, nothing to place");
  assert.deepEqual(keyboardIntent({ key: "Escape" }, { cursor, movedSincePlace: true, placementActive: true }), { kind: "cancel" });
  assert.deepEqual(keyboardIntent({ key: "Escape" }, idle), { kind: "none" });
});

test("U-05: the cross-hair starts in the middle and stays on the canvas", () => {
  assert.deepEqual(moveCursor(null, 4, 0, { width: 800, height: 600 }), { x: 404, y: 300 });
  assert.deepEqual(moveCursor({ x: 2, y: 598 }, -40, 40, { width: 800, height: 600 }), { x: 0, y: 599 });
});

test("U-05: the announcement says where the cross-hair is, what it snaps to and how far it is from the last point", () => {
  assert.equal(describeCursor({ point: { x: 100, y: 200 }, snapped: true, snapKind: "endpoint", metresPerUnit: null, lastPoint: null, purpose: "calibration", pointsSoFar: 0 }),
    "Cross-hair at 100.0, 200.0 on the drawing, snapped to a line end.");
  assert.equal(describeCursor({ point: { x: 400, y: 200 }, snapped: false, metresPerUnit: 0.01, lastPoint: { x: 0, y: 200 }, purpose: "measure", pointsSoFar: 1 }),
    "Cross-hair at 400.0, 200.0 on the drawing. 4.00 m from the last point.");
  assert.equal(describeCursor({ point: { x: 3, y: 4 }, snapped: false, metresPerUnit: null, lastPoint: { x: 0, y: 0 }, purpose: "calibration", pointsSoFar: 2, placed: true }),
    "Calibration point 2 of 2 placed. Cross-hair at 3.0, 4.0 on the drawing. 5.0 drawing units from the last point.");
  // T-02: on a sheet locked with separate scales, the distance said uses the scale of each axis.
  assert.equal(describeCursor({ point: { x: 300, y: 400 }, snapped: false, metresPerUnit: 0.01, axisScales: { x: 0.01, y: 0.0103 }, lastPoint: { x: 0, y: 0 }, purpose: "measure", pointsSoFar: 1 }),
    "Cross-hair at 300.0, 400.0 on the drawing. 5.10 m from the last point.");
});

test("U-05: the plan canvas is focusable, described, announces in a live region and places through the click path", () => {
  const source = readFileSync(new URL("./IsoCanvas.tsx", import.meta.url), "utf8");
  assert.match(source, /tabIndex=\{0\}/);
  assert.match(source, /aria-describedby=\{keyboardHelpId\}/);
  assert.match(source, /aria-live="polite"/);
  // Placement replays the same pointer press a click makes, so snapping and the placement rules cannot drift apart.
  assert.match(source, /dispatchEvent\(new window\.PointerEvent\(type,/);
  assert.match(source, /replay\("pointerdown", kbCursor\); replay\("pointerup", kbCursor\);/);
});
