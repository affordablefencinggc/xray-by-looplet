# Scroll cue: a table that overflows by a few pixels shows no cue

Result: **shipped, no register row ticked.** Code commit: `5b1aae9f293571cbb58dea3ad8e8e23b88c740b4`. Harness and break-on-purpose records: `5413e45b` and `099c0451`.

## What was reported

The chrome re-walk 5 (T-03 scroll cue) found that on tablet the "More columns to the right. Scroll sideways to see them." line and edge shadow showed on the takeoff items table although nothing was hidden: the table was 780 px wide in a 778 px box, so it overflowed by 2 px and every column, including Remove, was fully visible. The fix list asked for a small tolerance.

## What I reproduced (before the change)

The new harness (`browser/scroll-cue-tolerance.mjs`) lays the items table out as the app does. At tablet 834x1112 it measures the table at 780 px in a 778 px box (overflow 2 px). With the old 1 px tolerance put back, the cue shows: `tests/red-old-one-pixel-tolerance-tablet.json` records `{"overflow":2,"table":780,"box":778,"hint":true,"attr":"right"}` and fails the check "the cue shows only when more than 8 px overflow".

## What I changed

- `src/studio/scrollCue.ts` (new): `moreColumnsToTheRight` and `SCROLL_CUE_TOLERANCE_PX = 8`. The cue shows only when the table overflows by more than 8 px and more than 8 px are still hidden to the right of what has been scrolled into view.
- `src/studio/ScrollableTable.tsx`: measures through that helper instead of the old 1 px test. The plumbing tables and the takeoff items table both use this component, so both get the tolerance.
- `src/studio/scrollCue.test.ts` (new, listed in `scripts/src-test-files.json`): 3 tests: fits or 2 px over (no cue), 8 px over (no cue), 9 px over (cue), the desktop case, part-way along, at the end, within 8 px of the end, and that the component uses the helper.
- `src/studio/TakeoffItemsView.test.ts` and `src/studio/industries/plumbing/PlumbingDraftPanel.test.ts`: these two component tests compile their imports by hand; they now compile `scrollCue.ts` as well.
- The older cue harnesses (`2026-10-22-t03-items-table-fit/browser/t03-items-scroll-cue.mjs` and `2026-10-24-plumbing-table-fit/browser/plumbing-scroll-cue.mjs`) decided "this table overflows" with the same 1 px threshold; they now use 8 px. Their evidence was re-taken on this code (below).

## Result (after the change)

- As laid out at desktop 1280x800: the table is 780 px in a 564 px box (216 px hidden) and the cue shows.
- As laid out at tablet 834x1112: 780 px in a 778 px box (2 px over) and no cue shows; every column including Remove is visible.
- On the real wrapper, forced to overflow by exactly 0, 2 and 8 px: no cue. By 9 and 40 px: the cue shows (text and edge shadow). Scrolled to the end, or to within 8 px of the end, it goes; 20 px short of the end it stays. This holds at both viewports.

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` exit 0; `vite build` exit 0 (the database migration step is not run).
- `tests/src-tests.log`: the standing source suite, 4077 tests in 12 batches, 0 failures, at `5413e45b`.
- `tests/scroll-cue-suite.log`: scrollCue, TakeoffItemsView and PlumbingDraftPanel tests, 37 tests, 0 failures.
- The all-screens smoke gate: 90 screens visited, 0 problems.
- `proof:expiry`: U-09 went stale because `TakeoffItemsView.test.ts` changed; it is re-proved on the current code in its own proof commits. Nothing else changed state.

## Break-on-purpose (each run restored its file afterwards)

- `tests/red-old-one-pixel-tolerance-tablet.log` and `.json`: tolerance back to 1 px, tablet only. Fails on the organic case above (a 2 px overflow shows the cue).
- `tests/red-old-one-pixel-tolerance.log` and `.json`: tolerance back to 1 px, both viewports. Two unit tests fail and the harness fails at "2 px of overflow shows no cue" (the cue shows at attr right).
- `tests/red-tolerance-too-large.log` and `.json`: tolerance 100 px. One unit test fails and the harness fails at "9 px of overflow shows the cue" (a real hidden column goes unannounced).

## Browser evidence

Harness: `browser/scroll-cue-tolerance.mjs`; result `browser/scroll-cue-tolerance.json`: **PASS**, 2 runs, 4 captures, 0 console or page errors, against the committed tree (`source.changes` empty). Real Chromium at desktop 1280x800 and tablet 834x1112. Click path: Drawings > open a synthetic drawing > Takeoff > add two items > the items table; the wrapper width is then set in the page to force an exact overflow, and the real scroll position is changed to check the end of the table.

I opened and inspected all four captures:

- `runs/desktop-1280x800/01-as-laid-out.png` - the items table clipped on the right with "More columns to the right. Scroll sideways to see them." and the edge shadow.
- `runs/tablet-834x1112/01-as-laid-out.png` - all columns visible including Remove, no line, no shadow (2 px over).
- `runs/tablet-834x1112/02-overflow-2px-no-cue.png` - the same with the overflow forced to 2 px: no cue.
- `runs/tablet-834x1112/03-overflow-40px-cue.png` - forced to 40 px: Remove is clipped, the line and the edge shadow show.

The forced-width captures are taken at tablet only: at desktop a forced 778 px wrapper does not fit its 564 px column and spills over the layout, so those captures would mislead. The forced-width checks themselves still run at both viewports.

The older harnesses were re-run on this code with the new threshold and pass at both viewports: `2026-10-22-t03-items-table-fit/browser/t03-items-scroll-cue.json` (PASS; at tablet the 3-sheet table fits and shows no cue, and the caption of capture 06 now follows what was measured) and `2026-10-24-plumbing-table-fit/browser/plumbing-scroll-cue.json` (exit 0, 0 browser errors).

## Limits

- The 8 px tolerance is my choice, not an agreed value. A column clipped by 8 px or less (almost always padding or a border) is not announced.
- Verified in the live development browser only, on a synthetic drawing: no production, native or hardware claim, and Jev review is pending.
