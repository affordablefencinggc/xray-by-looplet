# Design > Architectural workspace: the plan and 3D model start higher

Result: **shipped, no register row ticked.** Code commit: `2d76c3b0e0d1873c791d2dc3da4e601b48852d55`. Second of two fixes chosen from `proof/growth/2026-10-25-panel-sizes/SURVEY-FIRST-SCREEN.md` (the first is Takeoff).

## Before (measured on the unchanged code, same demonstration design)

`browser/design-first-screen.mjs --measure` (`tests/before-measure.json`, capture `runs/*/00-before-first-screen.png`):

- Desktop 1280x800: the plan and the 3D model start at y 634, 121 px of their 400 px on the first screen, 454 px above them (header 114 px, preview bar 70 px, tab row 49, drawing toolbar 49, precision row 48).
- Tablet 834x1112: the plan starts at y 664 (all 360 px visible); the 3D model starts at y 1025 with 42 px visible; header 109 px.

## What changed

- `src/studio/architect/ArchitectWorkspace.tsx`: the sketch header is in `AdjustableTopRow` ("Design header") and the drawing toolbar plus the precision row are together in a second one ("Drawing tools"). Both are collapsible, content stays mounted when collapsed (so the tool shortcuts keep working), and the choice is saved per project like every other top row.
- `src/studio/architect/architect.css`: the header is one block, not three: eyebrow, title and counts sit on one wrapping line and the Load demonstration / Backup / Restore buttons sit beside them on wide screens (small screens keep the old stacked layout).
- `src/studio/architect/alterationStagePreview.css`: the closed Before / proposed preview is a slim bar. Opened, it keeps its padding and margins.
- `src/studio/designFirstScreen.test.ts` (new, 2 tests, listed in `scripts/src-test-files.json`).

## After (committed tree, `browser/design-first-screen.json`)

- Desktop: plan and 3D start at y 542 (was 634), 213 px visible (was 121), 362 px above (was 454). Header 60 px (was 114), preview bar 46 px (was 70). With the header row collapsed: y 510, 246 px visible. With both rows collapsed: y 440, 316 px visible, 260 px above.
- Tablet: plan starts at y 590 (was 664), still all 360 px; the 3D model starts at y 951 (was 1025), 116 px visible (was 42). Header 73 px (was 109). Header collapsed: 3D visible 162 px. Both collapsed: plan y 440, 3D visible 267 px.
- Real-pointer journey, both viewports: the header row collapses and opens with a click; the tools row collapses and opens with a click; a collapsed header stays collapsed after a reload, and so do both collapsed; expanding both again returns the layout; the drawing shortcuts still work with the tool row collapsed (buttons stay mounted).

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` and `vite build` exit 0. `tests/src-tests.log`: the standing suite, 4106 tests, 0 failures. `tests/design-first-screen-suite.log`: the new, top-row and persistence tests.
- `tests/regression/*.txt` (15 files, all exit 0): the older harnesses that drive the architectural workspace (C-12, C-13, D-03, D-07, D-08, D-12, D-13, Q-10, R-01, T-05, X-07, ui-entry-points) pass on this code; their pinned packages were left as committed.

## Break-on-purpose

`tests/red-without-the-change.json`: the original files put back (a build without the change), the same harness fails at "the header and the tool rows are collapsible rows" (expected `design-header,design-tools`, found none). The files were restored.

## Browser evidence

Real Chromium, desktop 1280x800 and tablet 834x1112. I opened and inspected all eight captures: `runs/<viewport>/00-before-first-screen.png` (the unchanged code), `01-first-screen.png` (compact header, slim preview bar, plan and 3D higher), `02-header-collapsed.png` (a labelled "Design header" bar) and `03-header-and-tools-collapsed.png` (both bars; on desktop the plan and 3D fill the screen from y 440).

## Limits

- The gain on desktop is about 90 px on the first screen (121 to 213 px of the plan); the plan is still partly below the fold until a row is collapsed. The workspace stays tall because it has two more tool rows, the tabs and the preview bar; I did not hide those.
- The header text changes after a reload (the "Demonstration design loaded" line), so the harness allows 14 px of difference when it compares the expanded layouts.
- Collapsed rows hide the Load demonstration, Backup, Restore, Select, Wall and similar buttons until the bar is opened; the keyboard shortcuts keep working.
- Verified in the live development browser on one synthetic design, one window pair; no production, native or hardware claim; Jev review is pending.
