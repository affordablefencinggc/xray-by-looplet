# C-05 re-proof (w-editor): coordinate systems, after the C-10 blocks work

Run date: 2026-10-30 (local).
Code under test: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip ec38ebd80 (wave 34). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (coordinates.mjs: 92 checks over both sizes recorded checks).

## Why this re-run

This branch changed model.ts (a design may now hold block definitions and instances: two optional fields and their rules) and exchange.ts (the DXF writes a BLOCKS section and INSERTs and reads them back). A file C-05 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness never makes a block, so it does not reach the new fields; it shows the coordinate systems, the readout, the DXF round trip and the import are exactly as they were. The DXF written for a design with no blocks has no BLOCKS section.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-C-05/browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`); byte for byte equal to that copy. Three scenarios (readout, export, import): a project origin and a local origin Grid A are set and the cursor on four wall corners reads the same point in the design, the world and Grid A, each checked against arithmetic done in the harness; the DXF is written in world coordinates with Grid A as a UCS and the unchanged file restores the design; a changed file far from the origin is brought back with the project origin set, every object at its world position to a micrometre.

Command: `node proof/growth/2026-10-30-c10-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-C-05`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. All 10 captures are byte for byte equal to the previous run's.

All 10 captures are in `runs/`. I opened and read tablet 02-coordinates-panel at the delivery before; these captures are byte for byte equal to those.

## Proposed register wording

C-05 remains verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Coordinate systems, readout and DXF origins behave as before; a design also may hold blocks (C-10), which this row does not touch.

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-30-c10-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-30-c10-blocks/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
