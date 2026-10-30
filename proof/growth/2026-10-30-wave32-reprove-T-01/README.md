# T-01 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **T-01 Scale calibration per sheet**

Why: wave 32 changed files this row lists or depends on since its last pin (`be14c5b7`): src/studio/Studio.tsx (wave 32 changes). Harness reaches the Studio shell, the Takeoff Measure tab, the calibration panel and the header save chip.

Result: **PASS at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/t01-rotate-calibrate.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-save-chip-reprove-T-01/browser`, the package that last pinned this row at `be14c5b7`.
- Command: `node proof/growth/2026-10-30-wave32-reprove-T-01/browser/t01-rotate-calibrate.mjs http://127.0.0.1:8140/`; exit 0 at the first attempt; log `browser/run.log` (one line: acceptance passed at both sizes); evidence `browser/t01-rotate-calibrate.json`. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty.

## Results and hand checks

Six checks per size, all pass: imported (SHA-256 f598ba9a...e6e2, rotation 0), rotated (90 degrees, natural size 1600x1200), locked (known distance 4 m; end points (399.977, 99.879) and (399.977, 499.486) at desktop, (400, 99.935) and (400, 499.714) at tablet; Rotate buttons disabled once locked), page-2-independent (page 2 rotation 0 and unlocked while page 1 is 90 and locked), measured-after-reload (rotation 90 and locked survive reload; run on sheet 1 measures 4 m, row text 4.00 m), browser-errors (count 0). The 400 pt line at 0.01001 m per unit reads 4.00 m after rotation and reload, as in the row.

## Against the previous evidence

The new evidence JSON was compared with `proof/growth/2026-10-30-save-chip-reprove-T-01/browser/t01-rotate-calibrate.json` with times, host, node, port, commit and hashes dropped. The only differences are the 8 randomly generated record ids (document-... and job-... uuids, 4 per size), which differ on every run by construction. Every check and every figure, including the end-point pixel fractions, is identical.

## Captures

Opened with the Read tool: desktop-1280x800/04-measured-after-reload.png: Takeoff > Measure, sheet 01 selected of 2, the page turned a quarter turn, the orange 4.00 m run with two end markers, the Calibration panel showing LOCKED, 'two-point manual', '1 unit = 0.01001 m', the header chip 'Saved on this device', 0 review flags, 1 measurement. tablet-834x1112/04-measured-after-reload.png: the same page with 'Page rotation 90 deg' above the page, Rotate left and right greyed out, the 4.00 m run and the 'Run 01 . sheet 1  4.00 m' row below, header chip 'Saved on this device'. Both layouts fit the width with no overlap. Other captures (01 to 04a per size) are in runs/ but were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (Studio.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors, every check and figure the same as the re-proof at `be14c5b7`.

Code commit `f18496c0`. Code: `src/studio/calibration.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/Studio.tsx`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-T-01/README.md`.
