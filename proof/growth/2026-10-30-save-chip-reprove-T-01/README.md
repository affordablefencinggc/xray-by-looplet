# T-01 re-proof on the save-chip branch (2026-10-30, w-field)

Row: **T-01 Scale calibration per sheet**

Why: the B-02 follow-up branch (`feature/lifecycle-save-chip-observations`) changes a file this row lists since its last pin `0aa01401`: src/studio/Studio.tsx (the header save chip calls `saveChip.ts`; the BOM panel gets the current issue list; a missing reviewer is a recipe notice).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors in the recorded run.

## What was run

- Code commit `be14c5b7` on `feature/lifecycle-save-chip-observations`: integration `d39b1ab4` (wave 22) plus the four B-02 observations. Clone `C:\repos\xray-engine-w-reprove`. No product code changed for the run; the evidence records the source tree clean. Nothing installed. Own vite dev server on 127.0.0.1:8137; Playwright Chromium, headless; real pointer and keyboard input.
- Harness: `browser/t01-rotate-calibrate.mjs`, copied unchanged from `proof/growth/2026-10-30-t05m-reprove-T-01/browser`, the package that pinned this row at `0aa01401`.
- Command: `node proof/growth/2026-10-30-save-chip-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8137/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/t01-rotate-calibrate.json`.

## Results and hand checks

Compared with that package's evidence (browser/t01-rotate-calibrate.json) after removing record ids, hashes, times, paths and the server port, every check and every figure is the same. The hand checks recorded there therefore hold unchanged. The change touches the header save chip and the Materials / BOM panel only; no figure this row checks moved.

## Captures

Opened: desktop 04-measured-after-reload (page 1 turned a quarter turn, the 4.00 m run on the dimension, "1 unit = 0.01001 m", locked).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the save-chip branch (w-field; the B-02 follow-up changed a file this row lists): PASS in headless Chromium at desktop 1280x800 and tablet 834x1112, 0 browser errors in the recorded run, figures the same as the re-proof at `0aa01401`. Code commit `be14c5b7`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-30-save-chip-reprove-T-01/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
