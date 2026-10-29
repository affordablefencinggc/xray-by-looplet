# D-01 re-proof on wave 9 (2026-10-29, w-plan)

Row: **D-01 Multi-file and multi-page import**

Why: the wave 9 tree changes files this row lists since its last pin `6bdf2f33`: src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d01-multipage-import.mjs`, copied unchanged from proof/growth/2026-10-28-reprove-D-01/browser (there is no 2026-10-29-reprove-D-01; this is the row's latest harness and the package its register text names).
- Command: `node proof/growth/2026-10-29-wave9-reprove-D-01/browser/d01-multipage-import.mjs http://127.0.0.1:8139/`; exit 0; log `browser/d01-multipage-import.log`; evidence `browser/d01-multipage-import.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Hand check: A3 1191 x 842 pt = 1.4145; A4 595/842 = 0.7067; A1 2384/1684 = 1.4157; A4 with /Rotate 90 shown 842/595 = 1.4151; second file A3 1.4145 and Letter 612/792 = 0.7727. Both sizes: all four pages of the mixed file and both pages of the second file render at those aspects (2 px per pt, the A1 page capped at 4096 px wide, within 0.03%), the red corner marker is red on every page and sits top right on the rotated page, and the same holds after a reload and after switching back from the second file; 0 browser errors.

Against the previous evidence the only differences are the random document ids. Previous evidence: `proof/growth/2026-10-28-reprove-D-01`.

## Captures

56 captures in `runs/`; opened: desktop 01-mixed-p4 (A4 page with /Rotate 90 shown landscape, red marker top right) and tablet 02-reload-p3 (A1 landscape after a reload, red marker top left).

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/documents.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/ProjectPlanSwitcher.tsx`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-D-01/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
