# C-09 re-proof on wave 13 (2026-10-29, w-editor)

Row: **C-09 Connected precision geometry**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`) (the evidence records {commit:e6295c94a9af2c83607b1267e3663cc465a296d4,codeCommit:e6295c94a,subject:fix(design): a roof, slab, door, window or grid line drawn after a deletion or a rename gets the first unused name (it repeated Roof 4, Slab 4 and grid B, and a door got a random mark),changes:}). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/c09-chrome-retest.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-C-09/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-C-09/browser/c09-chrome-retest.mjs http://127.0.0.1:8127/ e6295c94a`; exit 0, first attempt; log `browser/c09-chrome-retest.log`; evidence `browser/c09-connected-geometry.json`.
- What this harness reaches of the changed code: none of the changed code is reached: the harness does not use the Free dimension, Roof, Slab, Door, Window or Grid tool, deletes nothing, and it restores the connected precision fixture, clicks Fit, reads the plan's rendered entities and hovers over the fillet arc.

## Results and hand checks

Both sizes: the connected precision fixture is restored after a reload with 8 lines and 1 arc, 12 rendered entities and 10 connections, nothing blocked, 0 errors; the fillet is drawn joined to both lines.

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-C-09`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

4 captures in `runs/` (2 per size); opened: desktop 02-connected-plan and tablet 02-fillet-zoom (the fillet joined to both lines, the C-09 connected precision fixture named in Design settings).

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-C-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
