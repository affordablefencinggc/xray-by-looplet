# U-05 Keyboard point placement on the Design plan (2026-10-29, worker w-quality)

Branch `feature/ux-design-keyboard-points` in `C:\repos\xray-engine-w-quality`, from integration `c3f7cbc17` (which has C-07's selection model), with integration `0c23bdb0b` merged in at `cf2417069`.

Code commits:
- `658f414f4`: keyboard placement.
- `d55a5de00`: the announcement line above the plan.
- `a12ceff24`: the plan is not text-selectable.

The evidence follows them.

- **Expiries:** 6 ticked rows (C-03 C-04 C-09 C-14 T-07 T-12; see `gates/gates.txt`). The chief re-pins them at merge (option b).
- **No new test file.** `src/studio/canvasKeyboard.test.ts` is already registered.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The U-05 row ("Core workflow is usable without pointer or color alone") is partial. After the Measure keyboard placement it said: "Remaining: the Design canvas and the 3D viewer; keyboard vertex editing; a real screen-reader run." This delivery covers the Design canvas.

## What changed

**On the Design plan** (`ArchitectWorkspace.tsx`, the SVG "Editable architectural plan"), with the plan focused:
- **Moving.** The arrow keys move a red cross-hair: 4 px a press, Shift for 40 px, Alt for 1 px. It starts in the middle and never leaves the visible plan.
  - The cross-hair is a drawing point in millimetres, so a zoom or pan keeps it on the same spot of the design.
  - Each move updates the snap marker and the rubber band exactly as a mouse move does: it uses the same `resolved()` snapping, tracking and typed length.
- **Enter in a drawing tool.** Enter places a point at the cross-hair through `place()`, the function a click calls, so every placement rule is the click's own. For example: wall chains, door and window hosting, slab and roof boundaries (Enter again on the same spot finishes a boundary, as before), and the exact-length box following the aim.
- **Enter in Select.** Enter picks what is under the cross-hair, as a click there would, and Shift+Enter adds it to the selection. This goes through `pickAt()`, which the mouse click path now uses too, so the two cannot drift apart.
- **Escape.** Escape removes the cross-hair. It then reaches the workspace as it always has, which ends the drawing in progress and returns to Select.
- **The mouse.** A real mouse move takes over and removes the cross-hair. Window and crossing selection (C-07) stay mouse drags and are unchanged.
- **Announcements.** Every move and Enter is announced in a polite live region, which is also a visible line directly above the plan. Examples:
  - "Cross-hair at X 4602.5, Y 3000 mm, snapped to an end point. 4676.2 mm from the last point."
  - After Enter, what happened, read from the state the press left (`designPlacementHead`): "Start point placed.", "Wall added, 4676.2 mm long.", "Boundary point 3 placed. Enter again finishes the boundary.", "Selected: 2 walls.", "Not placed: Click the wall that should host this door." or "Nothing was placed."

  It never claims a placement that did not take.
- **Help text.** The plan is described by a help text (`aria-describedby`) listing the keys.

**Two defects found on the way and fixed** (they affected the mouse as well):
1. **The snap marker took picks** (`658f414f4`). The snap marker (the small square at a snapped point) had a hit-testable outline. At small zoom that outline lies within 2 px of the pick point, so a click or Enter on a wall there hit the marker and selected nothing. The marker now has `pointer-events="none"`.
2. **A drag selected text** (`a12ceff24`). A marquee drag selected the plan's own "A" section-mark labels as text. The next drag then started the browser's drag-and-drop of that text, which cancelled the marquee: `pointercancel`, no window or crossing. The plan is now `user-select: none`.

**Pure parts** (`canvasKeyboard.ts`): `stepPlanPoint` and `planToScreen` (key steps through the plan's screen transform), `describeDesignCursor` and `designPlacementHead`.

## Evidence

### Unit tests

`src/studio/canvasKeyboard.test.ts` gains 4 tests (9 in all; `gates/unit.log`):
1. **Key steps.** A step is screen pixels, so 40 px is 400 mm at 0.1 px/mm and 100 mm at 0.4 px/mm. The first step starts in the middle, and a cross-hair left off-screen by a pan comes back to the edge.
2. **The announcement wording.** Millimetres to a tenth, the snap words, and the distance from the last point.
3. **What Enter did.** Each outcome is read from the state before and after; an unchanged earlier error still means "Not placed".
4. **The wiring.** The plan is focusable and described, has the key handler and the live region, places through `place()` and picks through `pickAt()`, which the mouse click also uses; the snap marker takes no pointer events, and the plan is not text-selectable.

All 15 break-on-purpose mutations turn the tests red (`gates/mutations.json`): 9 in `canvasKeyboard.ts`, 5 in `ArchitectWorkspace.tsx` and 1 in `canvasKeyboard.css`.

### Browser runs

`browser/u05-design-keyboard.mjs` writes `browser/u05-design.json`: PASS, 2 runs, 30 checks, 14 captures, 0 browser errors, source `a12ceff24`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile and an empty design each time. Controls are focused by script, then driven only by real key presses, except step 6, which is a real mouse.

1. **Wall tool and focus.** Enter on the Wall tool button chooses it. The plan is focused and described by the key help.
2. **The first wall.**
   - One ArrowRight shows the cross-hair in the middle of the plan, within 1.5 px, and the mark is drawn there.
   - Enter: "Start point placed."
   - Five Shift+ArrowRight presses: "4676.2 mm from the last point" at desktop (0.0428 px/mm) and "5000 mm" at tablet (0.04 px/mm), each exactly 200 px.
   - Enter: one wall of exactly that length, and "Wall added, 4676.2 mm long."
3. **The typed length.** Five ArrowDown presses aim down. Then 2500 is typed in the exact-length box and Enter pressed: a second wall of exactly 2500 mm, straight down.
4. **Escape.** The cross-hair is gone, the tool is Select, and "Cross-hair removed. ..." is announced.
5. **Picking.** In Select, arrows bring the cross-hair onto the first wall and Enter gives "Selected: 1 wall". Shift+Enter on the second gives "Selected: 2 walls"; the status bar agrees.
6. **The mouse (C-07 unchanged).**
   - A left-to-right window around the first wall selects only it (`data-mode="window"`), and no text is selected afterwards.
   - A right-to-left crossing over the corner selects both walls (`data-mode="crossing"`), with no drag-and-drop and no cancel.
   - Escape had already removed the cross-hair, so these runs do not show a mouse move taking over from it; that path is only in the code.
7. **Reload.** After a reload both walls are kept, at 4676.2 and 2500 mm (5000 and 2500 at tablet).

**Captures** (`runs/*`). I inspected all fourteen:
- `01-cross-hair.png`: the cross-hair in the middle and the announcement line above the plan.
- `02-aimed.png`: the dashed line from the start point and its length.
- `03-wall-placed.png`: "Wall added".
- `04-typed-length.png`: the second wall of 2500 mm.
- `05-selected-by-keyboard.png`: both walls highlighted, with "Selected: 2 walls".
- `06-window-selection.png`: Wall 1 only.
- `07-crossing-selection.png`: 2 objects selected.

### Red runs

Each was made by breaking one thing in the working tree and restoring it with `git checkout`. I inspected their failure captures.
- **`browser/u05-design-red-enter-skips-place.json`.** Enter sets the anchor instead of calling `place()`. No wall is made at either size. The line above the plan honestly says "Nothing was placed."
- **`browser/u05-design-red-snap-marker-takes-picks.json`.** The snap marker takes pointer events again. At tablet, Shift+Enter on the second wall hits the marker's outline (`rect`, fill none, 2 px from the point) and adds nothing: "Selected: 1 wall". Desktop, where the marker happens not to cover the pick point, passes.
- **`browser/u05-design-red-plan-text-selectable.json`.** The plan is text-selectable again. After the mouse window, the text "A A" (the section marks, shown highlighted in the capture) is selected at both sizes.

The same break was what first made the harness's crossing drag fail at tablet. The browser logged `dragstart` then `pointercancel` on the plan, and the marquee never appeared.

### Gates

See `gates/gates.txt`.

## Limits

- **Pointer-only parts of the Design plan.**
  - Window and crossing selection have no keyboard form; one object at a time is picked with Enter and Shift+Enter.
  - Vertex and grip editing, pan and zoom have no keyboard form.
  - In elevation and section views the arrows move the cross-hair, but Enter places nothing, as a click places nothing there.
- **The announcement after a typed entry.** Placing through the exact-length box is its own path, so the line above the plan still shows the cross-hair's last announcement until the next key press.
- **The first arrow press.** The announcement line appears above the plan on the first arrow press, which moves the plan down by one line. The cross-hair stays on its drawing point.
- **Alt steps.** The Alt step is the handler's own (the key's default is prevented). The browser runs did not press Alt+Left, which is Back in some browsers when a page does not handle it.
- **Screen readers.** No real screen-reader run was made. The live region and the description are checked in the DOM only.
- **3D viewer.** The 3D viewer is not covered.
- **Observed, not changed** (`ArchitectInspector`, not this delivery's file): the inspector shows "Wall length mm 4676.225999999999" for the wall drawn at desktop, an unrounded floating-point value (`03-wall-placed.png`).

## OWNER-QUESTION (safe default applied)

Should the Design plan offer a keyboard window or crossing selection, for example Space to start and finish a box at the cross-hair? Default: not added. Picking with Enter and Shift+Enter covers selecting several objects without a pointer, and the mouse marquee is unchanged.

## Proposed register wording

**U-05:** stays partial. Append:

"Design keyboard placement 2026-10-29 (w-quality): On the Design plan, with the plan focused, the arrow keys move a cross-hair held in drawing millimetres (Shift for larger steps, Alt for one pixel). Enter places a point there through the same function a click uses, so snapping, tracking, the exact-length box and every placement rule are unchanged. In Select, Enter picks what is under the cross-hair and Shift+Enter adds it. Escape removes it and ends the drawing in progress. Each move and Enter is announced in a polite live region shown above the plan, saying what Enter actually did. Two mouse defects found on the way are fixed: the snap marker's outline no longer takes picks, and a marquee drag no longer selects the plan's labels and turns the next drag into the browser's drag-and-drop. In the browser at both sizes a wall is drawn to the length the cross-hair moved, a 2500 mm wall follows the keyboard aim, both walls are picked with Enter and Shift+Enter, and mouse window and crossing selection still work. Code commits `658f414f4`, `d55a5de00`, `a12ceff24`. Proof: `proof/growth/2026-10-29-u05-design-keyboard/README.md`. Remaining: the 3D viewer; keyboard vertex editing and a keyboard window or crossing; a real screen-reader run."
