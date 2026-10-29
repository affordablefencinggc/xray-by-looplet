# T-01 re-proof after the DocumentPreview change (2026-10-29, w-plan)

Row: **T-01 Rotation-safe calibration**

Why: `feature/plan-ruffles-p20` changes a file this row lists since its last re-proof at `36ca2052`: src/studio/DocumentPreview.tsx (`87ddeac0`: a page's blob: URL is revoked only once no image is still loading it, through `src/studio/blobUrlRelease.ts`; the T-09 net::ERR_FILE_NOT_FOUND, see `proof/growth/2026-10-29-plan-ruffles-p20/README.md`).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `87ddeac0` on `feature/plan-ruffles-p20` (from integration `bdf0a98c`); the tree at the run was commit `37123147`, which adds only this harness copy; the evidence records no source change. Clone `C:\repos\xray-engine-w-plan`. Nothing installed. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs`; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository.
- Harness: `browser/t01-rotate-calibrate.mjs`, copied unchanged from proof/growth/2026-10-29-wave11-reprove-T-01/browser (commit `37123147`).
- Command: `node proof/growth/2026-10-29-ruffles-p20-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/run.log`; evidence `browser/t01-rotate-calibrate.json`.

## Results and hand checks

Both sizes: page 1 rotated 90 degrees; the 4.00 m known dimension picked at (399.977, 99.879) and (399.977, 499.486) and locked: the picks are 499.486 - 99.879 = 399.607 units apart, and 4 m / 399.607 = 0.01001 m per unit, the scale shown; page 2 keeps its own 0 degree orientation; after a reload the run on page 1 measures 4.00 m.

Against the previous evidence (`proof/growth/2026-10-29-wave11-reprove-T-01`): no difference once ids, times and hashes are set aside.

## Captures

10 captures in `runs/`; opened: desktop 04-measured-after-reload (LOCKED, 1 unit = 0.01001 m, the 4.00 m run on rotated page 1) and tablet 04-measured-after-reload (page rotation 90 degrees, Run 01 4.00 m).

## Proposed register text (append to the row)

Code commit `87ddeac0`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-29-ruffles-p20-reprove-T-01/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
