# D-13 re-proof, 2026-10-29 (w-reprove)

Row: **D-13 Batch printing and issue sets**

Why: Expired (ArchitectSheets.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d13-issue-sets.mjs`, a copy of the 2026-10-28 re-proof harness (output folder only).
- Command: `node proof/growth/2026-10-29-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d13-issue-sets.json` (zero browser errors).

## Results and hand checks

Both sizes: managed order A-101, S-003, S-002; S-002 ticked before A-101, S-003 left out, purpose For tender; the review lists A-101 then S-002; an edit after the review shows "The design changed after this review. Review the issue again before exporting." and disables Export; the issued PDF has 3 pages (595 x 842 register, then two 1191 x 842 A3 sheets) without S-003; Rev A For tender with A-101 and S-002 persists after a reload.

## Captures

10 captures; opened desktop 03-stale-review and tablet 05-after-reload (Rev A For tender, CURRENT). PDFs in `runs/<size>/`.

## Proposed register text (append to the D-13 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-D-13/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
