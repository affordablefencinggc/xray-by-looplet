# T-09 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **T-09 Revision quantity comparison**

Why: wave 32 changed files this row lists or depends on since its last pin (`c6f26bfe`): src/studio/Studio.tsx (wave 32 changes). Harness reaches the Studio shell, the Project workspace dialog (revision comparison) and the Measure tab through the review buttons.

Result: **PASS at desktop 1280x800 and tablet 834x1112, 28 of 28 assertions per size, 0 console and 0 page errors.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/browser-check.mjs` plus its `fixture/` folder (make-synthetic-ui-fixture.mjs and synthetic-ui-fixture.json, read by the harness from its own package), copied unchanged (cmp identical, harness and both fixture files) from `proof/growth/2026-10-30-codex1-reprove-T-09`, the package that last pinned this row at `c6f26bfe`. (The w-field package `2026-10-30-t05m-reprove-T-09` pinned an earlier commit; the register's last pin line names the codex-1 package.)
- Command: Once per size: `OUT=proof/growth/2026-10-30-wave32-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8140/ node proof/growth/2026-10-30-wave32-reprove-T-09/browser/browser-check.mjs` for 1280x800 then 834x1112; both exit 0 at the first attempt; logs `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.

## Results and hand checks

All 28 assertions pass at each size, for example: both linked revision issues visible; each issue has its own takeoff coverage review, with every named quantity reviewed explicitly including zeroes (9 per issue) and exact source coverage confirmed for P1 and P2; changed length 10 m to 12 m; added length 0 m to 3 m; removed length 4 m to 0 m; unchanged length stable; area 20 m2 to 24 m2; area-derived perimeter 18 m to 20 m; count addition 0 to 2; count removal 3 to 0; unchanged count stable; the result names both exact issue ids and matches their fixture SHA-256 values; no horizontal overflow (document width equals viewport: 1280 and 834); reviewing P1 in Measure opens the exact prior issue and keeps P2 as the registered current issue; the old comparison result is cleared after changing the active issue; reviewing the current issue opens P2 in the same project; no console or page errors.

## Against the previous evidence

Compared with `proof/growth/2026-10-30-codex1-reprove-T-09/runs/<size>/browser-results.json` with the volatile keys dropped: no difference at either size (same 28 assertion labels, pass flags and details).

## Captures

Opened with the Read tool: desktop-1280x800/revision-comparison.png: the Project workspace dialog over the Studio with Prior issue P1, Current issue P2, 'Compare quantities', the two SHA-256 lines, and the table New divider 0 m to 3 m added +3 m, Boundary fence 10 m to 12 m changed +2 m, New fixtures 0 to 2 ea added, Removed return 4 m to 0 m, Removed fixtures 3 to 0 ea, Unchanged fixtures 2 ea, Unchanged run 5 m, Yard area 20 to 24 m2 +4 m2, Yard perimeter 18 to 20 m +2 m. tablet-834x1112/revision-comparison.png: the same dialog in a single column, coverage cards (Unchanged run 5 m, Yard area 24 m2, Yard perimeter 20 m) with 'Takeoff coverage confirmed' above, and the identical comparison table, fully inside the width. Other captures (full, top, bottom, review-prior-issue-measure per size) were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (Studio.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 28 of 28 assertions per size, figures the same as the re-proof at `c6f26bfe`.

Code commit `f18496c0`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-T-09/README.md`.
