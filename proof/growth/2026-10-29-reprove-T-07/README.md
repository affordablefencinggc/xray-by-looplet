# T-07 re-proof, 2026-10-29 (w-reprove)

Row: **T-07 Assembly breakdowns**

Why: Expired (ArchitectWorkspace.tsx changed after 8f89bede).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t07-chrome-audit.mjs`, a copy of the Chrome checker's harness (proof/growth/2026-10-28-chrome-audit-T-07/browser), unchanged.
- Command: `node proof/growth/2026-10-29-reprove-T-07/browser/t07-chrome-audit.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t07-assembly-breakdown.json` (zero browser errors).

## Results and hand checks

Both sizes: 7 elements, 9 material lines, 19 unresolved. Declaring density 1800, waste 5%, supplier quote and revision R2 on Wall 1: net 21.075 m2, order 21.075 x 1.05 = 22.129 m2, volume 21.075 x 0.110 = 2.318 m3, weight 2.31825 x 1800 = 4172.8 kg; unresolved 19 -> 17; still declared after a reload.

## Captures

6 captures; opened desktop 02-breakdown-after-declaring and tablet 03-after-reload (Wall 1 line with the figures above, 17 unresolved).

## Proposed register text (append to the T-07 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-07/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
