# C-05 re-proof (w-editor): coordinate systems, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: PASS: all checks held.

## Why this re-run

C-12 (b) changed exchange.ts (the DXF export now writes a note's text height at the sheet scale), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c12-reprove-C-05/` (each file compared with cmp: equal): `browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/`. Console output in `browser/coordinates.out.txt`; evidence JSON browser/coordinates.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 10 captures: 10 byte for byte equal to the earlier run's, 0 differ (compared by SHA-256). I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

C-05 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
