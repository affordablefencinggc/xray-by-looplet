# T-05 finding 9: the area editor says a roof plane's true surface is unverified only while the plane has no pitch evidence

Row: T-05 Volumes, slopes and elevations. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval. No production, native or hardware claim.

Branch `feature/editor-roof-sentence` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 3c9f2d913. Code commit 64ea469da. Gates and every number are in `tests/gates.txt`. Source: finding 9 of
`C:\repos\xray-coordination\review-2026-10-28\w-editor.md` (the T-05 note left out a sentence that capture 01 shows), and the chief's order of 2026-10-29: show it only while the roof has no checked pitch, on its own small branch,
with a test, saying that it expires T-04.

## What was wrong

The Room and roof measurement editor printed "Unknown slope permits a projected footprint only. The true roof surface remains unverified." for every roof plane, also one that has a pitch, a rise direction and a reviewed
reference, directly above the figure "True roof surface 21.10 m2" (desktop) or "11.46 m2" (tablet): a sentence that contradicts the number beside it. The red captures below show it on the previous code.

## What changed

- `src/studio/sourceAreaMeasurement.ts`: `roofSlopeNotice(measurement)` and the sentence as `UNKNOWN_SLOPE_NOTICE`. The function is null when the saved measurement carries a roof slope (what "Apply area basis" saves only when the
  pitch, the rise direction, the reference and the ticked box are all given), and the unchanged sentence otherwise: no slope, a classification with no slope, an area not yet classified.
- `src/studio/SourceAreaEditor.tsx`: the editor shows the sentence only when the function gives one.
- A pitch that is typed but not yet applied does not hide the sentence: until Apply the surface is still unverified, and the figure reads Unverified. The journey checks that step.
- Test: 1 new in `sourceAreaMeasurement.test.ts`.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/sourceAreaMeasurement.test.ts` | 59 of 59 pass in the three area suites; 1 new, red when the notice is given for every plane |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 4 of 4 turn the new test red; restored 48/48 |
| Browser, green | `browser/roof-sentence.mjs` / `roof-sentence.json` | desktop-1280x800 10 checks, tablet-834x1112 10 checks; 0 browser errors; commit 64ea469da |
| Browser, red | `browser/roof-sentence.red.json` | previous `SourceAreaEditor.tsx`: 2 of 2 viewports fail at "the sentence is not shown" |
| Expiry | `tests/newly-expired.mjs` / `.txt` | T-03, T-04 (expired at the branch tip: 16 rows; already expired at 3c9f2d913: 14; newly expired by this branch: 2; listed in tests/newly-expired.txt). |

### Captures (every one opened and described)

- `runs/desktop-1280x800/01-roof-with-pitch-no-sentence.png`: the Room and roof measurement editor for "Roof 22.5" after Apply: the Roof plane family, pitch 22.5, rise direction 90, the reference "Roof plan note 3", the box "I checked the pitch and
  rise direction against this source sheet" ticked, the buttons Apply area basis, Move area vertices and Add deduction (opening). Under them: Projected net area 19.50 m2, True roof surface 21.10 m2, the source and "2 . 0 deductions". There is
  no "Unknown slope ..." sentence. (The top of the area name field is under the toolbar.)
- `runs/desktop-1280x800/02-roof-without-pitch-sentence.png`: the same editor for the second plane, applied with the three fields empty (its name is the default "Area": the name typed before the editor was reopened was not applied): empty pitch,
  rise direction and reference, the box not ticked, and to the left of Apply area basis the sentence "Unknown slope permits a projected footprint only. The true roof surface remains unverified." Projected net area 55.70 m2, True roof surface
  Unverified, and the status "Record an explicit source-linked roof pitch and azimuth before using true surface area."
- `runs/tablet-834x1112/01-roof-with-pitch-no-sentence.png`: the same as the first at tablet size, with "Roof 22.5 . roof-plane" in the Source area picker: all fields filled, the box ticked, Projected net area 10.59 m2, True roof surface 11.46 m2, no sentence.
  The floating toolbar overlaps the top of the page here (it does on this app's tablet layout).
- `runs/tablet-834x1112/02-roof-without-pitch-sentence.png`: the second plane at tablet size ("Area . roof-plane"): empty fields, the sentence at the left of Apply area basis, Projected net area 30.26 m2, True roof surface Unverified, and the same status line.
- `runs-red/desktop-1280x800/red-state.png` and `runs-red/tablet-834x1112/red-state.png` (previous `SourceAreaEditor.tsx` put back): the first plane after Apply, with the same fields filled and the box ticked, and the sentence still beside Apply area basis, directly
  above True roof surface 21.10 m2 (desktop) and 11.46 m2 (tablet). This is the contradiction.

## Limits (what this does not show)

- The editor's own use of the function is one JSX line that no unit test reaches: the browser journey and its red run are what show it. The unit test and its four deliberate breaks cover the function.
- With pitch evidence but a source that is not ready (the drawing is missing or unlocked), the figure reads Unverified with the reason in the status line, and the sentence is hidden because the slope is known; I did not drive that state.
- A room area never showed the sentence (it is inside the roof-plane fields); unchanged.
- One synthetic sheet, two window sizes, headless Chromium.
- The 2026-10-27 T-05 note, as corrected on `feature/editor-t05-fixes`, says the sentence was left as it was; once both branches are merged that sentence is out of date. I did not edit that file here, to keep the two branches apart.

## Expiry

T-03, T-04 (expired at the branch tip: 16 rows; already expired at 3c9f2d913: 14; newly expired by this branch: 2; listed in tests/newly-expired.txt).
SourceAreaEditor.tsx is listed as code by T-03 and T-04 and sourceAreaMeasurement.ts by T-04 (verified rows). T-03 is also expired by the pending T-05 and T-08 branches (they change takeoffItems.ts); this branch alone newly expires the rows named above. Their proof needs re-running at the merge tip; I did not re-run any.

## Proposed register wording (not applied)

T-05 (partial). In the "Remaining" text proposed by `proof/growth/2026-10-28-t05-fixes/README.md`, delete the clause "the area editor says 'The true roof surface remains unverified' beside a true roof surface that has pitch evidence (the sentence is shown for every roof plane);". In the
State text add one sentence: "The area editor says the true roof surface remains unverified only while the roof plane has no applied pitch evidence (2026-10-29)." Code commit 64ea469da (replace with your merge commit). Proof: `proof/growth/2026-10-29-roof-sentence/README.md`.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/sourceAreaMeasurement.test.ts
    node proof/growth/2026-10-29-roof-sentence/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-roof-sentence/tests/newly-expired.mjs 3c9f2d913
    node proof/growth/2026-10-29-roof-sentence/browser/roof-sentence.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-29-roof-sentence/browser/roof-sentence.mjs http://127.0.0.1:8127/ --expect-red    (with the previous SourceAreaEditor.tsx put back: git show 3c9f2d913:<path>; restore with git show HEAD:<path>)
