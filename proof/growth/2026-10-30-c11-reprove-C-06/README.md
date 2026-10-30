# C-06 re-proof (w-editor): drawing layers, after the C-11 parameters work

Run date: 2026-10-30 (local).
Code under test: `0bec18396dff4ef2fe70ddece53cc2f4960608ec` on `feature/editor-parameters` (clone C:/repos/xray-engine-w-editor), merged with the integration tip fc71102a1 (wave 37). Both runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112: layers.mjs 128 checks over both sizes, isolate.mjs 54 checks over both sizes, 0 failed.

## Why this re-run

C-11 changed `src/studio/architect/model.ts`, which C-06 lists: a design may now hold parameters and constraints, and `revise` settles a constrained wall before the locked-layer check (so a wall that would move on a locked layer is refused too). The row's proof expired; this is the one re-run of it, with both harnesses unchanged. Neither harness makes a parameter; they show layers, hiding, locking, isolation, sheets and the DXF layer table are as they were.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-30-c10-reprove-C-06/browser/` (`git show HEAD:<path>`, each compared with cmp: equal): `layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `isolate.mjs` (`6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`) and their helper `editor-lib.mjs` (`086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`).

Commands: `node proof/growth/2026-10-30-c11-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-10-30-c11-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each). Console output in `browser/` (exit 0, "PASS: all checks held" each). The exported DXF and the three sheet PDFs per size are in `runs/`.

## Comparison with the last run

Each evidence JSON equals the previous run's (`2026-10-30-c10-reprove-C-06/browser/layers.json`, `isolate.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference.

Captures: 6 of 24 are byte for byte equal to the previous run's. Measured pixel by pixel, the others differ in two ways. At tablet size and in desktop 05-lock-panel and 05-delete-refused, inside the inspector column, where the new closed "Parameters" row sits above Design objects (I opened desktop 05-lock-panel beside the previous one: the Layers panel, its "Existing" layer locked with the notice "The current layer "Existing" is locked, so nothing can be added to it", reads the same; the inspector shows the Parameters row). In the rest, by 2 to 351 scattered pixels (anti-aliasing of the plan and the 3D view). I also opened desktop 03-layers-panel: the same as before.

## Proposed register wording

C-06 remains verified on code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Drawing layers behave as before; a design also may hold parameters and constraints (C-11), and a wall a constraint would move on a locked layer is refused like any other change there.

Pin: Code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-30-c11-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-30-c11-parameters/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
