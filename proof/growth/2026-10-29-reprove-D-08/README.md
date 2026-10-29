# D-08 re-proof, 2026-10-29 (w-reprove)

Row: **D-08 Viewports and per-view scale**

Why: Expired (ArchitectSheets.tsx, sheets.ts and sheetExport.test.ts changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d08-viewport-scales.mjs`, a copy of the 2026-10-28 re-proof harness (output folder only).
- Command: `node proof/growth/2026-10-29-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d08-viewport-scales.json` (zero browser errors).

## Results and hand checks

Hand check: 9000 mm at 1:50 / 1:100 / 1:200 = 180 / 90 / 45 paper mm = 510.24 / 255.12 / 127.56 pt; 6000 mm = 340.16 / 170.08 / 85.04 pt (1 mm = 72/25.4 pt). In the exported A1 PDF (2384 x 1684 pt) each viewport has exactly 3 horizontal and 2 vertical segments within 0.5% at its own scale and 0 at the other two scales, at both sizes; after viewport 1 is changed to 1:100 it measures at 1:100 and the others do not move; the same after a reload.

## Captures

6 captures; opened desktop 01-three-viewports and tablet 02-viewport-1-changed. PDFs in `runs/<size>/`.

## Proposed register text (append to the D-08 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-08/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
