# C-06 Drawing layers: re-run after the I-05 LandXML merge (wave 52 candidate), 2026-11-01

Run by codex-1 (harness runs, 2026-11-01 00:00 to 00:25) and finished by the chief (xray-engine-ad) after Codex stopped: the chief checked the results and read the captures. Jev review is pending; nothing here claims approval.

## What was run

- Tree: merge commit 5a2f2a77c845b689c116421a2abaa57574d35110 on feature/exchange-i05-landxml-codex1-1031 (integration c59305eb5 merged into the I-05 branch; code is the same in the later proof-only commit 332bcb9f9).
- Harness: layers.mjs and isolate.mjs (with editor-lib.mjs), copied byte for byte from 2026-10-31-i05-dfcd-reprove-C-06/browser (cmp identical; for R-02 and X-07 identical to every earlier copy in proof/growth).
- Result: PASS at desktop 1280x800 and tablet 834x1112, 182 of 182 (layers and isolate together), browserErrors empty (the evidence JSON and the exit-code JSON are in browser/).
- Headless Chromium, real pointer and keyboard events, synthetic demonstration design only.

## What the chief read

Capture opened by the chief: tablet 05-delete-refused.png (the locked-layer refusal names Wall 1, W01 and Dimension). The chief did not open every capture of this row; the run was the unchanged harness and its own checks passed.

## Limits

Unchanged from 2026-10-31-i05-dfcd-reprove-C-06/README.md: headless Chromium at two sizes, one synthetic design; no native, hardware or production claim.

Pin: Code commit `5a2f2a77c845b689c116421a2abaa57574d35110`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: proof/growth/2026-11-01-i05-wave51-reprove-C-06/README.md.
