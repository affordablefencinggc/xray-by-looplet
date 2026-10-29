# U-05 Keyboard point placement on the Measure plan (2026-10-29, worker w-quality)

Branch `feature/ux-keyboard-points` in `C:\repos\xray-engine-w-quality`, from `9c3887642`. Code commits `770255f25`, `28cae449e` and `3f5c15251`; the evidence follows them.

This follows the chief's option (b). The change expires the ticked row T-10 (see `gates/gates.txt`).

- New test file to register: `src/studio/canvasKeyboard.test.ts`.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

This delivery covers the Measure plan only. The Design canvas comes next, after coordinating with w-editor.

## The boundary that was left

U-05's remaining text says keyboard focus was not walked "inside the 3D viewer, the plan canvas or the Live assistant, which need pointer input to draw or orbit."

Daniel's decision (2026-10-29): with the canvas focused, the arrow keys move a visible cross-hair, with Shift for larger steps. Enter places a point exactly as a click would, snaps included. Escape cancels. The position is announced in text for screen readers. There is no new mode.

## What changed

**`canvasKeyboard.ts`** (new): the pure parts.
- **Keys:**
  - The arrow keys move the cross-hair 4 px at a time; Shift makes it 40 px, and Alt makes it 1 px.
  - Ctrl and Cmd combinations, and letters, are left to the studio shortcuts.
  - Escape removes the cross-hair.
- **Enter:**
  - Enter places a point only when the cross-hair has moved since the last point it placed, and only where a point can be placed: while capturing calibration, or with a measuring tool chosen.
  - A second Enter on the same spot is passed to the studio's own Enter, which finishes the shape. That is the same key a mouse user presses.
- **Position:** the cross-hair starts in the middle of the canvas and never leaves it.
- **Announcement:** `describeCursor` gives the sentence, for example "Cross-hair at 621.0, 295.0 on the drawing, snapped to a line end. 4.00 m from the last point." Distances are in metres only when a scale is locked; otherwise they are given as drawing units.

**`IsoCanvas.tsx`** (the plan canvas, `PlanCanvas`):
- **Focus:** the canvas is now focusable (`tabIndex={0}`). Its keyboard help is linked with `aria-describedby`, and it has a 3px focus outline.
- **Replaying the click:** an arrow key sends the canvas the same pointer-move event a mouse makes at the cross-hair, so the snap indicator and the snapped point update exactly as they do for a mouse. Enter sends the same pointer-down and pointer-up a click makes, so snapping, the ortho lock and every placement rule are the click's own code.
- **Cross-hair and announcement:**
  - The visible cross-hair is red with a white edge.
  - The announcement is in a `role="status"`, `aria-live="polite"` line, also shown as a caption while the cross-hair is up.
  - After a placement it says where the point actually went (the snapped spot), and it says "placed" only when the point was really recorded.
  - When a shape is finished it says "No points in progress: the shape is finished."
  - A real mouse move takes over from the cross-hair.
- **Escape:** Escape removes the cross-hair, then reaches the studio as it always did, which cancels the points in progress.

**`canvasKeyboard.css`** (new): the focus outline, the cross-hair, the caption and a visually hidden help text.

## Evidence

### Unit tests

All 22 pass (`gates/unit.log`): the 5 new tests in `canvasKeyboard.test.ts`, plus the existing calibrationCanvas, tracingCanvas and focusContrast tests. The new tests check:
- arrow steps, and that Shift, Alt and Ctrl behave as described;
- the Enter and Escape rules;
- that the cross-hair is kept on the canvas;
- the announcement wording, with metres when a scale is set;
- that the canvas source is focusable, described and live, and places a point by replaying pointer-down and pointer-up.

All 8 break-on-purpose mutations of `canvasKeyboard.ts` turn the tests red (`gates/mutations.json`).

### Browser runs

`browser/u05-keyboard-points.mjs` writes `browser/u05.json`: PASS, 2 runs, 24 checks, 8 captures, 0 browser errors, source `3f5c15251`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

**Setup** (pointer allowed): open `fixture/u05-synthetic-4m-plan.pdf`, then press 3 for Measure. The fixture is built by `fixture/make-fixture.mjs`: a 400 pt line labelled 4000 between (221, 295) and (621, 295), and a rectangle. It is synthetic.

