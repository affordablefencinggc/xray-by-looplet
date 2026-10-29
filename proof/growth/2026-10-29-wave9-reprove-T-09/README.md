# T-09 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-09 Revision quantity comparison**

Why: the wave 9 tree changes files this row lists since its last pin `a650615f`: src/studio/Studio.tsx, src/studio/domain.ts, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/browser-check.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-calibration-reprove-T-09/browser (with its fixture/ folder, which the harness reads from its own package).
- Command: `OUT=proof/growth/2026-10-29-wave9-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8139/ node proof/growth/2026-10-29-wave9-reprove-T-09/browser/browser-check.mjs, once per size (1280 x 800, then 834 x 1112)`; exit 0; log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

Tablet attempts: two. Attempt 1 passed every assertion except "No browser console errors": it logged "Failed to load resource: net::ERR_FILE_NOT_FOUND". It is kept in `attempts/tablet-attempt-1/`. Attempt 2, unchanged, was clean and is the recorded run. The same intermittent message is in the previous package's attempt 1. A diagnostic copy of the harness kept outside the repository, which also logs failed requests, reproduced it in 1 of 4 tablet runs: it is an image request for a blob: URL that had already been revoked. That points at a page image whose object URL is revoked while an image still shows it, probably the preview clean-up in DocumentPreview.tsx (not proven here). It is a console error only; no figure is affected.

## Results and hand checks

Hand check from the fixture (1 m per unit): Boundary fence 10 -> 12 m (+2), New divider 0 -> 3 m (added), Removed return 4 -> 0 m (removed), Unchanged run 5 -> 5 m; the yard polygon is 20 m2 with an 18 m perimeter on P1 and 24 m2 / 20 m on P2 (shoelace and edge sums); New fixtures 0 -> 2 ea, Removed fixtures 3 -> 0 ea, Unchanged fixtures 2 -> 2 ea (markers counted per issue). Both sizes show exactly these rows and differences, name both issues with their SHA-256, have no sideways overflow, open the exact prior and current issue in Measure without changing which issue is registered as current, and record 0 console and page errors (28 of 28 assertions).

Against the previous evidence: no difference at either size. Previous evidence: `proof/growth/2026-10-29-ux-units-calibration-reprove-T-09`.

## Captures

10 captures in `runs/`; opened: desktop revision-comparison and tablet revision-comparison-bottom (the nine rows and differences above).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
