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
- `1f08d79a`: review finding 13 (F-07), folded in at the chief's request (see below).
- Integration merges: wave 12 (`51e2de37`, at `2620d48c`), wave 13a (`3d714f1b`, at `6f700c07`) and wave 14 (`8ed455d9`, at
  `65708660`). Every final run and gate below is on `1f08d79a`, the tip.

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

Green on `1f08d79a` (`browser/t02.json`, log `browser/t02.log`, captures under `runs/`): **PASS**, 8 of 8 checks at each size, 7
captures each, 0 browser errors, `srcChanges` empty. At both sizes:
- the lock records across 0.025 m and down 0.0242718 m per unit, solved from the two references;
- one scale cannot be locked while they conflict;
- the diagonal run is 7.0711 m;
- the room's area is 25.00 m2 with a 20.00 m boundary, and its formula reads "(outer 41200 - holes 0) x 0.025 across x
  0.0242718446602 down";
- the takeoff items read Diagonal brace 7.07 m and Floor 25.00 m2;
- everything is the same after a reload.

Captures read:
- desktop: 01 first reference (with "Pick a second reference" and its sentence), 06 item totals (with the T-06 trade and package
  table, "7.07 m + 25.00 m2"), 07 after reload;
- tablet: 02 conflict and offer (both scales named, 3% apart), 03 locked (both scales and the note), 04 diagonal run (7.07 m), 05
  room area (projected net area 25.00 m2).

### Expected red

`browser/t02-red-one-scale.json`, captures under `runs-red-one-scale/`. Run on `81973794`. The T-02 source files are unchanged
from there to the tip. A run's length (`tracing.ts`) and an area (`areaM2`) were put back to one scale, and the lock's own check was
left as it is. The journey FAILS at step 4: "diagonal-run-uses-both-scales:
runM 7.1779", the across-only figure, where 7.0711 was expected.

An earlier attempt broke `documentLengthM` as a whole. That also broke the lock's own check, which re-measures the second
reference, so the lock no longer held and the measuring tools stayed disabled ("element is not enabled" on Run). That attempt was
not kept as the red, but it shows the lock failing closed when its scales do not reproduce its references.

## Folded in: Codex A review finding 13 (F-07, Low)

The chief asked for this to ride with the T-02 and T-06 delivery. `readJpegCaptureTime` (`src/studio/evidence.ts`) bounded the
offset's hour (14 east, 12 west) and its minutes (59) separately. It therefore kept an EXIF OffsetTimeOriginal of +14:30 or -12:30,
beyond the -12:00 to +14:00 range documented for finding 8, and stored an impossible capture time.

The fix (`1f08d79a`) bounds the whole offset in minutes: at most 840 east and 720 west, and minutes still at most 59. An offset
beyond that leaves the capture time unknown (null), and the photo still imports.

`evidence.test.ts` has a new test:
- +14:30, -12:30, +14:01, -12:01 and +14:59 give null, and the photo record still passes `photoEvidenceSchema`;
- the real offsets +05:45, +12:45, +13:45, -09:30, +09:30 and -03:30 are kept as written.

Evidence:
- Red on the code as integration `8ed455d9` has it (`finding13/red-on-8ed455d9.txt`): "+14:30" was kept as
  2026-10-20T09:30:15+14:30.
- Breaks: the bound made strict, so +14:00 and -12:00 are refused (`finding13/break-strict-bound.txt`: the finding 8 test goes
  red); the western bound widened to 14 hours (`finding13/break-west-bound.txt`: the finding 13 and finding 8 tests go red on
  -12:30 and -13:00).
- Green: `finding13/green.txt`, 16 of 16.
- The F-07 journey was re-run unchanged on the final tip; see the re-runs below.

## Re-runs of the rows this branch expires (one round for T-06 and T-02)

`node scripts/proof-expiry.mjs --register` on the tip lists 10 ticked rows as expired, all because of T-06 and T-02 files:
T-01, T-03, T-04, T-09, T-10, T-11, T-13, D-01, D-02 and D-09. Each one was re-run on `1f08d79a` with the latest harness of the
package that pinned it, copied unchanged into `proof/growth/2026-10-30-t02-t06-reprove-<row>/`:
- the `ruffles-p20` packages for T-01 and D-01 (`87ddeac0`);
- the wave 11 packages for T-09 and D-02 (`36ca2052`);
- the wave 9 packages for the rest (`d0a5cdab`).

All **PASS** at desktop 1280x800 and tablet 834x1112 at the first attempt, 0 browser errors.

Compared with the evidence of the package each was copied from, after removing ids, hashes, times, paths and the port, every check
and figure is the same. The one exception is T-10 on the tablet: the preview sits up to 31 px lower because the takeoff panel above
it is taller with the T-06 fields, and its "region inside the preview" check passed.