**Under test, keyboard only** (Tab, Shift+Tab, typing, arrows, Enter, Space and the L shortcut):

1. Tab to Known distance (19 presses), type 4. Tab to Pick two points (2) and press Enter. Shift+Tab to the plan (12).
   - The plan has focus, is announced as "Select calibration points on plan", and its description is the keyboard help.
2. Steer the cross-hair to the left end. The harness reads the announced position, as a screen-reader user would, and presses Shift, plain and Alt arrows; it used 62 arrow presses in all at desktop and 151 at tablet.
   - The announcement reads "Cross-hair at 221.0, 295.0 on the drawing, snapped to a line end."
   - Enter gives "Calibration point 1 of 2 placed. Cross-hair at 221.0, 295.0 ...".
3. Steer to the right end and press Enter. The announcement reads "Calibration point 2 of 2 placed.", and the scale evidence is recorded.
4. Tab to the evidence (15), press Space, Tab to Lock scale (1) and press Enter. The scale is locked at 1 unit = 0.01 m.
5. Shift+Tab back to the plan and press L for Run.
   - Steer to the left end and press Enter, then steer to the right end. The announcement ends "4.00 m from the last point."
   - Press Enter, then Enter again on the same spot. One run is recorded, 4.00 m, from (221, 295) to (621, 295), and the announcement says "No points in progress: the shape is finished." The page lists the run at 4.00 m.
6. Press L, place a point, then press Escape. The point in progress and the cross-hair are both gone, and the 4.00 m run is untouched.

**Captures** (`runs/*`). I inspected all eight:
- `01-cross-hair-on-left-end.png`: the cross-hair with the app's own Endpoint indicator and the caption.
- `02-scale-locked.png`: Locked scale, 1 unit = 0.01 m.
- `03-measuring-4m.png`: the dashed run preview reading 4.00 m, and the caption.
- `04-run-measured.png`: the finished orange run. The desktop capture shows Trace details at 4.00 m gross, and the tablet capture shows "Run 01 | sheet 1 | 4.00 m".

The canvas focus outline is visible in each capture where the plan has focus.

### Red runs

Both fail at both sizes, as expected:
- `browser/u05-red-canvas-not-focusable.json`: the canvas has `tabIndex={-1}`, so focus never reaches the plan.
- `browser/u05-red-enter-does-not-press.json`: Enter sends no pointer-down, so no calibration point is placed. The announcement correctly does not say "placed", and the check fails.

Captures: `runs-red-*`.

### Gates

See `gates/gates.txt`. The repo runner needs `canvasKeyboard.test.ts` registered first, so it was run with the file added to its list.

## Limits

- **Measure plan only.** The Design canvas (ArchitectWorkspace and DrawingPrimitives) is not done yet.
- **No keyboard select or drag.** Selecting or dragging an existing vertex by keyboard is not added. The cross-hair places points only: calibration and the measuring tools.
- **Announced coordinates.** Positions are given in drawing units (PDF points for a PDF). Distances are in metres only once a scale is locked.
- **Screen-reader evidence.** The announcement is proved by reading the live region's text. No screen reader was run.
- **Dense drawings.** Arrow steps are canvas pixels, so on a dense drawing at low zoom, snapping decides the final spot, exactly as it does for a click.

## OWNER-QUESTIONs (safe defaults applied)

- **Step sizes.** Defaults: 4 px, Shift 40 px, Alt 1 px.
- **Should Enter on an unmoved cross-hair finish the shape?** Default: yes. It reaches the studio's existing Enter, so it matches what a mouse user does.

## Proposed register wording

**U-05 stays partial.** Replace the plan-canvas part of the remaining text with:

"On the Measure plan, with the canvas focused, the arrow keys move a visible cross-hair (Shift for larger steps, Alt for one pixel). Enter places a point there through the same pointer press a click makes, so snapping and placement rules are unchanged, and a second Enter finishes the shape. Escape cancels. Each move and placement is announced in a polite live region. In the browser at both sizes, a 4 m line was calibrated and measured at 4.00 m using only the keyboard."

- Code: `770255f25`, `28cae449e`, `3f5c15251`.
- Proof: `proof/growth/2026-10-29-u05-keyboard-points/README.md`.
- Remaining:
  - the Design canvas and the 3D viewer;
  - keyboard vertex editing;
  - a real screen-reader run.
