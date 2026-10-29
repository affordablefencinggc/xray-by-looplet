# D-13 re-proof on wave 10 (2026-10-29, w-plan)

Row: **D-13 Batch printing and issue sets**

Why: the wave 10 tree changes a file this row lists since its last pin `e73ecfd8`: src/studio/architect/issuedDrawingPdf.ts (`795f5b24`: on a recreated issued sheet the sign-off line moves from 8 mm to 10 mm up, inside the sheet frame, and is shortened to end before the scale bar).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `ea5de14b` (the chief's merge/wave-1029l tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10`, a `--no-ff` merge of integration 0c23bdb0 and ea5de14b whose tree is identical to ea5de14b outside the wave 10 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d13-issue-sets.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-D-13/browser.
- Command: `node proof/growth/2026-10-29-wave10-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/d13-issue-sets.log`; evidence `browser/d13-issue-sets.json` (it holds the app's middle dot unescaped, as the wave 8 evidence did).
- Unit tests: `unit-tests.log`, `node --experimental-strip-types --test` on issueSet, issuedDrawingPdf, issueSignOff and issueHistory tests: 43 of 43 pass.
- This harness does not delete its Chrome profiles; the process TEMP pointed at a scratch folder outside the repository, deleted afterwards.

## What reaches the changed file

The browser harness issues the set through Export issue PDF, which is `exportIssueSetPdf` in `sheets.ts`. `exportIssuedDrawingPdf` (issuedDrawingPdf.ts) runs only when a sheet of an earlier issue is opened from the revision history and exported, which the harness does not do. The moved sign-off is checked in `src/studio/architect/issuedDrawingPdf.test.ts` (in `unit-tests.log`): "PDF layout: the sign-off line of a recreated issued sheet is inside the sheet frame, clear of the frame's bottom edge and of the scale bar, even at its longest, and the line naming the replacement stays in the margin below" passes (sign-off at 12 mm across and 10 mm up, more than 1.5 mm above the frame edge at 8 mm, ending before the scale bar, ellipsis when too long).

## Results and hand checks

Both sizes: managed order A-101, S-003, S-002; S-002 ticked before A-101, S-003 left out, purpose For tender; the review lists A-101 then S-002; an edit after the review shows "The design changed after this review. Review the issue again before exporting." and disables Export; the issued PDF has 3 pages (595 x 842 pt = A4 register, then two 1191 x 842 pt = A3 landscape sheets) with no S-003; Rev A For tender with A-101 and S-002 persists after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave8-reprove-D-13`): the only difference is the issue time printed on the register page.

## Captures

10 captures in `runs/`; opened: desktop 04-issued (A-101 and S-002 ticked, S-003 not, purpose For tender, 2 of 3 selected) and tablet 03-stale-review ("The design changed after this review. Review the issue again before exporting.", Export issue PDF disabled).

## Proposed register text (append to the row)

Code commit `ea5de14b`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-29-wave10-reprove-D-13/README.md`.

## Limits

As in the row. The recreated issued sheet's sign-off position is proved by the unit test, not in the browser run. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
