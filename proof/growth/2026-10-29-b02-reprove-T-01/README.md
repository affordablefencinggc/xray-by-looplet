# T-01 re-run on the B-02 branch (2026-10-29, w-lifecycle)

Row: **T-01 Rotation-safe calibration** (verified, ticked).

Why: `node scripts/proof-expiry.mjs --register` marked T-01 expired on `feature/lifecycle-save-status` because this branch changed a file the row lists (`src/studio/Studio.tsx`: the save chip now reads the module save status; B-02, `eb345d88`). A branch that expires a ticked row carries its re-run.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `d03bef03` (branch `feature/lifecycle-save-status`, from integration `0c23bdb0`); the evidence records no source change in the tree. Own dev server on 127.0.0.1:8126 started through `scripts/with-app-env.mjs`; `@pdf-lib/fontkit` installed without saving, as the chief relayed. Installed Chrome, headless, fresh profile per run, real pointer and keyboard input.
- Harness: a copy of `proof/growth/2026-10-29-wave9-reprove-T-01`'s harness; change: each throwaway Chrome profile is deleted after its run.
- Command: `node proof/growth/2026-10-29-b02-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8126/`; exit 0. Evidence: browser/t01-rotate-calibrate.json; log browser/run.log.

## Results and hand checks

Both sizes: page 1 rotated 90 degrees, the 4.00 m known dimension picked and locked (1 unit = 0.01001 m), page 2 keeps its own 0 degree orientation, and after a reload the run on page 1 measures 4.00 m. Hand check: the fixture's dimension is 400 PDF points = 4.00 m, so the two picked ends give 4.00 m to the nearest centimetre.

## Captures

All 10 captures opened and read: 01 page 1 rotated, 02 calibration picked, 03 page 2 in its own orientation, 04 the locked scale with the run after reload, 04a the picked run (4.00 m), at both sizes.

## Proposed register text (append to the T-01 row; the chief re-pins)

Re-run 2026-10-29 on `feature/lifecycle-save-status` (w-lifecycle) after B-02 changed `src/studio/Studio.tsx`: PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, zero browser errors, all 10 captures opened. Code commit `d03bef03`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-29-b02-reprove-T-01/README.md`.

## Limits

Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
