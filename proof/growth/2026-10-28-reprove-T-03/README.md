# T-03 re-proof, 2026-10-28 (w-reprove)

Row: **T-03 Lengths, perimeters and counts** - Totals match independently
measured fixture values.

Why: `node scripts/proof-expiry.mjs --register` listed the row as expired:
`src/studio/SourceAreaEditor.tsx`, `TakeoffItemsView.tsx` and
`takeoffItems.ts` changed after its code commit 6837d02e. The chief asked for
a re-run and a new Code commit line.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); the run was made at branch
  commit a570ed16, which has no change under src, planning or scripts
  relative to 6bdf2f33. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/t03-sheet-set-totals.mjs`, a copy of
  `proof/growth/2026-10-22-t03-sheet-set-totals/browser/t03-sheet-set-totals.mjs`
  with only its output folder changed (fixture read from that package).
  Assertions unchanged; expectations are computed from the fixture geometry.
- Command: `node proof/growth/2026-10-28-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:51; log ends "T-03 acceptance passed at
  desktop-1280x800 and tablet-834x1112."

## Numbers checked by hand (both sizes)

- Scales: sheets 1 and 2 have a 400 pt = 10 m bar: 10 / 400 = 0.025 m/pt
  (shown "1 unit = 0.025 m"); sheet 3 a 400 pt = 20 m bar: 0.05 m/pt.
- Sheet 1: area 62.50 m2 with perimeter 32.50 m (a 10 x 6.25 m rectangle:
  10 x 6.25 = 62.5, 2 x (10 + 6.25) = 32.5), run 32.50 m, 3 posts.
- Sheet 2: area 37.50 m2, perimeter 25.00 m (7.5 x 5: 37.5 and 25), run
  25.00 m, 2 posts.
- Sheet 3: one run 47.50 m, 4 posts.
- Item totals: Boundary fence 32.5 + 25 + 47.5 = 105 m; Slab edge 32.5 + 25
  = 57.5 m; Floor slab 62.5 + 37.5 = 100 m2; Posts 3 + 2 + 4 = 9. Shown on
  screen and in the downloaded summary CSV exactly so; unchanged after a
  reload. Zero browser errors.

## Captures (10; 8 opened and inspected)

`runs/<size>/01-sheet-1-measured.png`, `02-sheet-2-measured.png`,
`03-sheet-3-measured.png`, `04-item-totals.png`, `05-after-reload.png`
(desktop all five, tablet 01, 03, 04 opened). CSVs:
`runs/<size>/takeoff-items-Synthetic-T03-Sheet-Set.csv`.

## Proposed register text (append to the T-03 row)

Code commit `6bdf2f33`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-03/README.md`.

## Limits

As in the row: straight-edged shapes, three sheets, two scales. Headless
Chrome. No production, native or customer-data claim. Jev review pending;
not an approval.
