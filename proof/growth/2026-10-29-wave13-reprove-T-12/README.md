# T-12 re-proof on wave 13 (2026-10-29, w-editor)

Row: **T-12 Quantity origin**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`) (the evidence records {commit:e6295c94a9af2c83607b1267e3663cc465a296d4,srcChanges:}). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/t12-model-origin.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-T-12/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-T-12/browser/t12-model-origin.mjs http://127.0.0.1:8127/`; exit 0, first attempt; log `browser/t12-model-origin.log`; evidence `browser/t12-model-origin.json`.
- What this harness reaches of the changed code: none of the changed code is reached: the harness does not use the Free dimension, Roof, Slab, Door, Window or Grid tool, deletes nothing, and it edits the wall through a height field and confirms the materials sync dialog (the same dialog component the delete confirmation uses, but not a delete).

## Results and hand checks

Both sizes: 9 Assembly breakdown lines read "Model-derived from authored geometry, design revision 2 - Not in the material register yet" (9 not synced); a confirmed sync gives 9 review pending; a wall edit moves the design to revision 3 (Wall 1 net 21.075 -> 23.790 m2; volume 23.790 x 0.110 = 2.617 m3) and all 9 read out of date; syncing again gives 9 review pending; reviewing one register row gives 8 pending and 1 reviewed, unchanged after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-T-12`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

8 captures in `runs/` (4 per size); opened: desktop 03-out-of-date (9 out of date, Wall 1 23.790 m2 net and 2.617 m3, design revision 3, "In the register, but from an earlier design revision"), tablet 04-one-reviewed-after-reload (8 review pending, 1 reviewed; Wall 1 "In the register and reviewed").

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/quantityProvenance.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/SyncDesignMaterials.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/quantityProvenance.test.ts`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-T-12/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
