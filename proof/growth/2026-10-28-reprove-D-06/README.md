# D-06 re-proof, 2026-10-28 (w-reprove)

Row: **D-06 Reorder and group sheets** - Discipline groups and order persist
after restart and export.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d06-reorder-group.mjs`, a copy of
  `proof/growth/2026-10-22-d06-reorder-group-sheets/browser/d06-reorder-group.mjs`;
  only its output folder changed and the fixture is read from that package
  (`Synthetic-D06-Plan.pdf`). Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-06/browser/d06-reorder-group.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:05 (also passed at c4aec021, 06:34); log ends
  "D-06 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run (the browser process is
  closed and relaunched on the same profile for the restart check), clicks
  and keyboard input.

## Results checked by hand (both sizes)

- Pages named and given disciplines: 1 Power plan / Electrical, 2 Ground
  floor plan / Architecture, 3 Drainage plan / Civil.
- Group by discipline sorts groups alphabetically: Architecture < Civil <
  Electrical, so pages 2, 3, 1. Observed: 2, 3, 1 with headings
  Architecture, Civil, Electrical.
- Move up on page 1: 2, 1, 3, headings Architecture, Electrical, Civil.
  Observed exactly that, on screen and in storage.
- Exported sheet register matches the screen: order 1..3 = original pages
  2, 1, 3 with the same names and disciplines.
- After closing and relaunching the browser: same rows; a second export is
  byte-identical (desktop sha256 `0ef5178b...f68e`, tablet `caad4222...849e`).
- Civil filter shows only page 3.
- Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-disciplines-assigned.png`, `02-grouped.png` (rail 02 Ground
floor plan, 03 Drainage plan, 01 Power plan), `03-reordered.png`
(Architecture, Electrical, Civil), `04-after-browser-restart.png` (same
order), `05-civil-filter.png` (only Drainage plan, original page 3).
Exports: `runs/<size>/Synthetic-D06-Plan_pdf.sheet-register.json`.

## Code the behaviour depends on

`src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`;
`src/studio/sheetLifecycle.test.ts` (the row's own list).

## Proposed register text (append to the D-06 row)

Code commit `6bdf2f33`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-06/README.md`.

## Limits

Export covered is the sheet register JSON, not PDF or DXF sheet exports.
Headless Chrome. No production, native, hardware or customer-data claim.
Jev review pending; not an approval.
