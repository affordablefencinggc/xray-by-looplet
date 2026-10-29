# T-07 re-proof on wave 13 (2026-10-29, w-editor)

Row: **T-07 Assembly breakdown**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`) (the evidence records {commit:e6295c94a9af2c83607b1267e3663cc465a296d4,srcChanges:}). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/t07-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-T-07/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8127/`; exit 0, first attempt; log `browser/t07-chrome-audit.log`; evidence `browser/t07-assembly-breakdown.json`.
- What this harness reaches of the changed code: none of the changed code is reached: the harness does not use the Free dimension, Roof, Slab, Door, Window or Grid tool, deletes nothing, and it works in the Materials & cost fields (click, select the field's text, type).

## Results and hand checks

Both sizes: 7 elements, 9 material lines, 19 unresolved. Declaring density 1800, waste 5%, supplier quote and revision R2 on Wall 1: net 21.075 m2, order 21.075 x 1.05 = 22.129 m2, volume 21.075 x 0.110 = 2.318 m3, weight 2.31825 x 1800 = 4172.8 kg; unresolved 19 -> 17; still declared after a reload.

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-T-07`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

6 captures in `runs/` (3 per size); opened: desktop 02-breakdown-after-declaring (Wall 1 21.075 m2 net, waste 5%, 22.129 to order, 2.318 m3, density 1800, 4172.8 kg, rate Brick supplier quote 7 R2, 17 unresolved), tablet 03-after-reload (the same).

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-T-07/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
