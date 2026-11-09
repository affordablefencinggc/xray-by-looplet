# U-05 analysis: the focus walk as a collecting derived copy (2026-11-09)

Proof only; nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading is in `../2026-11-09-u05-analysis/README.md`.

- **Why:** the cited focus walk (`../2026-11-08-u05-analysis-cited-focus-walk`, run unchanged on the tip) throws at the first screen of a viewport that has a focus problem, so at 1280x800 it stops on Drawings and never reaches the other eight screens. Its tablet run goes through all nine.
- **The file:** `browser/focus-walk.mjs` is a DERIVED COPY of `proof/growth/2026-10-29-ux-focus-walk/browser/focus-walk.mjs`. Exact change: `browser/diffs/focus-walk.mjs.diff`: the two assertions (at least 3 stops; no focus problem) are recorded per screen (`fewStops`, `problemList`) instead of thrown, and the result file is `focus-walk-collect.json`. The walk itself is the cited one: real Tab presses from a click on the page edge, until focus comes back to a stop already seen or 400 presses; every stop must have an accessible name, must show focus by pixels (the control's area or frame, focused against blurred), and must not be wholly hidden (5x5 grid of points, at least one hits it). It runs in installed Chrome with a persistent profile, with the cited rotation-calibration PDF open.
- **Result (the final run, tip `126d1248e`, `browser/focus-walk-collect.json`, `.out.txt`):** no browser errors, all 18 screen walks completed:

| Screen | 1280x800 stops, problems | 834x1112 stops, problems |
|---|---|---|
| Drawings | 58, **2** | 52, 0 |
| Takeoff > Measure | 56, 0 | 49, 0 |
| Takeoff > Quantities and components | 46, 0 | 37, 0 |
| Design | 47, **2** | 41, 0 |
| Visualise | 37, **2** | 32, 0 |
| Estimate | 80, 0 | 61, 0 |
| Checks panel | 37, 0 | 28, 0 |
| Settings panel | 14, 0 | 14, 0 |
| Live assistant (open) | 16, 0 | 20, 0 |

  The first pass, on `b6683c9d2` before the U-06 fixes, gave the same table except that tablet Visualise counted 37 Tab stops instead of 32 (0 problems in both); I did not find out why the count moved (the screen holds a 3D viewer whose controls may depend on its state), and the verdict does not depend on it. The two problems on each of the three desktop screens are the same control: `no visible focus: BUTTON "Expand workspace diagnostics"` and `wholly hidden when focused: BUTTON "Expand workspace diagnostics"`. Every other stop on every other screen is named, visibly focused and not hidden. The accessibility scan finds the same control on a fourth screen (Design > Architectural workspace), which this walk does not visit.
- **Captures:** one per screen at the last stop (`runs/`), which the walk makes for the cited result too. **Not opened.**
- **What this does not prove:** the same limits as the cited walk (a pixel difference of the control or its frame is "shows focus", not a measure of how visible it is; the 3D viewer and the plan canvas need a pointer to draw or orbit).
