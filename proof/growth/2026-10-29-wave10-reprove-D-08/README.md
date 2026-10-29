# D-08 re-proof on wave 10 (2026-10-29, w-plan)

Row: **D-08 Viewports and per-view scale**

Why: the wave 10 tree changes a file this row lists since its last pin `e73ecfd8`: src/studio/architect/sheetExport.test.ts (33 lines added). No product file this row lists changed.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `ea5de14b` (the chief's merge/wave-1029l tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10`, a `--no-ff` merge of integration 0c23bdb0 and ea5de14b whose tree is identical to ea5de14b outside the wave 10 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d08-viewport-scales.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-D-08/browser.
- Command: `node proof/growth/2026-10-29-wave10-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/d08-viewport-scales.log`; evidence `browser/d08-viewport-scales.json`.
- Unit tests: `unit-tests.log`, `node --experimental-strip-types --test src/studio/architect/sheetExport.test.ts` (the changed suite): 43 of 43 pass.
- This harness does not delete its Chrome profiles; the process TEMP pointed at a scratch folder outside the repository, deleted afterwards.

## Results and hand checks

Hand check: 9000 mm at 1:50 / 1:100 / 1:200 = 180 / 90 / 45 paper mm = 510.24 / 255.12 / 127.56 pt; 6000 mm = 340.16 / 170.08 / 85.04 pt (1 mm = 72/25.4 pt). In the exported A1 PDF (2384 x 1684 pt = 841 x 594 mm) each viewport has exactly 3 horizontal and 2 vertical segments at its own scale and 0 at the other two, at both sizes; the on-screen labels read 1:50, 1:100, 1:200; after viewport 1 is changed to 1:100 it measures at 1:100 and the others do not move; the same after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-D-08`): no difference once times and hashes are set aside; every measured figure is the same.

## Captures

6 captures in `runs/`; opened: desktop 02-viewport-1-changed (three viewports on A1; the two at 1:100 draw the plan the same size, the one at 1:200 half that) and tablet 03-after-reload (A1, the same three viewports after the reload).

## Proposed register text (append to the row)

Code commit `ea5de14b`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-29-wave10-reprove-D-08/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
