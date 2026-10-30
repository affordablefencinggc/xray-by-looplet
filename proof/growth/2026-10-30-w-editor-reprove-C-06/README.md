# C-06 re-proof (w-editor): drawing layers, after the D-12 boundaries work

Run date: 2026-10-30 (local).
Code under test: `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb` on `feature/editor-d12-boundaries` (clone C:/repos/xray-engine-w-editor), based on delivery 4's tip 5511ec30b (wave 32 and the Q-07 branch). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (layers.mjs: 128 checks over both sizes; isolate.mjs: 54 checks over both sizes recorded checks).

## Why this re-run

This branch changed model.ts (a design may now hold its cross-sheet references: one optional field and one rule). A file C-06 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harnesses never set a cross-sheet reference, so they do not reach the new field; they show layers, locks, Isolate, Show all, the sheet PDF and the DXF layers are exactly as they were. editor-lib.mjs, the helper they import, has one changed locator (the DXF import's file input is now found by its "Import DXF" text, because the exchange footer has a second file button since the GeoJSON import); without it the two DXF scenarios fail on the current app.

## Harness and evidence

The browser harnesses are copied unchanged from `proof/growth/2026-10-30-c06-drawing-layers/browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`) and `proof/growth/2026-10-30-c06-isolate-show-all/browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`); byte for byte equal to those copy. layers.mjs: five scenarios (hide, sheet, lock, current, dxf): a hidden layer's objects are not drawn or picked and every saved object is byte for byte what it was, the sheet PDF prints a layer while shown and leaves it out while hidden, a locked layer's objects cannot be changed, what is drawn goes on the current layer, and the layers are DXF layers that restore. isolate.mjs: two scenarios (isolate, showall): Isolate shows only one layer and Show all shows every layer again, every record byte for byte unchanged and a lock kept.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-10-30-w-editor-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-c06-drawing-layers and 2026-10-30-c06-isolate-show-all`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. All 16 layers captures differ from the previous run's: the diagnostics bar at the bottom left now reads "Report a problem" (another chat's work merged since the previous run), and on tablet some pages are scrolled to another place (06 and 07). The 6 isolate captures were taken again at this tip and are in the same folder.

All 24 captures are in `runs/`. I opened and read desktop 03-layers-panel (two layers, Existing hidden and current, the warning that new objects go onto a hidden layer, Show all layers) and, for the others, the figures the harnesses check.

## Proposed register wording

C-06 remains verified on code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Layers, locks, Isolate and Show all layers, the sheet PDF and the DXF layers behave as before; a design also may hold its cross-sheet references (D-12), which this row does not touch.

Pin: Code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-30-d12-boundaries/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
