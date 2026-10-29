# T-04 re-proof, 2026-10-29 (w-reprove)

Row: **T-04 Areas with holes and deductions**

Why: Expired at b8bb1d4e: src/studio/SourceAreaEditor.tsx changed by the roof-sentence fix.

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t04-area-deductions.mjs`, a copy of `proof/growth/2026-10-22-t04-area-deductions/browser/t04-area-deductions.mjs`; outputs go to this package and the fixture and its geometry module are read from the original package. Assertions unchanged; expectations come from the fixture geometry.
- Command: `node proof/growth/2026-10-29-reprove-T-04/browser/t04-area-deductions.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t04-area-deductions.json` (zero browser errors).

## Results and hand checks

Hand check from the fixture (0.025 m per pt): outline 400 x 300 pt = 10 x 7.5 m = 75 m2; opening A 40 x 40 pt = 1 m2; opening B 60 x 40 pt = 1.5 x 1 m = 1.5 m2; net 75 - 1 - 1.5 = 72.5 m2; perimeter 2 x (10 + 7.5) = 35 m. Both sizes: a self-crossing outline is refused; the room traces at 75; after A 74; after B 72.5 (each opening deducted once, 2 holes); an overlapping, a crossing and an outside opening are each refused with a reason; the item total and CSV read 72.50; removing A restores 73.5; after a reload the net is 72.5 with 2 holes.

## Captures

12 captures; opened desktop 03-both-openings (72.50 m2, perimeter 35.00 m) and tablet 04-refused-opening. CSVs in `runs/<size>/`.

## Proposed register text (append to the T-04 row)

Code commit `b8bb1d4e`. Code: `src/studio/sourceAreaChanges.ts`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/store.ts`; `src/studio/SourceAreaEditor.tsx`; `src/studio/sourceAreaChanges.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-04/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
