# D-13 re-proof on wave 8 (2026-10-29, w-plan)

Row: **D-13 Batch printing and issue sets**

Why: the wave 8 tree changes files this row lists since its last pin `c34ff1db`: src/studio/architect/issuedDrawingPdf.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d13-issue-sets.mjs`, copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-13/browser (identical to proof/growth/2026-10-29-reprove-D-13/browser).
- Command: `node proof/growth/2026-10-29-wave8-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8139/`; exit 0; log `browser/d13-issue-sets.log`; evidence `browser/d13-issue-sets.json`.

## Results and hand checks

Both sizes: managed order A-101, S-003, S-002; S-002 ticked before A-101, S-003 left out, purpose For tender; the review lists A-101 then S-002; an edit after the review shows "The design changed after this review. Review the issue again before exporting." and disables Export; the issued PDF has 3 pages (595 x 842 register, then two 1191 x 842 A3 sheets) with no S-003; Rev A For tender with A-101 and S-002 persists after a reload.

Against the previous evidence: no difference (the PDF bytes differ, as expected with the embedded font; pages, sizes and register text are the same).

## Captures

10 captures in `runs/`; opened: desktop 04-issued (A-101 and S-002 ticked, S-003 not, purpose For tender), tablet 03-stale-review ("The design changed after this review...", Export issue PDF disabled).

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-D-13/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
