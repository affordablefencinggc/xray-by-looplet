# R-01 re-proof at the R lane merge of wave 12 (2026-10-29, w-services)

Row: **R-01 Orbit, pan, zoom and fit** (verified).

Why: `src/studio/SourceBuildingViewer.tsx`, which this row lists, changed after its last pin `7c8da890`: R-07 (`6d2345244`, a recorded
view keeps and restores the Visual settings) and the designed-model PNG footer (`1d8b7ab31`). `node scripts/proof-expiry.mjs` reported
R-01 expired. No other file the row lists changed.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 8 walks, 138 checks, 48 captures, 0 browser errors.

## What was run

- Code commit `1d8b7ab31`: branch `feature/review3d-rows` in `C:\repos\xray-engine-w-services`, which is wave 12 (`05937e5d9`) merged in
  (`ac9ad8855`) plus the footer fix. Clean source tree (the evidence records `changes` empty). Own vite dev server on 127.0.0.1:8131,
  restarted after the last branch change and warmed with two page loads. Headless Chromium (walk-lib), real pointer and keyboard input.
- Harness: `browser/r01-orbit-pan-zoom-fit.mjs` and its `browser/walk-lib.mjs`, copied unchanged from
  proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser.
- Command: `node proof/growth/2026-10-29-review3d-reprove-R-01/browser/r01-orbit-pan-zoom-fit.mjs http://127.0.0.1:8131/`; exit 0; log
  `browser/run.log`; evidence `browser/r01-orbit-pan-zoom-fit.json`.
- Suite: `src/studio/orbitKeyboard.test.ts`, 8 of 8 (`tests/orbit-keyboard-suite.log`).

## Results

The four models of the row at both sizes: the traced synthetic printed-scale plan, the demonstration design in the Design workspace, the
same design as the Authored design in Visualise, and the bundled Ruffles sample reconstruction. Every walk passes all its checks (opens with
the whole model in view; orbit, pan and wheel zoom move it; Fit brings it back after a large pan, a far zoom out and a far zoom in, and after
the window changed shape; the canvas is reached with Tab; arrows pan, Shift+arrows orbit, + and - zoom; Home brings it back). Canvas shapes
1278x480, 472x400, 620x360 (desktop) and 832x667, 583x319, 834x360 (tablet); at Fit the camera is 20 m from its target for the authored
design and 52 m for Ruffles, as before.

## Captures

48 in `runs/`; opened: desktop plan-trace 01, 03 (panned away, empty canvas), 04 (after Fit, back); design-workspace 02 and 04;
authored-in-visualise 03 (panned away) and 06 (Home); ruffles-reconstruction 01 and 05 (after the window changed shape); tablet plan-trace 04,
design-workspace 04, authored-in-visualise 04, ruffles-reconstruction 03 (panned away) and 06 (Home, back).

## Proposed register text (append to the row)

Code commit `1d8b7ab31`. Code: `src/studio/SourceModelViewer.tsx`; `src/studio/SourceBuildingViewer.tsx`;
`src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/orbitKeyboard.test.ts`. Re-proof:
`proof/growth/2026-10-29-review3d-reprove-R-01/README.md`.

## Limits

As in the row (mouse and keyboard only; no real-finger touch). Headless browser on a development server. No production, native, hardware or
customer-data claim. Jev review pending; not an approval.
