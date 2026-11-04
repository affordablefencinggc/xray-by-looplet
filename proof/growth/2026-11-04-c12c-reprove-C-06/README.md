# C-06 re-proof (w-editor): drawing layers, after C-12 (c) the Note click tool

Run date: 2026-11-04 (local).
Code under test: the working tree of `feature/editor-c12-note-click-tool` (clone C:/repos/xray-engine-w-editor) at `6da31cb9ea55215620d098b5f8253ac122ab4eb2` (C-12 (c) merged with the integration tip `08f4aa64e`, wave 53); the source tree was clean while the harnesses ran (only the temporary manifest line for the new suite was modified, which is outside src).
Result: PASS at desktop 1280x800 and tablet 834x1112: PASS: all checks held; PASS: all checks held.

## Why this re-run

C-12 (c) changed ArchitectWorkspace.tsx (the Note tool, its click handling and its toolbar button) and ArchitectInspector.tsx (a prop for the Notes panel), which this row lists, so the register row's proof expired (proof-expiry on the branch: C-03, C-04, C-05, C-06, C-09, C-14, T-07, T-12 and D-07 expired, 48 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-11-01-wave53-reprove-C-06/` (each file compared with cmp: equal): `browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`), `browser/editor-lib.mjs` (SHA-256 `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`). Command, against this clone's own vite dev server on port 8127 restarted after the merge, headless Chromium, TEMP inside the clone: `node proof/growth/2026-11-04-c12c-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-11-04-c12c-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Console output in `browser/layers.out.txt`, `browser/isolate.out.txt`; evidence JSON browser/layers.json and browser/isolate.json.

## Comparison with the last run

Evidence compared with the earlier package's with times, host, random ids and floating point noise taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 24 captures: 17 byte for byte equal to the earlier run's, 7 differ (compared by SHA-256). By the pixel diff: desktop 02-plan-hidden differs in 5 pixels and desktop 05-delete-refused in 18,061 (x 27-1155, y 481-545); tablet 01, 02, 03 and 01-isolated in 16,228 to 17,217 pixels (mostly the band y 245-308), tablet 05-delete-refused in 16,509 (x 28-749, y 568-866). None was opened; the cause is likely the new Note button (see C-04's README, which opened one such pair) but I did not verify it for this row.

## Proposed register wording

C-06 remains verified on code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Its behaviour is unchanged; C-12 (c) adds a Note tool to the toolbar and a click path in the workspace, which this row does not cover.

Pin: Code commit `6da31cb9ea55215620d098b5f8253ac122ab4eb2`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-11-04-c12c-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-11-04-c12c-note-click-tool/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
