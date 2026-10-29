# C-03 re-proof on wave 13 (2026-10-29, w-editor)

Row: **C-03 Object snaps and tracking**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`) (the evidence records {commit:e6295c94a9af2c83607b1267e3663cc465a296d4,srcChanges:}). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/c03-object-snaps.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-C-03/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8127/`; exit 0, first attempt; log `browser/c03-object-snaps.log`; evidence `browser/c03-object-snaps.json`.
- What this harness reaches of the changed code: this harness presses the mouse on the plan with the Line tool (for each of the four snaps it moves onto the target and presses and releases there) and draws reference lines through the last, generic branch of `place()`; the Free dimension branch beside it and the naming code are not reached, and nothing is deleted or selected by a marquee.

## Results and hand checks

Both sizes: each pick lands 3,2 px off its target. Midpoint (0,0); intersection (1500,0) with L 1118.0 mm (sqrt(500^2 + 1000^2) = 1118.03 from (1000,1000)); endpoint (-3000,0); perpendicular (2500,0) with L 1000.0 mm. Stored lines exactly (0,0)-(0,1500), (1000,1000)-(1500,0), (-3000,0)-(-3000,1500), (2500,1000)-(2500,0).

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-C-03`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

10 captures in `runs/` (5 per size); opened: desktop 02-intersection (snap marker on (1500,0), status "intersection L 1118.0 mm Selected: 1 reference line"), tablet 04-perpendicular (status "perpendicular L 1000.0 mm" at X 2500.0, Y 0.0, Selected: 1 reference line).

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-C-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
