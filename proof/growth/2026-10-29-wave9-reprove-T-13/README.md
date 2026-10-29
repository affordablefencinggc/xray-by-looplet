# T-13 re-proof on wave 9 (2026-10-29, w-plan)

Row: **T-13 Reconciliation and audit exports**

Why: the wave 9 tree changes files this row lists since its last pin `e00609835`: src/studio/TakeoffItemsPanel.tsx, src/studio/TakeoffItemsView.test.ts, src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/live-download-and-reopen.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-estimate-reprove-T-13/browser.
- Command: `OUT=proof/growth/2026-10-29-wave9-reprove-T-13/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8139/ node proof/growth/2026-10-29-wave9-reprove-T-13/browser/live-download-and-reopen.mjs, once per size (1280 x 800, then 834 x 1112)`; exit 0; log `runs/<size>/run.log`; evidence `runs/<size>/spreadsheet-reopen-report.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes: a synthetic run from (10,20) to (30,20) at a locked 0.5 m per unit is 20 x 0.5 = 10 m, assigned to an item with 5% waste; the visible Download evidence CSV button saves takeoff-evidence.csv; reopened with the SheetJS parser it has an item-sheet row of 10 m, an item-total row of 10 m with order 10.5 m (10 x 1.05) and a measurement row of 10 m; the source file name and SHA-256 are left out and the model-part association reads as explicitly unavailable; 0 browser errors.

Against the previous evidence the only differences are the random item and run ids. The downloaded CSV has the same 36 columns and the same values (it gains no classification columns because the project has no classification worksheet). Previous evidence: `proof/growth/2026-10-29-ux-units-estimate-reprove-T-13`.

## Captures

No captures; none: the row is a CSV download with no capture; the CSV and the reopen report are in runs/<size>/.

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffItems.test.ts`; `src/studio/TakeoffItemsView.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-T-13/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
