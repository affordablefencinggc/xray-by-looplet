# T-02 separate axes and distorted scans: a fresh review against the code, 2026-10-28

Written for: the chief (xray-engine-ad), to decide when T-02 can start. By: w-editor. Base: 3847b027 (integration with C-13, T-08, D-12, T-05 and the review). Documentation only: no source
file was changed and the register is not touched. Jev review is pending; nothing here claims approval.

Row: T-02 "Separate axes and distorted scans". Acceptance: "Calibration records anisotropy or blocks unsupported measurement." State: partial. Register Remaining: "anisotropic separately
scaled axes are not represented, so distorted scans are refused rather than measured."

## The short answer

- **The register's "refused" is too kind.** A distorted scan is not refused: it asks the person to pick a scale, and then it measures the whole sheet with that one scale. It neither records the
  anisotropy nor blocks the measurement. (From the code, below; I read it and did not run it.)
- **I cannot start in files nobody holds.** The engine part is in free files (`calibration.ts`, `tracing.ts`, `sourceAreaMeasurement.ts`), but the same scale is also used by shape and annotation
  measurement inside `store.ts` (held by w-storage) and is shown and edited in `CalibrationPanel.tsx` (held by w-ux) and `PrintedScaleAction.tsx` (held by w-storage). Shipping the free half alone
  would be worse than today: an anisotropic calibration that `store.ts` still reads as one scalar would be measured wrongly and silently. So the row waits for `store.ts` and the panel.
- **When those are free, T-02 is one branch** with a design that stays additive and fails closed (below). I expect it to reach verified for lengths and areas, with circles, arcs and angles refused
  on a stretched sheet with a named message.

## What exists (verified in code, line numbers at 3847b027)

| Piece | Where | What it does |
|---|---|---|
| One scale per sheet | `calibration.ts` 85: `metresPerUnit: z.number().positive().finite()` | every length and area is document units times this one number |
| A two-point candidate | `calibration.ts` 288-305 | `metresPerUnit = knownDistanceM / documentDistance` of the two picked points: it calibrates the direction of that pair only. The pair's direction is stored in `points` and never used |
| Trace lengths | `calibration.ts` 172-189 `measureCanvasDistanceM`; `tracing.ts` 48-56 `calculatePolylineDistanceM`; `tracing.ts` 423-424 | document distance (Euclidean) times the scalar |
| Source areas and perimeters | `sourceAreaMeasurement.ts` 157-160 (area), 200 and 207 (perimeter) | the scalar, squared for areas |
| Quick shapes and annotations | `store.ts` 549-556 (`shapeMarkup`), 773 (`scaleForCalibration`), 2438 (area `polyArea * mpu * mpu`), 2454 (sketch length) | the scalar again, inside the store |
| Records and bindings | `bomCompiler.ts` 112-144, `industries/sourceBinding.ts` 114-150, `assistant/takeoffTools.ts` 129-194, `planTraceGate.ts` 9-20, `IsoCanvas.tsx` 1077 | read or copy the scalar |
| Disagreeing candidates | `calibration.ts` 323-358 `reconcileCalibrationCandidates`: a pair differing by more than 0.5 percent (relative) is a conflict; `lockCalibration` 361: a conflict needs an explicit pick | the person must choose |
| What the panel says | `CalibrationPanel.tsx` 145-151 | "Candidate scales differ by up to X%. Select the evidence you trust before locking." |

Why it matters, with numbers: a scan stretched so that a 10.000 m wall is 400 units across and a 6.000 m wall is 231 units down gives 0.025000 and 0.025974 metres per unit, 3.75 percent apart. That is
a conflict, the person picks the horizontal one, and every vertical length on the sheet is then 3.75 percent short (the 6.000 m wall reads 5.775 m). Nothing records that the two axes differ and
nothing stops the measurement.

## What is missing

