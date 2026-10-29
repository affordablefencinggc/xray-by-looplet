# T-02 Separate axes and distorted scans (w-field, 2026-10-29)

Register row: "T-02 Separate axes and distorted scans - Calibration records anisotropy or blocks unsupported measurement."
Before this branch it was partial: a sheet whose references disagreed was refused, and separately scaled axes were not represented,
so a distorted scan could not be measured at all.

The chief approved the plan with two conditions, both kept:
- The separate-axes lock is an explicit choice, offered only while two references conflict.
- Every path that takes one scale stays blocked for such a sheet, with a sentence. Nothing is averaged silently.

The register status is the chief's call; nothing here claims verified. Jev review is pending.

## Branch and commits

`feature/takeoff-t02-axes`, stacked on T-06 (`feature/takeoff-t06-trade`, `17c2d4ca`) so that both share one round of re-runs.
- `19d77496`: the feature and its tests.
- `e32d81a9`: while two references that could be separate scales conflict, the paused-measurement sentence names that choice too.
- `924359fe`, `81973794`, `e2b295d0`: proof work in progress (fixture, harness, unit logs, expected red).
- Integration merges: wave 12 (`51e2de37`, at `2620d48c`) and MERGE_PLACEHOLDER.

## What a person does

1. In Calibration, pick two points on a known dimension and type its length, as before.
2. "Pick a second reference" (new) takes a second known dimension the same way. It is kept beside the first.
3. If the two give the same scale, nothing changes. If they conflict, measuring stays paused, as before. The panel still offers
   "choose one". When one reference runs mostly across the page and the other mostly down it, it also offers:
   "If this is a scanned sheet stretched across or down, the two references give separate scales: across 1 unit = ... m, down 1
   unit = ... m (...% apart)." with the button "Lock with separate scales across and down".
4. Locking that way records both scales and both references. The locked panel shows both scales and says: "Takeoff lengths,
   areas and perimeters on this sheet use both scales. The automatic plan trace and the fencing bill of materials take one scale,
   so they are not given this sheet. A circle or arc drawn here has no single diameter or radius."

## What changed

- `src/studio/calibrationAxes.ts` (new):
  - `solveAxisScales` solves the scale across and down from two references, which need not be square to the page and may be
    seen through a rotated view. It works on the squared page-unit components of each reference.
  - It refuses two references that run the same way (normalised determinant under 0.5) and distances no stretch can explain. It
    also refuses scales more than 10% apart ("more than a scanned sheet is stretched").
  - `axisLockOffer` makes an offer only while an unlocked sheet has a conflict between exactly two references measured between
    two points. Otherwise it gives a reason or nothing.
- `src/studio/calibration.ts`:
  - The optional `axisScales` record ({x, y, candidateIds}) is checked by the schema: the first reference must be the selected
    one, and both must belong to the page orientation.
  - `documentLengthM` and `areaM2` use each axis. `measureCanvasDistanceM` uses them for such a sheet.
  - The lock checks itself: `sourceBoundCalibrationIssue` solves both scales again from the two references and re-measures the
    second. A mismatch reads "The separate scales no longer match their two references."
  - `lockCalibrationAxes` locks only the exact conflicting pair.
  - An ordinary lock, an unlock or choosing one reference clears the two scales (`withoutAxisScales`).
  - The conflict sentence names the separate-scales choice when it is valid (`e32d81a9`).
- `src/studio/store.ts`:
  - `startCalibrationCapture({ secondReference: true })` keeps a second reference with its own id and method.
  - `lockCalibrationAxes` is the store action.
  - Run lengths, area values and perimeters use both scales on such a sheet.
- `src/studio/sourceAreaMeasurement.ts` and `src/studio/tracing.ts`: area, perimeter and run-point projection use each axis.
- `src/studio/IsoCanvas.tsx`: the live length and area labels use both scales. `src/studio/canvasKeyboard.ts`: the keyboard
  readout uses both scales.
- Paths that take one scale are blocked for such a sheet, each with a sentence:
  - `src/studio/planTraceGate.ts`: the automatic plan trace is not given the sheet's scale (`STRETCHED_SHEET_TRACE_NOTE`).
  - `src/studio/bomCompiler.ts`: the fencing bill of materials refuses the sheet's runs and says why.
  - A circle or arc drawn there is labelled as having no single diameter or radius.
- `src/studio/industries/sourceBinding.ts`: a sheet's identity includes the two scales, so a change of axes is seen as a change.
- `src/studio/assistant/takeoffTools.ts` and `workbenchTools.ts`: the assistant's calibration summaries carry both scales.
- `src/studio/CalibrationPanel.tsx`, `src/studio/Studio.tsx` and `src/styles.css`: the second-reference button, the offer and
  its button, the locked footer and the note.

## Tests first, red, breaks

