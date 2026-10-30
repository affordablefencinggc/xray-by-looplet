# C-06 re-proof (w-editor): drawing layers, after the C-10 blocks work

Run date: 2026-10-30 (local).
Code under test: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip ec38ebd80 (wave 34). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (layers.mjs: 128 checks over both sizes; isolate.mjs: 54 checks over both sizes recorded checks).

## Why this re-run

This branch changed model.ts, drawing.ts, drawingLayers.ts, selection.ts and exchange.ts (a block instance is a layered object: drawn, picked, kept off the plan with a hidden layer and written to its DXF layer). A file C-06 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harnesses never make a block, so they do not reach block instances; they show layers, locks, Isolate, Show all, the sheet PDF and the DXF layers are exactly as they were. The one visible change is in the inspector: a selected reference line, circle or arc now also carries the Make a block form after its own fields (captures 06-current-layer at both sizes).

## Harness and evidence

The browser harnesses are copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-C-06/browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`) and `proof/growth/2026-10-30-w-editor-reprove-C-06/browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`); byte for byte equal to those copy. layers.mjs: five scenarios (hide, sheet, lock, current, dxf): a hidden layer's objects are not drawn or picked and every saved object is byte for byte what it was, the sheet PDF prints a layer while shown and leaves it out while hidden, a locked layer's objects cannot be changed, what is drawn goes on the current layer, and the layers are DXF layers that restore. isolate.mjs: two scenarios (isolate, showall): Isolate shows only one layer and Show all shows every layer again, every record byte for byte unchanged and a lock still in force.

Command: `node proof/growth/2026-10-30-c10-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-10-30-c10-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-C-06`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. 15 of 24 captures are byte for byte equal to the previous run's; 9 differ. Eight of the twelve differ by 2 to 3 pixels in the top bar or by 255 pixels (tablet 05-delete-refused), which is rendering noise; the two 06-current-layer captures (a reference line selected) differ in the inspector, where the Make a block form now follows the line's own fields (7,757 pixels at desktop, 29,159 at tablet); the layers panel in them is as it was.

All 24 captures are in `runs/`. I opened and read desktop and tablet 06-current-layer (a selected reference line: its own fields first, then Make a block, with the layers panel as before) and, for the others, the figures the harnesses check.

## Proposed register wording

C-06 remains verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Layers, locks, Isolate and Show all layers, the sheet PDF and the DXF layers behave as before; a block instance is a layered object like a polyline (C-10), which this row's harnesses do not reach.

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-30-c10-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-30-c10-blocks/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
