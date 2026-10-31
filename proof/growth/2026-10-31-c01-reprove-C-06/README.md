# C-06 re-proof (w-editor): drawing layers, after the C-01 polyline mark

Run date: 2026-10-31 (local).
Code under test: `851011648d73c5cbccfd645a1253918720a965af` on `feature/editor-c01-polyline-mark` (clone C:/repos/xray-engine-w-editor), branched from the spline wave and merged with the integration tip a027921f6 (wave 41). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (layers.mjs 128 checks and isolate.mjs 54 checks over both sizes, 0 failed).

## Why this re-run

The C-01 polyline mark changed `src/studio/architect/exchange.ts`, which C-06 lists: the LWPOLYLINEs X-Ray writes for its own polylines carry a mark (and the file an APPID table entry), a changed or foreign drawing reads back as polylines only the marked ones (every other LWPOLYLINE is still read as lines), and a polyline counts in the far-origin move and the no-geometry guard. The row's proof expired; this is the one re-run of it, with the harness unchanged. Its DXF import goes through exchange.ts; the harness has no polyline of its own to mark, so the layers of lines, circles and arcs are shown to come back as before.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c02-reprove-C-06/` (git show HEAD:<path>, each compared with cmp: equal). `browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`); `browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`); `browser/editor-lib.mjs` (SHA-256 `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`). Layers, hiding, locking, isolation, sheets and the DXF layer table: a changed DXF's layers come back with their hidden and locked states and what is on each.

Commands (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each run): `node proof/growth/2026-10-31-c01-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/` and `node proof/growth/2026-10-31-c01-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Console output in `browser/` (exit 0, a PASS line each).

## Comparison with the last run

Each evidence JSON equals the previous run's (`proof/growth/2026-10-31-c02-reprove-C-06/browser/`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference. Captures: 14 of 24 captures are byte for byte equal to the previous run's (the spline wave's); the others differ by at most 600 pixels each, measured pixel by pixel (scattered anti-aliasing and the inspector's random stable-id line). I opened desktop 07-imported-layers (Layers 4: General 133 objects, Existing 92 marked Hidden, Proposed 27 marked Locked, NEW 1, as before).

## Proposed register wording

C-06 remains verified on code commit `851011648d73c5cbccfd645a1253918720a965af`. Drawing layers behave as before; a changed drawing also reads X-Ray's marked polylines back as polylines (C-01), which this row does not touch.

Pin: Code commit `851011648d73c5cbccfd645a1253918720a965af`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-31-c01-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-31-c01-polyline-mark/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
