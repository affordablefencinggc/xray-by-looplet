# D-03 re-proof, 2026-10-29 (w-reprove)

Row: **D-03 Add and duplicate drawing sheets**

Why: Expired (src/studio/architect/ArchitectSheets.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d03-add-duplicate.mjs`, a copy of the 2026-10-28 re-proof harness (output folder only).
- Command: `node proof/growth/2026-10-29-reprove-D-03/browser/d03-add-duplicate.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d03-add-duplicate.json` (zero browser errors).

## Results and hand checks

Both sizes: Add drawing sheet turns the implicit legacy sheet A-101 into a stored set of two (S-002 with new sheet and viewport ids); Duplicate sheet makes "Drawing sheet 2 copy" S-003 with new sheet and viewport ids and the same geometry; editing the copy (Copy edited, A1, 1:100) leaves the source A3 1:50 byte-identical; after a reload the selector lists A-101, S-002 Drawing sheet 2, S-003 Copy edited.

## Captures

10 captures; opened desktop 03-duplicated ("Independent copy saved with new sheet and viewport identities.", 3/200 sheets) and tablet 05-after-reload.

## Proposed register text (append to the D-03 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/authoredSheetSet.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/authoredSheetSet.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-03/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
