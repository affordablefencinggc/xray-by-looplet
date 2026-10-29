# T-10 re-proof, 2026-10-29 (w-reprove)

Row: **T-10 Measurement source links**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/live-navigation-check.mjs`, a copy of the 2026-10-28 re-proof harness.
- Command: `OUT=proof/growth/2026-10-29-reprove-T-10/runs/<size> VW=<w> VH=<h> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-29-reprove-T-10/browser/live-navigation-check.mjs`
  exit 0 at both sizes; `runs/<size>/browser-results.json` "result": "PASS", 0 browser errors.

## Results and hand checks

All six links open the right page, select the entity and confirm "current revision verified": run page 1, gate page 2, area and perimeter page 2, sketch and marker page 3; orange overlay pixels desktop/tablet run 2088/2944, gate 106/106, area 96300/168651, sketch 1936/2792, marker 368/368.

## Captures

18 captures; opened desktop focused-area-page-2 and tablet focused-run-page-1.

## Proposed register text (append to the T-10 row)

Code commit `b8bb1d4e`. Code: `src/studio/takeoffSourceLink.ts`; `src/studio/takeoffSourceLink.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/IsoCanvas.tsx`; `src/studio/store.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-10/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
