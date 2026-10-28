# R-09: measure distance in a 3D model

## What was missing

The 3D plan viewer had no two-point distance tool. A person could inspect the drawing and model, but could not pick two displayed mesh points and read their coordinates, components or distance.

## What changed

The plan-trace viewer now measures two real raycast hits on visible mesh surfaces. It reports both X/Y/Z points, signed delta components, Euclidean distance in the model's metric project units, the scale label and source, and a Float32 vertex-buffer rounding bound. The scale is applied by the trace engine before the model reaches the viewer. The viewer refuses unsupported or unverified scales and models without usable mesh coordinates. Imperial units are refused.

The accuracy text labels the Float32 mesh-rounding bound and excludes source drawing and calibration uncertainty. For this engine-scale fixture it also says source-scale and plan-reading uncertainty are not quantified. It does not quantify intended-pointer-location uncertainty; the tool measures the exact raycast points it displays. Measurements are not saved as issue markups (R-10).

## Evidence

- Code and focused tests: `src/studio/modelMeasurement.ts`, `src/studio/modelMeasurement.test.ts`, and the viewer integrations in `SourceModelViewer.tsx`, `SourceBuildingViewer.tsx` and `LiveWireframeViewer.tsx`.
- Focused test logs: `h0/known-wall-green.log` has 7 passing tests; `h0/known-wall-factor-deliberately-broken-red.log` records 6 passing and 1 failing test after deliberately breaking the metre conversion. The earlier first-red and proof-expiry logs are also in `h0/`.
- Browser runner: `browser/r09-measurement.mjs`. It opens the synthetic 1:100 PDF, uses the Plan view with the estimated roof hidden, starts measurement by keyboard, and picks wall points with pointer events.
- Green results: `r09-browser-green.json` records 20 passing checks across 1280x800 and 834x1112. Its two-picked points are both on the synthetic 440-point exterior wall. The traced full wall is 15.52222 m versus 15.522222222 m from 440 PDF points at 1:100; the difference is 0.00222 mm against the displayed 0.0027 mm mesh bound. The picked segment distances agree with the displayed coordinate deltas within that bound.
- Expected-red results: `r09-browser-red.json` records two expected browser failures. The harness marks the otherwise valid scale unverified while preserving the model; both viewport runs show the explicit Takeoff scale refusal and no distance result. The harness exits successfully only when that refusal occurs in both sizes.
- Captures under `runs/` and `runs-red/` were opened and visually inspected. The green images show the top-down wall plan and the measurement card with coordinates, distance, scale source and uncertainty limit. The red images show the same visible model and the scale refusal in both sizes.

## Limits

The test sheet is synthetic, not a customer plan. The 1:100 scale is engine-verified, but there is no printed overall dimension attached as an independent scale cross-check, so source-scale and plan-reading uncertainty remain unquantified. The reported accuracy is a mesh representation bound, not a total survey or construction accuracy. No persistence, issue threading, or saved measurement markups are claimed here.

## Proposed register wording

**R-09 - Partial.** A person can pick two visible points on a metric 3D model and read both coordinates, signed components and distance. The viewer names the verified or locked scale source and shows the Float32 mesh-rounding bound. It refuses unsupported or unverified scales and models without usable mesh coordinates. The displayed bound excludes source-scale, plan-reading, calibration and intended-pointer-location uncertainty; total survey accuracy and imperial units are not supported. Measurements are not yet saved as markups or issues. Synthetic 1:100 proof only; do not tick until the remaining accuracy boundary is accepted.
