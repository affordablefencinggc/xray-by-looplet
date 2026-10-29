# T-10 re-proof on the T-06 branch (2026-10-29, w-field)

Row: **T-10 Measurement source links**

Why: the T-06 branch (`feature/takeoff-t06-trade`, code commits `3d6035e1` and `7ca1f639`) changes files this row lists since its last pin `d0a5cdab`: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `7ca1f639` on `feature/takeoff-t06-trade` (integration `07a71cc8` plus T-06), clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless, fresh context per run; real pointer and keyboard input.
- Harness: `browser/live-navigation-check.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-T-10/browser`.
- Command: `OUT=proof/growth/2026-10-29-t06-reprove-T-10/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-29-t06-reprove-T-10/browser/live-navigation-check.mjs`, once per size (1280 x 800, then 834 x 1112); log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.

## Results and hand checks

Against the wave 9 evidence (`proof/growth/2026-10-29-wave9-reprove-T-10`), every figure, label and check is the same; the only differences are random record ids, the server port, the commit, the PDF fixture's SHA-256 (the harness writes its synthetic PDF afresh each run) and the preview's vertical position on the tablet by up to 31 px (the takeoff panel above it is taller with the T-06 fields; the check that the focused region is inside the preview passed). The hand checks recorded in the wave 9 package therefore hold unchanged. T-06 adds only an optional trade and work package to a takeoff item and a totals section; no figure this row checks moved.

## Captures

Opened: desktop focused-area-page-2 (the slab area on page 2 focused) and tablet tablet-last-region (the marker on page 3 focused at 2000%).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-29 on the T-06 branch (w-field; T-06 trade and work package changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the wave 9 re-proof. Code commit `7ca1f639`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: `proof/growth/2026-10-29-t06-reprove-T-10/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
