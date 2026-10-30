# D-13 re-proof (w-editor): batch printing and issue sets

Run date: 2026-10-30 (local).
Code under test: `b8b5a4f1e720d0628f918559c4960eb109fdf9aa` on `feature/editor-inspector-curves` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7683fbe5d (wave 29). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed issueHistory.ts (an issue now always stores the design's free-dimension list, an empty one when the design has none). That file is listed by D-13, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness makes its issues through the real Sheets panel, so every issue it records now carries the empty free-dimension list: it reaches the changed line and shows that the issue register, the review, the PDFs, the re-created earlier issue and the comparison are exactly as they were.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-13/browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`); it is byte for byte equal to that copy. It makes three sheets and reorders them, ticks two in the wrong (click) order, reads the review, downloads the issue PDF and reads it with pdf.js (the register page first, then the two sheets in the managed order, the unselected sheet absent), shows that a stale review is refused after an edit and that the recorded issue survives a reload; then it issues Rev B of A-101 with a typed sign-off, opens each earlier issue from the revision history (Inspect layout), re-exports it (Export issued PDF) and reads the PDFs back (the stamp, the sign-off line measured against the sheet frame and the scale bar, the line naming the replacement, the embedded fonts), drawing the bottom 50 mm of each sheet to a PNG.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-13-b/browser/d13-issue-sets.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome profile in a scratch temp folder, tracked tree clean). Console output: `browser/d13-issue-sets.log`.
JSON: `browser/d13-issue-sets.json`. It records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-30-w-editor-reprove-D-13/browser/d13-issue-sets.json`) with times, host, node version, ports, commits, hashes, random ids, dates and the random six-letter PDF font subset tags dropped: no difference. 9 of its 18 captures are byte for byte equal to the previous run's. The other 9 (desktop 05, 06, 07 and 08, tablet 04, 05, 06, 07 and 08) differ in 69 to 197 pixels each, and I cropped every differing region next to the previous run's and looked: each is only the last two digits of an issue date ("2026-10-30" now, "2026-10-29" before; the issue date is the UTC date, which moved on between the runs).

All 18 captures are in `runs/`. I opened and read desktop 06-earlier-issue-open and tablet 06-earlier-issue-open (the re-created Rev A of A-101 with its SUPERSEDED stamp, the plan with STUDIO and WORKSHOP and the banner that Rev A ("For tender") was superseded by Rev B) and desktop 05-after-reload. The other captures are byte-equal to, or differ from, the previous run's only as described above.

## Proposed register wording

D-13 remains verified on code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. Selected sheets export in reviewed order with an issue register; the earlier issue is re-created and re-exported from its frozen record. An issue now always stores the design's free-dimension list, an empty one when the design has none, so a missing list in an issue means only that it was made before this rule (2026-10-30).

Pin: Code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-13-b/README.md`. New behaviour: `proof/growth/2026-10-30-inspector-curves/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
