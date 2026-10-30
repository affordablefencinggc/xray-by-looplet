# D-08 re-proof (w-editor): independent viewport scales, after the D-12 boundaries work

Run date: 2026-10-30 (local).
Code under test: `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb` on `feature/editor-d12-boundaries` (clone C:/repos/xray-engine-w-editor), based on delivery 4's tip 5511ec30b (wave 32 and the Q-07 branch). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d08-viewport-scales.mjs: 4 at desktop, 4 at tablet recorded checks).

## Why this re-run

This branch changed ArchitectSheets.tsx (a callout on the paper opens by keyboard; an opened earlier issue shows its callouts; the references move into the design). A file D-08 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness measures the exported sheet's viewports, which this branch does not change: it shows the PDF is exactly as it was.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave10-reprove-D-08/browser/d08-viewport-scales.mjs` (SHA-256 `411c6e5ee6476bac5dcab0ff6544012e7ab21a2b1fd5eebd2d985030006958f3`); byte for byte equal to that copy. Three viewports of the same plan are given 1:50, 1:100 and 1:200 in the sheet editor; the vector PDF is downloaded and its drawn lines are measured with pdf.js: in each viewport a horizontal line of 9000/scale paper mm and a vertical line of 6000/scale must exist, and the line lengths of the other scales must not.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-29-wave10-reprove-D-08`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. All 6 captures differ from the previous run's: the diagnostics bar at the bottom left now reads "Report a problem" (another chat's work merged since the previous run), and the tablet captures are scrolled to another place.

All 6 captures are in `runs/`. I opened and read tablet 03-after-reload (the A1 sheet with its three viewports at their scales after the reload).

## Proposed register wording

D-08 remains verified on code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Independent per-viewport scales measure correctly in the exported PDF (1:50, 1:100, 1:200 on one sheet); unchanged by the D-12 boundaries work.

Pin: Code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-08/README.md`. New behaviour: `proof/growth/2026-10-30-d12-boundaries/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
