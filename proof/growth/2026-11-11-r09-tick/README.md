# R-09 Measurement in 3D: tick-prep on the integration tip (wk-r3d, 2026-11-11)

Acceptance sentence: **"Picked distance reports coordinates and units with known accuracy."**

PROOF ONLY. No file in src/, public/, scripts/, planning/, the register, rows.mjs or CLAUDE.md was edited. The red runs were made with a Playwright
route (a rewritten module served to the browser, or the harness's own API-response route); nothing on disk was broken or restored.
Clone `C:/repos/xray-engine-w-assistant`, branch `feature/proof-r14-r09-tick-1111`, from the integration tip `bcc4fc12c4d8732ba795169affd65caa6e1decb9`.
Own dev server on 127.0.0.1:8131, headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real pointer clicks and key presses.
Jev review is pending: nothing here is approval. No production, native or hardware claim.

## The owner answer this tick relies on

From `C:\repos\xray-coordination\ROAD-TO-375-2026-11-04.md`, section "Update 2026-11-10 (chief): OWNER ANSWERS":

> - 35 (R-09): the refusal in words is enough.

Question 35 asked whether "a refusal in words on a model with no verified scale ('Set and verify the scale in Takeoff ... Nothing is guessed.')" is enough
for the sentence, or whether the prepared reconstruction must be measurable too. So: a model whose scale is not checked is refused, and says why; the
row's one named open boundary is closed by that answer. Question 36 (feet and inches in the 3D measure) is not part of this answer and stays open (U-11).

## Why a re-run: the viewer changed after the last pin

The last R-09 pin is `f33bfe9fc`. Since then these commits changed files of R-09's Code list (git log f33bfe9fc..bcc4fc12c):
`4ce0b418e` (R-08: a saved view of the generated wall framing is put back; SourceBuildingViewer.tsx / SourceModelViewer.tsx) and `3e01764ae` (R-03: the
Plan view of the source-model viewer keeps camera.up at +Y; SourceModelViewer.tsx), plus the earlier merges `ecfb9777c`, `72676e5d2`, `85b005cbb` and
`249440386` (the parts and section-box rows moved under the model).

## What ran

`browser/r09-tick.mjs` runs both journeys and writes `browser/r09-tick.json` (result PASS, `source.commit` = `bcc4fc12c4d8732ba795169affd65caa6e1decb9`,
`source.changes` empty, 46 captures, 0 page errors).

| Journey | Origin | desktop 1280x800 | tablet 834x1112 | Same count as before |
|---|---|---|---|---|
| `browser/r09-journey.mjs --tag=tick` (+ `r09-lib.mjs`, `r09-geometry.mjs`, `journey-geometry.mjs`, `breaks.mjs`, `fixture/r09-*.json`) | cmp-identical to 2026-11-05-r09-3d-measure | 150 of 150 (house 79, irregular 23, tiny 23, huge 23, reconstruction 2) | 150 of 150 | yes (150) |
| `browser/r09-plan-trace-derived.mjs` | DERIVED copy of the unchanged `r09-plan-trace-baseline.mjs` with ONE added click (see below) | 11 of 11 | 11 of 11 | yes (22 in all) |

Logs: `tests/design-measure.log`, `tests/plan-trace.log`. Result files: `evidence-tick.json`, `r09-browser-green.json`.

**The derived copy.** The unchanged plan-trace harness failed at desktop before measuring: it waits for the Roof chip, which since `98224d738`
(2026-11-05, "the parts list is closed so the 3D model comes back toward the first screen", not in the 2026-11-05 pin) sits inside the closed
"Show or hide parts" row. The app is not wrong: the chip is there with the same test id and behaviour. The derived copy adds one click on that row's
summary and changes nothing else. `browser/DERIVED-2026-11-11.md` holds the `diff -u` and the original's red output (`tests/plan-trace-original-red.log`,
`tests/plan-trace-original-red.json`).

