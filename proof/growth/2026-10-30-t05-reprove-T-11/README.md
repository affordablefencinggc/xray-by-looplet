# T-11 re-proof on the T-05 basis branch (2026-10-30, w-field)

Row: **T-11 Stock lengths, packs and wastage**

Why: the T-02 and T-06 branch (`feature/takeoff-t02-axes`, stacked on `feature/takeoff-t06-trade`) changes files this row lists since its last pin `1f08d79a`: src/studio/TakeoffItemsView.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `1cfd2681` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13 fix. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/t11-stock-lengths-packs.mjs`, copied unchanged from `proof/growth/2026-10-30-t02-t06-reprove-T-11/browser`, the package that pinned this row at `1f08d79a`.
- Command: `node proof/growth/2026-10-30-t05-reprove-T-11/browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t11-stock-lengths-packs.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-30-t02-t06-reprove-T-11`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. T-05 adds a line under an area's quantity and under an area item's sheet quantities saying what the area rests on; no figure this row checks moved.

## Captures

Opened: desktop 01-purchase-lines (Skirting 35.00 m, 38.50 m with 10% waste, "Buy 7 x 6.00 m = 42.00 m"; Brackets 3 ea, "Buy 2 x 2 ea = 4").

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-05 basis branch (w-field; the T-05 basis on screen changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `1f08d79a`. Code commit `1cfd2681`. Code: `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/store.ts`; `src/studio/takeoffPurchase.test.ts`. Re-proof: `proof/growth/2026-10-30-t05-reprove-T-11/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
