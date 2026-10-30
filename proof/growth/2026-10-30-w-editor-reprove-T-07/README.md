# T-07 re-proof (w-editor): assembly breakdown

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-T-07/browser/t07-chrome-audit.mjs` (SHA-256 `e66afc6b8a87b2b15cddd29de5713a1f6fcb48cac46a67b94dedeb8958376c49`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-T-07/browser/`. The run used real mouse clicks and keyboard entry against synthetic geometry.

Command: `node proof/growth/2026-10-30-w-editor-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/t07-chrome-audit.log`.
JSON: `browser/t07-assembly-breakdown.json`. It records the full code commit, both viewports, all six screenshot hashes, the breakdown checks, and zero browser errors.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-T-07/browser/t07-assembly-breakdown.json`), with times, host, node version, ports, commits, hashes and random ids dropped. No difference in the evidence: every count, coordinate, state and check result is equal.
All 6 captures are exactly pixel-equal to codex-1's of the same steps (zero differing pixels), which this change cannot touch: they are the Assembly breakdown text.

## Results and hand checks

Both viewports show 7 design elements, 9 material lines, and 19 unresolved items before assumptions are declared. For Wall 1, 21.075 m2 net area with 5% waste gives 21.075 x 1.05 = 22.12875 m2, displayed as 22.129 m2 to order. At 110 mm thickness, volume is 21.075 x 0.110 = 2.31825 m3, displayed as 2.318 m3. At 1800 kg/m3, the exact product is 4172.85 kg; the UI and JSON display 4172.8 kg at one decimal precision. Declaring density and the supplier quote resolves two items (19 to 17), and the assumptions remain after reload.

All 6 captures in `runs/` were opened and read. Desktop and tablet agree with the JSON: the first capture of each shows the breakdown with 19 unresolved and Wall 1 at 21.075 m2 with no waste (design revision 2); the second and the after-reload capture show 17 unresolved and Wall 1 at 21.075 m2 net, 22.129 m2 to order, 2.318 m3, 1800 kg/m3, 4172.8 kg, rate Brick supplier quote 7 R2 (design revision 7).

## Proposed register wording

T-07 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. The breakdown lists all elements and assumptions, updates Wall 1 quantities from declared density and waste, and retains those assumptions after reload.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-T-07/README.md`.

Limit: the density and quote are synthetic assumptions, not a sourced supplier claim. This is a headless development-browser proof. It makes no production, native, or hardware claim.
