# C-14 re-proof on wave 13 (2026-10-29, w-editor)

Row: **C-14 Undo and redo history**

Why: the wave 13 branch changes a file this row lists since its last re-proof at `36ca2052`: src/studio/architect/ArchitectWorkspace.tsx (C-12 part 1, `ce67b548e`: a free dimension picked on the end of a wall, a line, a circle or an arc keeps a reference to it, and deleting a line, circle or arc that has dimensions following it asks first; and the naming fix, `e6295c94a`: a new roof, slab, door, window or grid line takes the first unused name instead of counting).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e6295c94a`. Clone `C:\repos\xray-engine-w-editor`, branch `feature/editor-entity-names`: C-12 part 1 (`c5d248f88`, on the wave 11 integration `bdf0a98ce`), integration `51e2de37e` (wave 12) merged in (`75a067f9a`, no conflicts), and the naming fix (`e6295c94a`). Nothing installed (no dependency list changed). No product code was changed for this re-proof; the tracked tree was clean before and after the run (the run log of the delivery, `proof/growth/2026-10-29-new-element-names/tests/run-log.txt`) (the evidence records {commit:e6295c94a9af2c83607b1267e3663cc465a296d4,srcChanges:}). Own vite dev server on 127.0.0.1:8127, restarted after the last branch switch and started through `scripts/with-app-env.mjs`, warm from the naming journey's earlier runs; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, emptied after the run.
- Harness: `browser/undo-history.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-C-14/browser (`cmp` finds it byte-identical).
- Command: `node proof/growth/2026-10-29-wave13-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8127/`; exit 0, first attempt; log `browser/undo-history.log`; evidence `browser/undo-history.json`.
- What this harness reaches of the changed code: this harness presses the mouse on the plan twice with the Line tool to draw a line (through the generic branch of `place()`), then undoes and redoes with Control+Z and Control+Y; the Free dimension branch and the naming code are not reached and nothing is deleted.

## Results and hand checks

Both sizes: a line drawn with real mouse picks stored (-1500,1200)-(1500,1200); revision 2 with undo [1]; the same after a reload; Ctrl+Z gives revision 3 with 1 line and redo [2]; Ctrl+Y gives revision 4 with 2 lines and undo [3].

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-C-14`): no difference once times, hosts, ports, commits and hashes are set aside.

## Captures

8 captures in `runs/` (4 per size); opened: desktop 03-after-undo ("Undid: add line", one line, Redo: add line), tablet 04-after-redo ("Redid: add line", two lines, Undo: add line).

## Proposed register text (append to the row)

Code commit `e6295c94a`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-29-wave13-reprove-C-14/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
