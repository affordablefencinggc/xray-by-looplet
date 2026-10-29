# T-01 re-proof, 2026-10-29 (w-reprove)

Row: **T-01 Scale calibration per sheet**

Why: Expired at b8bb1d4e (listed by the chief).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/t01-rotate-calibrate.mjs`, a copy of the 2026-10-28 re-proof harness.
- Command: `node proof/growth/2026-10-29-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8137/`
  exit 0; evidence `browser/t01-rotate-calibrate.json` (zero browser errors).

## Results and hand checks

Both sizes: page 1 rotated 90 degrees; calibration picks on the turned page (399.98,99.88)-(399.98,499.49) desktop and (400,99.93)-(400,499.71) tablet, within 0.4 pt of the 400 pt line; 4 m / 399.61 pt = 0.01001 m per unit as shown; page 2 stays 0 degrees and uncalibrated; after a reload page 1 is still 90 degrees and locked, Rotate disabled, and the run on the line reads 4.00 m.

## Captures

10 captures; opened desktop 04-measured-after-reload and tablet 03-page-2-own-orientation.

## Proposed register text (append to the T-01 row)

Code commit `b8bb1d4e`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-29-reprove-T-01/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
