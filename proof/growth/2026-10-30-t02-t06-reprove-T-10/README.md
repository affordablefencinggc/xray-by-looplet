# T-10 re-proof on the T-02 and T-06 branch (2026-10-30, w-field)

Row: **T-10 Measurement source links**

Why: the T-02 and T-06 branch (`feature/takeoff-t02-axes`, stacked on `feature/takeoff-t06-trade`) changes files this row lists since its last pin `d0a5cdab`: src/studio/IsoCanvas.tsx, src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `1f08d79a` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13 fix. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/live-navigation-check.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-T-10/browser`, the package that pinned this row at `d0a5cdab`.
- Command: `OUT=proof/growth/2026-10-30-t02-t06-reprove-T-10/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-30-t02-t06-reprove-T-10/browser/live-navigation-check.mjs`, once per size (1280 x 800, then 834 x 1112); both exit 0 at the first attempt; log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-29-wave9-reprove-T-10`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. On the tablet the preview's vertical position differs by up to 31 px (the takeoff panel above it is taller with the T-06 fields); the check that each focused region is inside the preview passed. The hand checks recorded there therefore hold unchanged. T-06 adds an optional trade and work package to a takeoff item and a totals section; T-02 adds separate scales across and down, used only on a sheet the person locked that way. No figure this row checks moved.

## Captures

Opened: tablet tablet-last-region (the marker on page 3 focused at 2000%).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-02 and T-06 branch (w-field; T-06 trade and work package and T-02 separate scales changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `d0a5cdab`. Code commit `1f08d79a`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: `proof/growth/2026-10-30-t02-t06-reprove-T-10/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
