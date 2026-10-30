# R-09 on an authored design: a picked distance with coordinates, units and a known accuracy (w-services, 2026-10-30)

Acceptance: "Picked distance reports coordinates and units with known accuracy."

Branch `feature/review3d-r09-design-measure` in `C:\repos\xray-engine-w-services`, from the wave 32 tip `9d7f6deb4`. The register row (partial,
proposed verified) says the 3D measure is offered on the automatic plan trace only: the prepared reconstruction has it disabled until its scale is
verified, and an authored design has none. This closes the last: the authored design.

## Why a design needs no printed scale

An authored design is built by X-Ray from the person's own millimetre drawing (`designedScene.ts`), so its scale is known by construction. The scene is
in metres, Y up, and every vertex coordinate is rounded to 0.0001 m. A distance between two points of the displayed design is the design's own distance.
It says nothing about the built work.

## Code

| Commit | What |
|---|---|
| `b37d1ec7f` | `src/studio/designMeasurement.ts`: only the designed scene is measurable by construction (`isDesignedScene`, `designMeasurementScale`); the accuracy bound is the Float32 bound of the mesh plus 0.05 mm of rounding per coordinate at both endpoints (about 0.17 mm, `designMeasurementAccuracyMm`); `snapVertexOnScreen` snaps a click to the nearest corner of the face it hit when within a few pixels. `modelMeasurement.ts` gains the scale source `authored-design`; `SourceModelViewer.tsx` names it in a result. |
| `68470444e` | `src/studio/designMeasureLayer.ts`: the two-point measure on a three.js scene (raycast against the displayed parts, hits clipped by the section box or cut-away are not points of the displayed model, 14 px corner snap, markers and a line drawn on top, Escape cancels, refused while Explode, Fly or Walk is on; the canvas reports the measure in `data-design-measure`). `src/studio/DesignMeasureControls.tsx`: the Measure distance button, status line and result (both points as corner or surface with X, Y vertical and Z, signed components, distance, accuracy basis). `SourceBuildingViewer.tsx` makes the calls (about 25 lines) and puts the panel in the design's evidence column. A reconstruction (Ruffles, Caroline, Crown Wharf) gets no panel here. |
| `a532465fe` | The browser journey (harness only). The last source change is `68470444e`: the code commit to pin. |

New test files, to register in `scripts/src-test-files.json` (not registered by me): `src/studio/designMeasurement.test.ts`,
`src/studio/designMeasureLayer.test.ts`. Each runs with `node --experimental-strip-types --test <path>`.

## Unit evidence (`tests/`)

- `red-before-code.log`, `red-layer-before-code.log`: the modules do not exist (red).
- Seven deliberate breaks, each turning the named suite red (diff and log for each): a reconstruction counted as a design, the rounding left out of the
  bound, the snap threshold ignored (`designMeasurement.test.ts`); hits that the clipping planes removed still picked, no corner snap, the Explode
  refusal ignored, the layer not taking the click (`designMeasureLayer.test.ts`).
- Green: designMeasurement 4, designMeasureLayer 4, modelMeasurement 7.

## The journey (`browser/r09-design-measure.mjs`)

Headless Playwright Chromium, a fresh context per viewport, desktop 1280x800 and tablet 834x1112, my dev server 127.0.0.1:8131, `TEMP` and `TMP` in
the clone, real mouse clicks on the canvas, the Escape key and button clicks. The demonstration design (synthetic) is opened in Design, its Wall 1 read
there ("Wall height mm" 2700, "Wall length mm" 9000), then shown with Show my design; the roof is turned off with its toolbar button.

The harness finds corners to click, not the app: it projects known scene vertices to a pixel from the camera the app publishes (modelViewSnapshot,
read only). Each pixel is checked against the element under it (a corner under a toolbar button is left alone) and each click against the corner meant:
the app must report that corner, as a corner, or the next pixel is tried. At both sizes four of the eight outer corners can be reached from the default
view with the pointer: (-0.08, 0, 6.08), (9.08, 0, -0.08), (9.08, 0, 6.08) and (9.08, 2.7, 6.08) m.

