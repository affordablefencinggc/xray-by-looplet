# T-01 re-proof on wave 11 (2026-10-29, w-plan)

Row: **T-01 Rotation-safe calibration**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `d0a5cdab`: src/studio/Studio.tsx (B-02 module save status, `eb345d88`: the header's save chip reads the save status the design, the bill of materials state and the fencing recipes report, and says "Not saved: needs attention" when one did not save).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/t01-rotate-calibrate.mjs`, copied unchanged from proof/growth/2026-10-29-b02-reprove-T-01/browser (w-lifecycle's copy of proof/growth/2026-10-29-wave9-reprove-T-01's harness; it also deletes each throwaway Chrome profile after its run).
- Command: `node proof/growth/2026-10-29-wave11-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/run.log`; evidence `browser/t01-rotate-calibrate.json`.

## Results and hand checks

Both sizes: page 1 rotated 90 degrees; the 4.00 m known dimension picked at (399.977, 99.879) and (399.977, 499.486) and locked: the picks are 499.486 - 99.879 = 399.607 units apart, and 4 m / 399.607 = 0.01001 m per unit, the scale shown; page 2 keeps its own 0 degree orientation; after a reload the run on page 1 measures 4.00 m.

Against the previous evidence (`proof/growth/2026-10-29-b02-reprove-T-01`): no difference once ids, times and hashes are set aside.

## Captures

10 captures in `runs/`; opened: desktop 04-measured-after-reload (LOCKED, 1 unit = 0.01001 m, the 4.00 m run on rotated page 1), tablet 04a-run-picked (the 4.00 m run, page rotation 90 degrees).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-T-01/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
