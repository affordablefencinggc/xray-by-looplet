# T-03 re-proof, 2026-10-29 (w-reprove)

Row: **T-03 Lengths, perimeters and counts**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t03-sheet-set-totals.mjs`, a copy of the 2026-10-28 re-proof harness (fixture from proof/growth/2026-10-22-t03-sheet-set-totals).
- Command: `node proof/growth/2026-10-29-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t03-sheet-set-totals.json` (zero browser errors).

## Results and hand checks

Both sizes, calibrated with the mouse from each sheet's own scale bar: sheets 1-2 400 pt = 10 m (0.025 m/pt), sheet 3 400 pt = 20 m (0.05 m/pt). Sheet 1 area 62.50 m2 (10 x 6.25) with perimeter 32.50 m, sheet 2 area 37.50 m2 (7.5 x 5) with perimeter 25.00 m, sheet 3 run 47.50 m. Totals on screen and in the summary CSV: Boundary fence 32.5 + 25 + 47.5 = 105 m; Slab edge 32.5 + 25 = 57.5 m; Floor slab 62.5 + 37.5 = 100 m2; Posts 3 + 2 + 4 = 9; unchanged after a reload.

## Captures

10 captures; opened desktop 04-item-totals and tablet 03-sheet-3-measured.

## Proposed register text (append to the T-03 row)

Code commit `b8bb1d4e`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-03/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
