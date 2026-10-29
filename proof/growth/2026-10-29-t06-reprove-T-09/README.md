# T-09 re-proof on the T-06 branch (2026-10-29, w-field)

Row: **T-09 Revision quantity comparison**

Why: the T-06 branch (`feature/takeoff-t06-trade`, code commits `3d6035e1` and `7ca1f639`) changes files this row lists since its last pin `d0a5cdab`: src/studio/domain.ts, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `7ca1f639` on `feature/takeoff-t06-trade` (integration `07a71cc8` plus T-06), clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless, fresh context per run; real pointer and keyboard input.
- Harness: `browser/browser-check.mjs`, copied unchanged from `proof/growth/2026-10-29-wave9-reprove-T-09/browser` (with its fixture/ folder, which the harness reads from its own package).
- Command: `OUT=proof/growth/2026-10-29-t06-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-29-t06-reprove-T-09/browser/browser-check.mjs`, once per size (1280 x 800, then 834 x 1112); log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.

Tablet attempts: three. Attempts 1 and 2 (kept in `attempts/tablet-attempt-1` and `attempts/tablet-attempt-2`) passed all 26 checks they reached and failed only the "No browser console errors" check, on "Failed to load resource: net::ERR_FILE_NOT_FOUND". The wave 9 package records the same message, intermittently, as an image request for a blob: URL that had already been revoked; it is not caused by this branch's change (it was seen before it). Attempt 3, unchanged, was clean (28 of 28) and is the recorded run. The desktop run was clean at the first attempt.

## Results and hand checks

Against the wave 9 evidence (`proof/growth/2026-10-29-wave9-reprove-T-09`), every figure, label and check is the same; the only differences are random record ids, the server port, the commit. The hand checks recorded in the wave 9 package therefore hold unchanged. T-06 adds only an optional trade and work package to a takeoff item and a totals section; no figure this row checks moved.

## Captures

Opened: desktop revision-comparison (P1 to P2: Boundary fence 10 m to 12 m, Yard area 20 to 24 m2, added, removed and unchanged rows) and tablet review-prior-issue-measure (P1 opened in Measure, "Measurement paused - drawing lineage needs attention").

## Proposed register text (append to the row)

Re-run and pinned 2026-10-29 on the T-06 branch (w-field; T-06 trade and work package changed files this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the wave 9 re-proof. Code commit `7ca1f639`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-29-t06-reprove-T-09/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
