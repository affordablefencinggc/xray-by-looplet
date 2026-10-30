# T-03 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **T-03 Lengths, perimeters and counts**

Why: wave 32 changed files this row lists or depends on since its last pin (`c6f26bfe`): src/studio/SourceAreaEditor.tsx (wave 32 changes; also Studio.tsx, which the harness shell runs through). Harness reaches the Takeoff Measure tab with the area editor, runs and markers on three synthetic sheets, the Takeoff items totals and the CSV export.

Result: **PASS at desktop 1280x800 and tablet 834x1112 (4 of 4 checks per size, 0 browser errors), with one difference from the previous run that is inside the harness's stated tolerance: the measured figures are no longer exact to the thousandth (see Against the previous evidence).**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/t03-sheet-set-totals.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-codex1-reprove-T-03/browser`, the package that last pinned this row at `c6f26bfe`. It reads its fixture from `proof/growth/2026-10-22-t03-sheet-set-totals` (a sibling package, untouched).
- Command: `node proof/growth/2026-10-30-wave32-reprove-T-03/browser/t03-sheet-set-totals.mjs http://127.0.0.1:8140/`; exit 0 at the first attempt (it ran longer than two minutes on the shared CPU); log `browser/run.log`; evidence `browser/t03-sheet-set-totals.json`; per-size CSV export in `runs/<size>/`. Recorded source commit f18496c0a53e7103ae7909b0d87e7c788c4b959c, srcChanges empty. Note: this harness copy does not delete its throwaway Chrome profile (xray-t03-profile-*); I removed the two it left in node_modules/.cache/tmp by hand after the run.

## Results and hand checks

Four checks per size, all pass. per-sheet-measurements-match-fixture: sheets Ground floor, First floor, Second floor at 0.025 m per point; measured run lengths and areas inside the harness tolerance of 0.1 percent of length and 0.2 percent of area against the fixture (run 32.5 m / 62.5 m2 on sheet 1, 25 m / 37.5 m2 on sheet 2, 47.5 m on sheet 3, 3 counts on sheet 1). item-totals-on-screen: Boundary fence 104.99 m (desktop) and 104.97 m (tablet) against 105 m; Slab edge 57.49 and 57.48 against 57.5; Floor slab 99.98 and 99.92 m2 against 100; Posts 9 ea. summary-csv: the exported CSV carries the same totals (Boundary fence 104.986, Slab edge 57.493, Floor slab 99.976, Posts 9 at desktop; 104.975, 57.483, 99.923, 9 at tablet). reload: after reload 3 runs and 11 annotations remain. Hand check of the displayed totals: all within 0.1 percent of the independently known fixture values (105 m, 57.5 m, 100 m2, 9 posts); the largest deviation is the tablet slab at 99.92 m2 (0.08 percent).

## Against the previous evidence

Compared with `proof/growth/2026-10-30-codex1-reprove-T-03/browser/t03-sheet-set-totals.json` with the volatile keys dropped: all check ids, pass flags, counts (3 runs, 11 annotations, 9 posts) and structure are the same, but 33 numeric values differ. The previous run measured exactly 32.5000 / 25.0000 / 47.5000 m and 62.500 / 37.500 m2 at both sizes; this run measured 32.5006 / 24.9928 / 47.4928 m and 62.503 / 37.473 m2 at desktop and 32.4903 / 24.9923 / 47.4922 m and 62.452 / 37.471 m2 at tablet, so the totals read 104.99 (not 105.00), 57.49 (57.50) and 99.98 (100.00) at desktop and 104.97, 57.48 and 99.92 at tablet; the CSV file therefore differs from the previous one (different hash). FINDING, not a README sentence: the picks sometimes land a pixel or so off the exact vertex instead of snapping to it. The harness comment says this can happen ('a clicked point can land a few hundredths of a metre from a vertex when the snap picks a nearby line; 0.1% of length is the stated tolerance'), and the same residual pattern appears in the earlier packages `2026-10-22-t03-sheet-set-totals` (tablet) and `2026-10-29-ux-units-reprove-T-03` (both sizes), while eight other packages on file are exact (and 2026-10-29-ux-units-estimate-reprove-T-03 shows a small residual on one tablet sheet). Whether the snap missed because of a timing effect on the shared CPU or because of an app change in the pointer geometry since `c6f26bfe` is not established (one run per row, as instructed, no blind retry); all deviations are inside the harness tolerance and the row's claim (totals match independently measured fixtures) holds within it. Also visible in the captures: a new 'Report a problem' bar at the bottom of the workbench next to Diagnostics (the previous capture showed only Diagnostics), and the item totals now show two decimals.

## Captures

Opened with the Read tool: desktop-1280x800/04-item-totals.png: the Takeoff items table with Floor slab 'Sheet 1: 62.50 m2, Sheet 2: 37.47 m2, 99.98 m2', Slab edge 'Sheet 1: 32.50 m, Sheet 2: 24.99 m, 57.49 m', Posts 'Sheet 1: 3 ea, Sheet 2: 2 ea, Sheet 3: 4 ea, 9 ea', 14 measurements and 14 takeoff evidence entries, the scale panel locked at 1 unit = 0.05 m for sheet 3; the page ends with a blank band below the workbench at 800 px high (the previous run's capture has the same band). tablet-834x1112/05-after-reload.png: after reload the totals Floor slab 99.92 m2, Slab edge 57.48 m, Posts 9 ea, the Trades and work packages tables (No trade: 162.46 m + 99.92 m2 + 9 ea, 16 measurements counted) and the green check line, all inside the width. Other captures (01 to 03, 04 tablet, 05 desktop) were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (SourceAreaEditor.tsx changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors; measured totals within the harness tolerance of the fixture (105 m fence read 104.99 m desktop and 104.97 m tablet; slab edge 57.49 and 57.48 m; slab 99.98 and 99.92 m2; 9 posts), a sub-0.1 percent landing residual that earlier packages also show.

Code commit `f18496c0`. Code: `src/studio/MarkupQuantity.tsx`; `src/studio/SourceAreaEditor.tsx`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/MarkupQuantity.test.ts`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-T-03/README.md`.
