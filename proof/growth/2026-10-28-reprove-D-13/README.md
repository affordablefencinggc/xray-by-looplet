# D-13 re-proof, 2026-10-28 (w-reprove)

Row: **D-13 Batch printing and issue sets** - Selected sheets export in
reviewed order with an issue register.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**.

## What was run

- Code commit `6bdf2f330` (integration tip), clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned`; no
  product code changed. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/d13-issue-sets.mjs`, a copy of
  `proof/growth/2026-10-22-d13-batch-issue-sets/browser/d13-issue-sets.mjs`
  with only its output folder changed. Assertions unchanged.
- Command: `node proof/growth/2026-10-28-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:07 (also passed at c4aec021, 06:36); log ends
  "D-13 acceptance passed at desktop-1280x800 and tablet-834x1112."
- Installed Chrome headless, fresh profile per run, clicks and keyboard;
  exported PDF read back with pdf.js.

## Results (both sizes)

- Managed order A-101, S-003, S-002. S-002 ticked before A-101 (click order
  S-002, A-101), S-003 left out, purpose "For tender" typed.
- The review lists A-101 then S-002 (managed order, not click order), with
  the purpose and revision A.
- Editing the design after the review (renaming S-003) makes the review
  stale: "The design changed after this review. Review the issue again
  before exporting." and Export issue PDF is disabled.
- After review again, the exported PDF has 3 pages: page 1 595 x 842 pt
  (A4 portrait) "DRAWING ISSUE REGISTER ... Purpose: For tender ... 2 drawing
  sheets in this issue", then A-101 and S-002 as 1191 x 842 pt (A3
  landscape) drawings. S-003 appears nowhere in it (asserted by the harness).
- The recorded issue (For tender, rev A, A-101 then S-002) is identical
  after a reload and listed as "Rev A - For tender, 2 sheets, CURRENT" in
  Drawing revisions & history.
- Zero browser errors.

## Captures (all 10 opened and inspected)

`runs/<size>/01-managed-order.png`, `02-review.png`, `03-stale-review.png`
(stale sentence, export disabled), `04-issued.png`, `05-after-reload.png`
(Rev A For tender, CURRENT). PDFs: `runs/<size>/Courtyard studio demonstration REV A 2026-10-28.pdf`.

## Code the behaviour depends on

`src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`;
`src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`
(the row's own list).

## Proposed register text (append to the D-13 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-28-reprove-D-13/README.md`.

## Limits

One combined PDF per issue; the file name carries the date. The evidence JSON
quotes app text with non-ASCII signs, as in the original package.
`ArchitectSheets.tsx` is claimed by w-editor; their merge will expire this
row. Headless Chrome. No production, native, hardware or customer-data
claim. Jev review pending; not an approval.
