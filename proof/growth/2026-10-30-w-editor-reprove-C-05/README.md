# C-05 re-proof (w-editor): coordinate systems, after the D-12 boundaries work

Run date: 2026-10-30 (local).
Code under test: `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb` on `feature/editor-d12-boundaries` (clone C:/repos/xray-engine-w-editor), based on delivery 4's tip 5511ec30b (wave 32 and the Q-07 branch). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (coordinates.mjs: 92 checks over both sizes recorded checks).

## Why this re-run

This branch changed model.ts (a design may now hold its cross-sheet references: one optional field and one rule). A file C-05 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness never sets a cross-sheet reference, so it does not reach the new field; it shows the coordinate systems, the readout, the DXF round trip and the import are exactly as they were.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-c05-coordinate-systems/browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`); byte for byte equal to that copy. Three scenarios (readout, export, import): a project origin and a local origin Grid A are set and the cursor on four wall corners reads the same point in the design, the world and Grid A, each checked against arithmetic done in the harness; the DXF is written in world coordinates with Grid A as a UCS and the unchanged file restores the design; a changed file far from the origin is brought back with the project origin set, every object at its world position to a micrometre.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, restarted after the last source edit, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-c05-coordinate-systems`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. 8 of its 10 captures differ from the previous run's: the diagnostics bar at the bottom left now reads "Report a problem" (another chat's work merged since the previous run), and, in the tablet captures of the Coordinates panel (02 and 03), the page is scrolled to another place and the exchange footer has a "GeoJSON reference lines" section (another chat's work).

All 10 captures are in `runs/`. I opened and read tablet 02-coordinates-panel (the Coordinates panel with the project origin E 503210.5 N 6945120.25, Grid A at X 1200 Y 3400 turned 30 degrees, and the refusal "A local origin called "grid a" already exists.") and, for the other captures, the figures the harness checks.

## Proposed register wording

C-05 remains verified on code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Coordinate systems, readout and DXF origins behave as before; a design also may hold its cross-sheet references (D-12), which this row does not touch.

Pin: Code commit `f633e4dabe56ac8682dbab0e24ec31f380b3c6eb`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-30-d12-boundaries/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
