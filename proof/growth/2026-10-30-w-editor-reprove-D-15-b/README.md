# D-15 re-proof (w-editor): visual and vector revision delta

Run date: 2026-10-30 (local).
Code under test: `b8b5a4f1e720d0628f918559c4960eb109fdf9aa` on `feature/editor-inspector-curves` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7683fbe5d (wave 29). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed annotationDelta.ts (the drafting comparison now also compares free dimensions, and says in one line "Free dimensions were not recorded in Rev X" when an issue made before the rule has no list). That file is listed by D-15, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The seed records its issues with the app's own code, so both issues carry the (empty) free-dimension list and the working draft is a live design: the comparison runs the changed code for the new kind and, as both sides recorded the list, adds no line and no item. The harness shows the delta counts, the named elements and the overlay are exactly as they were ("1 sheet, 3 geometry & 0 annotation changes"). The new lines are proved by proof/growth/2026-10-30-inspector-curves/ (the free-dimension and not-recorded scenarios).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-15/browser/d15-chrome-audit.mjs` (SHA-256 `7dd02efcf74634368703afc1487cdce6c4d7ead3aed09e5881e52ede70c1315e`), with `d15-seed.mjs`; each is byte for byte equal to that copy. It seeds a synthetic design with two issued revisions and a later working draft and compares them in the real Sheets panel: counts, named elements and the independent wall-run total are checked against what the seed changed, the overlay controls are driven with real mouse and keyboard input, and the stored issue records must stay byte for byte identical.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-15-b/browser/d15-chrome-audit.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome profile in a scratch temp folder, tracked tree clean). Console output: `browser/d15-chrome-audit.log`.
JSON: `browser/d15-revision-delta.json`. It records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-30-w-editor-reprove-D-15/browser/d15-revision-delta.json`) with times, host, node version, ports, commits, hashes, random ids, dates dropped: no difference. All 14 captures are exactly pixel-equal (byte for byte equal) to the previous run's.

All 14 captures are in `runs/`. I opened and read desktop 02-rev-a-vs-rev-b (the comparison: "1 sheet, 3 geometry & 0 annotation changes", the added sheet S-004, the added Internal Partition, the removed Temporary Screen and the modified Wall 1) and tablet 03-overlay-clouds-aligned (the plan overlay with its revision clouds). The other 12 are byte-equal to the previous run's, which were read then.

## Proposed register wording

D-15 remains verified on code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. Two issued revisions report added, removed and changed geometry with a quantity variance table, and now also the free dimensions added, removed and changed (and, as before, the polylines, splines and layers) under the drafting annotations when both revisions recorded the free-dimension list. When either issue was made before the rule of 2026-10-30 the report says, in one line under the drafting annotations, "Free dimensions were not recorded in Rev X" and never assumes the list was empty.

Pin: Code commit `b8b5a4f1e720d0628f918559c4960eb109fdf9aa`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/annotationDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-15-b/README.md`. New behaviour: `proof/growth/2026-10-30-inspector-curves/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
