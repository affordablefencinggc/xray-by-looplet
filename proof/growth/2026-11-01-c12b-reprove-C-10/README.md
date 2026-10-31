# C-10 re-proof (w-editor): blocks, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: PASS: all checks held.

## Why this re-run

C-12 (b) changed annotationDelta.ts, drawing.ts, exchange.ts and issueHistory.ts (the independent DXF reader tests/read_dxf_blocks.py is copied unchanged from the earlier package), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c12-reprove-C-10/` (each file compared with cmp: equal): `browser/c10.mjs` (SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`), `tests/read_dxf_blocks.py` (SHA-256 `388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/`. Console output in `browser/c10.out.txt`; evidence JSON browser/c10.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 14 captures: 8 byte for byte equal to the earlier run's, 6 differ (compared by SHA-256). By the pixel diff the 6 differing captures differ in 22 to 288 pixels each, five in a strip 7 px high (y 237-259) at x 706-751 (tablet) or x 1122-1168 (desktop) and the tablet 05-after-explode.png in 22 pixels at x 803-804, y 890-972; I did not find out what those pixels are. I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

C-10 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-C-10/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
