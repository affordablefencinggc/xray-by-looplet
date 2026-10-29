# D-08 re-proof on wave 8 (2026-10-29, w-plan)

Row: **D-08 Viewports and per-view scale**

Why: the wave 8 tree changes files this row lists since its last pin `c34ff1db`: src/studio/architect/sheetExport.test.ts, src/studio/architect/sheets.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d08-viewport-scales.mjs`, copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-08/browser (identical to proof/growth/2026-10-29-reprove-D-08/browser).
- Command: `node proof/growth/2026-10-29-wave8-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8139/`; exit 0; log `browser/d08-viewport-scales.log`; evidence `browser/d08-viewport-scales.json`.

## Results and hand checks

Hand check: 9000 mm at 1:50 / 1:100 / 1:200 = 180 / 90 / 45 paper mm = 510.24 / 255.12 / 127.56 pt; 6000 mm = 340.16 / 170.08 / 85.04 pt (1 mm = 72/25.4 pt). In the exported A1 PDF (2384 x 1684 pt) each viewport has exactly 3 horizontal and 2 vertical segments at its own scale and 0 at the other two, at both sizes; after viewport 1 is changed to 1:100 it measures at 1:100 and the others do not move; the same after a reload.

Against the previous evidence: no difference (the PDF bytes differ, as expected with the embedded font; every measured figure is the same).

## Captures

6 captures in `runs/`; opened: desktop 02-viewport-1-changed (three viewports, viewport 1 at 1:100), tablet 03-after-reload (A1, three viewports).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-D-08/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