Each package has a README with the captures opened and the proposed register text: "Re-run and pinned 2026-10-30 ... Code commit
`1f08d79a`".

An earlier round, on `6f700c07` straight after the wave 13a merge, failed T-03 once (a calibration a hair off the snapped scale-bar
ends) and T-04 once (a 20 s wait after a reload). Both passed when repeated there, on integration `8ed455d9`, and at the first
attempt on the tip. Those runs were not kept.

Also on `1f08d79a`, unchanged and PASS:
- the T-06 journey (`proof/growth/2026-10-30-t02-t06-reprove-T-06/README.md`): 23 of 23 steps at each size, step for step the same
  as at `7ca1f639`;
- the F-07 journey (`proof/growth/2026-10-29-field-F-07/browser/f07-photo-capture-at-1f08d79a.json`): 2 checks at each of three
  sizes. Desktop `02-photo-card.png` read: "Taken 2026-10-20T09:30:15+10:00".

## Gates on `1f08d79a` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5481 tests, 5480 pass, 0 fail, 1 skipped, in 14 batches.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 18 of 18 verified rows are current. Of the 48 ticked rows outside the pricing package,
  the 10 expired are the 10 re-run above.

## Limits (stated, not hidden)

- A stretch is modelled only along the page's own axes, and only up to 10%. A skewed, rotated-in-scan or locally warped sheet is
  not modelled. Such a sheet is refused by the separation and stretch checks, or by the conflict that stays.
- Exactly two references measured between two points are needed. A declared or inferred scale cannot be one of them.
- The automatic plan trace and the fencing bill of materials take one scale and are not given such a sheet. They say so; the
  sheet is measured in Takeoff.
- A circle or arc on such a sheet has no single diameter or radius. Its label says so, and its area and length use both scales.
- No standard is encoded and no qualified review has been done. Headless Chromium on a development server; no production, native
  or hardware claim. Jev review pending.

## Proposed register wording (for the chief)

> - [ ] **T-02 Separate axes and distorted scans** - Calibration records anisotropy or blocks unsupported measurement. State:
> partial (w-field 2026-10-30; Jev review pending).
>
> A sheet can be calibrated with a second reference. When the two references conflict and one runs mostly across the page and the
> other mostly down it, the calibration panel offers "Lock with separate scales across and down" beside choosing one, and names
> both scales. Nothing is locked until the person chooses. The lock records the scale across, the scale down and both references,
> and checks itself against both before any measurement. Takeoff lengths, run lengths, areas, perimeters and live labels on that
> sheet use each axis. The automatic plan trace and the fencing bill of materials take one scale; they are not given the sheet, and
> each says why. A circle or arc there is labelled as having no single diameter or radius. Two references that run the same way,
> distances no stretch can explain, or a stretch over 10% are refused with a sentence, and the conflict stays.
>
> In headless Chromium at desktop 1280x800 and tablet 834x1112 (8 checks each, 0 browser errors, 7 captures read), a synthetic
> scan stretched 3% down the page was calibrated with real pointer events. A run along the room's diagonal measured 7.07 m (one
> scale gives 7.18 m or 6.97 m), the room 25.00 m2 with a 20.00 m boundary, and two takeoff items carried 7.07 m and 25.00 m2,
> unchanged after a reload. An expected-red run with lengths and areas put back to one scale reads 7.18 m and fails. Six
> deliberate breaks each turn a test red. The 10 ticked rows this expires were re-run and pass.
>
> Code commits `19d77496`, `e32d81a9`. Code: `src/studio/calibrationAxes.ts`; `src/studio/calibration.ts`; `src/studio/store.ts`;
> `src/studio/CalibrationPanel.tsx`; `src/studio/sourceAreaMeasurement.ts`; `src/studio/tracing.ts`; `src/studio/planTraceGate.ts`;
> `src/studio/bomCompiler.ts`; `src/studio/calibration.test.ts`. Proof: `proof/growth/2026-10-29-t02-stretched-scans/README.md`.
>
> Remaining:
> - a stretch is modelled only along the page's axes and up to 10%; a skewed, rotated-in-scan or locally warped sheet is refused,
>   not measured;
> - the automatic plan trace and the fencing bill of materials do not take such a sheet;
> - exactly two references measured between two points are needed;
> - no standard is encoded and no qualified review has been done;
> - no production, native or hardware claim.

Status note: the row was partial ("distorted scans are refused rather than measured"). Its own words, "records anisotropy or
blocks unsupported measurement", are now met for a sheet stretched along its axes. Skew and warp are still refused, so I propose
partial. The chief may judge it closer to verified.
