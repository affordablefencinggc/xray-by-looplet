# D-15 re-proof (w-editor): visual and vector revision delta, after the C-10 blocks work

Run date: 2026-10-30 (local).
Code under test: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip ec38ebd80 (wave 34). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d15-chrome-audit.mjs: 6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed annotationDelta.ts and revisionDelta.ts (the delta compares block instances and block definitions, and a re-created issue carries its blocks). A file D-15 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness compares geometry and annotations between issues; its designs have no blocks, so it shows the delta, the overlay and the stored issue records are exactly as they were. The block lines of the delta are proved by proof/growth/2026-10-30-c10-blocks/ (blocksIssues.test.ts).

## Harness and evidence

The browser harnesses are copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-15-c/browser/d15-chrome-audit.mjs` (SHA-256 `7dd02efcf74634368703afc1487cdce6c4d7ead3aed09e5881e52ede70c1315e`) and `proof/growth/2026-10-30-w-editor-reprove-D-15-c/browser/d15-seed.mjs` (SHA-256 `60a2c4f59e1acce5c389a5132aa64a91b30feeaeec12fa2c0ae466fcff0760bf`); byte for byte equal to those copy. It seeds a synthetic design with two issued revisions and a later working draft and compares them in the real Sheets panel: counts, named elements and the independent wall-run total are checked against what the seed changed, the overlay controls are driven with real mouse and keyboard input, and the stored issue records must stay byte for byte identical.

Command: `node proof/growth/2026-10-30-c10-reprove-D-15/browser/d15-chrome-audit.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-D-15-c`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. All 14 captures are byte for byte equal to the previous run's.

All 14 captures are in `runs/`. I opened and read the previous run's desktop 02-rev-a-vs-rev-b and tablet 03-overlay-clouds-aligned at the delivery before; these are byte-equal to them.

## Proposed register wording

D-15 remains verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Two issued revisions report added, removed and changed geometry with a quantity variance table and the drafting annotations; the annotations also list block instances and definitions added, removed and changed (C-10).

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/annotationDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-30-c10-reprove-D-15/README.md`. New behaviour: `proof/growth/2026-10-30-c10-blocks/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
