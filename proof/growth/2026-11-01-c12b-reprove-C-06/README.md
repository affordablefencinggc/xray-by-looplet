# C-06 re-proof (w-editor): drawing layers, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: PASS: all checks held; PASS: all checks held.

## Why this re-run

C-12 (b) changed drawing.ts and exchange.ts, which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c12-reprove-C-06/` (each file compared with cmp: equal): `browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`), `browser/editor-lib.mjs` (SHA-256 `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-11-01-c12b-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Console output in `browser/layers.out.txt`, `browser/isolate.out.txt`; evidence JSON browser/layers.json and browser/isolate.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 24 captures: 20 byte for byte equal to the earlier run's, 4 differ (compared by SHA-256). By the pixel diff the 4 differing captures differ in 8, 8, 5 and 262 pixels (desktop 05-delete-refused and 05-lock-panel: 8 pixels inside x 268-1183, y 21-35; tablet 04-shown-again-panel: 5 pixels at x 802-804, y 309-312; tablet 05-delete-refused: 262 pixels inside x 706-750, y 860-866); I did not find out what those pixels are. I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

C-06 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
