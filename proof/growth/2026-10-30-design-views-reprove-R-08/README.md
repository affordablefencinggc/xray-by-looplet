# R-08 re-run on the authored-design views branch (2026-10-30, w-field)

The branch `feature/review3d-r07-r08-design-views` (code commit `a077f6c4`, from integration `5be54206`) lets an authored design record a view.
This re-runs w-services' R-08 harness for the bundled Ruffles reconstruction, copied byte-identical from `proof/growth/2026-10-29-review3d-R-08/browser`.

- Code commit `a077f6c4`, source tree clean. Own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Log `browser/green.log`; evidence in `browser/`; captures in `runs/`; exports in `exports/`.
- Result: PASS, 2 walks (desktop 1280x800, tablet 834x1112), 48 checks, 14 captures, 0 browser errors.
  - The record keeps "Selected part: roof-main-east | Note: Check the north corner", the camera and "Scene ruffles ... saved with this project on this device".
  - Restore puts the camera, selection and options back, and the restored pixels equal the recorded ones (desktop 114290199, tablet 462606451), also after a reload.
  - A different drawing shows "Not recorded" with Restore off.
- Captures opened: tablet 02 (the record card), desktop 07 (the different drawing with no record).

Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
