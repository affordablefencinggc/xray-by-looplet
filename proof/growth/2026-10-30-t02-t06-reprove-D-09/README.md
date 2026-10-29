# D-09 re-proof on the T-02 and T-06 branch (2026-10-30, w-field)

Row: **D-09 Drawing revisions and supersession**

Why: the T-02 and T-06 branch (`feature/takeoff-t02-axes`, stacked on `feature/takeoff-t06-trade`) changes files this row lists since its last pin `d0a5cdab`: src/studio/CalibrationPanel.tsx, src/studio/domain.ts, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `1f08d79a` on `feature/takeoff-t02-axes`: integration `8ed455d9` (wave 14) plus T-06, T-02 and the review finding 13 fix. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/d09-revisions.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-D-09/browser` (with its fixture/ folder, which the harness reads from its own package), the package that pinned this row at `d0a5cdab`.
- Command: `node proof/growth/2026-10-30-t02-t06-reprove-D-09/browser/d09-revisions.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/d09-revisions.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-29-wave9-reprove-D-09`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. T-06 adds an optional trade and work package to a takeoff item and a totals section; T-02 adds separate scales across and down, used only on a sheet the person locked that way. No figure this row checks moved.

## Captures

Opened: desktop 02-p1-superseded-p2-current (P1 Superseded, P2 Current) and tablet 03-p1-retrieved-in-measure ("NOT CURRENT", Revision P1, "Measurement paused"; the calibration panel offers no second reference, as there is no first).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-02 and T-06 branch (w-field; T-06 trade and work package and T-02 separate scales changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `d0a5cdab`. Code commit `1f08d79a`. Code: `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/calibrationRevision.ts`. Re-proof: `proof/growth/2026-10-30-t02-t06-reprove-D-09/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
