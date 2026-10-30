# C-04 re-proof (w-editor): numeric and relative entry

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-C-04/browser/c04-chrome-audit-r4.mjs` (SHA-256 `909b1eb7a467405f20fc0a65db43d6762c88a6c393d97968eef2f9f694f7a99b`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-C-04/browser/`. It ran six checks per viewport using real pointer movement, clicks, and keyboard entry. The synthetic fixture is unchanged.

Command: `node proof/growth/2026-10-30-w-editor-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/c04-chrome-audit-r4.log`.
JSON: `browser/browser-results-r4.json`. The result records source commit `dce2f90779468d2f7d65b7e90329fa5394191c68`, checks, and ten screenshot hashes.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-C-04/browser/browser-results-r4.json`), with times, host, node version, ports, commits, hashes and random ids dropped. No difference in the evidence: every count, coordinate, state and check result is equal.
The captures were compared pixel by pixel with codex-1's of the same steps: 0.39 to 0.98 percent of the desktop pixels and 1.66 to 4.60 percent of the tablet pixels differ. What I could account for by looking: two more tools (Polyline, Spline) in the tool row and, at 834 px, a third row; the new Layers and Coordinates summary rows under Precision modify; text that is random per run (stable IDs). I did not account for every differing pixel.

## Hand checks

- `4500<30` from (0,0) stores (3897.114,2250); the computed length is 4499.999725 mm and angle is 30.000002 degrees.
- `@-800,600` has length 1000 mm and reaches (3097.114,2850).
- The negative-angle and absolute-coordinate entries match their expected coordinates.
- `abc`, `@0,0`, and `0` are rejected without adding a wall.
- An aimed 2500 mm entry from (1200,3400) snaps a 40 degree pointer aim to 30 degrees and reaches (3365.064,4650).
- Five walls remain after reload.

All 10 captures in `runs/` were opened and read. The error alert is visible in the third capture at both sizes ("A typed length must be greater than 0. Type a length (4500), a length and angle (4500<30), coordinates (1200,3400) or an offset from the last point (@4000,0).") with the exact entry field holding 0; the first two captures show Wall 1 ending at (3897.114, 2250), length 4500, and Wall 2 from there to (3097.114, 2850), length 1000; the fourth shows Wall 5 from (1200, 3400) to (3365.064, 4650), length 2500, with Polar tracking at 30; the fifth shows five walls after reload. The toolbar now carries the Polyline and Spline tools.

## Proposed register wording

C-04 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Typed lengths, relative offsets, negative angles, absolute coordinates, invalid-entry refusal, pointer-aimed length, and reload persistence pass at both viewports.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-C-04/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim.
