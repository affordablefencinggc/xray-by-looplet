# D-08 re-proof (w-editor): viewport scales, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: D-08 acceptance passed at desktop-1280x800 and tablet-834x1112..

## Why this re-run

C-12 (b) changed sheets.ts (a viewport now sizes a note at its own scale and the PDF prints a note's paper height exactly), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-d12cr-reprove-D-08/` (each file compared with cmp: equal): `browser/d08-viewport-scales.mjs` (SHA-256 `411c6e5ee6476bac5dcab0ff6544012e7ab21a2b1fd5eebd2d985030006958f3`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8127/`. Console output in `browser/d08-viewport-scales.out.txt`; evidence JSON browser/d08-viewport-scales.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 6 captures: 6 byte for byte equal to the earlier run's, 0 differ (compared by SHA-256). I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

D-08 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-D-08/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
