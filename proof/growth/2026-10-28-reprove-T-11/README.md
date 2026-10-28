# T-11 re-proof, 2026-10-28 (w-reprove)

Row: **T-11 Stock lengths, packs and wastage** - Purchased quantities remain
distinct from net measured demand.

Why: listed as expired (`TakeoffItemsView.tsx`, `domain.ts`, `store.ts`,
`takeoffItems.ts` changed after d1727422). The chief asked for a re-run and a
new Code commit line.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330`; run at branch commit a570ed16 (no change under
  src relative to 6bdf2f33). Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/t11-stock-lengths-packs.mjs`, a copy of
  `proof/growth/2026-10-22-t11-stock-lengths-packs/browser/t11-stock-lengths-packs.mjs`
  with only its output folder changed. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-T-11/browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:52.

## Numbers checked by hand (both sizes)

Synthetic room 10 m x 7.5 m:
- Floor 75 m2, waste 0, 10 m2 packs: 75 / 10 = 7.5, round up 8 packs = 80 m2,
  5 m2 left over. Shown "Buy 8 x 10.00 m2 = 80.00 m2 (5.00 m2 left over)".
- Skirting = perimeter 2 x (10 + 7.5) = 35 m, waste 10% = 38.5 m, 6 m
  lengths: 38.5 / 6 = 6.42, round up 7 = 42 m, 3.5 m left over. Shown so.
- Brackets 3 ea in packs of 2: 2 packs = 4, 1 left over. Shown so.
- Re-pack Skirting to 5 m: 38.5 / 5 = 7.7, 8 lengths = 40 m, 1.5 m left
  over. Shown so. Clearing the Brackets pack removes its Buy line; a pack of
  0 is refused ("A stock length or pack size must be greater than 0.") with
  the stored value kept; everything survives a reload.
- Both CSVs carry PackSize, PacksToBuy, PurchasedQuantity, SurplusQuantity
  beside net and order quantities. Zero browser errors.

## Captures (6; 4 opened and inspected)

`runs/<size>/01-purchase-lines.png`, `02-repacked-cleared-refused.png`,
`03-after-reload.png` (desktop 01, 02; tablet 01, 03 opened). The desktop
capture 02 shows the re-packed line; the refusal text is in the evidence
JSON, not in the frame. CSVs: `runs/<size>/takeoff-items-summary.csv`,
`takeoff-evidence.csv`.

## Proposed register text (append to the T-11 row)

Code commit `6bdf2f33`. Code: `src/studio/takeoffItems.ts`; `src/studio/domain.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/store.ts`; `src/studio/takeoffPurchase.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-11/README.md`.

## Limits

As in the row. Headless Chrome. No production, native or customer-data
claim. Jev review pending; not an approval.