Suites: `calibration.test.ts`, `calibrationStore.test.ts`, `calibrationPanel.test.ts`, `sourceAreaMeasurement.test.ts`,
`planTraceGate.test.ts`, `bomCompiler.test.ts`, `canvasKeyboard.test.ts`, `industries/sourceBinding.test.ts`. The new cases:
- solving across and down from a reference along each, from references not square to the page, and through a rotated view;
- refusing references that run the same way, distances no stretch can explain, and a stretch over 10%;
- an offer only while two two-point references conflict;
- the lock records both scales; lengths and areas then use each axis; the lock checks itself against both references;
- an ordinary lock, an unlock or a choice of one reference clears the two scales;
- in the store: the second reference is kept; one scale is refused until the person chooses; a run, an area and a trace use both
  scales; re-picking the first reference keeps the second;
- the panel: the second-reference button, the offer with its scales, the reason when the two run the same way, and the locked
  footer;
- an area times the scale across and the scale down, with a boundary that uses each axis;
- the plan trace is never sent one scale for such a sheet; the bill of materials refuses it and says why.

Red before the fix: `unit/calibration-red-before-fix.txt`, `unit/calibrationPanel-red-before-fix.txt`,
`unit/single-scale-paths-red-before-fix.txt`. Each deliberate break turns its tests red:
- A, one scale for lengths: `unit/breakA-one-scale-for-lengths.txt`.
- B, one scale for areas: `unit/breakB-one-scale-for-areas.txt`.
- C, separate scales without a conflict: `unit/breakC-axes-without-a-conflict.txt`.
- D, the trace given one scale: `unit/breakD-trace-given-one-scale.txt`.
- E, the bill of materials compiles a stretched sheet: `unit/breakE-bom-compiles-a-stretched-sheet.txt`.
- F, the panel offers without a conflict: `unit/breakF-panel-offers-without-a-conflict.txt`.

Green: `unit/t02-suites-green.txt`.

## Browser journey (`browser/t02-stretched-scan.mjs`)

Fixture: `fixture/Synthetic-T02-Stretched-Scan.pdf`, written by `fixture/make-fixture.mjs` from `fixture/geometry.mjs`. It is a
synthetic sheet standing for a scan stretched 3% down the page. A 5.00 m x 5.00 m room spans 200 pt across but 206 pt down,
with a 5.00 m dimension each way. Every expected figure is computed in `geometry.mjs` and never read from the app:
- both scales: diagonal 7.0711 m, area 25.00 m2, perimeter 20.00 m;
- the scale across alone: diagonal 7.18 m, area 25.75 m2;
- the scale down alone: diagonal 6.97 m, area 24.27 m2.

Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh context each. Every point on the sheet is placed with
Playwright `page.mouse` (real pointer events); controls get real clicks and typing.
1. The dimension across is picked and 5 m typed.
2. "Pick a second reference": the dimension down is picked and 5 m typed. The two conflict (3%). The panel offers separate scales
   and names both.
3. "Lock with separate scales across and down": the locked panel shows both scales and the note.
4. A run along the room's diagonal reads 7.07 m, not 7.18 m or 6.97 m.
5. The room traced as an area reads 25.00 m2 with a 20.00 m boundary.
6. Two takeoff items carry 7.07 m (Diagonal brace) and 25.00 m2 (Floor).
7. After a reload the scales, the run and the figures are unchanged.

RESULTS_PLACEHOLDER

### Expected red

`browser/t02-red-one-scale.json`, captures under `runs-red-one-scale/`. A run's length (`tracing.ts`) and an area (`areaM2`) were
put back to one scale, and the lock's own check was left as it is. The journey FAILS at step 4: "diagonal-run-uses-both-scales:
runM 7.1779", the across-only figure, where 7.0711 was expected.

An earlier attempt broke `documentLengthM` as a whole. That also broke the lock's own check, which re-measures the second
reference, so the lock no longer held and the measuring tools stayed disabled ("element is not enabled" on Run). That attempt was
not kept as the red, but it shows the lock failing closed when its scales do not reproduce its references.

## Limits (stated, not hidden)

- A stretch is modelled only along the page's own axes, and only up to 10%. A skewed, rotated-in-scan or locally warped sheet is
  not modelled. Such a sheet is refused by the separation and stretch checks, or by the conflict that stays.
- Exactly two references measured between two points are needed. A declared or inferred scale cannot be one of them.
- The automatic plan trace and the fencing bill of materials take one scale and are not given such a sheet. They say so; the
  sheet is measured in Takeoff.
- A circle or arc on such a sheet has no single diameter or radius. Its label says so, and its area and length use both scales.
- No standard is encoded and no qualified review has been done. Headless Chromium on a development server; no production, native
  or hardware claim. Jev review pending.

PROPOSED_PLACEHOLDER
