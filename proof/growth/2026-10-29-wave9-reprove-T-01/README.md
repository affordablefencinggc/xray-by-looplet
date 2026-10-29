# T-01 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-01 Scale calibration per sheet**

Why: the wave 9 tree changes files this row lists since its last pin `a650615f`: src/studio/Studio.tsx, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/t01-rotate-calibrate.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-calibration-reprove-T-01/browser.
- Command: `node proof/growth/2026-10-29-wave9-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8139/`; exit 0; log `browser/run.log`; evidence `browser/t01-rotate-calibrate.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes: page 1 is turned a quarter turn (90 degrees) before calibration; the known distance 4.00 m is picked along the printed 400-point dimension, desktop (400.0, 99.88) to (400.0, 499.49) source units, so the scale is 4 / 399.607 = 0.010010 m per unit, shown as "1 unit = 0.01001 m" (tablet 4 / 399.779 = 0.010006, also shown as 0.01001); rotation is then disabled while the scale is locked; page 2 stays at 0 degrees and unlocked; after a reload the run on the same line reads 4.00 m, page 1 is still at 90 degrees and locked; 0 browser errors.

Against the previous evidence the only differences are the random document ids. Previous evidence: `proof/growth/2026-10-29-ux-units-calibration-reprove-T-01`.

## Captures

10 captures in `runs/`; opened: desktop 04-measured-after-reload (page 1 turned, the 4.00 m run on the dimension, "1 unit = 0.01001 m", locked) and tablet 03-page-2-own-orientation (page 2 at 0 degrees).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-01/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
