# T-03 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-03 Lengths, perimeters and counts**

Why: the wave 9 tree changes files this row lists since its last pin `e00609835`: src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t03-sheet-set-totals.mjs`, copied from proof/growth/2026-10-29-ux-units-estimate-reprove-T-03/browser. The harness is the latest copy with one change, in `itemTotals`, because the item table moved: T-14 put a Choose check box in a new first column, so the old lookup (the row's first input, and the second cell) read the check box value "on" as every item's name. It now reads the name from the row's first input that is not a check box, and the By sheet cell as the cell after the name cell. Every assertion and expected value is unchanged. The first attempt with the unchanged harness is kept in `attempts/attempt-1-unchanged-harness/` (it failed on the item names; the three sheet measurements before it had passed). The adjusted harness is committed in 2cdbacf1 and is the one that ran.
- Command: `node proof/growth/2026-10-29-wave9-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8139/`; exit 0; log `browser/run.log`; evidence `browser/t03-sheet-set-totals.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Hand check from the fixture geometry: sheets 1 and 2 at 10 m per 400 pt = 0.025 m/pt, sheet 3 at 20 m per 400 pt = 0.05 m/pt. Ground floor 400 x 250 pt = 10 x 6.25 m: perimeter 32.5 m, area 62.5 m2, 3 posts. First floor 300 x 200 pt = 7.5 x 5 m: 25 m, 37.5 m2, 2 posts. Site plan run 400 + 200 + 350 = 950 pt x 0.05 = 47.5 m, 4 posts. Totals: fence 32.5 + 25 + 47.5 = 105 m, slab edge 32.5 + 25 = 57.5 m, slab 62.5 + 37.5 = 100 m2, posts 9. Both sizes show exactly these per sheet and in total, the downloaded summary CSV carries the same, and a reload keeps 3 runs and 11 annotations; 0 browser errors.

Against the previous evidence the figures are the same; on the tablet this run's picks landed exactly on the fixture points (25, 37.5, 47.5 and 105), where the previous run read 24.9998, 37.4995, 47.4929 and 104.993, all within the harness tolerance. The item table now has the Choose column and a Classification section (T-14 and T-15). Previous evidence: `proof/growth/2026-10-29-ux-units-estimate-reprove-T-03`.

## Captures

10 captures in `runs/`; opened: desktop 04-item-totals (the Choose column; slab 62.50 + 37.50 = 100.00 m2, slab edge 57.50 m, posts 3 + 2 + 4 = 9) and tablet 02-sheet-2-measured (First floor, 37.50 m2, perimeter 25.00 m).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
