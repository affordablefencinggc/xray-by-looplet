# D-07 re-proof on wave 11 (2026-10-29, w-plan)

Row: **D-07 Title blocks and templates**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `e73ecfd8`: src/studio/architect/ArchitectInspector.tsx (C-08 transforms, `b17d680c` and `d705dcb0`: the move, rotate, scale and copy panel in the inspector; and `403ebb28`: the wall length shown to a thousandth of a millimetre).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/d07-title-blocks.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-D-07/browser.
- Command: `node proof/growth/2026-10-29-wave11-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/d07-title-blocks.log`; evidence `browser/d07-title-blocks.json`.
- Design plan (U-05): This harness works on the drawing sheet and its fields, not on the Design plan.

## Results and hand checks

Both sizes: the typed name, address and revision B update the title block ("A-101 / REV B / A3"); the 145 character name and 278 character address are shortened with an ellipsis and end before the sheet number; the A3 PDF page is 1191 x 842 pt, carries "A-101 | REV B | A3" and the shortened name (136 characters) and address (227); on A1 (2384 x 1684 pt) the full 145 and 278 characters fit and the PDF reads "A-101 | REV B | A1"; values persist after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-D-07`): no difference once times and hashes are set aside (the screen positions and the PDF character counts are the same).

## Captures

10 captures in `runs/`; opened: desktop 02-long-values-a3 (name and address end in an ellipsis before "A-101 / REV B / A3"), tablet 05-after-reload (REV B kept, A-101 / REV B / A3).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-D-07/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
