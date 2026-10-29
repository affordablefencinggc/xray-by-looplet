# T-09 re-proof, 2026-10-29 (w-reprove)

Row: **T-09 Revision quantity comparison**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/browser-check.mjs`, a copy of the 2026-10-28 re-proof harness, with `fixture/make-synthetic-ui-fixture.mjs` (count markers 100 units apart; the chief accepted this change) regenerated into `fixture/synthetic-ui-fixture.json`.
- Command: `OUT=proof/growth/2026-10-29-reprove-T-09/runs/<size> VW=<w> VH=<h> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-29-reprove-T-09/browser/browser-check.mjs`
  exit 0 at both sizes; `runs/<size>/browser-results.json` "result": "PASS", 28 assertions, 0 console and 0 page errors.

## Results and hand checks

Boundary fence 10 -> 12 m (+2 changed); New divider 0 -> 3 m (+3 added); Removed return 4 -> 0 m (-4 removed); Unchanged run 5 -> 5 m; Yard area 4 x 5 = 20 -> 4 x 6 = 24 m2 (+4); Yard perimeter 18 -> 20 m (+2); New fixtures 0 -> 2; Removed fixtures 3 -> 0; Unchanged fixtures 2 -> 2. Both issue ids and SHA-256 shown; review in Measure keeps P2 current.

## Captures

10 captures; opened desktop revision-comparison-bottom and tablet revision-comparison-top (the table above).

## Proposed register text (append to the T-09 row)

Code commit `b8bb1d4e`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-29-reprove-T-09/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
