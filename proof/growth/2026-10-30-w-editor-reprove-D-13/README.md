# D-13 re-proof (w-editor): batch printing and issue sets

Run date: 2026-10-30 (local).
Code under test: `3177f625798645831d0f025a91108f5d1a0448bb` on `feature/editor-isolate-snapshots` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7ffa125d3 (wave 28). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed issueHistory.ts (the issue now freezes the polylines, splines and layer table of a design that has them). That file is listed by D-13, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness uses designs with no polylines, splines or layers, so it shows that a plain design, its issues, its comparison and its PDFs are exactly as they were; what is new is proved by `proof/growth/2026-10-30-issue-snapshots/README.md` (unit tests written first, deliberate breaks and a browser journey with a red run).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave10-pdf-reprove-D-13/browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`); it is byte for byte equal to that copy. It makes three sheets and reorders them, ticks two in the wrong (click) order, reads the review, downloads the issue PDF and reads it with pdf.js (the register page first, then the two sheets in the managed order, the unselected sheet absent), shows that a stale review is refused after an edit and that the recorded issue survives a reload; then it issues Rev B of A-101 with a typed sign-off, opens each earlier issue from the revision history (Inspect layout), re-exports it (Export issued PDF) and reads the PDFs back (the stamp, the sign-off line measured against the sheet frame and the scale bar, the line naming the replacement, the embedded fonts), drawing the bottom 50 mm of each sheet to a PNG.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome profile in a scratch temp folder, tracked tree clean). Console output: `browser/d13-issue-sets.log`.
JSON: `browser/d13-issue-sets.json`. It records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-29-wave10-pdf-reprove-D-13/browser/d13-issue-sets.json`) with times, host, node version, ports, commits, hashes, random ids, dates and the random six-letter PDF font subset tags dropped: no difference. 16 of its 18 captures are exactly pixel-equal to the previous run's. The other two, both tablet (06-earlier-issue-open and 08-rev-b-open), differ in the page's vertical scroll position by 20 px; the sheet region of each is pixel-identical to the previous run's once that offset is taken out (0 of 222600 pixels differ), so the re-created sheets are drawn exactly as before.

All 18 captures are in `runs/`. I opened and read desktop 06-earlier-issue-open (the re-created Rev A of A-101 with its SUPERSEDED stamp, the plan with STUDIO and WORKSHOP, and the banner "Rev A ("For tender") was superseded by Rev B") and tablet 06-earlier-issue-open, new and previous side by side. The other 16 are pixel-identical to the previous run's captures, which were read then; I did not open them again.

## Proposed register wording

D-13 remains verified on code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Selected sheets export in reviewed order with an issue register; the earlier issue is re-created and re-exported from its frozen record. The issue now also freezes the design's polylines, splines and layer table (absent when it has none), so a re-created issue draws what the issued sheets drew and keeps hidden what they kept hidden (proof/growth/2026-10-30-issue-snapshots/README.md). The 2026-10-30 open defect is fixed.

Pin: Code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-13/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
