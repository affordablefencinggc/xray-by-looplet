# Drawings layout fixes from the Chrome re-walk of the resize limits

Not a register row. `xray-engine-ab` walked the Drawings resize limits (merge 2bb7dbfd) and found three things worse than before
(`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`, re-walk 11). The chat that built the limits did not get to them, so the chief took them over.

## What changed

1. **The plan bar stays in view.** At the default size on desktop the plan bar was at y 890 in an 800 px window, below the first screen.
   `.sheets-plan-box > .size-handle` (`src/studio/sheetsLayout.css`) now sticks to the bottom of the scrolling area while any of the plan is
   on screen, so a tall plan never leaves its bar out of reach. The default size is unchanged, so the plan stays as large as before.
2. **The bar names the end of its range.** `limitHint` in `src/studio/sheetsLayout.ts` and `SizeHandle` in `src/studio/SheetsResize.tsx`: at the
   floor the hint reads "Drag to resize - smallest size", at the plan's largest usable size "... largest the plan can use", and nothing extra in between.
3. **The archive review is never clipped.** On tablet the archive impact preview opened inside the register's own 300 px list box, so only its
   heading showed and Confirm was below the clip. `src/studio/sheetManager.css`: the list has no height limit while an archive review is open
   (`:has(.sheet-archive-review)`), and `src/studio/SheetManager.tsx` scrolls the review into view when it opens.

## Proof

- `tests/ts-sheets-layout-tests.log`: a unit test for `limitHint` (13 tests in the file pass). `npx tsc --noEmit` clean, full src suite 450 tests, 0 failures.
- Browser, desktop 1280x800 and tablet 834x1112, real pointer events and keys: `browser/layout-fixes.json` and `runs/`, on the 14-sheet synthetic set.
  The bar is inside the visible area at the default size and after a 120 px scroll; Home and End give the two hints and the middle gives none;
  the archive review opens with the list not overflowing and Confirm archive inside the visible area. Captures inspected:
  `runs/desktop-1280x800/01-first-screen-bar-in-view.png`, `runs/desktop-1280x800/02-smallest-size-hint.png`,
  `runs/tablet-834x1112/03-archive-review-confirm-in-view.png`.
- Red run against a server without the change (`browser/layout-fixes-red.json`): the bar sits at y 770-792 against a visible area ending at y 755.
- The earlier Drawings journeys still pass at both sizes on this code: resizable plan, resize limits, UI entry points, D-05 restore.

## Limits

- The sticky bar covers the bottom of the plan by about 28 px while the plan is taller than the window; the plan can still be scrolled under it.
- Opening an archive review makes the register list long until it is cancelled or confirmed.
- Not walked in Chrome by another chat yet. Mouse and keyboard only, no real touch device.
- No Jev review, no production or native claim.
