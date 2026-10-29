# C-04 re-proof on wave 13 (2026-10-29, w-editor)

Row: **C-04 Numeric and relative entry**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/c04-chrome-audit-r4.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-C-04/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-C-04/browser/c04-chrome-audit-r4.mjs http://127.0.0.1:8127/`; exit 0, first attempt; log `browser/c04-chrome-audit-r4.log`; evidence `browser/browser-results-r4.json`.
- What this harness reaches of the changed code: this harness types into the exact entry box and moves the mouse over the plan to aim a bare length, drawing walls with the Wall tool (their names come from `newWall`, R-11's rule, unchanged by this branch); the Free dimension, Roof, Slab, Door, Window and Grid tools are not used and nothing is deleted.

## Results and hand checks

Both sizes, typed: `0,0` then `4500<30` stores (0,0)-(3897.114, 2250): 4500 cos 30 = 3897.114, 4500 sin 30 = 2250. `@-800,600` gives (3097.114, 2850), a 1000 mm offset (sqrt(800^2 + 600^2)). `3000<-90` gives (3097.114, -150) (2850 - 3000). `1200,3400` is exact. `abc`, `@0,0` and `0` are refused with the entry hint and add no wall. A bare `2500` aimed 40 degrees off the axis snaps to 30 degrees: (1200,3400) + 2500 (cos 30, sin 30) = (3365.064, 4650). All five walls identical after a reload.

The inspector's Wall length box reads 4500 where the earlier waves showed 4499.9997: that is wave 11's ArchitectInspector.tsx change (`403ebb28`, the wall length to a thousandth of a millimetre): sqrt(3897.114^2 + 2250^2) = 4499.99972 mm, which is 4500.000 to the thousandth. The evidence records the length computed from the stored ends, 4499.999725, unchanged.

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-C-04`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

10 captures in `runs/` (5 per size, in `desktop-1280x800-r4/` and `tablet-834x1112-r4/`); opened: desktop 01-length-and-angle (inspector end 3897.114 / 2250, Wall length 4500, status "L 4500.0 mm"), tablet 03-refused-entry ("A typed length must be greater than 0. Type a length (4500), a length and angle (4500<30), coordinates (1200,3400) or an offset from the last point (@4000,0).", 4 walls).

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/typedEntry.test.ts`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-C-04/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
