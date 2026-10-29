# D-15 re-proof, 2026-10-29 (w-reprove)

Row: **D-15 Visual and vector revision delta**

Why: Expired by the 10-29 wave (src/studio/architect/ArchitectSheets.tsx changed after 8f89bede).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/d15-chrome-audit.mjs` with `browser/d15-seed.mjs`, copies of the Chrome checker's harness (proof/growth/2026-10-28-chrome-audit-D-15/browser), unchanged.
- Command: `node proof/growth/2026-10-29-reprove-D-15/browser/d15-chrome-audit.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/d15-revision-delta.json` (zero browser errors).

## Results and hand checks

Both sizes. Rev A vs Rev B: sheet changes +1/-0/0; geometry +1/-1/1: Internal Partition added (4.00 m run, 2700 mm high; 10.80 m2 = 4.00 x 2.70), Temporary Screen removed (4.80 m2), Wall 1 modified (length 9.00 -> 11.00 m, height 2700 -> 3200 mm). Total Wall Linear Run 38.00 -> 42.00 m, +4.00: hand check +4 (partition) +2 (Wall 1) -2 (screen) = +4. Net area variance +16.44 m2. The overlay draws both revisions and 3 revision clouds; a typed 1500 mm alignment moves only the earlier layer. Rev B vs the working design isolates the one later edit (Wall 2 height 2700 -> 3000 mm). After a reload the same figures return and the stored issue records hash the same.

## Captures

14 captures; opened desktop 02b-rev-a-vs-rev-b-wall-run (the variance table) and tablet 03-overlay-clouds-aligned (rose and blue layers, three clouds, X offset 1500).

## Proposed register text (append to the D-15 row)

Code commit `b8bb1d4e`. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: `proof/growth/2026-10-29-reprove-D-15/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
