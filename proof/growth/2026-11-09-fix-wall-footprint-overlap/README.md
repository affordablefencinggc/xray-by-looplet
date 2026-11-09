# Q-04 Model geometry validation, fix (chief GO, option a): walls whose solids overlap off one line are reported with the shared area (wk-r14, 2026-11-10)

SOURCE CHANGE under the chief's GO of 2026-11-09 (option a only): one new pure module and ONE hook-in in `src/studio/architect/modelCheck.ts`. Nothing else in `src` changed: no register, manifest, package.json or older harness was edited. The six on-purpose source breaks and the journey-level break were restored byte for byte (blob hashes in `tests/unit-breaks.json` and `browser-new/journey-break-run.txt`) and never committed.
Branch `feature/fix-wall-footprint-overlap-1109` in my clone `C:/repos/xray-engine-w-services`, from integration tip `fd17080d9`, merged with `832f37da2` before this README. Dev server 127.0.0.1:8121, headless Chromium, desktop 1280x800 and tablet 834x1112 (phone 390x844 a look only), real clicks and a real file chooser.

## 1. What changed

| File | Change |
|---|---|
| `src/studio/architect/wallFootprintOverlap.ts` (new, 62 lines, pure) | `wallSolidOverlap(a, b)`: the shared plan area of two walls' footprints (centre line widened by the thickness, square ends, the app's own `rectangle`, `polygonIntersection`, `polygonArea` from `geometry.ts`), how far the shared region reaches along the first wall, the distance between the centre lines at the middle of it, and the angle; `describeWallSolidOverlap` builds the words and numbers; constants `PARALLEL_LIMIT_DEG = 5`, `MIN_SHARED_M2 = 0.01` |
| `src/studio/architect/modelCheck.ts` (+7, -2) | the import, the new finding code `overlapping-wall-solids` in the code union, and ONE hook-in: where the old overlap test said `continue` for walls not on one line within 1 mm, it now asks the module first. The demolished-and-new replacement exemption and the same-level rule above it apply as before |
| `src/studio/architect/wallFootprintOverlap.test.ts` (new, 15 tests) | **NEW SUITE PATH for you to register in `scripts/src-test-files.json` (I left the manifest alone): `src/studio/architect/wallFootprintOverlap.test.ts`**. `node scripts/run-src-tests.mjs` refuses until it is listed (`tests/04-run-src-tests-refuses-until-registered.log` shows the refusal naming it) |
| `src/studio/architect/modelCheck.test.ts` (+69, -1) | 7 new tests of the hook-in (a suite already in the manifest) and ONE existing control changed, see section 3 |

The finding, as the panel shows it (desktop capture `runs/green/desktop-1280x800-S6-offset-overlaps-reported.png`): `Walls "South wall" and "South parallel" on level Ground do not lie on one line, but their solids overlap: they share 0.60 m2 of plan along 6000 mm, where their centre lines are 100 mm apart and the walls are 200 mm and 200 mm thick, so two solids fill the same place. Move one so their centre lines are at least 200 mm apart (they then only touch), or delete one.` with the numbers `sharedM2`, `sharedLengthMm`, `centreLinesApartMm`, `angleDeg`, `touchingAtMm`.

## 2. The rule, and what stays silent

Reported: two walls on one level, not a demolished-and-new replacement pair, NOT already caught by the old on-one-line test, whose centre lines are within 5 degrees of parallel and whose footprints share at least 0.01 m2 of plan.
Silent (each a control in the tests, with the arithmetic written in the test): walls that touch face to face (shared area 0), that sit apart, that meet end to end on one line, a corner (two 200 mm walls share 0.01 m2), a T (0.02 m2), a cross (0.04 m2), anything more than 5 degrees from parallel, a slight kink where two walls meet (4 degrees shares 0.00035 m2), a wall shorter than 1 mm, walls on different levels, and a demolished wall with the new wall that replaces it even when moved 100 mm. `tests/probe-junction-areas.mjs` (output `.out.txt`, `.json`) measures those junction areas with the app's own geometry: L 10,000 mm2, T 20,000, cross 40,000, kinks 87 to 875 mm2, all silent; the 100 mm and 2 mm cases 600,000 and 594,000 mm2, reported.
The finding says nothing about what the design quantities or the DXF/IFC exports do with the overlap: the old collinear message measures that, this one does not and so does not claim it.

