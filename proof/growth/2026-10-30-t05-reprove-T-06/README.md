# T-06 re-proof on the T-05 basis branch (2026-10-30, w-field)

Row: **T-06 Trade and work-package classification**

Why: the T-02 and T-06 branch (`feature/takeoff-t02-axes`, stacked on `feature/takeoff-t06-trade`) changes files this row lists since its last pin `1f08d79a`: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `1cfd2681` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13 fix. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/t06-trade-packages.mjs`, copied unchanged from `proof/growth/2026-10-30-t02-t06-reprove-T-06/browser`, the package that pinned this row at `1f08d79a`.
- Command: `node proof/growth/2026-10-30-t05-reprove-T-06/browser/t06-trade-packages.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t06.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-30-t02-t06-reprove-T-06`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. T-05 adds a line under an area's quantity and under an area item's sheet quantities saying what the area rests on; no figure this row checks moved.

## Captures

Opened: tablet 08-after-reload (the trade and work package tables: Carpentry 9.00 m, Plasterboard 0.00 m, WP-3 Walls 9.00 m, both checks green).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-05 basis branch (w-field; the T-05 basis on screen changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `1f08d79a`. Code commit `1cfd2681`. Code: `src/studio/takeoffTrades.ts`; `src/studio/domain.ts`; `src/studio/store.ts`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/takeoffBulk.test.ts`. Re-proof: `proof/growth/2026-10-30-t05-reprove-T-06/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
