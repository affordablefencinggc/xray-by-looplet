# Estimate > Priced worksheet: the priced lines are the first thing the tab shows

Result: **shipped, no register row ticked.** Code commit: `d3b1da55` (full sha in `git log`). Third of the first-screen fixes chosen from `proof/growth/2026-10-25-panel-sizes/SURVEY-FIRST-SCREEN.md` (Takeoff and Design came first).

## Before (measured on the unchanged code, `tests/before-measure.json`, captures `runs/*/00-before-*.png`)

`browser/estimate-first-screen.mjs --measure` on a fresh project, one synthetic three-rate price sheet, three priced lines:

- Desktop 1280x800: with no lines the "No priced lines yet" card starts at y 1899 (1719 px below the top of the scrolling area), 0 px of it on the first screen. With three lines the first line starts at y 4140, 0 px visible. After Use rate the Review priced line form starts at y 902, 0 px visible.
- Tablet 834x1112: no lines at y 1656 (0 px visible); three lines at y 3601 (0 px visible); the review form at y 812 (255 of 276 px visible).

## What changed

- `src/studio/pricing/PriceBookPanel.tsx`: on the Priced worksheet tab the Review priced line form, the priced lines (or the empty state), the Export priced worksheet CSV button and the Worksheet subtotals are one labelled region, `Priced lines`, at the top of the tab. The Go to row sits directly under it and still jumps to Draft quote, Preliminaries, Scenarios, Variations, Supplier comparison and the rest. Below the Go to row come the same panels as before in the same order: fence stock, material register pricing, the help paragraph, the draft quote form and the sections. Nothing was removed.
- The "Saved with this project on this device..." note is unchanged on the Library and Import tabs; on the Priced worksheet tab it follows the Go to row instead of sitting above the lines.
- `src/studio/pricing/priceBooks.css`: the Price books title and the Reload library button share a line (about 50 px).
- `src/studio/sectionJump.test.ts`: the old test said the jump list opens the worksheet tab; it now says the jump list sits directly under the priced lines. That is the layout change itself.
- `src/studio/estimateFirstScreen.test.ts` (new, 3 tests, listed in `scripts/src-test-files.json`).
- I first tried a "Priced lines" button in the Go to row with the row left on top. With lines present the row wraps to two lines and the first line only showed 89 px, so I put the Go to row under the lines and dropped that button (the lines are now above it, so it had nothing to jump to).

## After (committed tree, `browser/estimate-first-screen.json`)

- Desktop: no lines at y 434 (was 1899), the whole 161 px card on the first screen (was 0). Three lines: the first line at y 536 (was 4140), all 202 px visible (was 0). Review form at y 468 (was 902), all 276 px visible (was 0).
- Tablet: no lines at y 422 (was 1656), 143 of 143 px visible (was 0). Three lines at y 524 (was 3601), 202 of 202 px visible. Review form at y 456 (was 812), 276 of 276 px visible (was 255).
- Real-pointer and keyboard journey at both sizes: the worksheet is empty and shows the lines card first; a CSV price sheet is imported with real file input, Use rate opens the review form on the first screen, three lines are added with real clicks; the Go to row lists Draft quote, Preliminaries and Supplier comparison and its Preliminaries button brings that section to the top; a real mouse wheel brings the lines back into view; Export priced worksheet CSV downloads `project-priced-worksheet.csv`; the subtotals are there; Remove this priced line removes one line; after a reload the two saved lines are still there and start no lower than before.
- DOM order is checked: the lines region comes before the draft quote, preliminaries and supplier comparison, and the Go to row sits under the lines.

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` and `vite build` exit 0. `tests/src-tests.log`: the standing suite, every batch 0 failures, exit 0. `tests/estimate-first-screen-suite.log`: the new test and the updated jump test, 6 of 6.
- Regression: the 14 pricing proof packages that drive this page (E-01, E-02, E-04, E-05, E-06, E-07, E-10, E-11, E-12, E-13, E-14, E-15, B-02 and Q-07) are re-run on this code in their own re-proof commits.

## Break-on-purpose

The original `PriceBookPanel.tsx` and `priceBooks.css` put back (a build without the change): `tests/red-unit-without-the-change.log` fails the new unit test, and `tests/red-without-the-change.json` shows the harness failing at "the priced lines are one labelled region". The files were restored and compared byte for byte.

## Browser evidence

Real Chromium, desktop 1280x800 and tablet 834x1112. I opened and inspected all 16 captures: `runs/<viewport>/00-before-01-worksheet-no-lines.png`, `00-before-02-review-priced-line.png`, `00-before-03-worksheet-three-lines.png` (the unchanged code), then `01-worksheet-no-lines.png`, `02-review-priced-line.png`, `03-worksheet-three-lines.png`, `04-jumped-to-preliminaries.png` and `05-scrolled-back-to-priced-lines.png`.

## Limits

- There is no collapsible row with a saved state here: the lines moved instead, so there is nothing to collapse or remember.
- The "Reviewed rate applied" notice and the save-status line sit above the lines for a moment after each save, so the first line starts about 100 px lower right after a save than after a reload. The harness records both.
- With many lines the Go to row and the sections move further down; the lines come first on purpose. The Go to row is still one scroll away from them.
- The Industry worksheets bar and the Price books header stay above the lines (about 190 px on desktop). I did not collapse them.
- The empty checkbox box in the Add a preliminary form was there before this change and is unchanged.
- Verified in the live development browser on one synthetic price sheet, one window pair; no production, native or hardware claim; Jev review is pending.
