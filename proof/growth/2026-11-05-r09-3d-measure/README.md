# R-09 Measurement in 3D: independent reading of picked coordinates, distance and stated accuracy, and one display fix (wk-r09, 2026-11-05)

Requirement: **R-09 Measurement in 3D** - "Picked distance reports coordinates and units with known accuracy."

Branch `feature/proof-r09-1105` in `C:/repos/xray-engine-codex-1`, from the integration tip `2cc801b85`. Code commit (H0) `f33bfe9fc270580e05d3305004f29afe0a16224c`.
Jev review is pending: nothing here is approval, and no production, native or hardware claim is made.

**Source was changed for this row (build addendum).** The analysis found that the sentence was not met as the person reads it: the 3D measure of an authored
design showed lengths to the nearest millimetre but said "within 0.17 mm". A distance of 2713.77 mm read "2.714 m, within 0.17 mm" (0.23 mm off). The fix is small
(a new pure module, its new suite, and two edited display lines), is described under "What I changed", and expires no ticked row.

## Step 1: what "reports coordinates and units with known accuracy" needs, and what existed

| # | What has to be shown | Existed before this package | Closed here by |
|---|---|---|---|
| a | Two points picked in the 3D view with real pointer clicks | plan trace (2026-10-29) and authored design (2026-10-30) journeys, real clicks | same, at both sizes, on four synthetic designs |
| b | Each point's coordinates | X, Y, Z in metres in the result | read as text and as the canvas's own state |
| c | Distance in stated units | "m" on every figure | checked on every measure; the unit PREFERENCE (imperial) is not applied (see Limits and Defects) |
| d | A stated accuracy that is a number or rule on screen, and a function of something | "within 0.17 mm: Float32 drawing and 0.1 mm vertex rounding" (design); Float32 bound plus agreement with the sheet's printed width and depth (plan trace) | the number is recomputed from the design's own largest coordinates (Float32 spacing plus 0.05 mm at each end): 0.23 mm for a 9 m house and 0.31 mm for a design 910 m across |
| e | Reported coordinates equal where the pick really landed, computed independently, within the stated accuracy | corner expectations were the scene's own vertices ("not independent" in the 2026-10-30 README); the plan trace compared a distance with its own coordinate difference | design numbers in millimetres and a textbook camera and ray caster (below); corner picks, surface picks, a pick through an aperture |
| f | The distance equals the independent distance of the expected points | 2.700 m (authored wall height), 9.160 m and a diagonal read from the scene | distances from design numbers: 2.700, 4.200, 0.28284, 1.200, 8.78635, 2.71377 (irregular) and 30.000 m (huge) |
| g | A pick on empty space is refused in words | code and unit test only | real clicks, as the first and as the second point; the measure carries on afterwards |
| h | A pick on an edge or corner snaps in a stated way | status line says "within a few pixels"; code reach 14 px | bracketed by real clicks (corner at 2.6, 5.7 and 12.3 px, surface point at 17.5 px); the label (corner or surface) is checked; quirks are recorded as observations |
| i | Ugly cases: same point twice, far points, through an opening, tiny and huge models, a wall corner, reload | none | all done (below) |

Boundary items and whether they are inside the sentence:
- The prepared reconstruction shows its measure disabled until its scale is verified. A model with no verified scale has no known accuracy to report, so refusing in words is
  the honest answer; I read it as inside the sentence only in that the refusal is stated. It is checked here (stage P).
- Imperial units in the 3D measure: Daniel decided on 29 Oct that imperial is offered with metric as the default. U-11's own register line lists "Visualise" under what remains.
  The sentence asks that units be reported, and they are, in metres, on every figure. I record the gap, not a pass (observation `units-imperial-not-applied`).
- Keyboard point placement on the design measure (U-05) is not part of "picked distance".

## What I changed (H0, `f33bfe9fc`)

