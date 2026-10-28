# D-07 re-proof, 2026-10-28 (w-reprove)

Row: **D-07 Title blocks and templates** - Project metadata updates linked
fields without clipping.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d07-title-blocks.mjs`, a copy of
  `proof/growth/2026-10-22-d07-title-blocks/browser/d07-title-blocks.mjs`
  with only its output folder changed. Assertions unchanged. Fixture: the
  built-in synthetic demonstration design.
- Command: `node proof/growth/2026-10-28-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:06 (also passed at c4aec021, 06:35); log ends
  "D-07 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run, clicks and real keyboard
  typing; exported PDFs read back with pdfjs-dist.

## Results (both sizes)

- Typing name "Harbourview Residence", address "12 Example Street,
  Sampleton QLD 4000" and revision B updated the title block: the sheet
  shows those values and "A-101 / REV B / A3".
- A 145 character name and 270 character address are shortened with an
  ellipsis on A3 and end before the sheet number: desktop name right edge
  685.3 px < number left 738.7 px < paper right 1004 px; tablet 398.7 <
  431.5 < 558.
- The A3 PDF (page 1191 x 842 pt = A3 landscape, 420 x 297 mm) carries the
  same shortened text ("...To The Re...") and "A-101 | REV B | A3".
- On A1 (2384 x 1684 pt = 841 x 594 mm; paper width 841 mm checked) the
  full name and address fit, on screen and in the A1 PDF, "A-101 | REV B | A1".
- Short values restored show the full text; values persist after a reload.
- The room figures printed on the sheet are consistent with the 9000 x 6000
  mm demonstration building (hand check: STUDIO 34.31 m2 with perimeter
  23.43 m is a 5.858 m square, 6000 mm less two half-walls; WORKSHOP 16.79 m2
  with perimeter 17.43 m is 5.84 x 2.875 m). Nothing is 1000 times off.
- Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-short-values.png`, `02-long-values-a3.png` (ellipsis before
the sheet number), `03-long-values-a1.png` (plan smaller on A1, full text in
the title block), `04-restored.png`, `05-after-reload.png`. PDFs:
`runs/<size>/sheet-a3.pdf`, `sheet-a1.pdf`. The evidence JSON quotes the
app's own text, which contains the m-squared sign (non-ASCII), as in the
original package.

## Code the behaviour depends on

`src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`;
`src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`
(the row's own list).

## Proposed register text (append to the D-07 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-D-07/README.md`.

## Limits

Built-in title block only (A3 and A1); no editable template library.
`ArchitectSheets.tsx` is claimed by w-editor; their merge will expire this
row. Headless Chrome. No production, native, hardware or customer-data
claim. Jev review pending; not an approval.
