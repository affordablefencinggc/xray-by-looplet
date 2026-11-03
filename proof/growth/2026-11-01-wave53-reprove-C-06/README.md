# C-06 Drawing layers: re-run on the merged tree after I-05 and C-12 (b), 2026-11-01

Run by the chief (xray-engine-ad) on the merged tree 0fc9451f6786dd48c6623d9a2e35aaaa9ad910d4 (integration 6b39fcfdb with w-editor's C-12 (b) at 8ba2191de, branch merge/wave-1031q in C:/repos/xray-engine-b0). The row's files changed under both the I-05 LandXML work and the C-12 (b) issued-notes work, and each lane proved its own tree only; this is the one run on the tree with both. Jev review is pending; nothing here claims approval.

## What I ran

- Harness layers.mjs and isolate.mjs (with editor-lib.mjs), copied byte for byte from proof/growth/2026-11-01-i05-wave51-reprove-C-06/browser (cmp identical).
- A FRESH dev server on port 8140 started for this run (the port was free first; no "already in use" line in the server log).
- Result: PASS at desktop 1280x800 and tablet 834x1112, 182 of 182 (layers 128 of 128, isolate 54 of 54), browserErrors empty; evidence JSON in browser/, source.commit 0fc9451f6 with empty source.changes.

## What I read myself

Capture opened: desktop 03-layers-panel.png (Layers panel: Existing hidden, the current layer, the warning that new objects go onto a hidden layer). I did not open every capture of this row; the run was the unchanged harness and its own checks passed.

## Limits

Unchanged from the earlier re-runs of this row: headless Chromium at two sizes, one synthetic design; the checks, not the captures, carry the evidence; no native, hardware or production claim.

Pin: Code commit `0fc9451f6786dd48c6623d9a2e35aaaa9ad910d4`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: proof/growth/2026-11-01-wave53-reprove-C-06/README.md.
