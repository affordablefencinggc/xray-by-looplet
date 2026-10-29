# D-04 re-proof, 2026-10-29 (w-reprove)

Row: **D-04 Remove with impact preview**

Why: SheetManager.tsx changed by the D-11 merge (28f44194).

Result: **PASS.**

## What was run

- Code commit `28f44194` (the chief's merge/wave-1029c tip after w-plan's D-11 OCR merge). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 662ac1c3, a merge of 28f44194 whose src,
  scripts and planning trees are identical to 28f44194 (`git diff --quiet 28f44194 HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d04-impact-preview.mjs`, a copy of the 2026-10-28 re-proof harness (with its tablet scroll fix).
- Command: `node proof/growth/2026-10-29-reprove-D-04/browser/d04-impact-preview.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d04-impact-preview.json` (zero browser errors).

## Results and hand checks

Both sizes: the archive review for Sheet 1 (locked scale, a 4.00 m run, a saved view) lists Calibrations 1, Measured traces 1, Located items 0, Annotations 0, Linked photos 0, Saved views 1, changing nothing while open; Cancel leaves the register byte-identical; an empty page lists all zeros; Confirm archive removes page 1 from active navigation while keeping the run and view; the same after a reload.

## Captures

12 captures; opened tablet 02-preview-page-1 (the six counts).

## Proposed register text (append to the D-04 row)

Code commit `28f44194`. Code: `src/studio/sheetLifecycle.ts`; `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-04/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
