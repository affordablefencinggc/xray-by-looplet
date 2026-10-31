# D-15 re-proof (w-editor): revision comparison, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: D-15 acceptance passed at desktop-1280x800 and tablet-834x1112..

## Why this re-run

C-12 (b) changed revisionDelta.ts (an earlier issue is re-created with its notes), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-d12cr-reprove-D-15/` (each file compared with cmp: equal): `browser/d15-chrome-audit.mjs` (SHA-256 `7dd02efcf74634368703afc1487cdce6c4d7ead3aed09e5881e52ede70c1315e`), `browser/d15-seed.mjs` (SHA-256 `60a2c4f59e1acce5c389a5132aa64a91b30feeaeec12fa2c0ae466fcff0760bf`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-D-15/browser/d15-chrome-audit.mjs http://127.0.0.1:8127/`. Console output in `browser/d15-chrome-audit.out.txt`; evidence JSON browser/d15-revision-delta.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 14 captures: 14 byte for byte equal to the earlier run's, 0 differ (compared by SHA-256). I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

D-15 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-D-15/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
