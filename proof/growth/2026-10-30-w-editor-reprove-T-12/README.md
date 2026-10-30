# T-12 re-proof (w-editor): quantity origin

Run date: 2026-10-30 (local).
Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:/repos/xray-engine-w-editor), the tip of the C-06, C-05, C-01 and C-02 delivery, based on integration wave 19 tip 5edefd562.
Result: PASS at desktop 1280x800 and tablet 834x1112; zero browser errors.

## Why this re-run

That delivery changes `src/studio/architect/ArchitectWorkspace.tsx` (the Layers and Coordinates panels, the Polyline and Spline tools, the cursor readout), a file this row lists, so the row's proof (pinned f4a90fc08fa7) expired: `proof/growth/2026-10-30-c06-drawing-layers/tests/newly-expired.txt` lists it with C-03, C-04, C-09, C-14, T-07 and T-12. This is the one re-run of it, with the harness unchanged.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-29-wave13-reprove-T-12/browser/t12-model-origin.mjs` (SHA-256 `a1ab9594670494ca520eb73a45f9679408734380b1193448ec20073fbe9e11c1`); it is also byte for byte equal to codex-1's copy in `proof/growth/2026-10-30-codex1-reprove-T-12/browser/`. The run used real mouse interactions and keyboard entry on a synthetic design and material-register fixture.

Command: `node proof/growth/2026-10-30-w-editor-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean at dce2f9077946). Console output: `browser/t12-model-origin.log`.
JSON: `browser/t12-model-origin.json`. It records the full code commit, both viewports, five checks per viewport, eight screenshot hashes, and zero browser errors.

## Comparison with the last run

Evidence JSON compared with codex-1's run of the same harness at f4a90fc08fa7 (`proof/growth/2026-10-30-codex1-reprove-T-12/browser/t12-model-origin.json`), with times, host, node version, ports, commits, hashes and random ids dropped. No difference in the evidence: every count, coordinate, state and check result is equal.
All 8 captures are exactly pixel-equal to codex-1's of the same steps (zero differing pixels), which this change cannot touch: they are the Assembly breakdown text.

## Results and hand checks

At revision 2 the 9 model-derived material lines are not yet synced to the register. Sync creates 9 review-pending rows. Editing Wall 1 moves the design to revision 3; its net area changes from 21.075 to 23.790 m2 and its volume is 23.790 x 0.110 = 2.6169 m3, displayed as 2.617 m3. The 9 register rows become out of date. Re-sync restores 9 review-pending rows; reviewing one and reloading leaves 8 pending and 1 reviewed.

All 8 captures in `runs/` were opened and read. Desktop and tablet show the same states: before sync "9 not synced" at design revision 2; after sync "0 not synced, 9 review pending"; after the edit "9 out of date" with Wall 1 at 23.790 m2 and 2.617 m3, origin "In the register, but from an earlier design revision"; after reload "8 review pending, 1 reviewed" with Wall 1 "In the register and reviewed".

## Proposed register wording

T-12 remains verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Model-derived quantities carry the design revision through sync, become out of date after an edit, and retain review status after reload.

Pin: Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-T-12/README.md`.

Limit: this is a headless development-browser proof on synthetic design and register data. It makes no production, native, or hardware claim.
