# D-02 re-run on the B-02 branch (2026-10-29, w-lifecycle)

Row: **D-02 Sheet register rename** (verified, ticked).

Why: `node scripts/proof-expiry.mjs --register` marked D-02 expired on `feature/lifecycle-save-status` because this branch changed a file the row lists (`src/studio/Studio.tsx`: the save chip now reads the module save status; B-02, `eb345d88`). A branch that expires a ticked row carries its re-run.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `d03bef03` (branch `feature/lifecycle-save-status`, from integration `0c23bdb0`); the evidence records no source change in the tree. Own dev server on 127.0.0.1:8126 started through `scripts/with-app-env.mjs`; `@pdf-lib/fontkit` installed without saving, as the chief relayed. Installed Chrome, headless, fresh profile per run, real pointer and keyboard input.
- Harness: a copy of `proof/growth/2026-10-29-wave9-reprove-D-02`'s harness; change: each throwaway Chrome profile is deleted after its run.
- Command: `node proof/growth/2026-10-29-b02-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8126/`; exit 0. Evidence: browser/d02-rename.json; log browser/run.log.

## Results and hand checks

Both sizes: sheet 1 of the synthetic three-page plan renamed "Ground floor plan" with the Architecture discipline ("Sheet organisation saved."), the name shown in the sheet list and in Measure, where the existing run (4.00 m) and manual trace (4.19 m) and the saved view stay on the renamed sheet, and after a reload the register still shows the new name and group.

## Captures

All 8 captures opened and read: 01 before the rename, 02 renamed, 03 Measure after the rename, 04 after the reload, at both sizes.

## Proposed register text (append to the D-02 row; the chief re-pins)

Re-run 2026-10-29 on `feature/lifecycle-save-status` (w-lifecycle) after B-02 changed `src/studio/Studio.tsx`: PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, zero browser errors, all 8 captures opened. Code commit `d03bef03`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-b02-reprove-D-02/README.md`.

## Limits

Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
