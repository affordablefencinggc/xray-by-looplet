# D-08 re-proof, 2026-10-28 (w-reprove)

Row: **D-08 Viewports and per-view scale** - Independent scales measure
correctly in exported PDF.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d08-viewport-scales.mjs`, a copy of
  `proof/growth/2026-10-22-d08-viewport-scales/browser/d08-viewport-scales.mjs`
  with only its output folder changed. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:06 (also passed at c4aec021, 06:35); log ends
  "D-08 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run; exported PDFs measured
  with pdf.js operator lists.

## Numbers checked by hand

The demonstration building is 9000 x 6000 mm. 1 mm = 72/25.4 = 2.8346 pt.

| Scale | 9000 mm on paper | in pt | 6000 mm on paper | in pt |
|---|---|---|---|---|
| 1:50 | 180 mm | 510.24 | 120 mm | 340.16 |
| 1:100 | 90 mm | 255.12 | 60 mm | 170.08 |
| 1:200 | 45 mm | 127.56 | 30 mm | 85.04 |

The harness counts horizontal segments within 0.5% of the 9000 mm length and
vertical segments within 0.5% of the 6000 mm length inside each viewport's
frame, for each of the three scales. Observed in every viewport, at both
sizes: exactly 3 horizontal and 2 vertical at that viewport's own scale and 0
at the other two scales (208 segments inside each frame). After viewport 1 was
changed to 1:100 it measured at 1:100 and the others did not move; a reload
and a third export measured the same. The PDF page is 2384 x 1684 pt (A1).

## Captures (all 6 opened and inspected)

`runs/<size>/01-three-viewports.png` (three plans of decreasing size, labelled
1:50, 1:100, 1:200), `02-viewport-1-changed.png` (viewport 1 now the same size
as viewport 2), `03-after-reload.png`. PDFs: `runs/<size>/sheet-three-scales.pdf`,
`sheet-after-change.pdf`, `sheet-after-reload.pdf`.

## Code the behaviour depends on

`src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`;
`src/studio/architect/sheetExport.test.ts` (the row's own list).

## Proposed register text (append to the D-08 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-08/README.md`.

## Limits

Plan projection of one building; measured from PDF drawing operators, not a
100% print. The A3 overflow usability defect named in the row was not
re-examined. `ArchitectSheets.tsx` and `sheets.ts` are claimed by w-editor;
their merge will expire this row. Headless Chrome. No production, native,
hardware or customer-data claim. Jev review pending; not an approval.