Checks, both sizes, each from real clicks:
1. Not measuring: an ordinary click on a wall selects it (the heading changes to "Wall 3 - Brickwork"); the panel is idle.
2. A. a vertical outer corner edge, (9.08, 0, 6.08) to (9.08, 2.7, 6.08): 2.700 m = the authored Wall height 2700 mm. The result states both corner points,
   "dX 0.000 m, dY 2.700 m (vertical), dZ 0.000 m", the distance, and "within 0.17 mm: Float32 drawing and 0.1 mm vertex rounding ... exact by
   construction ... not a survey or the built work".
3. B. a long outer edge, (-0.08, 0, 6.08) to (9.08, 0, 6.08): 9.160 m (Wall 3's outer run: the authored 9000 mm plus the 80 mm build-up at each end, as the
   scene's own vertices state; that last part is the app's geometry, not an independent number).
4. C. a diagonal, (-0.08, 0, 6.08) to (9.08, 0, -0.08): components (9.16, 0, -6.16), 9.16^2 + 6.16^2 = 121.8512, distance 11.0386 m (the app's value
   11.038623 against the hand 11.038623, within the Float32 bound).
5. A click in the middle of a wall face, (1.5, 1.35, 6.08), keeps the surface point (the point's Z is 6.08, not a corner).
6. Escape cancels (status "Measurement cancelled.", no points remain); Clear empties a finished measure.
7. With Explode on, Measure distance says "Turn Explode off to measure: exploded parts are moved away from where the design puts them." and does not start.

Runs: green `browser/r09-design-green.json`, `r09-design-green.log`, `runs/` (7 captures per size): PASS at both sizes, 0 browser errors, clean source
tree. Expected red, each RED-AS-EXPECTED at both sizes: `axes-swapped` (the picked point's Y and Z swapped: no corner can be clicked, "at least three
outer corners can be clicked from this view: []"), `rounding-left-out` (the bound reads 0.0011 mm, the harness expects 0.17 to 0.2 mm). Diffs
`red-break-browser-*.diff`.

### Captures read

- desktop `01-measure-panel-idle.png`: the evidence column with the Measure distance button, idle.
- desktop `02-vertical-edge-on-canvas.png`: the building with the roof off; a ring on the near corner's foot and one on its top, a magenta line between;
  the panel reads "Point A (corner) X 9.080 m, Y 0.000 m, Z 6.080 m", "Point B (corner) ... Y 2.700 m", "Distance 2.700 m" and the accuracy basis.
- desktop `04-diagonal-on-canvas.png`, `05-diagonal-result.png`: a magenta line across the front of the model between two bottom corners; "dX 9.160 m,
  dY 0.000 m (vertical), dZ -6.160 m", "Distance 11.039 m", "within 0.17 mm". The heading is "Wall 3 - Brickwork" from the earlier selection click.
- desktop `07-explode-refused.png`: Explode pressed, the exploded building, and the panel's message "Turn Explode off to measure: exploded parts are moved
  away from where the design puts them."
- tablet `03-vertical-edge-result.png`: the panel below the canvas with Point A (corner), Point B (corner), Components, Distance 2.700 m, Accuracy basis.
- tablet `04-diagonal-on-canvas.png`: the canvas with the two rings and the line; on the tablet the toolbars overlay the top of the canvas, so the back
  top corners cannot be clicked there, which is why corners were probed.
- tablet `06-escape-cancelled.png`: "Measurement cancelled." beside the button.

## Rows this change expires, re-run here

`node scripts/proof-expiry.mjs` lists R-01, R-02, R-07 and R-08 expired, and `--register` lists R-05 (all "changed since f18496c0:
src/studio/SourceBuildingViewer.tsx", R-01 R-07 R-08 also `SourceModelViewer.tsx`). Each was re-run with its harness copied unchanged from the row's latest
package, in a new package beside this one:
- R-01: `proof/growth/2026-10-30-r09-design-reprove-R-01/README.md` (8 walks, 138 checks, 48 captures, PASS).
- R-02: `proof/growth/2026-10-30-r09-design-reprove-R-02/README.md` (4 walks, 106 checks, 38 captures, PASS).
- R-05: `proof/growth/2026-10-30-r09-design-reprove-R-05/README.md` (both harnesses, 26 and 8 captures, PASS).
- R-07 and R-08, one shared package: `proof/growth/2026-10-30-r09-design-reprove-R-07-R-08/README.md` (40 captures, 6 exports, PASS).

Every one is PASS at desktop and tablet with 0 browser errors, the same capture counts and checks as its previous pin, and a clean source tree. No other
ticked row is expired.

## Gates

At code commit `68470444e` (`tests/gates.log`; the two new suites in a local, uncommitted copy of `scripts/src-test-files.json`, restored byte for
byte, `git status` clean for it):

- `node scripts/run-src-tests.mjs`: exit 0; 14 batches, 550 files, 5,693 tests, 5,692 pass, 0 fail, 1 skipped (`tests/src-tests.log`).
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (`tests/build.log`).
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, coordination): 34 of 34 (`tests/planning.log`).
- `node scripts/proof-expiry.mjs`: exit 1 with R-01, R-02, R-07 and R-08 expired and 16 verified rows current; `--register` adds R-05 and finds the other 54
  ticked rows current (`tests/proof-expiry.log`, `tests/proof-expiry-register.log`). All five are re-run above; the chief's pin clears them.
- Python engine suite not run: engine/python not touched.

## Limits

- Only the authored design: a reconstruction (Ruffles, Caroline, Crown Wharf) still shows no measure in this viewer; the plan trace keeps its own
  verified-scale measure. The register's other R-09 boundary (the reconstruction's verified scale) is untouched.
- The accuracy bound is the drawing's (Float32 and the 0.1 mm vertex rounding). It says nothing about whether the design matches what is built.
- A measure picks displayed geometry: hits the section box or the cut-away has clipped away are not points; with Explode on, Fly or Walk on, it refuses.
  A click near but not on a corner keeps a surface point whose position is only as exact as the pixel (the mid-face check shows one).
- On the default view not every outer corner can be reached with the pointer (hidden behind the building, or under a toolbar on the tablet); the journey
  measures between the corners that can be, and says which.
- Headless Chromium on a development server, my profile only. The coordinates in the evidence are Float32 values read back from the drawn geometry
  (9.079999923706055 for 9.08); the screen shows millimetres.
- Jev review is pending; no production, native or hardware claim.

## Proposed register wording (R-09): append to the row

"R-09 on an authored design (w-services 2026-10-30; Jev review pending): in Visualise > 3D viewer, with the demonstration design shown by Show my design,
a Measure distance button in the design's evidence panel takes two pointer picks (a click within 14 px of a corner snaps to it; a point the section
box or cut-away clipped away is not pickable; it is refused with Explode, Fly or Walk on), draws a marker on each point and a line, and states both points
as corner or surface with X, Y (vertical) and Z in metres, the signed components, the distance and the accuracy basis: within 0.17 mm (the drawing's
Float32 and 0.1 mm vertex rounding; the design's scale is exact by construction, and it is not a survey or the built work). At desktop 1280x800 and tablet
834x1112 with real clicks: a vertical corner edge measures 2.700 m, the authored Wall height 2700 mm; a long outer edge 9.160 m; a diagonal 11.039 m by
Pythagoras on its stated components (9.16, 0, -6.16); a mid-face click keeps a surface point; Escape cancels; Explode refuses in words; an ordinary click
still selects a part. Red with the picked point's axes swapped and with the rounding left out of the bound. Code commit `68470444e`. Code:
`src/studio/designMeasurement.ts`; `src/studio/designMeasureLayer.ts`; `src/studio/DesignMeasureControls.tsx`; `src/studio/modelMeasurement.ts`;
`src/studio/SourceBuildingViewer.tsx`; `src/studio/SourceModelViewer.tsx`. Proof: `proof/growth/2026-10-30-review3d-R-09-design/README.md`. The row's
Remaining 'authored design has no 3D measure' is closed; what remains is the prepared reconstruction's measure, offered once its scale is verified, and
the stated limits (scale agreement and drawing accuracy, not survey accuracy; the plan trace's own measure is unchanged)."

My honest view: R-09 can go from "partial, proposed verified" to verified if the chief reads the row as the plan trace plus the design; the prepared
reconstruction's measure stays disabled until its scale is verified, so a strict reading keeps one boundary open.