## 3. Decisions to look at

1. **One existing control changed.** `modelCheck.test.ts` had "parallel but apart is fine" with two 110 mm walls whose centre lines are 100 mm apart. They are not apart: the solids share 10 mm x 5000 mm = 0.05 m2, which is exactly what the new rule reports. The control now uses centre lines 300 mm apart (comment in the test). A 10 mm overlap of two parallel walls is therefore reported (owner question 2).
2. **5 degrees and 0.01 m2 are my choices**, not given. 0.01 m2 is the file's existing `MIN_OVERLAP_M2`. Without the angle limit corners and Ts are judged (break `limit-90` below).
3. For nearly parallel walls the "distance between the centre lines" is measured at the middle of the shared stretch.

## 4. Test first

`tests/01-red-before-the-module.log`: the new suite before the module exists (cannot load it). `tests/02-red-before-the-hook-in.log`: `modelCheck.test.ts` with the new tests before the hook-in: 31 tests, 4 failing (the four that expect the finding; the controls are green before and after, as they should be). After: 46 of 46 (15 + 31).

## 5. Breaking the fix on purpose (predictions committed before the run: `tests/predictions-unit-breaks.json`)

`tests/unit-breaks.mjs` applies one exact-string change at a time, runs both suites, restores from a backup and compares the git blob hash before and after.

| Break | What it does | New tests red (predicted = found) | Older tests red |
|---|---|---|---|
| `limit-90` | `PARALLEL_LIMIT_DEG` 5 to 90 | the junction control, the documented-limits test, the hook-in control (3) | 1 (the corner that overshoots) |
| `no-minimum` | `MIN_SHARED_M2` 0.01 to 0 | touching, apart, kink controls, documented limits, the hook-in controls, the sound room with an inner wall (6) | 11 (every design with two parallel walls apart) |
| `half-area` | area divided by 2e6 | every test reading the area (11) | 0 |
| `no-hook-in` | the finding is never pushed | the four hook-in tests that expect it (4) | 0 |
| `touching-distance-wrong` | "at least" distance = sum of thicknesses | message tests (3) | 0 |
| `length-halved` | reported stretch halved | every test reading the stretch (9) | 0 |

`tests/unit-breaks.out.txt`: "ALL AS PREDICTED, ALL RESTORED": predicted but green: none; red but not predicted: none, for every break. Baseline 46 tests, 0 failing.

## 6. No false positives on the designs the repository already holds

`tests/sweep-existing-designs.mjs`: every tracked JSON file (13,640) searched for design records (objects with `walls` and `levels`): 84 records, 71 distinct wall sets, all loaded by the app's own loader (0 refused) and run through the check. 10 designs have some finding; the new kind appears in exactly ONE design: `proof/growth/2026-11-09-q04-model-geometry-analysis/fixture/q04-offset-overlap.json` (the two overlaps it was made for). Every other design, the Q-04 damaged fixture among them, gets no wall-solids finding; the demonstration design itself is covered by the unit test "the demonstration design reports nothing" (it passes). Limits: these are the designs this repository tracks (synthetic), not real customer designs.

## 7. Journeys re-run on the fixed app

