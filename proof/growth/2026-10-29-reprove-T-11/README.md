# T-11 re-proof, 2026-10-29 (w-reprove)

Row: **T-11 Stock lengths, packs and wastage**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t11-stock-lengths-packs.mjs`, a copy of the 2026-10-28 re-proof harness.
- Command: `node proof/growth/2026-10-29-reprove-T-11/browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t11-stock-lengths-packs.json` (zero browser errors).

## Results and hand checks

Room 10 x 7.5 m. Floor 75 m2 / 10 m2 packs = 7.5 -> 8 packs = 80 m2, 5 left over; Skirting 2 x (10 + 7.5) = 35 m + 10% = 38.5 m / 6 m = 6.42 -> 7 = 42 m, 3.5 left over; Brackets 3 / 2 -> 2 packs = 4, 1 left over; re-packed to 5 m: 38.5 / 5 = 7.7 -> 8 = 40 m, 1.5 left over; a 0 pack refused ("A stock length or pack size must be greater than 0."); all shown exactly so and kept after a reload.

## Captures

6 captures; opened tablet 01-purchase-lines. CSVs in `runs/<size>/`.

## Proposed register text (append to the T-11 row)

Code commit `b8bb1d4e`. Code: `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/store.ts`; `src/studio/takeoffPurchase.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-11/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
