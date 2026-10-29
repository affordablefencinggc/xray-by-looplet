# T-09 re-proof on wave 11 (2026-10-29, w-plan)

Row: **T-09 Revision quantity comparison**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `d0a5cdab`: src/studio/Studio.tsx (B-02 module save status, `eb345d88`: the header's save chip reads the save status the design, the bill of materials state and the fencing recipes report, and says "Not saved: needs attention" when one did not save).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed (`git status` was clean; this harness's evidence does not record the tree). Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/browser-check.mjs`, copied unchanged from proof/growth/2026-10-29-b02-reprove-T-09/browser (w-lifecycle's copy of proof/growth/2026-10-29-wave9-reprove-T-09's harness; it adds only a header line), with the `fixture/` folder it reads, copied unchanged.
- Command: `OUT=proof/growth/2026-10-29-wave11-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8139/ node proof/growth/2026-10-29-wave11-reprove-T-09/browser/browser-check.mjs`, once per size; both exit 0; log `browser/browser-check.log`; evidence `runs/<size>/browser-results.json`.
- Attempt 1 (kept in `attempts/attempt-1/`, its runs and log): desktop passed 28 of 28; tablet failed only its "No browser console errors" check with `Failed to load resource: net::ERR_FILE_NOT_FOUND`, after all 26 functional assertions had passed. Attempt 2, unchanged and recorded here: 28 of 28 at both sizes, 0 console and page errors. The same message failed T-09's tablet attempt 1 in wave 9, where a diagnostic copy outside the repository traced it to an image request for a blob: URL that had already been revoked; the place in the app is not proven. No figure is affected.

## Results and hand checks

Both sizes, 28 of 28 assertions, 0 console and page errors. The table reads exactly: New divider 0 -> 3 m (added, +3), Boundary fence 10 -> 12 m (+2), New fixtures 0 -> 2 ea (+2), Removed return 4 -> 0 m (-4), Removed fixtures 3 -> 0 ea (-3), Unchanged fixtures 2 -> 2 ea, Unchanged run 5 -> 5 m, Yard area 20 -> 24 m2 (+4), Yard perimeter 18 -> 20 m (+2). Both issues are named with their SHA-256.

Against the previous evidence (`proof/growth/2026-10-29-b02-reprove-T-09`): no difference once ids, times and hashes are set aside.

## Captures

5 captures per size in `runs/`; opened: desktop revision-comparison and tablet revision-comparison-bottom (the comparison table above, P1 to P2, with both SHA-256).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-T-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
