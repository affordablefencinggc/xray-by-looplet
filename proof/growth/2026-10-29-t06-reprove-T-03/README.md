# T-03 re-proof on the T-06 branch (2026-10-29, w-field)

Row: **T-03 Lengths, perimeters and counts**

Why: the T-06 branch (`feature/takeoff-t06-trade`, code commits `3d6035e1` and `7ca1f639`) changes files this row lists since its last pin `d0a5cdab`: src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `7ca1f639` on `feature/takeoff-t06-trade` (integration `07a71cc8` plus T-06), clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless, fresh context per run; real pointer and keyboard input.
- Harness: `browser/t03-sheet-set-totals.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-T-03/browser`.
- Command: `node proof/growth/2026-10-29-t06-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8137/`; exit 0; log `browser/run.log`; evidence `browser/t03-sheet-set-totals.json`.

## Results and hand checks

Against the wave 9 evidence (`proof/growth/2026-10-29-wave9-reprove-T-03`), every figure, label and check is the same; the only differences are random record ids, the server port, the commit. The hand checks recorded in the wave 9 package therefore hold unchanged. T-06 adds only an optional trade and work package to a takeoff item and a totals section; no figure this row checks moved.

## Captures

Opened: desktop 04-item-totals (Floor slab 100.00 m2 from 62.50 + 37.50, Slab edge 57.50 m, Posts 9 ea by sheet; each item row now also shows the T-06 Trade and Work package fields).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-29 on the T-06 branch (w-field; T-06 trade and work package changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the wave 9 re-proof. Code commit `7ca1f639`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-29-t06-reprove-T-03/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
