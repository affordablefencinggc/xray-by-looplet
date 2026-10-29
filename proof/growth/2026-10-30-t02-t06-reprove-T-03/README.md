# T-03 re-proof on the T-02 and T-06 branch (2026-10-30, w-field)

Row: **T-03 Lengths, perimeters and counts**

Why: the T-02 and T-06 branch (`feature/takeoff-t02-axes`, stacked on `feature/takeoff-t06-trade`) changes files this row lists since its last pin `d0a5cdab`: src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `1f08d79a` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13 fix. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/t03-sheet-set-totals.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-T-03/browser`, the package that pinned this row at `d0a5cdab`.
- Command: `node proof/growth/2026-10-30-t02-t06-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t03-sheet-set-totals.json`.

An earlier round on `6f700c07` (this branch merged with wave 13a, before wave 14 and the finding 13 fix) failed T-03 once at its first calibration (0.0249994 m per point, where the scale bar's snapped ends give 0.025), straight after a large merge had changed the files the development server serves. The same harness then passed on the integration tip `8ed455d9` and on `6f700c07` itself, and passed at the first attempt in the recorded round on `1f08d79a`. Those runs were not kept.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-29-wave9-reprove-T-03`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. T-06 adds an optional trade and work package to a takeoff item and a totals section; T-02 adds separate scales across and down, used only on a sheet the person locked that way. No figure this row checks moved.

## Captures

Opened: desktop 04-item-totals (Floor slab 100.00 m2 from 62.50 + 37.50, Slab edge 57.50 m, Posts 9 ea by sheet, with the T-06 Trade and Work package fields).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-02 and T-06 branch (w-field; T-06 trade and work package and T-02 separate scales changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `d0a5cdab`. Code commit `1f08d79a`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-30-t02-t06-reprove-T-03/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
