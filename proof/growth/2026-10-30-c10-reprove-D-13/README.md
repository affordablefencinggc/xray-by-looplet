# D-13 re-proof (w-editor): batch printing and issue sets, after the C-10 blocks work

Run date: 2026-10-30 (local).
Code under test: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip ec38ebd80 (wave 34). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d13-issue-sets.mjs: 6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed issueHistory.ts (an issue also freezes the block definitions and instances when the design has any). A file D-13 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness's designs have no blocks, so an issue freezes neither new key: it shows the issue register, the review, the PDFs and the re-created earlier issues are exactly as they were. What an issue freezes with blocks is proved by proof/growth/2026-10-30-c10-blocks/ (blocksIssues.test.ts).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-13-c/browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`); byte for byte equal to that copy. It makes three sheets and reorders them, ticks two in the wrong (click) order, reads the review, downloads the issue PDF and reads it with pdf.js (register page first, then the two sheets in the managed order, the unselected sheet absent), shows a stale review refused after a change, and re-creates the earlier issue from its frozen record with its SUPERSEDED stamp.

Command: `node proof/growth/2026-10-30-c10-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-D-13-c`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. 11 of 18 captures are byte for byte equal to the previous run's; 7 differ. The 7 that differ are tablet captures with 360 to 620 scattered pixels each (under 0.07 percent of the capture): no layout change.

All 18 captures are in `runs/`. I opened and read tablet 04-issued (the issue form with two of three sheets ticked and the first revision current) and the figures the harness checks.

## Proposed register wording

D-13 remains verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Selected sheets export in reviewed order with an issue register; the earlier issue is re-created and re-exported from its frozen record. An issue also freezes the design's block definitions and instances when it has them, and a re-created sheet draws them (C-10).

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-30-c10-reprove-D-13/README.md`. New behaviour: `proof/growth/2026-10-30-c10-blocks/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
