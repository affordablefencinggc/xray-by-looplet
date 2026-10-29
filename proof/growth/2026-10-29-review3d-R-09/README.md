# R-09 Measurement in 3D: accuracy tied to the sheet's printed dimensions (w-services, 2026-10-29)

Acceptance: "Picked distance reports coordinates and units with known accuracy."

Base: integration e36bd114, branch `feature/review3d-rows`. No product code is changed by this package. Measurement is codex-b's Topic 3 work
(`src/studio/modelMeasurement.ts`, `src/studio/SourceModelViewer.tsx`); the printed-dimension check is the engine's
(`engine/python/xray/dimension_strings.py`).

## What this run adds to codex-b's proof (proof/growth/2026-10-28-review-measure)

The earlier run's accuracy line said source-scale and plan-reading uncertainty were not quantified: its synthetic plan printed no overall
dimension. This package uses the same synthetic 1:100 plan with its two overall dimensions printed (`fixture/make-dimensioned-fixture.mjs`
writes `fixture/Synthetic-Dimensioned-Plan.pdf`: "22578" above the walls, "15522" to their left). The engine then checks the scale against
the printed figures, and the measurement's accuracy line names that agreement.

`browser/r09-measurement.mjs` is a copy of codex-b's harness with this fixture and two added checks: the engine's dimension check agrees on
width 22578 and depth 15522, and the accuracy line reads "Matched printed dimensions: width 22578 mm on sheet vs ... mm in model (... mm
difference); depth 15522 mm ..." with at most 1 mm difference.

Hand check: 1:100 at 35.2778 mm per PDF point; the walls are 640 by 440 points: 640 x 35.27778 = 22577.8 mm, read as 22578; 440 x
35.27778 = 15522.2 mm, read as 15522.

## Runs

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131. Measure distance is started from
the keyboard and two pointer clicks pick points on the known 440-point wall.

- Green: `r09-browser-green.json`, `browser/green.log`. Final re-run at aecf38d9b, clean tree: PASS at both sizes, 11 of 11 steps each.
  Desktop: A (7.073561, -5.538857, 2.700000) m, B (7.073564, -20.465161, 2.700000) m, distance 14.926304 m, equal to the coordinate
  difference; tablet 14.979738 m likewise. Accuracy: "Float32 mesh rounding bound 0.0027 mm. Scale 1:100 from engine-verified printed scale
  applied (35.2778 mm/PDF point). Matched printed dimensions: width 22578 mm on sheet vs 22578 mm in model (0 mm difference); depth 15522 mm
  on sheet vs 15522 mm in model (0 mm difference). These checks are scale comparisons, not survey accuracy."
- Expected red (codex-b's injected fault, kept): the trace's scale is marked unverified in the response; `r09-browser-red.json`,
  `browser/red.log`: both sizes refuse to measure with the Takeoff scale message (`runs-red/`). There is no separate browser red for the
  printed-dimension line; its wording is covered by `src/studio/modelMeasurement.test.ts`.
- Captures read: all four in `runs/` (the solid model and the measured distance with its accuracy line at each size) and the red captures.

## Limits

- The agreement is between the scale and the sheet's printed overall dimensions on a synthetic plan; it is not survey accuracy, and a plan
  without printed overall dimensions still says the source uncertainty is not quantified.
- Distances are point to point on the displayed mesh; no snapping to edges or vertices is claimed.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes, 11 of 11 steps each (`r09-browser-green.json`, `browser/green.log`): desktop 14.926304 m, tablet
14.979738 m, each equal to its coordinate difference; printed width 22578 mm and depth 15522 mm agree with the model (0 mm). Captures read
again.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/modelMeasurement.ts`; `src/studio/SourceModelViewer.tsx`; `engine/python/xray/dimension_strings.py`;
`src/studio/modelMeasurement.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-09/README.md`.

## Proposed register wording (R-09)

partial, proposed for the chief's decision on verified. "On the automatic 3D trace of a synthetic 1:100 plan that prints its overall
dimensions, at desktop 1280x800 and tablet 834x1112: Measure distance (started from the keyboard, two pointer picks) reports both points'
X/Y/Z in metres, the components and the distance, which equals the coordinate difference; the accuracy line gives the Float32 mesh bound, the
engine-verified scale and its agreement with the sheet's printed width 22578 mm and depth 15522 mm (0 mm difference each). Red when the
scale is unverified (measurement refused). Proof: proof/growth/2026-10-29-review3d-R-09/README.md. Limits: scale agreement, not survey
accuracy; synthetic plan."
