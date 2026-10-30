# D-15 re-proof (w-editor): visual and vector revision delta

Run date: 2026-10-30 (local).
Code under test: `3177f625798645831d0f025a91108f5d1a0448bb` on `feature/editor-isolate-snapshots` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7ffa125d3 (wave 28). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed revisionDelta.ts (a re-created issue and a comparison now read the polylines, splines and layer table of an issue, name a layer change on a wall, opening, slab or roof, and refuse an issue recorded before the layer table was kept) and annotationDelta.ts (polylines, splines and layers are compared). That file is listed by D-15, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness uses designs with no polylines, splines or layers, so it shows that a plain design, its issues, its comparison and its PDFs are exactly as they were; what is new is proved by `proof/growth/2026-10-30-issue-snapshots/README.md` (unit tests written first, deliberate breaks and a browser journey with a red run).

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-exchange-reprove-D-15/browser/d15-chrome-audit.mjs` (SHA-256 `7dd02efcf74634368703afc1487cdce6c4d7ead3aed09e5881e52ede70c1315e`), with `d15-seed.mjs`; each is byte for byte equal to that copy. It seeds a synthetic design with two issued revisions and a later working draft and compares them in the real Sheets panel: counts, named elements and the independent wall-run total are checked against what the seed changed, the overlay controls are driven with real mouse and keyboard input, and the stored issue records must stay byte for byte identical.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-15/browser/d15-chrome-audit.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome profile in a scratch temp folder, tracked tree clean). Console output: `browser/d15-chrome-audit.log`.
JSON: `browser/d15-revision-delta.json`. It records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-29-exchange-reprove-D-15/browser/d15-revision-delta.json`) with times, host, node version, ports, commits, hashes, random ids, dates dropped: no difference. All 14 captures are exactly pixel-equal to the previous run's.

All 14 captures are in `runs/`. I opened and read desktop 02-rev-a-vs-rev-b (the comparison: "1 sheet, 3 geometry & 0 annotation changes", the sheet, wall and quantity changes as before) and tablet 03-overlay-clouds-aligned (the plan overlay with its revision clouds). The other 12 are pixel-identical to the previous run's captures, which were read then; I did not open them again.

## Proposed register wording

D-15 remains verified on code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Two issued revisions report added, removed and changed geometry with a quantity variance table. The report now also lists the polylines and splines added, removed and changed and a layer shown, hidden, locked, renamed, added or removed, under the drafting annotations (proof/growth/2026-10-30-issue-snapshots/README.md). The 2026-10-30 open defect is fixed.

Pin: Code commit `3177f625798645831d0f025a91108f5d1a0448bb`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-15/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
