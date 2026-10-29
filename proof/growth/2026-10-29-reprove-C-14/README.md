# C-14 re-proof, 2026-10-29 (w-reprove)

Row: **C-14 Undo, redo and transaction history**

Why: Expired (ArchitectWorkspace.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/undo-history.mjs`, a copy of the 2026-10-28 re-proof harness (with its two harness fixes: new Undo/Redo labels; each pick placed at the plan's current screen position).
- Command: `node proof/growth/2026-10-29-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8137/`
  exit 0; log ends "C-14 PASS: 2 viewports, 8 screenshots, keyboard undo/redo survived reload".

## Results and hand checks

Both sizes: line drawn with real mouse picks stored (-1500,1200)-(1500,1200); revision 2 with undo [1]; same after a reload; Ctrl+Z gives revision 3 with 1 line and redo [2]; Ctrl+Y gives revision 4 with 2 lines and undo [3].

## Captures

8 captures; opened desktop 03-after-undo ("Undid: add line", Redo enabled) and tablet 04-after-redo ("Redid: add line").

## Proposed register text (append to the C-14 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-C-14/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
