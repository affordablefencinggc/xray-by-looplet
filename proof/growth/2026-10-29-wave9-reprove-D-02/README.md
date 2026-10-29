# D-02 re-proof on wave 9 (2026-10-29, w-plan)

Row: **D-02 Sheet names and numbers**

Why: the wave 9 tree changes files this row lists since its last pin `a650615f`: src/studio/Studio.tsx.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d02-rename.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-calibration-reprove-D-02/browser.
- Command: `node proof/growth/2026-10-29-wave9-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8139/`; exit 0; log `browser/run.log`; evidence `browser/d02-rename.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes: sheet 1 is renamed "Ground floor plan" in the Architecture group and keeps original page 1; the calibration (sheets 0, 1 and 2), run, annotation and saved-view references are unchanged (the same records before and after the rename); the locked calibration and the saved view still work; the same after a reload; 0 browser errors.

Against the previous evidence the only differences are the random document ids. Previous evidence: `proof/growth/2026-10-29-ux-units-calibration-reprove-D-02`.

## Captures

8 captures in `runs/`; opened: desktop 02-renamed ("Ground floor plan" under Architecture, rail "01 Ground floor plan") and tablet 04-after-reload (the same after a reload).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-D-02/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