**One aggregation fix, no re-run.** The first summary of the second (successful) run said FAIL although every check passed: `r09-tick.mjs` listed the
design journey's per-walk `pageErrors: 0` counts as errors. I fixed the summariser and rebuilt `r09-tick.json` from the same run's result files and logs
with `--summarise-only` (it says so: `summarisedFromExistingResults: true`); no browser was re-run for that.

## Claims and their checks (both sizes, all passed)

1. **Picked points report coordinates.** Two real pointer picks on an authored design report each point's X, Y (vertical) and Z in metres; corner picks
   equal the design's corners within the stated accuracy, surface picks equal an independent ray cast, and the marker ring is where an independent camera draws
   the point (`coords`, `coords-text`, `corners`, `surface-point`, `surface-on-plane`, `through-opening`, `marker`). On the plan trace, both picked points fall on
   the known 440-point wall (`both-picked-coordinates-fall-on-the-known-440-point-wall`).
2. **The distance, in units.** The distance and the signed components are in metres on every figure (`units`, `components`, `distance`, `distance-text`):
   2.7000 m for the house's 2700 mm wall, 2.7138 m for a wall authored at 2713.77 mm (0.030 mm off, inside the stated 0.23 mm), 0.1500 m (tiny), 30.0000 m
   (huge); on the plan trace the distance equals the picked coordinate difference within the mesh bound (`distance-matches-the-picked-coordinate-delta-within-mesh-bound`,
   `distance-is-reported-in-project-units`).
3. **Known accuracy.** The panel states an accuracy that is a function of the model and covers the figure shown: "within 0.23 mm: Float32 drawing, 0.1 mm
   vertex rounding and figures shown to 0.1 mm" for a 9 m house, 0.31 mm for a design 910 m across (`accuracy`: the state's bound equals the independently
   computed bound). On the plan trace: "Float32 mesh rounding bound +/-0.0027 mm. Scale 1:100 from engine-verified printed scale ... width 22578 mm on sheet vs
   22578 mm in model (0 mm difference); depth 15522 mm ... (0 mm difference)" (`synthetic-trace-has-verified-scale`, `engine-checked-the-printed-overall-dimensions`,
   `accuracy-names-mesh-bound-and-agreement-with-the-sheets-printed-dimensions`).
4. **No verified scale: refused, in words (owner answer 35).** The prepared reconstruction offers Measure distance disabled with "Set and verify the scale in
   Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." and a real click starts nothing
   (`reconstruction:P:measure-disabled-with-reason`, `reconstruction:P:no-measure-started`).
5. Ugly cases, as before: empty space refused in words as first and second point and the measure goes on; the same point twice reads 0.0000 m; a click
   through a void aperture lands on what is behind it; the report survives a reload; keyboard start of the plan-trace measure (`measurement-start-uses-keyboard`).

## Expected red (no source edit)

Predictions first: `red/PREDICTIONS.md`. Runner `browser/r09-red-runs.mjs`; route `browser/route-break.mjs`. Results `red/<break>.json`, `red/red-summary.json`, logs `red/*.log`.

| Break | How injected | Served or injected (desktop / tablet) | Red at each size | As predicted |
|---|---|---|---|---|
| wrong-unit | route rewrite of src/studio/modelMeasurement.ts: distance x 100, still labelled metres (`--designs=house`) | 2 / 2 | 14 of 14 predicted: `house:{V,L,W,A,F,R}:distance` and `:distance-text`, `house:V:distance-is-authored-height`, `house:S3:surface-distance` (e.g. "Distance 270.0000 m" under components dY 2.7000 m) | yes, exact, 0 unpredicted, every check the 2026-11-05 predicate names failed |
| refusal-words-dropped | route rewrite of src/studio/planTraceGate.ts: SCALE_NEEDED_MESSAGE becomes "Measuring is not available for this model." (all four designs, so stage P runs) | 6 / 6 | exactly `reconstruction:P:measure-disabled-with-reason`; `no-measure-started` and the other 149 checks per size green | yes, exact |
| scale-unverified | the plan-trace harness's own `--expect-red` (the derived copy): a route marks the trace calibration unverified in the API response | injected at both sizes | `distance-result-available-without-scale` at both sizes; the harness itself requires the exact Takeoff scale sentence and no result ("R-09 expected-red confirmed") | yes |

