# C-05 re-proof (w-editor): coordinate systems, after the C-11 parameters work

Run date: 2026-10-30 (local).
Code under test: `0bec18396dff4ef2fe70ddece53cc2f4960608ec` on `feature/editor-parameters` (clone C:/repos/xray-engine-w-editor), merged with the integration tip fc71102a1 (wave 37). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (coordinates.mjs: 92 checks over both sizes, 0 failed).

## Why this re-run

C-11 changed `src/studio/architect/model.ts`, which C-05 lists: a design may now hold parameters and constraints (two optional fields and their rules), and `revise` settles a constrained wall before the locked-layer check. The row's proof expired; this is the one re-run of it, with the harness unchanged. The harness never makes a parameter, so it does not reach the new fields; it shows the coordinate systems, the readout, the DXF round trip and the import are as they were.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-c10-reprove-C-05/browser/coordinates.mjs` (`git show HEAD:<path>`, compared with cmp: equal; SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`, the same as the two runs before). Three scenarios (readout, export, import): a project origin and a local origin Grid A are set and the cursor on four wall corners reads the same point in the design, the world and Grid A, each checked against arithmetic done in the harness; the DXF is written in world coordinates with Grid A as a UCS and the unchanged file restores the design; a changed file far from the origin is brought back with the project origin set, every object at its world position to a micrometre.

Command: `node proof/growth/2026-10-30-c11-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied afterwards). Console output: `browser/coordinates.out.txt` (exit 0, "PASS: all checks held"). The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-c10-reprove-C-05/browser/coordinates.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference.

Captures: the 5 desktop captures are byte for byte equal to the previous run's. The 4 tablet captures that differ (01b, 02, 03, 04) differ only inside the inspector column (x 613 to 804, one band of 55 to 92 px each, measured pixel by pixel): at tablet size the inspector shows the new closed "Parameters" row there. I opened tablet 02-coordinates-panel: the Coordinates panel reads as before (project origin E 503210.5 N 6945120.25, Grid A at X 1200 Y 3400 with its axis turned 30 degrees, the readout in World and Grid A, and the refusal "A local origin called "grid a" already exists."); the inspector column above it ends with Design objects (20).

## Proposed register wording

C-05 remains verified on code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Coordinate systems, readout and DXF origins behave as before; a design also may hold parameters and constraints (C-11), which this row does not touch.

Pin: Code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-30-c11-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-30-c11-parameters/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
