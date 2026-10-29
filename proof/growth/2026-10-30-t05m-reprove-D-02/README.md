# D-02 re-proof on the T-05 markup basis branch (2026-10-30, w-field)

Row: **D-02 Sheet names and numbers**

Why: the T-05 markup basis branch (`feature/takeoff-t05-markup-basis`) changes a file this row lists since its last pin `1f08d79a`: src/studio/Studio.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `0aa01401` on `feature/takeoff-t05-markup-basis`: integration `5960e7eb` (wave 20) plus the T-05 basis line in the markup list. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/d02-rename.mjs`, copied unchanged from `proof/growth/2026-10-30-t02-t06-reprove-D-02/browser`, the package that pinned this row at `1f08d79a`.
- Command: `node proof/growth/2026-10-30-t05m-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/d02-rename.json`.

## Results and hand checks

Compared with that package's evidence (`proof/growth/2026-10-30-t02-t06-reprove-D-02`) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. The change adds one line under an area in the markup list beside the plan; no figure this row checks moved.

## Captures

Opened: tablet 02-renamed (page 1 renamed "Ground floor plan" under Architecture, "Sheet organisation saved.", original page numbers kept).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the T-05 markup basis branch (w-field; the basis line in the markup list changed a file this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `1f08d79a`. Code commit `0aa01401`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-30-t05m-reprove-D-02/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
