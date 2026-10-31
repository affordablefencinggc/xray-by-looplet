# C-06 re-proof (w-editor): drawing layers, after review finding 15 (DXF layer names)

Run date: 2026-10-31 (local).
Code under test: `ea84403f60ee8cb9950742a4a37cb7b28860939e` on `feature/editor-review-15-17` (clone C:/repos/xray-engine-w-editor), merged with the integration tip 229803f96 (wave 38). Both runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112: layers.mjs 128 checks over both sizes, isolate.mjs 54 checks over both sizes, 0 failed.

## Why this re-run

Review finding 15 changed `src/studio/architect/dxfLayers.ts` and `dxfLayers.test.ts`, which C-06 lists: imported DXF layers are now told apart by their whole names (still without regard to case), and only the name a layer is given is shortened, numbered _2, _3 when the shortened name is taken. The row's proof expired; this is the one re-run of it, with both harnesses unchanged. The harnesses import a DXF changed in CAD (layers Existing, Proposed and a new layer NEW, all short names), which now goes through the changed function; they show the layers, their states and what is on each come back as before.

## Harness and evidence

Copied unchanged from the wave 38 re-run `proof/growth/2026-10-30-c11-reprove-C-06/browser/` (`git show HEAD:<path>`, each compared with cmp: equal): `layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `isolate.mjs` (`6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`) and their helper `editor-lib.mjs` (`086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`).

Commands: `node proof/growth/2026-10-30-review15-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-10-30-review15-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each). Console output in `browser/` (exit 0, "PASS: all checks held" each). The exported DXF and the three sheet PDFs per size are in `runs/`.

## Comparison with the last run

Each evidence JSON equals the wave 38 run's (`2026-10-30-c11-reprove-C-06/browser/layers.json`, `isolate.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference.

Captures: 13 of 24 are byte for byte equal to the wave 38 run's. The other 11 differ by 2 to 580 scattered pixels each (anti-aliasing of the plan and 3D view, and in tablet 05-delete-refused 291 pixels in one small box at the inspector's stable-id line, which is random per run), measured pixel by pixel. I opened desktop 07-imported-layers (Layers 4: General 133 objects, Existing 92 marked Hidden, Proposed 27 marked Locked, NEW 1, as before) and tablet 05-delete-refused (the refusal "3 objects are on the locked layer "Existing" and cannot be changed or deleted: Wall 1, W01, Dimension. Unlock it first.").

## Proposed register wording

C-06 remains verified on code commit `ea84403f60ee8cb9950742a4a37cb7b28860939e`. Drawing layers behave as before; imported layer names that agree in their first 60 characters now stay separate layers, each with its own objects and hidden or locked state (review finding 15).

Pin: Code commit `ea84403f60ee8cb9950742a4a37cb7b28860939e`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-30-review15-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-30-review-findings-15-17/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
