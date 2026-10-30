# D-02 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **D-02 Sheet names and numbers**

Why: wave 32 changed files this row lists or depends on since its last pin (`be14c5b7`): src/studio/Studio.tsx (wave 32 changes). Harness reaches the Studio shell, Drawings > Sheets & files, the sheet register and the sheet rail.

Result: **PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/d02-rename.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-save-chip-reprove-D-02/browser`, the package that last pinned this row at `be14c5b7`.
- Command: `node proof/growth/2026-10-30-wave32-reprove-D-02/browser/d02-rename.mjs http://127.0.0.1:8140/`; exit 0 at the first attempt; log `browser/run.log`; evidence `browser/d02-rename.json`; exported register `runs/<size>/Synthetic-D05-Plan_pdf.sheet-register.json`. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty.

## Results and hand checks

Five checks per size, all pass: before-rename (sheet 1 'Sheet 1', Ungrouped, original page 1, 1 saved view, sheet 1 calibration locked, calibrations on sheets 0 to 2, 1 run, 1 annotation), renamed (sheet 1 becomes 'Ground floor plan' in Architecture, rail shows '01 Ground floor plan', page 1 name and discipline stored, original-page references unchanged, calibrations hash unchanged by the rename), evidence-still-usable (calibration still locked, the saved view still listed, rail name updated), after-reload (the name, discipline and unchanged references survive a reload), browser-errors (count 0). The sheet rail is visible at desktop and collapsed at tablet, as before.

## Against the previous evidence

Compared with `proof/growth/2026-10-30-save-chip-reprove-D-02/browser/d02-rename.json` with times, host, node, port, commit and hashes dropped (and uuids masked): no difference at all, every check and figure is the same. The exported sheet-register JSON (runs/<size>/Synthetic-D05-Plan_pdf.sheet-register.json) differs from the previous run's only in the random job, document and bookmark ids and the import and creation timestamps (checked with diff on the desktop file).

## Captures

Opened with the Read tool: desktop-1280x800/02-renamed.png: Drawings > Sheets & files, banner 'Sheet organisation saved.', rail '01 Ground floor plan / 02 Sheet 2 / 03 Sheet 3', register grouped Architecture (Ground floor plan, original page 1, 1 saved views) and Ungrouped (Sheet 2, Sheet 3), header chip 'Saved on this device'. tablet-834x1112/04-after-reload.png: after reload the Sheet register on a single column with the source drawing Synthetic-D05-Plan.pdf, Active (3), Architecture > Ground floor plan, Ungrouped > Sheet 2 and Sheet 3, 3 pages and the SHA-256 shown; no overlap, nothing cut off. Other captures (01, 03 per size) in runs/ were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (Studio.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors, every check and figure the same as the re-proof at `be14c5b7`.

Code commit `f18496c0`. Code: `src/studio/SheetManager.tsx`; `src/studio/sheetLifecycle.ts`; `src/studio/useSheetLifecycle.ts`; `src/studio/Studio.tsx`; `src/studio/sheetLifecycle.test.ts`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-D-02/README.md`.
