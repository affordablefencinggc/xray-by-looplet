# T-05 review fixes: an area on a sample drawing says its basis is not established, and the short label is tested

Row: T-05 Volumes, slopes and elevations. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval. No production, native or hardware claim.

Branch `feature/editor-t05-fixes` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 3c9f2d913 (the T-05 code of 26e8c5d1 is already in it). Code commit f9c4ec8d7. Gates and every number
are in `tests/gates.txt`. Source of the findings: `C:\repos\xray-coordination\review-2026-10-28\w-editor.md`, findings 40 and 41 (code) and 9, 42, 43, 44 and 45 (the 2026-10-27 note, corrected in place:
`proof/growth/2026-10-27-t05-area-basis-csv/README.md`, section "Corrections").

## What was wrong (measured)

1. **Area rows on a sample drawing, or with no single active drawing, had no area basis** (finding 40). `listTakeoffMeasurements` returns early for those documents and builds the area rows with a helper
   (`unavailable`) that never set `areaBasis`, so the four CSV basis cells were blank and the row read like a run's, while the same unmeasured state on an imported drawing read "not established". The new
   tests fail on the previous code with `undefined` for the basis of every area of a sample drawing and of a job whose active drawing is ambiguous. The default job's drawing is the sample
   (`createDefaultJob` gives `doc-sample`, source `sample`; checked), so any area annotation the job holds while that drawing is active takes this path. I did not drive that state in a browser: the tests build
   it from a job that holds three areas.
2. **The short label was never tested** (finding 41). `areaBasisLabel` has two "not established" wordings: the short one ("not established") for an area that could not be measured at all, and the long one for
   a roof plane that has a plan area but no pitch evidence. Removing the short branch left every unit test green (measured, `tests/prior-code-check.json`: 45 of 45 on the previous code with the branch removed)
   and the journey could not see it, since it exports no area on an uncalibrated sheet, so a room on an uncalibrated sheet could have been exported as
   "roof surface not established (the plan area is not the quantity)" with an empty plan area cell: a room called a roof, and a label pointing at a number the row does not contain.

## What changed

- `takeoffItems.ts`: the helper that builds the area rows of a sample or ambiguous active drawing sets `areaBasis: { basis: "not-established", projectedAreaM2: null, pitchDegrees: null, formula: "" }` on an
  area (and only on an area), the same value an unmeasurable area gets on an imported drawing. Nothing else changes: no quantity, total or other column.
