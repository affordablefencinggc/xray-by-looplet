# T-09 re-proof on the T-05 markup basis branch (2026-10-30, w-field)

Row: **T-09 Revision quantity comparison**

Why: the T-05 markup basis branch (`feature/takeoff-t05-markup-basis`) changes a file this row lists since its last pin `1f08d79a`: src/studio/Studio.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `0aa01401` on `feature/takeoff-t05-markup-basis`: integration `5960e7eb` (wave 20) plus the T-05 basis line in the markup list. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/browser-check.mjs`, copied unchanged from `proof/growth/2026-10-30-t02-t06-reprove-T-09/browser` (with its fixture/ folder, which the harness reads from its own package), the package that pinned this row at `1f08d79a`.
- Command: `OUT=proof/growth/2026-10-30-t05m-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-30-t05m-reprove-T-09/browser/browser-check.mjs`, once per size (1280 x 800, then 834 x 1112); both exit 0 at the first attempt; log `runs/<size>/run.log`; evidence `runs/<size>/browser-results.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-30-t02-t06-reprove-T-09`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. The change adds one line under an area in the markup list beside the plan; no figure this row checks moved.

## Captures

Opened: desktop revision-comparison (P1 to P2: Boundary fence 10 m to 12 m, Yard area 20 to 24 m2, added, removed and unchanged rows).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-05 markup basis branch (w-field; the basis line in the markup list changed a file this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `1f08d79a`. Code commit `0aa01401`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-30-t05m-reprove-T-09/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