| File | Change |
|---|---|
| `src/studio/designMeasureFormat.ts` (new) | `formatMetres` (metres to 0.1 mm, four decimals, never "-0.0000"), `statedAccuracyMm` (the bound plus half the 0.1 mm display step, rounded up to 0.01 mm, to 0.1 mm from 1 mm), `formatAccuracyMm` |
| `src/studio/designMeasureFormat.test.ts` (new) | 3 tests, below |
| `src/studio/DesignMeasureControls.tsx` | uses the module; the line reads "within 0.23 mm: Float32 drawing, 0.1 mm vertex rounding and figures shown to 0.1 mm." |
| `src/studio/designMeasureLayer.ts` | the first-point status line uses `formatMetres` |

Why: the stored points are the design rounded to 0.1 mm, but the screen rounded to 1 mm. A random walk of 4000 point pairs in a 40 m design: read to the millimetre, 2617 distances were
further from the design than the bound the screen stated (worst 0.575 mm against 0.17 mm); read at 0.1 mm against the new statement, 0 are (worst is 66 percent of the stated figure).
The stated accuracy keeps its meaning (the bound on the model, 0.1739 mm, is still `data-design-measure.accuracyMm`); what the screen states now also covers what the screen shows.

How the test was red then green:
- `tests/red-before-code.log`: the suite before the module existed: `ERR_MODULE_NOT_FOUND`, 0 pass, 1 fail. Then the module: 3 of 3 pass (`tests/green-format.log`).
- Three deliberate breaks of the new module, each restored (file hash equal): three decimals (`tests/red-three-decimals.log`: tests 1 and 3 red), round to nearest instead of up
  (`red-round-to-nearest.log`: test 2 red), half step left out (`red-no-half-step.log`: test 2 red). Diffs `tests/red-break-*.diff`.
