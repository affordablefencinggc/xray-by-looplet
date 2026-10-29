# D-07 re-proof on wave 8 (2026-10-29, w-plan)

Row: **D-07 Title blocks and templates**

Why: the wave 8 tree changes files this row lists since its last pin `c34ff1db`: src/studio/architect/ArchitectInspector.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d07-title-blocks.mjs`, copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-07/browser (identical to proof/growth/2026-10-29-reprove-D-07/browser).
- Command: `node proof/growth/2026-10-29-wave8-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8139/`; exit 0; log `browser/d07-title-blocks.log`; evidence `browser/d07-title-blocks.json`.

## Results and hand checks

Both sizes: the typed name, address and revision B update the title block ("A-101 / REV B / A3"); the 145 character name and 278 character address are shortened with an ellipsis and end before the sheet number (desktop name right 685.3 px < number left 738.7 px < paper right 1004 px; tablet 398.7 < 431.5 < 558); the A3 PDF page is 1191 x 842 pt, carries "A-101 | REV B | A3" and the shortened name (136 characters) and address (227); on A1 (2384 x 1684 pt) the full 145 and 278 characters fit and the PDF reads "A-101 | REV B | A1"; values persist after a reload.

Against the previous evidence the only difference is in the A3 PDF, as expected from the embedded Unicode font: its wider glyphs leave room for one character less, so the PDF shows 136 characters of the name (was 137) and 227 of the address (was 228), still ending in an ellipsis and before the sheet number. The screen title block is unchanged.

## Captures

10 captures in `runs/`; opened: desktop 02-long-values-a3 (name and address end in an ellipsis before "A-101 / REV B / A3"), tablet 05-after-reload (REV B kept).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-D-07/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
