# T-13 re-proof, 2026-10-28 (w-reprove)

Row: **T-13 Reconciliation and audit exports** - Summary totals reproduce
detailed rows with units and rounding.

Why: the ticked row named no code commit (`no-pin`). Its 10-19 run was
desktop only, in Edge. Daniel's decision of 2026-10-28: re-run on current
code and pin, or send back to partial.

Result: **PASS** (within the same narrow fixture as the original; see Limits).

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  e20c73b1, which differs only by proof files. Own vite dev server on
  127.0.0.1:8137.
- Harness: `browser/live-download-and-reopen.mjs`, a copy of
  `proof/growth/2026-10-18-audit-to-az/evidence-sc-04d-takeoff-csv/live-download/live-download-and-reopen.mjs`.
  Changes: output folder, viewport and app URL from OUT, VW/VH, BASE;
  installed Chrome instead of Edge. Assertions unchanged. As in the original,
  the synthetic project, its declared 0.5 m/unit scale, one 20-unit run and
  its item assignment are set up by script; the Download evidence CSV button
  is clicked for real, the browser download is saved and reopened with
  SheetJS.
- Commands (exit 0 both, 2026-10-28 14:29):
  `OUT=proof/growth/2026-10-28-reprove-T-13/runs/desktop-1280x800 VW=1280 VH=800 BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-28-reprove-T-13/browser/live-download-and-reopen.mjs`
  and the tablet equivalent. Reports `runs/<size>/spreadsheet-reopen-report.json`
  ("result": "PASS", 0 browser errors); CSVs `runs/<size>/takeoff-evidence.csv`.

## Numbers checked by hand

Run from (10,20) to (30,20) = 20 units x 0.5 m/unit = **10 m**. The CSV has
an item-sheet row 10 m, an item-total row 10 m with waste 5% and order
quantity **10.5** (10 x 1.05), and one measurement row "Run 01" 10 m, unit m,
"Full calculated precision; summary rows round to 0.001 after aggregation."
Sum of detail rows (10) = item total (10). The export says "Active drawing",
not the source file name, and omits the source checksum; related part status
is "not applicable" / "no verified model-part association".

## Captures

None: a CSV download has nothing to capture beyond the file, as in the
original package. The downloaded CSVs are the evidence.

## Code the behaviour depends on

`src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsPanel.tsx`;
`src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.test.ts`;
`src/studio/TakeoffItemsView.test.ts`. (The row also mentions money totals in
`src/studio/pricing/priceBooks.ts`; this run does not exercise them, so that
file is not listed.)

## Proposed register text (append to the T-13 row)

Code commit `6bdf2f33`. Code: `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.test.ts`; `src/studio/TakeoffItemsView.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-13/README.md`.

## Limits

One item with one measurement: the reconciliation is real but minimal (one
detail row equals the total). Setup by script; only the download and reopen
are user actions. Headless Chrome. No production, native, hardware or
customer-data claim. Jev review pending; not an approval.
