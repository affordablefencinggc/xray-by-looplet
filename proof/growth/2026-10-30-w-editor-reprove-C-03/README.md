# C-03 re-proof (w-editor): object snaps and tracking

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-03/browser/c03-object-snaps.mjs` (SHA-256 `2de245a4bd72d3233f266678f122a9ade6b69ee40df40440aca31e33ce03e061`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-C-03/browser/`. The run used headless Chrome with real mouse move, press, and release events. It ran eight placements per viewport, including midpoint, intersection, endpoint, and perpendicular snaps while the pointer was 3 px right and 2 px below the target. The synthetic fixture is unchanged.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/c03-object-snaps.log`.
JSON: `browser/c03-object-snaps.json`. It pins the full code commit, fixture hash, both viewports, snapped coordinates, and ten screenshot hashes. The saved plan has six total lines, including four new lines.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-C-03/browser/c03-object-snaps.json`), with times, host, node version, ports, commits, hashes and random ids dropped. No difference in the evidence: every count, coordinate, state and check result is equal.
The captures were compared pixel by pixel with codex-1's of the same steps: 0.36 to 0.38 percent of the desktop pixels and 0.56 to 0.92 percent of the tablet pixels differ. What I could account for by looking: two more tools (Polyline, Spline) in the tool row and, at 834 px, a third row; the new Layers and Coordinates summary rows under Precision modify; text that is random per run (stable IDs). I did not account for every differing pixel.

## Hand checks

- Midpoint is (0,0).
- Intersection is (1500,0). From (1000,1000), its length is sqrt(500^2 + 1000^2) = 1118.03 mm; the status displays 1118.0 mm.
- Endpoint is (-3000,0).
- Perpendicular is (2500,0), 1000 mm from (2500,1000).

The desktop and tablet images show the same four snap targets and stored coordinates.

All 10 captures in `runs/` were opened and read. Each capture's status bar reads the snap kind and the point (midpoint X 0.0, Y 0.0; intersection X 1500.0, Y 0.0, L 1118.0 mm; endpoint X -3000.0, Y 0.0; perpendicular X 2500.0, Y 0.0, L 1000.0 mm) with a snap marker at that point, the Reference line inspector shows the stored end points, and the new Layers and Coordinates summary rows sit collapsed under Precision modify.

## Proposed register wording

C-03 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. The four pointer placements resolve to the expected midpoint, intersection, endpoint, and perpendicular coordinates at both viewports.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-03/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
