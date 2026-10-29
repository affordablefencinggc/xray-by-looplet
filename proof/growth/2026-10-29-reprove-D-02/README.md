# D-02 re-proof, 2026-10-29 (w-reprove)

Row: **D-02 Sheet names and numbers**

Why: Expired at b8bb1d4e; the chief asked for the run on 28f44194 because D-11 changed SheetManager.tsx. (A run at b8bb1d4e was made and discarded.)

Result: **PASS.**

## What was run

- Code commit `28f44194` (the chief's merge/wave-1029c tip after w-plan's D-11 OCR merge). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 662ac1c3, a merge of 28f44194 whose src,
  scripts and planning trees are identical to 28f44194 (`git diff --quiet 28f44194 HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d02-rename.mjs`, a copy of the 2026-10-28 re-proof harness (fixture from proof/growth/2026-10-22-d05-restore-removed-sheets).
- Command: `node proof/growth/2026-10-29-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d02-rename.json` (zero browser errors).

## Results and hand checks

Both sizes: with a locked scale, a run, a saved view and an annotation on original page 1, Sheet 1 is renamed by keyboard to "Ground floor plan" / Architecture; the register row, the rail button ("01 Ground floor plan") and the saved view card show the new name; job id, document id and sha256, page count, the lifecycle key and the calibrations, runs, annotations and saved views JSON are byte-identical before and after the rename and after a reload.

## Captures

8 captures; opened desktop 02-renamed (Architecture group, rail "01 Ground floor plan", "Sheet organisation saved.").

## Proposed register text (append to the D-02 row)

Code commit `28f44194`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-02/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
