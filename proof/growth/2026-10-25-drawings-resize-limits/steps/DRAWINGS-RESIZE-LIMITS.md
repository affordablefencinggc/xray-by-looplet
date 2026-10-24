# Drawings > Sheets & files: the plan bar stops at what the plan can use; the plan comes first

Result: **shipped, no register row ticked.** Code commits: `71512b5f4e4e85fd7a979f6cd0395d244d515111` (the limit and the plan-first order) and `058f6927f7795eb4bdf00009183dea2db4ed7a5c` (the Sheet controls button). Harness and break-on-purpose records: `44dbfd5b` and `dffa87e8`. This follows `2026-10-25-drawings-resizable-plan` (the drag bars themselves, `fb339e20`).

## What was reported

The chrome re-walk 10 of the drag bars (reported through the chief) found three usability problems:

1. End on the plan bar gave a 2400 px box that was mostly blank, and a saved plan height of 99999 did the same because it clamped to 2400.
2. On tablet a taller box did nothing: the plan is fitted to the column width first, so 640 to 840 px moved the image from 766x541 only to 778x550. The bar promised room the plan would not use.
3. On tablet the bars sat below the fold.

## What I measured (before the change)

On the 14-sheet synthetic PDF, in the same browser, with the Manage sheets register above the plan:

- Tablet 834x1112 (the page area runs from y 180 to y 1067): the plan box began at y 1067, exactly at the bottom edge of the page area, so none of the plan, its bar or the Manage sheets line was on the first screen; the register block filled it. Desktop 1280x800 (page area y 180 to y 755): the plan box began at y 1057.
- The plan bar's range was 240 to 2400 px (the red run `tests/red-no-usable-cap.log` reproduces End giving 2400). The re-walk measured the plan at about 778x550 in that 2400 px box on tablet.

This met the condition for moving the plan: the plan and its bar were not reachable without scrolling past the register.

## What I changed

