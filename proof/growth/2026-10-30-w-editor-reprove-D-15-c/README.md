# D-15 re-proof (w-editor): visual and vector revision delta, after the D-12 boundaries work

Run date: 2026-10-30 (local).
Code under test: `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb` on `feature/editor-d12-boundaries` (clone C:/repos/xray-engine-w-editor), based on delivery 4's tip 5511ec30b (wave 32 and the Q-07 branch). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d15-chrome-audit.mjs: 6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed ArchitectSheets.tsx (a callout on the paper opens by keyboard; an opened earlier issue shows its callouts; the references move into the design). A file D-15 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness compares geometry and annotations between issues; its designs have no references, so it shows the delta, the overlay and the stored issue records are exactly as they were.

## Harness and evidence

The browser harnesses are copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-15/browser/d15-chrome-audit.mjs` (SHA-256 `7dd02efcf74634368703afc1487cdce6c4d7ead3aed09e5881e52ede70c1315e`) and `proof/growth/2026-10-30-w-editor-reprove-D-15/browser/d15-seed.mjs` (SHA-256 `60a2c4f59e1acce5c389a5132aa64a91b30feeaeec12fa2c0ae466fcff0760bf`); byte for byte equal to those copy. It seeds a synthetic design with two issued revisions and a later working draft and compares them in the real Sheets panel: counts, named elements and the independent wall-run total are checked against what the seed changed, the overlay controls are driven with real mouse and keyboard input, and the stored issue records must stay byte for byte identical.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-15-c/browser/d15-chrome-audit.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-D-15-b`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. All 14 captures differ from the previous run's: the diagnostics bar at the bottom left now reads "Report a problem" (another chat's work merged since the previous run).

All 14 captures are in `runs/`. I opened and read desktop 02-rev-a-vs-rev-b and tablet 03-overlay-clouds-aligned at the delivery before; the figures the harness checks are the same.

## Proposed register wording

D-15 remains verified on code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Two issued revisions report added, removed and changed geometry with a quantity variance table and the drafting annotations; unchanged by the D-12 boundaries work.

Pin: Code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/annotationDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-15-c/README.md`. New behaviour: `proof/growth/2026-10-30-d12-boundaries/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