`git status -- src` was clean after every run (recorded in each `red/<break>.json`).

## Captures I opened and what they show

- `runs-tick/reconstruction-P-reconstruction-measure-refused-desktop-1280x800.png`: the Ruffles prepared reconstruction; "Measure distance" greyed with
  "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." beside it.
- `runs-tick/reconstruction-P-reconstruction-measure-refused-tablet-834x1112.png`: the same refusal at tablet width, the model below it.
- `runs-tick/irregular-V-vertical-edge-result-desktop-1280x800.png`: the irregular ring with two magenta rings and a line on the corner edge; the panel
  "Point A (corner) X 6.2171 m, Y 0.0000 m, Z 4.1813 m", "Point B ... Y 2.7138 m", "dY 2.7138 m (vertical)", "Distance 2.7138 m",
  "within 0.23 mm: Float32 drawing, 0.1 mm vertex rounding and figures shown to 0.1 mm ... not a survey or the built work".
- `runs/tablet-834x1112/01-measured-distance-and-accuracy.png`: the plan trace at tablet with "Show or hide parts" open (Roof hidden), "Measurement complete",
  Point A and B X/Y/Z in metres, components, "Distance 14.979994 m", and the accuracy basis with the mesh bound and the 0 mm agreement with the printed
  width and depth.
- Red `runs-red-refusal-words-dropped/reconstruction-P-reconstruction-measure-refused-desktop-1280x800.png`: the same page with the served rewrite: the
  disabled button now sits beside "Measuring is not available for this model." (no reason, no "Nothing is guessed"), which is what the check catches.
- Red `runs-red-wrong-unit/house-V-vertical-edge-result-tablet-834x1112.png`: "dY 2.7000 m (vertical)" but "Distance 270.0000 m" under the same accuracy line.
- Red `runs-red/desktop-1280x800/01-measurement-refused-without-scale.png`: the plan trace with its calibration marked unverified: Measure distance (focused)
  beside "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed." and no result.
Not opened one by one: the other captures (same stages at the other size and the other designs); they rest on the checks. Filed in the screenshot
library under R/R-09/2026-11-11 (labels `tick`, `tick-plan-trace`, `tick-red`).

## What is NOT proved

- The prepared reconstruction is not measurable; it is refused in words until its scale is verified (accepted by owner answer 35, not a measurement).
- Imperial is not applied to the 3D measure: with Imperial chosen the result still reads metres (`house:U` observation; owner question 36, U-11).
- Accuracy is the accuracy of the displayed model ("not a survey or the built work"), not survey accuracy; the plan-trace agreement is a scale comparison.
- Still as the 2026-11-05 package found and not fixed: a click near a wall slice's vertex is labelled "corner" though it is a mid-edge point; a snap near an
  opening's bottom corner depends on the sill line; a wall foot corner takes the slab corner 0.28 m away; a second, disabled "Measure distance" with the plan-trace
  sentence shows on the authored design's page (SourceBuildingViewer.tsx); stale wording "the bound below covers both" (visible in the irregular capture).
- The plan trace has no independent camera reading; one viewer, four synthetic designs, the Fit view only; headless Chromium on a development server.

## Expiry checks on the committed tree

Run on the committed tree `e9ddb8d57` (this package's commit), both exit 0:
- `node scripts/proof-expiry.mjs` (`tests/proof-expiry.txt`): 25 verified rows: 25 current, 0 expired, 0 unpinned (R-09 is not a pricing-package row).
- `node scripts/proof-expiry.mjs --register` (`tests/proof-expiry-register.txt`): 75 ticked rows outside the pricing-rows package: 75 current, 0 expired.
  R-09 is unticked today, so it is not judged; once ticked with the text in `TICK-READY.md` (Code commit `bcc4fc12`) its listed files are unchanged at that commit.
Nothing I committed is under src/.
