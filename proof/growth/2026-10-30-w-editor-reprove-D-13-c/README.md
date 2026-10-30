# D-13 re-proof (w-editor): batch printing and issue sets, after the D-12 boundaries work

Run date: 2026-10-30 (local).
Code under test: `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb` on `feature/editor-d12-boundaries` (clone C:/repos/xray-engine-w-editor), based on delivery 4's tip 5511ec30b (wave 32 and the Q-07 branch). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d13-issue-sets.mjs: 6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed issueHistory.ts (an issue also freezes the references and the places of its callouts when the design has them), issuedDrawingPdf.ts (the re-created sheet's PDF can print callouts) and ArchitectSheets.tsx. A file D-13 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness's designs have no cross-sheet references, so an issue freezes neither new key and the re-created sheets print no callouts: it shows the issue register, the review, the PDFs and the re-created earlier issues are exactly as they were. What an issue now freezes and prints is proved by proof/growth/2026-10-30-d12-boundaries/ (issued scenario).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-13/browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`); byte for byte equal to that copy. It makes three sheets and reorders them, ticks two in the wrong (click) order, reads the review, downloads the issue PDF and reads it with pdf.js (register page first, then the two sheets in the managed order, the unselected sheet absent), shows a stale review is refused and the issue survives a reload; then it issues Rev B of A-101 with a typed sign-off, opens each earlier issue (Inspect layout), re-exports it (Export issued PDF) and reads the PDFs back (stamp, sign-off line, the line naming the replacement, the embedded fonts).

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-13-c/browser/d13-issue-sets.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-D-13-b`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. 14 of its 18 captures differ from the previous run's: the diagnostics bar at the bottom left now reads "Report a problem" (another chat's work merged since the previous run); 4 are byte for byte equal.

All 18 captures are in `runs/`. I opened and read tablet 04-issued and desktop 06-earlier-issue-open (the re-created earlier issue with its SUPERSEDED stamp) at the delivery before; the figures the harness checks are the same.

## Proposed register wording

D-13 remains verified on code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Selected sheets export in reviewed order with an issue register; the earlier issue is re-created and re-exported from its frozen record. An issue also freezes the design's cross-sheet references and callout places when it has them, and a re-created sheet shows and prints those callouts (not links: one sheet is one page).

Pin: Code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-13-c/README.md`. New behaviour: `proof/growth/2026-10-30-d12-boundaries/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