- Tests: 2 new in `takeoffItems.test.ts` ("T-05: every area row states a basis ..." over a sample drawing, no single active drawing and an imported drawing with no calibration, and "T-05: the evidence CSV
  says 'not established' ..." for the CSV cell, with the long wording kept for an unpitched roof that has a plan area and "plan area" for a room).

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/takeoffItems.test.ts` | 47 pass (45 before, 2 new "T-05:"). Written first: both red on the previous code (the basis of every area of a sample drawing is `undefined`; the four CSV basis cells are empty) |
| The previous code, measured | `tests/prior-code-check.mjs` / `.json` | previous code with previous tests 45/45; previous code with the short label removed and previous tests 45/45 (finding 41: nothing noticed); previous code with these tests: the 2 new tests red (45/47) |
| Deliberate breaks | `tests/red-mutations.json`; runner `proof/growth/2026-10-27-t05-area-basis-csv/tests/red-mutations.mjs` | 16 of 16 turn at least one T-05 test red; restored 47/47. 13 are the original breaks, 3 are new: no basis on a sample drawing (2 tests red), a basis on a row that is not an area (1 test red), the long roof wording for an area that could not be measured (1 test red) |
| Journey of 2026-10-27, re-run on the fixed code | `proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.json` | desktop-1280x800: 20 checks passed; tablet-834x1112: 20 checks passed; 0 browser errors; commit f9c4ec8d7, no uncommitted change in the source paths |
| Exports of that re-run | `tests/rerun-exports-compare.mjs` / `.txt` | all six saved CSV files equal the ones committed before apart from the random entity ids (the stored quantities and the 36 columns are the same) |

The re-run changed no capture: git reports the six PNG files of that package as unchanged, so no new capture is claimed here (the captures of that package were opened and described in its own note). The red
journey JSON of 2026-10-27 (previous source, before T-05) was not re-run: nothing in it concerns this fix.

## Limits (what this does not show)

- No browser run drives the sample drawing: the fix is proved in unit tests and by the deliberate breaks, and the existing T-05 journey (imported synthetic sheet) was re-run on the fixed code as a regression.
- The area editor's sentence "Unknown slope permits a projected footprint only. The true roof surface remains unverified." is still shown for every roof plane, also one with pitch evidence, beside a true roof
  surface figure (finding 9). It is in `SourceAreaEditor.tsx` line 66, a file that T-04 (a verified row) lists as code, so changing it expires T-04's proof. I left it and named it in the corrected note. If the
  chief wants it changed (show the sentence only while the roof has no checked pitch), it is a small change to one line of that file plus a test, and it would expire T-04.
- Everything the 2026-10-27 note lists under Limits still holds: the Takeoff items row and the measurement lists do not print the basis next to a counted area, an item that mixes bases is not flagged,
  `quantity.ts` is unwired, the pitch is typed by a person.

## Found outside my slice

- Nothing new beyond the sentence above.

## Proposed register wording (T-05, replaces the one in the 2026-10-27 note; not applied; the row stays partial)

State: partial (T-05 area basis export, 2026-10-27, review fixes 2026-10-29; Jev review pending). The measured takeoff states which basis an area's quantity rests on. A room area is its net plan
area. A roof plane is its plan area over the cosine of a typed, source-linked pitch; without that evidence it is not counted, its plan area is shown but is not the quantity, and its outline is not
exported as an edge length. An area that cannot be measured at all (no calibration, a sample drawing, or no single active drawing) is counted at nothing and says "not established" with no plan area.
The area editor shows "Projected net area" and "True roof surface" (or "Unverified"). The evidence CSV ("Download evidence CSV") carries four columns after the existing 32: Area basis ("plan area" or
"sloped roof surface", each with "(this is the quantity)"; "roof surface not established (the plan area is not the quantity)" for a roof plane that has a plan area but no pitch evidence; "not established"
for an area that could not be measured), Plan (projected) area m2, Roof pitch degrees and Area formula; other rows leave them blank. In the browser at both viewports (20 checks each, re-run on the
fixed code) a room, a pitched roof plane and an unpitched roof plane were drawn with real taps on a synthetic sheet that has no roof and the export read back against arithmetic on the stored corners:
the sloped quantity over the plan area is 1 / cos(22.5 deg) to 1e-9, the unpitched roof has no quantity, the CSV and the editor agree to the cent, and the same file comes out after a reload; 16 deliberate
breaks each turn a test red (13 original, 3 added with the fixes). Code commits 26e8c5d1 and f9c4ec8d7 (replace with the merge commit). Proof: `proof/growth/2026-10-27-t05-area-basis-csv/README.md`
and `proof/growth/2026-10-28-t05-fixes/README.md`.
Remaining: Partial: the area editor says "The true roof surface remains unverified" beside a true roof surface that has pitch evidence (the sentence is shown for every roof plane); the on-screen Takeoff
items row and measurement lists do not print the basis next to a counted area (the area editor does); an item that mixes plan areas and sloped surfaces is not flagged; `src/studio/construction/quantity.ts`
has no caller in the app and its area is a plan polygon without a pitch input, so it was not changed; slabs and walls state no basis (flat and vertical by construction); volumes, elevations, ramps, sloped
slabs and terrain are not modelled and have no basis; the architect's roof line states both areas as before; the fix for areas on a sample or ambiguous drawing is proved in unit tests, not in a browser.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the last command:

    node --experimental-strip-types --test src/studio/takeoffItems.test.ts
    node proof/growth/2026-10-28-t05-fixes/tests/prior-code-check.mjs 3c9f2d913 [out.json]
    node proof/growth/2026-10-27-t05-area-basis-csv/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-28-t05-fixes/tests/rerun-exports-compare.mjs 3c9f2d913   (needs the previous exports in git at that commit)

`prior-code-check.mjs` puts the previous `takeoffItems.ts` and test file in place for a moment and restores both from their own bytes; `git status --short -- src` must be empty afterwards (it was).