1. A place to record separate scales: an optional `axisScale { x, y }` on the calibration (metres per document unit along the document's X and Y). Absent means one scale, so every saved calibration
   stays valid byte for byte.
2. Detecting that a conflict is an axis difference and not a mistyped dimension: each two-point candidate has a direction in document space (derivable, not stored); a near-horizontal one and a
   near-vertical one that disagree are evidence of stretch.
3. One conversion every consumer uses, so no site multiplies by a scalar by hand: a vector in document units to metres (`hypot(dx * sx, dy * sy)`) and an area in square document units to square
   metres (`area * sx * sy`, exact for a stretch along the axes).
4. A fail-closed rule for what a stretched sheet cannot measure: a circle, an arc or an angle drawn on it is an ellipse or a distorted angle in real space; the shape tools build them in document
   space. Those are refused with a named message. Every consumer that reads the scalar and cannot carry two scales (BOM, source binding, the assistant's calibration tools, the plan-trace gate) refuses
   an anisotropic calibration in words instead of using one axis.
5. The person's side: the panel shows both scales and which dimension gave each, and says what a stretched sheet cannot do; the printed-scale action refuses to overwrite two scales with one.

## Design (additive, fail closed)

- `calibrationSchema` gets optional `axisScale`; `metresPerUnit` stays and equals the X scale, so an old reader that ignores `axisScale` is never silently right on one axis only: consumers must call
  the conversion, and the sites that cannot are made to refuse (item 4).
- `lockCalibration` sets `axisScale` only from a horizontal and a vertical candidate that the person has chosen together; two candidates in the same direction that disagree remain a conflict resolved by
  an explicit pick, as today.
- `sourceBoundCalibrationIssue` (the fail-closed gate every verified quantity already passes) gains the rule that a quantity kind the stretched sheet cannot measure returns an issue.
- Limits by design: a stretch along the page axes only (no shear, no rotation of the stretch), and quarter-turn page rotation handled through the existing transform.

## Files and who holds them now

Free: `calibration.ts`, `calibrationRevision.ts`, `tracing.ts`, `sourceAreaMeasurement.ts`, `takeoffItems.ts`, `IsoCanvas.tsx`, `bomCompiler.ts`, `industries/sourceBinding.ts`, `planTraceGate.ts`.
Held: `store.ts` (w-storage: lines 549-556, 773, 812, 1685-1727, 1935-1955, 2438, 2454), `CalibrationPanel.tsx` (w-ux), `PrintedScaleAction.tsx` and `CadViewScaleAction.tsx` (w-storage), `assistant/takeoffTools.ts` (w-assistant).

## Proof plan

- Unit, exact: lengths along X, along Y and along an oblique vector; areas of a rectangle and an L-shape equal `area * sx * sy`; the 6.000 m case above reads 6.000 m, not 5.775 m; an old calibration
  without `axisScale` is unchanged byte for byte; circles, arcs and angles are refused; each reader that cannot carry two scales refuses.
- Browser at 1280x800 and 834x1112, real pointer events, a green run and an `--expect-red` run: a synthetic stretched sheet (a 10 m by 6 m rectangle drawn 400 by 231 units with its two dimensions
  printed). Calibrate the horizontal dimension, then the vertical one, lock; measure the vertical wall and the rectangle's area and compare with arithmetic on the stored corners; try the Circle tool and read
  the refusal; reload. The red run uses the previous source and must show the 3.75 percent error or the missing refusal.
- Mutations on the conversion, the lock rule, the refusal and each refusing consumer.

## Realistic end state

Verified for the acceptance as stated if both halves are shown: the calibration records anisotropy for lengths and areas, and the measurements it cannot support are blocked in words. Boundaries I
would name: a stretch along the page axes only; circles, arcs and angles refused on such a sheet; no automatic detection of a stretched scan from the drawing itself (it comes from two dimensions
the person supplies).

## Decision for the chief (no answer needed to keep me working)

Default: T-02 waits for `store.ts` and `CalibrationPanel.tsx` to be free, and I take it right after the editor rows that are ahead of it. If you would rather have T-02 earlier than the architect rows,
tell me and I take it as soon as those two files are free.

## How I checked (read-only, at 3847b027)

`calibration.ts` 1-424 (schema 80-127, distance 172-189, candidates 288-316, reconcile and lock 317-382); `tracing.ts` 40-75 and 423-424; `sourceAreaMeasurement.ts` 150-210; `store.ts` 545-556, 770-775,
2434-2456; `CalibrationPanel.tsx` 140-155; `grep -rIn metresPerUnit src` (15 non-test files); `node scripts/coord/board.mjs check` and `C:\repos\xray-coordination\board.json` for who holds what.
The arithmetic in "Why it matters" is plain division: 10.000 / 400 = 0.025 and 6.000 / 231 = 0.025974; (0.025974 - 0.025) / 0.025974 = 3.75 percent; 231 * 0.025 = 5.775.

## Limits

Read-only review: I ran no journey and no test for it. Line numbers will drift when w-ux, w-storage and the chief's merges land. The list of consumers comes from one grep for `metresPerUnit`; a site
that derives metres another way (a hard-coded scale, a printed-scale denominator) would not appear in it.
