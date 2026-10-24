# Drawings > Sheets & files: drag bars to resize the sheet list and the plan

Result: **shipped, no register row ticked.** Code commits: `fb339e209338b993aab4470255fbe87b7f91d068` (the change) and `edb22dce9db4fcfa033cb231c26989b84adfdd40` (classifies the new storage key in the key-family test). Harness and break-on-purpose records: `13828591`.

**Changed afterwards:** the figures and behaviour below are as at `fb339e20` / `edb22dce`. Two things changed in `71512b5f` (see `proof/growth/2026-10-25-drawings-resize-limits/steps/DRAWINGS-RESIZE-LIMITS.md`): the plan bar now stops at what the plan can use at its width (so End is no longer 2400 px, and a saved 99999 is no longer shown as a 2400 px box), and the plan now sits above Manage sheets instead of below it. This package's harness was updated to follow both and passes at both viewports on the current code.

## What was reported

Daniel sent a screenshot of Drawings > Sheets & files with a 14-sheet PDF and said: "you can only see the tiniest bit of the plans. We should always be able to adjust the headers and drag them." In the screenshot the sheet register fills the screen and the plan is a small thumbnail far below it.

## What I reproduced (before the change)

On a synthetic 14-sheet A3 PDF (`fixture/Synthetic-14-Sheet-Set.pdf`, invented content), in the same browser, at the two allowed sizes:

- Desktop 1280x800: the sheet register block was 934 px tall (the sheet list alone 480 px), the plan box was a fixed 420 px, the plan area 361 px, and the plan image 465x329 px. The plan began 1191 px down the page, below the 800 px window.
- Tablet 834x1112: plan image 454x321 px in a 353 px plan area, again below the register.
- Nothing on the screen could be dragged to change either size.

## What I changed

- `src/studio/SheetsResize.tsx` (new): a resize bar, `SizeHandle`, with `role="separator"`, a visible "Drag to resize" label, mouse and touch dragging (pointer capture), the arrow keys (24 px steps, 96 px with Shift), Home and End, and double-click to reset. `ResizablePlan` wraps the plan; `SheetListHandle` goes under the sheet list.
- `src/studio/sheetsLayout.ts` (new): the sizes, their bounds (list 96 to 1200 px, plan 240 to 2400 px), clamping, the keyboard rule, and the saved layout. The saved value is untrusted: anything that is not a plain number inside its bounds becomes the default, reading never writes, and a failing read or write never throws.
- `src/studio/sheetsLayout.css` (new), `src/studio/SheetManager.tsx` (the list takes its height from the saved layout and shows its bar), `src/studio/Studio.tsx` (the Sheets & files plan is wrapped in `ResizablePlan`).
- Defaults: plan 640 px (was a fixed 420 px minimum), list 300 px (was 480 px).
- The sizes are remembered on this browser profile under `xray:sheets-layout:v1`. The standing key-family test lists it as a display preference (`src/studio/persistence/adversarialStores.test.ts`).
- `src/studio/sheetsLayout.test.ts` (new, listed in `scripts/src-test-files.json`): 7 tests.

## Result (after the change)

- Default: plan image 776x549 px on desktop (was 465x329) and 765x541 px on tablet (was 454x321); the sheet list is 300 px.
- Dragging the plan bar down 200 px makes the plan box 200 px taller (640 to 840 px). On desktop the plan grows from 776 to 964 px wide. On tablet it grows from 765 to 778 px wide: the plan fits its box, so on a narrow column the width of the column is the limit.
- Dragging the sheet list bar up 200 px makes the list 200 px shorter (300 to 100 px) and moves the plan up the page by 200 px.
- Dragged to the top, the plan stops at its 240 px minimum; double-click puts it back to 640 px.
- After a reload the same sizes come back (list 196 px, plan 640 px). Damaged stored bytes (`not json {`) give the defaults and are left alone; a non-number gives the default; an absurd number (1e12) is pulled in to the 2400 px maximum.

## Gates

- `tests/typecheck-and-build.log`: `tsc --noEmit` exit 0; `vite build` exit 0 (the database migration step is not run).
- `tests/src-tests.log`: the standing source suite, 4070 tests in 12 batches, 0 failures, at `edb22dce`.
- `tests/resizable-plan-suite.log`: sheetsLayout, sheetSuggestions and adversarialStores tests, 80 tests, 0 failures.
- The all-screens smoke gate (`node scripts/smoke-all-screens.mjs`): 90 screens visited, 0 problems.
- Nine partial rows list `Studio.tsx`, `SheetManager.tsx` or `adversarialStores.test.ts` as code they were proved against; they went stale when this landed and are re-proved on the current code in their own proof commits.

## Break-on-purpose (each run restored its file afterwards)

- `tests/red-drag-does-nothing.log` and `.json`: the pointer-move handler no longer changes the size. The unit tests stay green (they do not drag); the browser harness fails: "the plan box grew by the drag distance: 0 is not within 3 of 200".
- `tests/red-no-clamp.log` and `.json`: sizes are no longer held inside their bounds. Four unit tests fail and the harness fails at "dragged to the top it stops at the minimum" (-60 instead of 240).
- `tests/red-plan-height-not-applied.log` and `.json`: the plan height is no longer applied. The harness fails because the plan never appears.
- `tests/red-sizes-not-saved.log` and `.json`: the sizes are never written. Two unit tests fail and the harness fails after the reload (300 instead of 196).

## Browser evidence

Harness: `browser/drawings-resizable-plan.mjs`; result `browser/drawings-resizable-plan.json`: **PASS**, 2 runs, 6 captures, 0 console or page errors, against the committed tree (`source.changes` empty). Real mouse drags and real key presses in Chromium at desktop 1280x800 and tablet 834x1112. Click path: Open drawing (14-page PDF) > Drawings > Sheets & files; drag the plan bar; drag the sheet list bar; keyboard on each bar; reload; damaged stored bytes.

I opened and inspected all six captures:

- `runs/desktop-1280x800/01-plan-default-size.png` - the lower part of the plan at its default size with the "Drag to resize" bar under it.
- `runs/desktop-1280x800/02-plan-dragged-taller.png` - the top of the plan after the 200 px drag: a much larger plan filling the pane.
- `runs/desktop-1280x800/03-sheet-list-shortened.png` - the sheet list shortened to two rows, its bar under it (focused), and the plan starting right after.
- `runs/tablet-834x1112/01-plan-default-size.png`, `02-plan-dragged-taller.png`, `03-sheet-list-shortened.png` - the same three states on tablet. The taller box gives the plan more room above and below, but not more width.

## Limits

- Only the Sheets & files plan and its sheet list have drag bars. The Takeoff measuring plan, the 3D viewer, the left Project sheets rail and the right-hand inspectors do not; "always adjust any header" is a wider job than this change.
- The plan fits its box, so a narrow column limits how large it can get; Takeoff's zoom is the way to see more detail.
- Sizes are kept per browser profile on this device, not per project or per person.
- Dragging was exercised with a mouse at the two allowed sizes. The bar sets `touch-action: none` and uses pointer events, but no real touch device was used.
- The fixture is a synthetic 14-sheet set, not a real project set. Verified in the live development browser only: no production, native or hardware claim, and Jev review is pending.
