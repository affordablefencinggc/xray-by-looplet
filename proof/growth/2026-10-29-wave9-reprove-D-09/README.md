# D-09 re-proof on wave 9 (2026-10-29, w-plan)

Row: **D-09 Drawing revisions and supersession**

Why: the wave 9 tree changes files this row lists since its last pin `6bdf2f33`: src/studio/CalibrationPanel.tsx, src/studio/domain.ts, src/studio/store.ts.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/d09-revisions.mjs`, copied unchanged from proof/growth/2026-10-29-ux-units-calibration-reprove-D-09/browser (with its fixture/ folder, which the harness reads from its own package).
- Command: `node proof/growth/2026-10-29-wave9-reprove-D-09/browser/d09-revisions.mjs http://127.0.0.1:8139/`; exit 0; log `browser/run.log`; evidence `browser/d09-revisions.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes: two synthetic issues of drawing A-101, P1 (SHA-256 e4bb1f305710...) and P2 (967b0c66636b...), both recomputed here from the fixture files; P1 registered current; linking P2 marks both Needs review; confirming P2 makes P1 Superseded and P2 Current ("Explicitly supersedes: Synthetic-D09-A101-P1.pdf"); P1 can still be opened in Measure, where it reads "NOT CURRENT", revision P1, "Measurement paused"; the register keeps P2 current while P1 is open; the same after a reload; 0 browser errors.

Against the previous evidence the only differences are the random document ids. Previous evidence: `proof/growth/2026-10-29-ux-units-calibration-reprove-D-09`.

## Captures

10 captures in `runs/`; opened: desktop 02-p1-superseded-p2-current (P1 Superseded, P2 Current) and tablet 03-p1-retrieved-in-measure ("NOT CURRENT", Revision P1, "Measurement paused").

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/SourceDrawingRegister.tsx`; `src/studio/store.ts`; `src/studio/CalibrationPanel.tsx`; `src/studio/calibrationRevision.ts`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-D-09/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
