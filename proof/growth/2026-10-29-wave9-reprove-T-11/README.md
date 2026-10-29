# T-11 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-11 Stock lengths, packs and wastage**

Why: the wave 9 tree changes files this row lists since its last pin `e00609835`: src/studio/TakeoffItemsView.tsx, src/studio/domain.ts, src/studio/store.ts, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t11-stock-lengths-packs.mjs`, copied from proof/growth/2026-10-29-ux-units-estimate-reprove-T-11/browser. The harness is the latest copy with one change, in `rowIndex`, because the item table moved: T-14 put a Choose check box in a new first column, so the old lookup (a row's first input) found no row named Floor. It now matches on the row's first input that is not a check box, which is the item name. Every assertion and expected value is unchanged. The first attempt with the unchanged harness is kept in `attempts/attempt-1-unchanged-harness/` ("Floor has a row"). The adjusted harness is committed in 2cdbacf1 and is the one that ran.
- Command: `node proof/growth/2026-10-29-wave9-reprove-T-11/browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8139/`; exit 0; log `browser/run.log`; evidence `browser/t11-stock-lengths-packs.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Hand check (room 10 x 7.5 m): Floor 75 m2, no waste, 10 m2 packs: ceil(75/10) = 8 packs = 80 m2, 5 m2 left over. Skirting perimeter 2 x (10 + 7.5) = 35 m, +10% = 38.5 m, 6 m lengths: ceil(38.5/6) = 7 = 42 m, 3.5 m left over; re-packed at 5 m: ceil(38.5/5) = 8 = 40 m, 1.5 m left over. Brackets 3 ea, packs of 2: 2 packs = 4 ea, 1 left over. Both sizes show exactly these "Buy" lines, the summary and evidence CSVs carry the purchase columns, clearing the Brackets pack removes its line, a 0 pack size is refused ("A stock length or pack size must be greater than 0"), and a reload keeps Floor 10, Skirting 5 and Brackets none; 0 browser errors.

Against the previous evidence: no difference. The item table now has the Choose column, an "Undo last takeoff change" button and a Classification section (T-14 and T-15). Previous evidence: `proof/growth/2026-10-29-ux-units-estimate-reprove-T-11`.

## Captures

6 captures in `runs/`; opened: desktop 01-purchase-lines (Skirting 38.50 m, Buy 7 x 6.00 m = 42.00 m; Brackets Buy 2 x 2 ea) and tablet 02-repacked-cleared-refused (Floor Buy 8 x 10.00 m2 = 80.00 m2; Skirting Buy 8 x 5.00 m = 40.00 m (1.50 m left over); Brackets pack cleared).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/store.ts`; `src/studio/takeoffPurchase.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-11/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
