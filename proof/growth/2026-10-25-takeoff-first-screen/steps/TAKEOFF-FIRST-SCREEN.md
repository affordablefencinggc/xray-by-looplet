# Takeoff > Measure: the plan gets the first screen

Result: **shipped, no register row ticked.** Code commit: `1fb33e549abe3f49d1344daf5b1721697f6915e7`. First of two fixes chosen from `proof/growth/2026-10-25-panel-sizes/SURVEY-FIRST-SCREEN.md` (the second is Design).

## Before (measured on the unchanged code, `9bfce5bd`, same fixture)

`browser/takeoff-first-screen.mjs --measure` on a synthetic one-page plan with no scale set (`tests/before-measure.json`, capture `runs/*/00-before-first-screen.png`):

- Desktop 1280x800: the plan starts at y 640, 115 px of its 454 px on the first screen, 472 px of cards above it (a printed-scale card 72 px, "Measurement paused" 60 px, "Set the scale" 55 px, a two-row tool bar 86 px, Saved views).
- Tablet 834x1112: the plan starts at y 621, 446 of 573 px on the first screen, 453 px above it.

## What changed

- `src/studio/measureNotice.ts` (new): "Measurement paused" and "Set the scale to start measuring" said overlapping things in two cards; they are now one notice with the steps first and the lineage message kept. A lineage problem is still an alert and still offers Review drawing register; the single-situation wordings are unchanged.
- `src/studio/PrintedScaleAction.tsx`: a `part` option. Above the plan only the "Scale set: 1:100 ... Measure a run" card stays; the card that asks for the printed ratio is in the Calibration column (under the Calibration panel). The Design > Source annotations pane keeps both.
- `src/studio/Studio.tsx`: the tool row is in `AdjustableTopRow` ("Measurement tools"). It starts collapsed while the scale is unset (the tools are disabled then), opens by itself when the scale is locked on that sheet, and a saved collapsed or expanded choice wins. Moving between sheets does not open it.
- `src/studio/AdjustableTopRow.tsx` and `topRowPersistence.ts`: a `defaultCollapsed` option (default false, so every other row behaves as before) and the pure rule `resolveCollapsed`.
- `src/studio/adjustableTopRow.css` and `workspacePanels.css`: the row, not the fieldset inside it, is what sticks to the top of the scrolling column. (My first attempt put the rule in `styles.css`, which lost to the row's own `position: relative`; the sticky check in the harness caught it.)
- `src/studio/measureFirstScreen.test.ts` (new, 4 tests, listed in `scripts/src-test-files.json`).

## After (committed tree, `tests/after-measure.json` and `browser/takeoff-first-screen.json`)

- Desktop, scale not set: the plan starts at y 467 (was 640), 288 px of it on the first screen (was 115), 299 px above it (was 472). One notice, 90 px, replaces three cards; the tool row is a 28 px bar.
- Tablet, scale not set: the plan starts at y 442 (was 621) and all 573 px of it are on the first screen (was 446); 274 px above it (was 453).
- Locking the scale the same way before and after (the printed-scale card): desktop y 493 before, y 496 after (262 and 259 px visible); tablet y 462 and y 465, 573 px visible both. So the gain is while the scale is unset, and the locked state is unchanged to within 3 px.
- Real-pointer journey, both viewports: the merged notice names both messages and keeps its Review drawing register button; the printed-ratio card is in the inspector, not above the plan; the collapsed tool row opens with a click and moves the plan down; an expanded row stays expanded after a reload and a collapsed one stays collapsed after a reload; typing 100 in the Calibration card and Apply printed scale locks the scale, opens the tool row by itself, shows "Scale set: 1:100" with Measure a run, which selects Run; with the row collapsed again the A shortcut still selects Area (the buttons stay mounted); the tool row stays pinned at the top of the scrolling column after scrolling 220 px.

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` and `vite build` exit 0. `tests/src-tests.log`: the standing suite, 4094 tests, 0 failures. `tests/takeoff-first-screen-suite.log`: the new, top-row and persistence tests.
- `tests/regression/*.txt`: the older harnesses that drive Takeoff (T-03 items table fit and scroll cue, T-08 area duplicates, U-09 validation, the locked-scale 3D journey and the plan-room box) all pass on this code; their pinned packages were left as committed.

## Break-on-purpose

`tests/red-without-the-change.json`: the original files put back (a build without the change), the same harness fails at "one merged notice above the plan, not two cards" (three notices: 72, 60 and 55 px). The files were restored.

## Browser evidence

Real Chromium, desktop 1280x800 and tablet 834x1112. I opened and inspected all eight captures: `runs/<viewport>/00-before-first-screen.png` (the unchanged code), `01-first-screen-scale-not-set.png` (one notice and the thin Measurement tools bar, the plan well up the page; on tablet the whole plan with its toolbar), `02-tools-expanded-scale-not-set.png` (the tool row opened by hand, disabled tools greyed) and `03-scale-locked-tools-open.png` (after Apply printed scale: Scale set card, Run selected, tool row open).

## Limits

- The printed-ratio card now sits under the Calibration panel: on desktop it is below the fold of the right column, and on tablet the whole Calibration column is under the plan. The notice says "(or apply the scale printed on the PDF)" and the Calibration panel is where it is, but it is less prominent than before.
- While the scale is unset the tools are collapsed; their disabled buttons are no longer visible until the row is opened or the scale is locked.
- The gain is while the scale is unset (the common first state). Once the scale is locked the screen is as before.
- Verified in the live development browser on one synthetic plan, one window pair; no production, native or hardware claim; Jev review is pending.
