import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KEYBOARD_LARGE_STEP_PX, KEYBOARD_STEP_PX, describeCursor, describeDesignCursor, designPlacementHead, keyboardIntent, moveCursor, planToScreen, stepPlanPoint } from "./canvasKeyboard.ts";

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

test("U-05 Design: a key step is screen pixels, so the same step is fewer millimetres when zoomed in; the cross-hair stays on the visible plan", () => {
  const box = { left: 100, top: 50, width: 800, height: 600 };
  const far = { a: 0.1, d: 0.1, e: 250, f: 200 }; // 0.1 px per mm; drawing origin at screen (250, 200)
  const first = stepPlanPoint(null, KEYBOARD_STEP_PX, 0, far, box);
  assert.deepEqual(first, [(100 + 404 - 250) / 0.1, (50 + 300 - 200) / 0.1], "starts in the middle of the plan, one step right");
  const near = { ...far, a: 0.4, d: 0.4 };
  const a = stepPlanPoint([1000, 1000], 40, 0, far, box), b = stepPlanPoint([1000, 1000], 40, 0, near, box);
  assert.ok(Math.abs(a[0] - 1400) < 1e-9 && Math.abs(b[0] - 1100) < 1e-9, `${a[0]} and ${b[0]}: 40 px is 400 mm far out and 100 mm zoomed in`);
  const off = stepPlanPoint([-90000, 1000], 4, 0, far, box);
  assert.ok(Math.abs(planToScreen(off, far).clientX - box.left) < 1e-6, "a cross-hair left off-screen by a pan comes back to the plan's edge");
  assert.deepEqual(planToScreen([1000, 2000], far), { clientX: 350, clientY: 400 });
});

test("U-05 Design: the announcement gives the position in millimetres, the snap and the distance from the last point", () => {
  assert.equal(describeDesignCursor({ point: [1200, -350.04], snapKind: "endpoint", anchor: null }), "Cross-hair at X 1200, Y -350 mm, snapped to an end point.");
  assert.equal(describeDesignCursor({ point: [3000, 0], anchor: [0, 0], head: "Wall added, 3000 mm long." }),
    "Wall added, 3000 mm long. Cross-hair at X 3000, Y 0 mm. 3000 mm from the last point.");
  assert.equal(describeDesignCursor({ point: [10.25, 0], snapKind: "unknown-kind", anchor: null }), "Cross-hair at X 10.3, Y 0 mm, snapped to a point.");
});

test("U-05 Design: after Enter the announcement says what actually happened, never claiming a placement that did not take", () => {
  const before = { revision: 4, anchor: null, boundaryPoints: 0, error: null, selection: "" };
  const wall = { name: "Wall", selecting: false };
  assert.equal(designPlacementHead(wall, before, { ...before, anchor: [0, 0] }, null), "Start point placed.");
  assert.equal(designPlacementHead(wall, { ...before, anchor: [0, 0] }, { ...before, revision: 5, anchor: [3000, 0] }, 2999.96), "Wall added, 3000 mm long.");
  assert.equal(designPlacementHead({ name: "Door", selecting: false }, before, { ...before, revision: 5 }, null), "Door added.");
  assert.equal(designPlacementHead({ name: "Slab", selecting: false }, before, { ...before, boundaryPoints: 3 }, null), "Boundary point 3 placed. Enter again finishes the boundary.");
  assert.equal(designPlacementHead({ name: "Slab", selecting: false }, before, { ...before, boundaryPoints: 1 }, null), "Boundary point 1 placed.");
  assert.equal(designPlacementHead({ name: "Door", selecting: false }, before, { ...before, error: "Click the wall that should host this door." }, null),
    "Not placed: Click the wall that should host this door.");
  assert.equal(designPlacementHead({ name: "Door", selecting: false }, { ...before, error: "Old problem." }, { ...before, error: "Old problem." }, null), "Not placed: Old problem.",
    "an unchanged earlier error still means nothing was placed");
  assert.equal(designPlacementHead(wall, before, before, null), "Nothing was placed.");
  const select = { name: "Select", selecting: true };
  assert.equal(designPlacementHead(select, before, { ...before, selection: "1 wall" }, null), "Selected: 1 wall.");
  assert.equal(designPlacementHead(select, { ...before, selection: "1 wall" }, before, null), "Nothing selected.");
});

test("U-05 Design: the Design plan is focusable, described, announces in a live region and places through place(), the function a click calls", () => {
  const source = readFileSync(new URL("./architect/ArchitectWorkspace.tsx", import.meta.url), "utf8");
  const plan = source.slice(source.indexOf('aria-label="Editable architectural plan"') - 200, source.indexOf('aria-label="Editable architectural plan"') + 600);
  assert.match(plan, /tabIndex=\{0\}/);
  assert.match(plan, /aria-describedby=\{keyboardHelpId\}/);
  assert.match(plan, /onKeyDown=\{planKeyDown\}/);
  assert.match(source, /role="status" aria-live="polite" data-keyboard-announcement=""/);
  assert.match(source, /if \(tool === "select"\) pickAt\(target, e\.shiftKey \? "add" : "replace"\);\s*else place\(kbPoint, target\);/);
  // A click in the Select tool ends in pickAt too, so the keyboard and the mouse select alike.
  assert.match(source, /if \(!g\.dragging\) \{\s*pickAt\(g\.target, g\.how\);/);
  // The snap marker sits on the pick point; at small zoom its outline is within 2 px of it and took picks meant for the wall below.
  assert.match(source, /<g pointerEvents="none"[^>]*>\s*<rect[\s\S]*?stroke="#287e75"\s*strokeWidth="14"/);
  // A drag on the plan selected its "A" section labels, and the next drag became the browser's drag-and-drop, cancelling the marquee.
  assert.match(readFileSync(new URL("./canvasKeyboard.css", import.meta.url), "utf8"), /\.architect-plan \{ -webkit-user-select: none; user-select: none; \}/);
  assert.match(source, /import "\.\.\/canvasKeyboard\.css";/);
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
