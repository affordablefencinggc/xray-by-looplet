# D-05 re-proof, 2026-10-29 (w-reprove)

Row: **D-05 Restore removed sheets**

Why: SheetManager.tsx changed by the D-11 merge (28f44194).

Result: **PASS.**

## What was run

- Code commit `28f44194` (the chief's merge/wave-1029c tip after w-plan's D-11 OCR merge). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 662ac1c3, a merge of 28f44194 whose src,
  scripts and planning trees are identical to 28f44194 (`git diff --quiet 28f44194 HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d05-restore.mjs`, a copy of the 2026-10-28 re-proof harness (with its tablet scroll fix).
- Command: `node proof/growth/2026-10-29-reprove-D-05/browser/d05-restore.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d05-restore.json` (zero browser errors).

## Results and hand checks

Both sizes: order set to 1, 3, 2 with page-1 work (locked scale, run, annotation, saved view); archiving page 1 leaves 3, 2; recovering it returns 1, 3, 2 (head of the list, not appended) with calibrations, runs, annotations and saved views byte-identical; the recovered page is usable in Measure; archiving the middle sheet, reloading and recovering returns it to the middle; unchanged after a final reload.

## Captures

12 captures; opened desktop 03-page-1-recovered ("Sheet recovered to the active list.", rail 01, 03, 02).

## Proposed register text (append to the D-05 row)

Code commit `28f44194`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-05/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
