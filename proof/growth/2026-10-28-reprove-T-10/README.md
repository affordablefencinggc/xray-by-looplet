# T-10 re-proof, 2026-10-28 (w-reprove)

Row: **T-10 Measurement source links** - Each quantity opens the exact source
page, focuses its region, visibly highlights the linked geometry, and
confirms the current source revision.

Why: the ticked row named no code commit (`no-pin`). Its 10-19 run was
desktop only (plus a 1024x768 resize) in Edge. Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  e20c73b1, which differs only by proof files. Own vite dev server on
  127.0.0.1:8137.
- Harness: `browser/live-navigation-check.mjs`, a copy of
  `proof/growth/2026-10-18-audit-to-az/evidence-sc-04c-source-region-live-20261019/live-navigation-check.mjs`.
  Changes: output folder, viewport and app URL from OUT, VW/VH, BASE;
  installed Chrome instead of Edge; its final 1024x768 resize now keeps the
  run's own size. Assertions unchanged. It generates a three-page synthetic
  PDF and seeds a synthetic project (as the original); each of the six link
  buttons is then clicked for real.
- Commands (exit 0 both, 2026-10-28 14:29):
  `OUT=proof/growth/2026-10-28-reprove-T-10/runs/desktop-1280x800 VW=1280 VH=800 BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-28-reprove-T-10/browser/live-navigation-check.mjs`
  and the tablet equivalent (`runs/tablet-834x1112`, `VW=834 VH=1112`).
  Results `runs/<size>/browser-results.json` ("result": "PASS", 0 browser
  errors).

## Results (both sizes)

| Link | Expected page | Opened | Selected | Orange overlay px (desktop / tablet) | Status line |
|---|---|---|---|---|---|
| run | 1 | 1 | yes | 2088 / 2944 | current revision verified |
| gate | 2 | 2 | yes | 106 / 106 | current revision verified |
| area | 2 | 2 | yes | 96300 / 168651 | current revision verified |
| perimeter | 2 | 2 | yes | 96300 / 168651 | current revision verified |
| sketch | 3 | 3 | yes | 1936 / 2792 | current revision verified |
| marker | 3 | 3 | yes | 368 / 368 | current revision verified |

Each click produced a new `focused` result; run, area and perimeter are also
the canvas's highlighted entity. No horizontal overflow at either size
(document width 1280 / 834 equals the viewport); all 6 links visible.

## Captures (all 18 opened and inspected)

`runs/<size>/source-links-before-navigation.png`, `focused-<type>-page-<n>.png`
for the six links, `tablet-last-region.png` (at its own run size). Observed:
the run, area and sketch are drawn in orange on the right page; the gate and
the marker zoom to 2000%, so they show as a small orange ring with almost no
surrounding drawing (an observation about context, not a failure of the
claim).

## Code the behaviour depends on

`src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`;
`src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`;
`src/studio/IsoCanvas.tsx`; `src/studio/store.ts` (the row's own list).

## Proposed register text (append to the T-10 row)

Code commit `6bdf2f33`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-10/README.md`.

## Limits

Project seeded by script (as originally); the link clicks are real.
Headless Chrome. No production, native, hardware or customer-data claim. Jev
review pending; not an approval.
