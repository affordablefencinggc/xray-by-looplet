# C-14 re-proof, 2026-10-28 (w-reprove)

Row: **C-14 Undo, redo and transaction history** - One user operation undoes
atomically without losing active context.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS** (after two harness fixes, below).

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  e20c73b1, which differs only by proof files. Own vite dev server on
  127.0.0.1:8137.
- Harness: `browser/undo-history.mjs`, a copy of
  `proof/growth/2026-10-21-c14-undo-history/browser/undo-history.mjs`
  (fixture read from that package).
- HARNESS FIXES: (1) the Undo and Redo buttons are now labelled
  "Undo: <change>" / "Redo: <change>" (commit 5e849c1c); the old harness
  looked for "Undo design edit" and read null. (2) At 834x1112 the plan moves
  down 26.5 px after the first pick of a line (the hint text wraps), so the
  old precomputed second pick landed at (1524, 1200) instead of (1500, 1200);
  each pick is now converted to screen coordinates just before it is made.
  The measured shift is recorded in the evidence (`shiftAfterFirstPick`:
  desktop 0 px, tablet dy 26.5 px). Assertions unchanged, including the 2 mm
  tolerance on the drawn line.
- Command: `node proof/growth/2026-10-28-reprove-C-14/browser/undo-history.mjs http://127.0.0.1:8137/`
  exit 0 at 2026-10-28 14:27; log ends "C-14 PASS: 2 viewports, 8
  screenshots, keyboard undo/redo survived reload".

## Results (both sizes)

- Seeded synthetic project: revision 1, one line, no history, Undo and Redo
  disabled.
- A second line drawn with the Line tool and real mouse picks: stored
  (-1500,1200)-(1500,1200); revision 2; history base 2, undo [1], redo [].
- After a page reload: revision 2, the same lines, the same history; Undo
  enabled.
- Ctrl+Z: revision 3 with 1 line, redo [2]. Ctrl+Y: revision 4 with 2 lines,
  undo [3]. Zero browser errors.

## Captures (all 8 opened and inspected)

`runs/<size>/01-after-edit.png` (two lines, "Undo: add line"),
`02-after-reload.png`, `03-after-undo.png` (one line, "Undid: add line",
"Redo: add line" enabled), `04-after-redo.png` (two lines, "Redid: add line").
Seen: Live 3D, switched off by the harness before drawing, is on again after
the reload (it is not kept); not part of this row's claim.

## Code the behaviour depends on

`src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`;
`src/studio/architect/history.test.ts` (the row's own list).

## Proposed register text (append to the C-14 row)

Code commit `6bdf2f33`. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-C-14/README.md`.

## Limits

One architect operation (add line). Headless Chrome. No production, native,
cross-device or multi-profile claim. Jev review pending; not an approval.
