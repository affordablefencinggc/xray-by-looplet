# R-07 re-run on the authored-design views branch (2026-10-30, w-field)

The branch `feature/review3d-r07-r08-design-views` (code commit `a077f6c4`, from integration `5be54206`) lets an authored design record a view.
This re-runs w-services' R-07 harness for the bundled Ruffles reconstruction, copied byte-identical from `proof/growth/2026-10-29-review3d-R-07/browser`.

- Code commit `a077f6c4`, source tree clean. Own vite dev server 127.0.0.1:8137; headless Chromium; real pointer and keyboard input.
- Log `browser/green.log`; evidence in `browser/`; captures in `runs/`; exports in `exports/`.
- Result: PASS at both sizes, 0 browser errors.
  - The 11 recorded Visual settings are restored.
  - The canvas pixel hash at record time, after restore and in the exported PNG's model area is 359024024 (desktop) and 985744714 (tablet), the same as w-services' pins.
- Captures opened: desktop 04 (Visual settings showing the recorded Custom look) and the tablet export (storm background, footer note "R-07 storm look").

Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