- Browser level: the same independent journey before the fix (`evidence-before-fix.json`) fails exactly the display checks; after it (`evidence-green.json`) all pass.
- Suites run directly: designMeasureFormat 3, designMeasurement 4, designMeasureLayer 4, modelMeasurement 7, all pass; `npx tsc --noEmit` exit 0. `scripts/run-src-tests.mjs` was not run
  (it needs the new suite registered in `scripts/src-test-files.json`, which is the chief's file): **register `src/studio/designMeasureFormat.test.ts`**. `npm run build` not run.

### Rows that expire

None. `node scripts/proof-expiry.mjs --register` after the commit: 24 verified rows, 24 current, 0 expired; 70 ticked rows outside the pricing package, 70 current, 0 expired. The edited files are
named by no register line (`DesignMeasureControls.tsx`, `designMeasureLayer.ts`, new files); `designMeasurement.ts`, `modelMeasurement.ts` and `SourceBuildingViewer.tsx` were only broken temporarily and restored.

## The independent half

`browser/r09-geometry.mjs` (no app import) and `browser/journey-geometry.mjs` (a byte-for-byte copy of the R-03 package's file, `cmp` identical):
- The designs as plain millimetre numbers: the house (6000 x 4000 mm ring of 200 mm walls, a door, a void aperture 1200 x 1200 with sill 800, a concave terrace slab; the R-03 design,
  renamed), and three four-wall rings: irregular (6123.456 x 4087.634 mm, 187.37 mm walls, 2713.77 mm high: fractions the 0.1 mm rounding cannot hide), tiny (300 x 200, 20 mm walls, 150 high) and huge
  (900 m x 600 m, 20 m walls, 30 m high, largest coordinate 910 m). `browser/make-fixtures.mjs` writes `fixture/r09-*.json`, each accepted by the app's own `validateProject`.
- A pinhole camera written from the textbook, with the Visualise viewer's Fit rule read from `SourceBuildingViewer.tsx` (36 degree field, direction (0.85, 0.85, 1.15), target at the box centre, distance
  times 1.08, 2 m minimum). It is checked against the app: the camera position agrees to better than 1e-9 m on the house, tiny and huge designs and to 0.03 mm on the irregular ring (the app's box is built from points rounded to 0.1 mm), and the
  marker ring the app draws at a reported point is centred 0.02 to 0.46 px from where this camera draws the design point (check `marker`, 26 markers over both sizes).
- A convex-solid ray caster over the design's wall pieces, door members and slab, used to say what a click should hit; plane intersections give every corner of every solid, and the viewer's wall slices (cut at
  every height where the design changes) are added so a snap candidate is never missed.
- The accuracy the screen has to state: 1000 x the length of the three Float32 spacings at the design's largest coordinates, plus 2 x 0.05 mm x sqrt(3), plus half the 0.1 mm display step, rounded up
  (`independentStatedMm` in `browser/r09-lib.mjs`). The Float32 and 0.05 mm terms are the app's documented bound, recomputed from the design's numbers; the display term is the specification of the fix.
- Every click is a real `page.mouse.click` at a whole pixel; a listener records the client position the page actually received, and the expected pick is the ray through that position.

## What I ran

All in `C:/repos/xray-engine-codex-1`, dev server `vite dev` on 127.0.0.1:8125 from this clone, headless Playwright Chromium, fresh profile per size, desktop 1280x800 and tablet 834x1112.

1. **Baselines** (before the fix, tip `2cc801b85`):
   - `browser/r09-design-measure-baseline.mjs`, a copy of `proof/growth/2026-10-30-review3d-R-09-design/browser/r09-design-measure.mjs` (`cmp` identical, SHA-256 `26c5a341...`): **FAIL at both sizes** at the first
     line that reads the authored Wall length: `getByLabel('Wall length mm')` now matches two inputs (strict mode violation), a harness drift, not a product defect (`browser/baseline-design-unchanged-red.log`).
   - `browser/r09-design-measure-baseline-locator-fix.mjs`: the same file with `.first()` on that one locator (`browser/baseline-locator-fix.diff`, one line): **PASS** at both sizes, 7 captures each, clean source
     (`browser/baseline-design-green.json`, `runs-baseline/`).
   - `browser/r09-plan-trace-baseline.mjs`, a copy of the 2026-10-29 plan-trace harness (`cmp` identical): **PASS**, 22 checks, 4 captures (`browser/baseline-plan-trace-green.json`, `runs-baseline-plan-trace/`).
   Both baselines contain non-ASCII text from their original packages; they are kept byte for byte.
2. **Independent journey** `browser/r09-journey.mjs` (helpers `r09-lib.mjs`, `r09-geometry.mjs`), run on the UNCHANGED source: **292 of 300 checks, 146 of 150 per size** (`evidence-before-fix.json`, `browser/before-fix.log`,
   `source.changes` empty at `2cc801b85`). The 4 failing checks per size are exactly the display ones: house F `distance-text` (the far slab diagonal reads "8.786 m", design 8.786353 m, 0.353 mm off, stated 0.17 mm) and
   irregular V `coords-text`, V `distance-text` ("2.714 m" for a 2713.77 mm wall, 0.230 mm off) and L `coords-text` (0.319 mm off). A first before-fix run had 16 failures: the extra 8 were stale click coordinates in my own N and E
   stages (starting the measure scrolls the tablet page); I fixed the harness and ran again; that first run is not kept.
3. **H0** committed; then the journey on the fixed source: **300 of 300, 150 of 150 per size** (`evidence-green.json`, `browser/green.log`, `source.commit` = `f33bfe9fc270580e05d3305004f29afe0a16224c`, `source.changes` empty).
   Stages (check ids in the evidence are `design:stage:id`):
   - house, per size 79 checks: setup (design restored, camera on the Fit rule), **V** vertical outer corner edge (6.1,0,4.1)-(6.1,2.7,4.1) = 2.7000 m = the design's wall height, **L** outer top edge 4.2000 m (depth 4000 + 200),
     **W** across the wall top at the NE corner, outer (6.1,2.7,4.1) to inner (5.9,2.7,3.9): 0.2828 m (two corners about 10 px apart, both in reach, the nearer must win), **A** aperture width 1.2000 m,
     **F** far corners of the slab, 8.7864 m, **N** snap reach, **S1** a surface point on the north wall's outer face and the same pixel twice (distance 0.0000 m), **S2** the top face of the east wall, **S3** two surface points on the east face
     (1.394645 m desktop, 1.394862 m tablet from the independent rays), **S4** a click through the void aperture (lands on the slab inside, 1.5908, 0, 2.6912 m, not on the wall plane z = 4.1), **E** empty space refused in words
     (first and second point; the measure then carries on), **R** after a page reload the design is still there and the same clicks give the same report;
   - irregular, tiny, huge, per size 23 checks each: setup, V and L with the full family below, E;
   - the prepared reconstruction (Ruffles), per size 2 checks: the measure is disabled with "Set and verify the scale in Takeoff ... Nothing is guessed.", and a real click on it starts nothing.
   The family of checks on each two-corner measure: `corners` (both labelled corner), `coords` (the reported state within the stated accuracy of the design's numbers, all three axes), `coords-text` (the figures a person reads within the
   accuracy the panel states), `distance`, `distance-text`, `components` (signed), `units` (metres on every figure, Y named vertical), `accuracy` (the state's bound equals the independent bound and the panel states bound + half step, rounded up, and names Float32,
   the 0.1 mm display and "not a survey"), `marker` (the ring is where the independent camera draws the point).
4. **Seven expected-red runs**, one deliberate source break each, both sizes, on the final harness (`browser/breaks.mjs`: each break is applied from the bytes read first, restored from them, SHA-256 compared and `git diff -- src` checked; plan in `RED_PLAN` in
   `browser/r09-journey.mjs` written before the runs; `must` has to fail at both sizes, `either` depends on geometry or scale and is reported, everything else has to stay green). Run on `--designs=house,irregular` (the first four) or the smallest set that holds the predicted checks:

| Break (layer, file) | The one change | must fail, each size | unpredicted | `either` failed | Result |
|---|---|---|---|---|---|
| `offset-x` (the pick, `designMeasureLayer.ts`) | every picked point 2 mm too far along X | 25 of 25 | 0 | 0 | exact; distances (translation-invariant) and plane checks on other axes stay green |
| `empty-pick-silent` (the pick) | the refusal words for empty space removed | 2 of 2 | 0 | 0 | exact |
| `marker-offset` (the picture, `designMeasureLayer.ts`) | marker ring drawn 0.6 m from the reported point | 9 of 9 (house, tiny) | 0 | 0 | exact; the huge design would not show it (0.6 m is under a pixel there), so it is `either` |
| `snap-wrong-vertex` (the snap, `designMeasurement.ts`) | the farthest corner in reach instead of the nearest | 5 of 5 (house stage W) | 0 | 28 | exact after a plan correction, below |
| `accuracy-bound-wrong` (the statement, `designMeasurement.ts`) | the bound divided by 10 | 10 of 10 | 0 | 1 | exact; the irregular design's own rounding (0.041 mm) exceeds the shrunken bound, so the bound is not decoration |
| `accuracy-line-removed` (the statement shown, `DesignMeasureControls.tsx`) | the accuracy paragraph hidden | 19 of 19 | 0 | 0 | exact |
| `wrong-unit` (the arithmetic, `modelMeasurement.ts`) | distance computed x 100 (centimetres) and labelled metres | 14 of 14 | 0 | 0 | exact; components and same-point-twice stay green |

   `snap-wrong-vertex` first run (`evidence-expect-red-snap-wrong-vertex-plan1.json`, `browser/red-snap-wrong-vertex-plan1.log`) did NOT match my plan: I had predicted the first point's marker red and the distance green; the run showed the first pick
   returns the outer corner either way and the second pick (near the inner corner) is pulled to the outer one too, so both points are the outer corner and the distance is 0. I corrected the plan to that mechanism and ran again; both runs are kept.
   The 28 `either` failures per size are corner picks on faces where a second corner is also within the 14 px reach (the inner corner of a wall top is about 10 px from its outer corner at the whole-model view), which the harness cannot predict.
   After the seven runs: `git diff -- src` empty, file SHA-256 before = after for every break, and the working-tree git blob hashes equal HEAD (`tests/source-restored.txt`).
5. **Snap observations** `browser/snap-observations.mjs` (`evidence-snap-observations.json`, `source.commit` `f33bfe9fc`, both sizes): see Defects.
6. **After the fix, the old harnesses**: the plan-trace baseline still PASSES, 22 checks (`browser/baseline-plan-trace-after-fix.json`; the measure there is `SourceModelViewer.tsx`, not changed). The old design harness now fails at its first text check
   (it expects "2.700 m", the screen says "2.7000 m"): its string expectations are superseded by this package (`browser/baseline-design-after-fix.log`).

## What I read myself

I opened these captures with the image reader and looked at them.
- `runs/house-V-vertical-edge-result-desktop-1280x800.png`: the building, two magenta rings on the NE outer corner's foot and top and a line between; the panel reads "Point A (corner) X 6.1000 m, Y 0.0000 m, Z 4.1000 m", "Point B (corner) ... Y 2.7000 m ...",
  "dY 2.7000 m (vertical)", "Distance 2.7000 m", "within 0.23 mm: Float32 drawing, 0.1 mm vertex rounding and figures shown to 0.1 mm".
- `runs/house-V-vertical-edge-result-tablet-834x1112.png` and `...-on-canvas-tablet-834x1112.png`: the same measure at tablet width, panel below the canvas, rings and line on the canvas.
- `runs/house-S1-same-point-twice-on-canvas-desktop-1280x800.png`: both points "(surface) X 0.9966 m, Y 1.5111 m, Z 4.1000 m", components 0.0000, Distance 0.0000 m, the accuracy line still present; one ring on the wall face.
- `runs/house-F-far-corners-on-canvas-desktop-1280x800.png`: rings at the slab's two far corners, a long line across the model; (-0.3000, 0.0000, 4.3000) and (6.3000, 0.0000, -1.5000), components 6.6000 / -5.8000, Distance 8.7864 m.
- `runs/house-E-after-empty-click-tablet-834x1112.png`: after the empty-space clicks the measure finished between the two top corners of the east wall (line on the model).
- `runs/house-U-imperial-chosen-result-tablet-834x1112.png`: with Imperial chosen in Settings the result still reads "X 6.1000 m ... Distance 2.7000 m".
- `runs/irregular-V-vertical-edge-result-desktop-1280x800.png` (and the same at `runs-before-fix/`): after the fix "Distance 2.7138 m ... within 0.23 mm"; before the fix "Distance 2.714 m ... within 0.17 mm" for a wall authored at 2713.77 mm.
- `runs/huge-V-vertical-edge-result-desktop-1280x800.png`: a 910 m ring seen whole, the vertical edge 30.0000 m, "within 0.31 mm" (the statement changes with the model's size).
- `runs/tiny-V-vertical-edge-result-tablet-834x1112.png`: the tiny ring, Distance 0.1500 m, "within 0.23 mm".
- `runs/reconstruction-P-reconstruction-measure-refused-desktop-1280x800.png`: the prepared reconstruction, Measure distance greyed with the scale words, and no measure panel in the evidence column.
- `runs/snap-slice-vertex-labelled-corner-desktop-1280x800.png`: the status line "First point snapped to a corner at X 6.1000 m, Y 0.8000 m, Z -0.1000 m", a ring on the east wall's far edge.
- `runs-baseline-plan-trace-after-fix-desktop/01-measured-distance-and-accuracy.png`: the plan trace's result, "Float32 mesh rounding bound +/-0.0027 mm ... width 22578 mm on sheet vs 22578 mm in model (0 mm difference) ... not survey accuracy".
- Red captures: `runs-expect-red-wrong-unit/house-V-vertical-edge-result-desktop-...` ("Distance 270.0000 m" under correct components), `runs-expect-red-marker-offset/house-V-vertical-edge-on-canvas-desktop-...` (the rings sit to the right of the magenta line),
  `runs-expect-red-accuracy-line-removed/house-V-vertical-edge-result-tablet-...` (no accuracy line in the result), `runs-expect-red-offset-x/house-V-vertical-edge-result-desktop-...` ("X 6.1020 m", distance unchanged).
- Not opened one by one: the remaining captures of the same stages at the other size (`house-A`, `house-L`, `house-V ... on-canvas` desktop, the irregular, tiny and huge L and E captures, the red captures not named above, `runs-before-fix/` apart from the irregular result), `runs-baseline/`
  (the 10-30 baseline captures at this tip) and the second size of each pair. Their numbers are in the evidence files and they are the same views as the ones opened.

## What I relied on

- The independent model above, checked against the app before any expectation is used (camera, marker position).
- That a ray through the pointer's client position is what a click means: the app's own pick uses `(clientX - rect.left) / rect.width`; my expectation uses the client position the page's `pointerup` really received.
- For a surface pick the expected point is the independent ray's first surface; for a corner pick it is the design's corner; a corner label is only expected where the click is nearest that corner by at least 1.5 px and the independent ray lands on a surface at the corner.
- Real input only: file chooser for Restore, button clicks, mouse clicks on the canvas, the Escape key. Nothing moves a camera or a measure by script.

## Limits

- One viewer (the Visualise 3D viewer's authored design), four synthetic designs, one camera view each (the Fit view; no orbit). The plan trace is covered by the re-run of its own harness (verified scale and the printed overall dimensions, 0 mm difference), not by an independent camera and ray.
- The stated accuracy is the accuracy of the displayed design, not of the built work ("not a survey"). For a surface point it describes the model at the picked point; where the person meant to click is limited by the pixel (about 26 mm at the whole-model view of the house, 3 m at the huge design).
- The snap reach is bracketed by real clicks (12.3 px snaps, 17.5 px does not); the exact 14 px threshold is covered by the unit suite `designMeasurement.test.ts` (snap-ignores-threshold break), not re-measured in the browser. The panel says "within a few pixels".
- Imperial is not applied to the 3D measure (see Defects).
- A mid-edge "corner" (below) is a point on a design edge; the report's coordinates are right for it.
- Headless Chromium on a development server, my profiles only. The 910 m design is near the app's own coordinate limit (1 km).
- The `either` sets of the red plan are listed in the evidence (`redResult[].eitherFailed`), not hidden; the snap break in particular is only decisive at house stage W.

## Self-walk

- **Empty**: a click on empty space as the first point and as the second point is refused in words ("No visible model surface was hit. Click a visible part of the design."), no point is kept or lost, and the measure still finishes (house, irregular, tiny, huge, both sizes). A design with nothing in it was not walked.
- **Duplicate**: the same pixel picked twice: distance 0.0000 m, components 0.0000, accuracy still stated.
- **Huge / tiny / far**: a 910 m ring (30.0000 m edge, 620.0000 m top edge, "within 0.31 mm"), a 0.3 m ring (0.1500 m, 0.2200 m), the house's far slab corners 8.7864 m; every figure within the stated accuracy of the design's numbers.
- **Reload**: after a page reload the design is stored, Show my design shows it, the same two clicks give the same report (2.7000 m, same coordinates, same accuracy line). The measurement itself is not kept across a reload.

## Defects and observations (none of these fixed except the first)

1. **Fixed (H0).** Display resolution coarser than the stated accuracy: "Distance 2.714 m, within 0.17 mm" for a wall authored at 2713.77 mm; "8.786 m" for 8.786353 m. See What I changed.
2. **Unit preference not applied.** With Imperial chosen in Settings > Measurement > Units (`xray:unit-system:v1` = `imperial`) the 3D measure still reports metres (`units-imperial-not-applied`, both sizes). U-11's register line lists Visualise as remaining. Not fixed: it needs the owner's
   shape for showing feet and inches next to a 0.2 mm accuracy statement.
3. **"Corner" can mean a mid-edge point.** The viewer cuts every wall into slices at 0, 0.8, 2.0, 2.1 and 2.7 m (each height where the design changes), so a straight corner edge has extra vertices. A click 4.8 px (tablet) from such a vertex and 23 px from every design corner is reported as
   "(corner) X 6.1 Y 0.8 Z -0.1", a point on the east wall's outer edge at sill height, 0.31 m from where the ray landed (`corner-label-on-a-slice-vertex`). The coordinates are on a real edge; the label is loose.
4. **Snap near an opening depends on the sill line.** Within 3 px of the aperture's bottom-left corner (2.4, 0.8, 4.1) a click snaps when it lands above the sill line and does not below it (3 of 3 and 0 of 3, both sizes), because the corner is a vertex of the slice above only (`opening-corner-snap-depends-on-the-sill-line`).
5. **A wall's foot takes the slab's corner.** A click 0.2 px from the wall's foot corner (6.1, 0, 4.1) lands on the slab top, whose nearest vertex is its own corner: the app reports "(corner) 6.3, 0, 4.3", 0.28 m away (`wall-foot-corner-takes-the-slab-corner`).
6. **Two Measure distance buttons on the authored design's page.** The middle column shows a disabled "Measure distance" with the plan-trace words ("Set and verify the scale in Takeoff ... to see the traced building"); the evidence panel's button works (`two-measure-buttons-one-disabled`).
   The disabled one is `building-measurement-needs-scale` in `SourceBuildingViewer.tsx` (about line 1668), shown because a designed model has no calibration. A person can read it as "measuring is refused here". Not fixed: that file is named by seven ticked rows.
7. **Stale wording.** The accuracy evidence text says "the bound below covers both", but the bound is stated before it (`accuracyEvidence` in `designMeasurement.ts`). Not fixed.
8. **Axis conventions differ** between the two measures, each stated in its own status line: the authored design says "Y is the vertical axis", the plan trace "Z vertical axis" (its result reads 7.073561, -5.538857, 2.700000).
9. **Harness drift (not a product defect).** The 2026-10-30 design harness no longer runs on the tip because "Wall length mm" now labels two inputs.

## Proposed register wording

The whole acceptance sentence is demonstrated for the authored design at desktop 1280x800 and tablet 834x1112 after the display fix: two real picks report each point's X, Y (vertical) and Z in metres, the signed components and the distance in metres, and state an accuracy
(within 0.23 mm for a 9 m house, 0.31 mm for a design 910 m across, from the Float32 spacing at the design's largest coordinates, 0.1 mm vertex rounding at both ends and the 0.1 mm display step, rounded up); corner picks equal the design's corners and the distances equal the design numbers
(2.7000, 4.2000, 1.2000, 8.7864, 2.7138 m for a wall authored at 2713.77 mm) within that accuracy; surface picks equal an independent ray cast at 0.0002 mm or better; a pick through an aperture lands on what is behind it; empty space is refused in words; the same point twice is 0.0000 m; the report
survives a reload; the prepared reconstruction is refused in words until its scale is verified; the plan trace's measure re-ran green with its verified scale and printed-dimension agreement. Seven source breaks (pick offset, silent refusal, marker offset, wrong snap vertex, wrong bound, missing accuracy line, wrong unit) each turn exactly their predicted checks red at both sizes.
Not inside the sentence and still open: Imperial is not applied to the 3D measure (U-11, Visualise); the snap quirks above; the disabled second Measure button; a plan trace has no independent camera reading. Suggested row text: "Authored design: picked distance reports X, Y, Z and distance in metres with a stated accuracy that covers the figures shown (0.1 mm display, within 0.23 mm for a 9 m design),
checked against the design's own numbers and an independent ray cast (proof/growth/2026-11-05-r09-3d-measure/README.md). Remaining: Imperial in the 3D measure (U-11); the snap labels a mid-edge point 'corner'." Whether to tick the row is the chief's call; this is not approval.

Pin: Code commit `f33bfe9fc270580e05d3305004f29afe0a16224c`. Code: `src/studio/modelMeasurement.ts`; `src/studio/SourceModelViewer.tsx`; `engine/python/xray/dimension_strings.py`; `src/studio/modelMeasurement.test.ts`; `src/studio/designMeasureFormat.ts`; `src/studio/designMeasureFormat.test.ts`; `src/studio/designMeasureLayer.ts`; `src/studio/designMeasurement.ts`; `src/studio/DesignMeasureControls.tsx`; `src/studio/SourceBuildingViewer.tsx`. Re-proof: proof/growth/2026-11-05-r09-3d-measure/README.md.
