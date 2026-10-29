# C-14 re-proof (w-editor): undo and redo history

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-14/browser/undo-history.mjs` (SHA-256 `f42b9fb558427a321f62cdc704764937568e25d76e0a4111945ad965e9e7e337`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-C-14/browser/`. It drew a line with real pointer events, reloaded, then used Control+Z and Control+Y. The fixture is synthetic and read from its original proof directory.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/undo-history.log`.
JSON: `browser/undo-history.json`. It records the full code commit, both viewports, eight screenshot hashes, and the revision and line counts.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-C-14/browser/undo-history.json`), with times, host, node version, ports, commits, hashes and random ids dropped. No difference in the evidence: every count, coordinate, state and check result is equal.
The captures were compared pixel by pixel with codex-1's of the same steps: 0.70 to 1.23 percent of the desktop pixels and 5.49 to 7.10 percent of the tablet pixels differ. What I could account for by looking: two more tools (Polyline, Spline) in the tool row and, at 834 px, a third row; the new Layers and Coordinates summary rows under Precision modify; text that is random per run (stable IDs). I did not account for every differing pixel.

## Results and hand checks

At both viewports the added line runs from (-1500,1200) to (1500,1200). The edit reaches revision 2 and survives reload. Control+Z reaches revision 3 with one line and redo available; Control+Y reaches revision 4 with two lines and undo available.

All 8 captures in `runs/` were opened and read. The captures follow that order at both sizes: after the edit the header says Saved, revision 2 and the toolbar says Undo: add line with the Reference line selected; after reload the line is still there; after Control+Z the header says Undid: add line, one line is drawn and the toolbar offers Redo: add line; after Control+Y it says Redid: add line and both lines are drawn.

## Proposed register wording

C-14 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. An added line survives reload; keyboard undo removes it and redo restores it at both viewports.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-14/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