- `src/studio/sheetsLayout.ts`: `usablePlanBoxHeight` (the tallest box the plan can use at its width: the plan's height at the width the preview fits it to, plus the preview's 16 px margin, plus the caption), `effectivePlanHeight` (what was chosen, never more than that, never below the 240 px floor) and `planBarBounds` (the bar's range). Unusable measurements, for example before the plan has loaded, allow the largest box.
- `src/studio/SheetsResize.tsx`: the plan box measures its viewport width, the caption height and the plan's shape and applies those. The plan's shape is read from the exact width and height the preview sets on the image, not from rounded layout sizes: reading the rounded sizes made the maximum flicker between two values 1 px apart, which the harness caught.
- A saved size larger than the plan can use is kept as it was but not applied, so a wider window uses it again. Home still goes to the 240 px floor, so a person can always make the box smaller than the plan. Double-click resets to 640 px, or to the most the plan can use if that is less.
- `src/studio/Studio.tsx`: on Sheets & files the order is now heading, plan with its bar, then Manage sheets. The register is unchanged and stays open for a multi-page drawing, right under the plan.
- A **Sheet controls** button in the Sheets & files heading row opens the register and scrolls it to the top. Moving the plan first pushed the sheet controls below the first screen, and an earlier package (`2026-10-22-ui-entry-points`, made after Daniel could not find them) requires them to be easy to reach; the button keeps them one tap away at both sizes. `src/studio/sheetsLayout.css` has its spacing.
- `src/studio/sheetsLayout.test.ts`: 5 new tests (12 in all): the usable height for tablet, desktop, a very wide pane, a portrait plan and the clamps, unusable measurements, the saved-size rule and the floor, the bar's range and keys, and the pane order including the Sheet controls button.

## Result (after the change)

- Tablet: the page area runs y 180 to 1067; the plan box is y 246 to 886, its bar y 890 to 922 and the Manage sheets line y 938, all on the first screen with no scrolling. The bar's maximum is 654 px.
- Desktop 1280x800: the page area runs y 180 to 755; the plan is on the first screen from y 246 (about 430 px of the plan image is visible). The bar (y 890 to 912) and the Manage sheets line (y 928) are below the first screen, one short scroll away. The bar's maximum is 777 px.
- The Sheet controls button is on the first screen at both sizes (y 180 to 208). One tap brings the register to the top: Group by discipline, the Archived tab and the Archive buttons are all on screen (Archived tab at y 406, Group by discipline at y 492 and Archive at y 624, in a page area of 180 to 755 on desktop and 180 to 1067 on tablet).
- End goes to the bar's maximum: 777 px on desktop (plan 964x682 in a 996x718 area) and 654 px on tablet (plan 778x550 in a 810x587 area). The plan fills the box in both (blank at most 40 px).
- A drag far past the end stops at the same maximum. Home gives 240 px. The maximum does not change as the box is made smaller or larger.
- A saved plan height of 99999 is shown at the maximum (777 px desktop, 654 px tablet), and the saved value is not rewritten.
- On the register, View page 3 still changes the sheet.
- The earlier resize harness (`2026-10-25-drawings-resizable-plan`) was updated to follow the new limits and layout and passes again at both viewports.

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` exit 0; `vite build` exit 0 (the database migration step is not run).
- `tests/src-tests.log`: the standing source suite, 4082 tests in 12 batches, 0 failures.
- `tests/resize-limits-suite.log`: sheetsLayout, sheetSuggestions and adversarialStores tests, 85 tests, 0 failures.
- The all-screens smoke gate: 90 screens visited, 0 problems.
- Six partial rows list `Studio.tsx` as code they were proved against and went stale (U-13, U-02, U-01, R-14, Q-07, Q-04); they are re-proved on the current code in their own proof commits.

## Regression on the other harnesses that drive the sheet register

Run on this layout, results in `tests/regression/*.txt` (their pinned packages were put back as committed afterwards):

- D-04 impact preview, D-05 restore, D-06 reorder and group, D-11 name suggestions: pass at both viewports.
- UI entry points (`2026-10-22-ui-entry-points`): its check that the Archive button is on the first screen failed on this layout (the Archive button was at y 1154 in a 800 px viewport) until the harness tapped Sheet controls first; its multi-page and one-page steps now do, when the button is there, and it passes at both viewports. A note on that package says the layout changed.
- D-11 OCR observation (`2026-10-22-d11-ocr-sheet-indexing`): fails with "the sheet register has no suggestion, OCR or confidence control". That is not caused by this change: the observation was taken on 2026-10-22 and asserts that the register has no suggestion control, and the sheet-name suggestions feature (D-11, `64ae8a46`) shipped on 2026-10-24 with the "Reads the text printed on each page" control that the assertion lists. I left that package alone.

## Break-on-purpose (each run restored its file afterwards)

- `tests/red-register-above-plan.log` and `.json`: `Studio.tsx` put back to the earlier layout. The pane-order unit test fails and the harness fails at "heading, then the plan, then Manage sheets" (the plan at y 1057, the register at y 180).
- `tests/red-no-usable-cap.log` and `.json`: the cap removed. One unit test fails and the harness fails: the bar's largest size is 2400 again.
- `tests/red-saved-size-not-capped.log` and `.json`: a saved size applied as it is. The unit tests stay green (they do not render); the harness fails: a saved 99999 shows a 2400 px box (the bar's maximum is 777).
- `tests/red-floor-lost.log` and `.json`: the box always takes the most the plan can use. One unit test fails and the harness fails at the double-click reset (777 instead of 640).
- `tests/red-sheet-controls-does-not-scroll.log` and `.json`: the Sheet controls button no longer scrolls. The unit tests stay green; the harness fails: after one tap the Archive button is still below the page area (y 1372 against a page area ending at 755).

## Browser evidence

Harness: `browser/drawings-resize-limits.mjs`; result `browser/drawings-resize-limits.json`: **PASS**, 2 runs, 6 captures, 0 console or page errors, against the committed tree (`source.changes` empty). Real Chromium at desktop 1280x800 and tablet 834x1112, with real mouse drags, key presses and clicks, and a 14-page synthetic PDF.

I opened and inspected all six captures, and the six of the earlier harness that were regenerated on this layout:

- `runs/desktop-1280x800/01-first-screen.png` - the Sheets & files heading with the Sheet controls button, and the plan, large, on the first screen.
- `runs/desktop-1280x800/02-end-fills-the-plan.png` - after End: the plan fills its box, the bar with its focus outline under it, and the register below.
- `runs/desktop-1280x800/03-register-under-the-plan.png` - after one tap on Sheet controls: the register at the top with Group by discipline, the Archived tab and the Archive buttons on screen.
- `runs/tablet-834x1112/01-first-screen.png` - the plan, the Sheet controls button, the "Drag to resize" bar and the "Manage sheets" line all on the first screen.
- `runs/tablet-834x1112/02-end-fills-the-plan.png` - after End the plan fills the width of the column and its box, with the bar focused.
- `runs/tablet-834x1112/03-register-under-the-plan.png` - after one tap on Sheet controls: the register at the top, its sheet list and its own bar.

## Limits

- On desktop the plan bar is below the first screen at the default 640 px plan height: the plan gets the room, and the bar is under it. A taller window shows it at once; the keyboard works wherever the bar is focused.
- The plan can still be no larger than the width of its column allows; for more detail use Takeoff's zoom.
- Putting the plan first moves the register down for everyone on Sheets & files. It is still open for a multi-page drawing and is the next thing under the plan; the Sheet controls button brings it to the top in one tap. This reverses part of an earlier choice (the sheet controls on the first screen); I judged the plan being visible to matter more, and the button keeps the controls close.
- Sizes are kept per browser profile on this device. Dragging was exercised with a mouse at the two allowed sizes, not on a real touch device.
- The fixture is a synthetic 14-sheet set. Verified in the live development browser only: no production, native or hardware claim, and Jev review is pending.