- **My Q-04 journey** (`browser-new/q04-design-faults-journey.mjs`: a copy of the one in `proof/growth/2026-11-09-q04-model-geometry-analysis/browser-new/`, **journey updated for the new finding in stage S6 only**; the diff is the S6 block and the fixture paths): **36 of 36 checks, 18 per size** at desktop and tablet (the 14 old checks per size, S6's arithmetic check among them, plus four new S6 checks that replace the old S6 observation), 1 observation per size (the Model viewer's mesh check, unchanged), 0 browser errors; phone look: 19 observations, 0 notes. S6 restores the design with the two overlaps off one line through the real Restore control, RELOADS, and reads the panel (the first run of the new S6 had no reload; a reload was added and everything re-run: `browser-new/journey-rerun-with-reload.txt`): "2 problems found in 6 walls and 1 rooms", both findings the new kind, quoting `0.60 m2 along 6000 mm` and `0.59 m2 along 3000 mm`, the numbers of the arithmetic written in the harness (strips of 0.60 and 0.59 m2). S1 to S5 are unchanged and green: the sound design still reports nothing, the damaged design still lists exactly 4 problems, the repair is quiet again, so the new rule adds nothing to older findings.
- **The unchanged 2026-10-27 model-check journey** (`browser/model-check.mjs`, `cmp` identical to `proof/growth/2026-10-27-quality-model-check/browser/model-check.mjs`): **PASS, 2 runs, 24 checks, 6 captures**, the same numbers as the original package: the damaged design still reads "5 problems found in 7 walls and 2 rooms". No change to that journey was needed.
- **Journey-level break** (`browser-new/predictions-journey-break.md`, written first): `modelCheck.ts` never pushes the new finding: exactly the four predicted S6 checks red at both sizes (the panel reads "No problems found in 6 walls and 1 rooms"), S1 to S5 and the arithmetic check green; restored (blob `d0e1a314...` before and after); run again after the reload was added, the same four red at both sizes.

## 8. Gates

`npx tsc --noEmit`: exit 0 (`tests/03-tsc.log`). Every architect suite (`src/studio/architect/*.test.ts`): 1046 of 1046 pass, the new suite included (`tests/05-architect-suites.log`). `node scripts/run-src-tests.mjs`: refuses until you register the new suite (above); I did not run the whole manifest. `npm run build` and the planning suites: not run (no config or planning file touched). Proof-expiry on the committed tip: in `expiry/` and in the delivery message; who-lists beforehand: `modelCheck.ts` is named by the unticked Q-04 and Q-05, `modelCheck.test.ts` by the unticked Q-04, so no ticked row expires.

## 9. What I opened and what I relied on

Opened (images): `runs/green/desktop-1280x800-S6-offset-overlaps-reported.png` and `runs/green/tablet-834x1112-S6-offset-overlaps-reported.png` (the two findings in words, "2 problems found in 6 walls and 1 rooms"), `runs/desktop-1280x800/02-five-problems-explained.png` (the unchanged journey: five problems, all of the older kinds), `runs/break-no-hook-in/tablet-834x1112-S6-offset-overlaps-reported.png` (with the finding switched off: "No problems found in 6 walls and 1 rooms").
Not opened: the other captures (the phone ones, the other S1 to S5 captures of the green and break runs, the unchanged journey's other captures); they rest on the checks, which read the panel text, and on the unit tests. Captures are filed in the screenshot library under Q/Q-04/2026-11-09 (labels `q04-wall-solids`, `q04-model-check-unchanged`, `q04-wall-solids-no-hook-in`).

## 10. Owner questions (unnumbered, for the chief to number)

1. Are 5 degrees from parallel and 0.01 m2 of shared plan the right limits? Shallower angles between long walls overlap along most of their length (1 degree on two 6 m walls shares 0.89 m2 and is reported, in a unit test); steeper ones are treated as junctions and left alone.
2. Should a shallow overlap of parallel walls (10 mm of depth, as with 110 mm walls drawn 100 mm apart) be reported (today, 0.05 m2 over 5 m) or ignored below some depth?
3. Should this finding also say what the design quantities and the DXF/IFC exports do with the overlapped solids, as the same-line finding does? That needs the measurement written and tested first; today it makes no claim.

## 11. Limits

Development server, headless Chromium, desktop and tablet (phone look only), synthetic designs; the footprint is the plain rectangle with square ends (no mitred corner outlines), so very small overlaps near mitred corners follow that definition. No production, native or hardware claim. Jev review is pending and this is not an approval.

Pin: Code commit `363355ca756d16a1431286e42c8c77421314d0f9`. Code: `src/studio/architect/modelCheck.ts`; `src/studio/architect/modelCheck.test.ts`; `src/studio/architect/wallFootprintOverlap.ts`; `src/studio/architect/wallFootprintOverlap.test.ts`; `src/studio/ModelCheckPanel.tsx`; `src/studio/Studio.tsx`. Re-proof: proof/growth/2026-11-09-fix-wall-footprint-overlap/README.md.
