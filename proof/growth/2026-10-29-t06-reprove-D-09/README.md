# D-09 re-proof on the T-06 branch (2026-10-29, w-field)

Row: **D-09 Drawing revisions and supersession**

Why: the T-06 branch (`feature/takeoff-t06-trade`, code commits `3d6035e1` and `7ca1f639`) changes files this row lists since its last pin `d0a5cdab`: src/studio/domain.ts, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `7ca1f639` on `feature/takeoff-t06-trade` (integration `07a71cc8` plus T-06), clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless, fresh context per run; real pointer and keyboard input.
- Harness: `browser/d09-revisions.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-D-09/browser` (with its fixture/ folder, which the harness reads from its own package).
- Command: `node proof/growth/2026-10-29-t06-reprove-D-09/browser/d09-revisions.mjs http://127.0.0.1:8137/`; exit 0; log `browser/run.log`; evidence `browser/d09-revisions.json`.

## Results and hand checks

Against the wave 9 evidence (`proof/growth/2026-10-29-wave9-reprove-D-09`), every figure, label and check is the same; the only differences are random record ids, the server port, the commit. The hand checks recorded in the wave 9 package therefore hold unchanged. T-06 adds only an optional trade and work package to a takeoff item and a totals section; no figure this row checks moved.

## Captures

Opened: desktop 02-p1-superseded-p2-current (P1 Superseded, P2 Current) and tablet 03-p1-retrieved-in-measure ("NOT CURRENT", Revision P1, "Measurement paused").

## Proposed register text (append to the row)

Re-run and pinned 2026-10-29 on the T-06 branch (w-field; T-06 trade and work package changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the wave 9 re-proof. Code commit `7ca1f639`. Code: `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/calibrationRevision.ts`. Re-proof: `proof/growth/2026-10-29-t06-reprove-D-09/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
