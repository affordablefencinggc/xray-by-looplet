# C-03 re-proof, 2026-10-29 (w-reprove)

Row: **C-03 Object snaps and tracking**

Why: Expired by the 10-29 wave (src/studio/architect/ArchitectWorkspace.tsx changed after 6bdf2f33).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/c03-object-snaps.mjs`, a copy of the 2026-10-28 re-proof harness (proof/growth/2026-10-28-reprove-C-03), unchanged.
- Command: `node proof/growth/2026-10-29-reprove-C-03/browser/c03-object-snaps.mjs http://127.0.0.1:8137/`
  exit 0; log `browser/c03-object-snaps.log`; evidence `browser/c03-object-snaps.json` (zero browser errors).

## Results and hand checks

Each pick made 3,2 px off target. Both sizes: midpoint (0,0); intersection (1500,0) with L 1118.0 mm (sqrt(500^2 + 1000^2) = 1118.03 from (1000,1000)); endpoint (-3000,0); perpendicular (2500,0) with L 1000.0 mm. Stored lines exactly (0,0)-(0,1500), (1000,1000)-(1500,0), (-3000,0)-(-3000,1500), (2500,1000)-(2500,0).

## Captures

10 captures in `runs/<size>/`; opened: desktop 02-intersection and 05-saved, tablet 04-perpendicular (snap marker on target, status line with the coordinates, inspector endpoints as above).

## Proposed register text (append to the C-03 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/precision.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/architect.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-C-03/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
