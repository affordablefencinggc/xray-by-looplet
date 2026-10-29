# C-09 re-proof (w-editor): connected precision geometry

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-09/browser/c09-chrome-retest.mjs` (SHA-256 `2672847b9e92e32f254486a92f39779114ce808816563b5b0a0da0c2a36b1c42`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-C-09/browser/`. It restored the unchanged synthetic connected-geometry fixture, fitted the plan, hovered the fillet, and checked the saved geometry after reload.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8127/ dce2f9077946` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/c09-chrome-retest.log`.
JSON: `browser/c09-connected-geometry.json`. It records the full code commit, both viewports, geometry state, and four screenshot hashes.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-C-09/browser/c09-connected-geometry.json`), with times, host, node version, ports, commits, hashes and random ids dropped. One difference, in the tablet run only: the page was scrolled 35 px further (visiblePlan scrollTop 302, was 267) and the plan SVG sat 35 px lower (y 628.890625, was 593.890625). The cause is in the captures: the tool row now wraps to three rows at 834 px (this delivery adds the Polyline and Spline tools; codex-1's tablet capture has two rows), so everything below it is one row (35 px) lower. No count, coordinate or hover result differs.
The captures were compared pixel by pixel with codex-1's of the same steps: 0.15 percent of the desktop pixels and 0.81 and 6.53 percent of the tablet pixels differ. What I could account for by looking: two more tools (Polyline, Spline) in the tool row and, at 834 px, a third row; the new Layers and Coordinates summary rows under Precision modify; text that is random per run (stable IDs). I did not account for every differing pixel.

## Results

At both viewports the restored design has 8 lines, 1 arc, 12 rendered entities, and 10 connections; nothing is blocked and the browser reports zero errors. The fillet remains joined to both lines after reload.

All 4 captures in `runs/` were opened and read. The restored plan shows the L-shaped corner with its fillet arc joined to both lines at both sizes. The tablet captures show the tool row on three rows (see the comparison above).

## Proposed register wording

C-09 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. The synthetic connected precision fixture restores with 8 lines, 1 arc, and 10 connections at both viewports.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-09/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
