# D-07 re-proof, 2026-10-29 (w-reprove)

Row: **D-07 Title blocks and templates**

Why: Expired (ArchitectSheets.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d07-title-blocks.mjs`, a copy of the 2026-10-28 re-proof harness (output folder only).
- Command: `node proof/growth/2026-10-29-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d07-title-blocks.json` (zero browser errors).

## Results and hand checks

Both sizes: typed name, address and revision B update the title block ("A-101 / REV B / A3"); the 145 character name and 270 character address are shortened with an ellipsis and end before the sheet number (desktop name right 685.3 px < number left 738.7 px < paper right 1004 px; tablet 398.7 < 431.5 < 558); the A3 PDF page is 1191 x 842 pt and carries "A-101 | REV B | A3"; on A1 (2384 x 1684 pt) the full text fits and the PDF reads "A-101 | REV B | A1"; values persist after a reload.

## Captures

10 captures; opened desktop 02-long-values-a3 (ellipsis before A-101 / REV B / A3) and tablet 03-long-values-a1. PDFs in `runs/<size>/`.

## Proposed register text (append to the D-07 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-07/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
