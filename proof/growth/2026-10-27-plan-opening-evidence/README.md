# Openings on real plans: what is drawn, and the one safe rule found

No register row is ticked or moved by this work. It is Topic 4 (a PDF plan makes a trustworthy 3D model), wave 9 (openings). Public sample sets, one synthetic fixture and the owner's plan (local, counts only, nothing from it is kept here). Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## The question

The public Ruffles drawing set (`public/models/ruffles/source.pdf`; the engine picks page 9) read 11 openings: 3 doors, 0 windows, 8 not classified. The public Crown Wharf set (`public/models/crown-wharf/source.pdf`; the engine picks page 10) read 21 openings, all not classified. Neither prints window or door size tags or an opening schedule, so the tag readers find nothing. What is drawn at those openings, and is there an evidence-based, conservative rule that classifies a window or a door from it, as a fallback only (a sheet that reads today must never read differently, and a bare gap is never guessed)?

## What is drawn (every opening cropped at 5x to 8x and looked at)

Ruffles page 9 (measured counts, crops in `evidence/ruffles-p9-openings.png`):

| Opening | Width | What is drawn there | Was | Now |
|---|---|---|---|---|
| 1, 3, 9 | 1020, 1679, 1090 mm | a swing arc (a quarter circle, one leaf or a pair) and the leaf | door | door (unchanged) |
| 4, 5, 6, 7, 10 | 1499, 1499, 1200, 1200, 1499 mm | a window symbol: 4 separate strokes across the gap between the jambs (frame, glass panes outlined and filled white, sill), a mullion line, jamb strokes | not classified | window |
| 8 | 1200 mm | the same window symbol drawn in dashed red (demolition linework): 2 solid lines survive, the dashes do not cover the gap | not classified | not classified |
| 2 | 730 mm | a black wall pier between two windows, read as a gap; the lines of the neighbouring window frames run behind it | not classified | not classified (it is not an opening at all) |
| 11 | 3588 mm | nothing: a bare gap in the wall | not classified | not classified |

The same drawing office draws every window of the set the same way: 29 windows on the 7 plan-like sheets (pages 6, 8, 9, 11, 12, 13, 14), each with exactly 4 lines between its jambs. Of the 97 gaps on the 10 poche sheets of the set: 29 have 4 lines (all windows, all looked at), 1 has 3 (a 3 m sliding window, left not classified), 17 have 2 (roller doors, bare gaps, wall pieces), 8 have 1 and 42 have none (17 of those are doors with a swing arc).

Crown Wharf page 10 (`evidence/crown-wharf-p10-openings-a.png` and `-b.png`): the sheet is a structural general arrangement (title block "Structural", "General Arrangement Ground Floor", slab levels, a loading key, column and beam schedules). Its "walls" are reinforced concrete columns (CC10, CC13, CC17 labels, grey fill) and slab edges, and its 21 "openings" are the bays between column stubs. No gap has more than 2 lines drawn across it, none has jamb strokes or glass panes, none has a swing arc. On all 28 readable sheets of the set (pages 9 to 36) the 102 gaps have 0 lines (58), 1 (28), 2 (15) or 3 (1): not one has 4. There is no window or door to classify there, and no safe rule: "not classified" is the right answer, and the larger problem is that the sheet is not an architectural plan (see Findings).

## The rule

`plan_trace.glazing_windows`, reached only for a gap that no tag, no swing arc and no paired-line window has classified, on a sheet whose walls are dark poche (not tinted, thick, single-line or straightened). A gap is a window when ALL of these hold:

1. It is 500 to 1600 mm wide. The widest window the evidence shows is 1510 mm. A sliding glass door is drawn with the same lines as a window (seen on a local plan: 5 lines, 2.4 m), so width is the only separator the drawing gives; nothing wider is ever called a window.
2. At least 4 separate glazing tracks run across it. A track is a straight axis-aligned stroke (or several collinear pieces) inside the wall's thickness widened by 3 points each side, covering at least 80 percent of the gap; strokes closer than 30 mm are one track (a doubled stroke).
3. Each counted line lies between the jambs: it may not begin or end more than 2 points outside the gap. A wall face or facade line that runs on past the opening says nothing about what is in it.
4. Lines of a dark or mid-grey filled shape are not lines of a window, a curve's chord is never a straight line, and a page that records no paint gives no evidence.
5. The gap itself is not mostly wall-coloured (fill luminance under 0.6 over at least half of the gap's rectangle, sampled through its thickness): a pier read as a gap is wall, not a window.

What the conditions keep out, measured on the public sets: roller doors (2 lines, Ruffles pages 20 and 21: 3 gaps), a 3 m sliding window (3 lines), every column bay on Crown Wharf (at most 2 lines), grey or black wall pieces, bays between porch columns, and the 8 outline-mode sheets (elevations and roof plans, not poche). A first, looser prototype (3 lines, lines allowed to run on past the jambs, no wall-colour condition) found 12 gaps on the plan-like sheets that were not windows (9 grey or black wall pieces and a strip of louvre linework, 3 roller doors); lines that must lie between the jambs removed them all there. The wall-coloured condition is there because a black pier carries the lines of the window frames beside it (Ruffles page 9, opening 2), and it is tested; on the public sheets it never has to act on its own, which is said here so that nobody counts it as measured evidence.

The note on a window read this way says how many separate lines were found, that no tag sized it, and that "a sliding glass door drawn the same way would look the same, so check it". The scene summary carries `glazingWindows` (optional, positive, absent for a sheet without any), the assumptions list says it, and the view's openings line says it in one sentence. An untagged window gets no invented sill: its geometry is exactly what an unclassified opening had, so nothing in framing or takeoff changes.

## What changed

- `engine/python/xray/plan_trace.py`: `glazing_windows`, `_glazing_lines`, `_glazing_track_count`, `_wall_coloured_cover`, eight constants; the call in `build_scene` after the tags are matched; the note, the assumption sentence, `summary.glazingWindows`, and `stack_scenes` summing it. Commits 6d24753b (engine and 12 tests), d0ffac4f (schema and view sentence, test tightened).
- `src/studio/sourceBuilding.ts` (optional `glazingWindows`), `src/studio/planTraceNotes.ts` (`glazingWindowsNote`, one sentence, empty when there are none).
- `engine/python/xray/test_plan_trace.py` (`GlazedWindowTests`, 12 tests), `src/studio/planTraceNotes.test.ts`, `src/lib/planTrace.server.test.ts`. No new test file, so nothing to register.
- `proof/growth/2026-10-26-plan-coverage/matrix.mjs`, `matrix.json`, `MATRIX.md`: seven glazing cases, 94 plans (commit e4caf1b4).

## Evidence

- Python: 432 tests pass (1 skipped, as before). `GlazedWindowTests`: 13 deliberate breaks of the engine, each caught by the named test (4 tracks to 3; lines may run past the jambs; no width limit; wall-coloured allowed; dark filled shapes counted; a curve's chord counted; no poche gate; glazing before arc and tag; doubled strokes separate; coverage not required; pages with no paint counted; stacking drops the count; note drops its warning). TypeScript: 5 breaks caught (schema field dropped, zero allowed, sentence off, sentence always on, warning dropped).
- Matrix: `proof/growth/2026-10-26-plan-coverage/matrix.json`, 94 plans. The 87 earlier plans compared field by field (everything but `seconds`): 0 changed. New cases: no lines reads 0 windows; 4 lines on a 1500 mm gap reads 1; 3 lines 0; 4 lines that run on 10 pt past both jambs 0; 4 lines on a 3000 mm gap 0; 4 lines plus a printed window tag reads 1 window by the tag; 4 lines on the 1500 mm gap and on the 2822 mm gap reads 1 (the wide gap stays not classified).
- Public sets, every page one at a time (`analysis/survey.py`, outputs `analysis/survey-*.txt`): Ruffles pages 6, 8, 9, 11, 12, 13, 14 gain 29 windows in all (windows 0 to 6, 3, 5, 5, 3, 5, 2); wall runs, openings and objects are identical on every one of the 24 pages; pages 10 and 15 to 19 (outline mode) and 20 to 22 are unchanged. Crown Wharf: all 36 pages identical before and after (`analysis/survey-crown-wharf.txt`). The shed fixture reads in outline mode on every page, so the reader is never reached (`analysis/survey-shed.txt`). The engine's automatic choice is unchanged for both sets (Ruffles page 9, Crown Wharf page 10). Run time per page unchanged within noise.
- Owner's real plan (local only, counts only): sheet 6 is exactly as before (27 wall runs, 14 openings, 58 objects, 13 tags; 5 doors, 8 windows, 1 not classified). 6 gaps on it carry 4 or more glazing lines and every one is already classified by a printed tag, so none is reached by the new reader. Sheet 12 (a sheet of the same set that prints no tags): 4 of its 8 unclassified openings become windows (windows 3 to 7, not classified 8 to 4), each looked at; a fifth gap with glazing lines is wider than 1600 mm and stays not classified. Every other sheet gives the same counts as before (10 read, 4 need a scale).
- Browser `browser/glazing-windows.mjs`, headless, desktop 1280x800 and tablet 834x1112, fresh profile per sheet and size, every capture read. Green `browser/glazing-windows.json` (18 checks, 4 captures in `runs/`, 0 browser errors, clean code tree at e4caf1b4): Ruffles shows "Openings: 11 (3 doors, 5 windows, 3 not classified)" with the sentence "5 of the windows were read only because several separate lines are drawn across each gap between their jambs ... A sliding glass door drawn the same way would look the same, so check them against the plan."; the synthetic house shows "3 (0 doors, 1 window, 2 not classified)" with the singular sentence. Red, engine reader switched off (`glazing-windows-red-engine-reader-off.json`, 12 checks fail, `runs-red-engine-reader-off/`): the old reading, "11 openings (3 doors, 0 windows, 8 not classified)". Red, view sentence switched off (`glazing-windows-red-note-sentence-off.json`, 8 checks fail, `runs-red-note-sentence-off/`): five windows are still counted but the sentence and the warning are gone.
- Gates at 54ce5857 (after it only a code comment changed, 2ad263b9, and the Python tests were re-run): `node scripts/run-src-tests.mjs` 4401 tests (4400 pass, 0 fail, 1 skipped) in 13 batches; `npx tsc --noEmit` exit 0; `npm run build` exit 0; the Python suite 432 tests OK; the planning suites 34 of 34; `node scripts/proof-expiry.mjs`: 15 verified rows, 15 current, 0 expired (9 partial rows are stale from other changes, none of them from these files).

## Limits

- One drawing office's convention is the evidence for the positive rule (Ruffles, 29 windows), and the owner's plan (which a tag reader already covers) agrees. Other conventions (a window drawn with two lines, or with a long face line cut at the jambs) stay not classified: the rule can only under-read, not over-read, on what was seen.
- A sliding or stacking glass door narrower than 1600 mm drawn with the same lines would be called a window. The note says so and tells the person to check. It changes a label and a count, not the geometry, framing or takeoff.
- Doors: no new door rule. The 3 doors on Ruffles page 9 already have swing arcs; the doors left without an arc on the public sheets are roller and sectional doors whose lines are the same as a window's and are told apart only by their printed labels (see Findings).
- Pages in outline mode (elevations, roof plans), tinted or thick fills, single-line walls and straightened sheets never reach the reader.
- The wall-coloured guard measures fills with luminance under 0.6; a sheet that draws its walls pale is not read this way at all.

## Findings outside this slice (reported, not fixed)

1. Structural general arrangements are read as buildings. Crown Wharf page 10 is picked automatically and shown as "95 wall runs, 21 openings (0 doors, 0 windows, 21 not classified)": the walls are columns and the openings the bays between them. `selection.planSheets` is empty (no sheet's text scores as a plan) and the set has 18 sheets not checked for budget. The app does not say the sheet is a structural arrangement. A sheet-title check (General Arrangement, structural, RC slab, column schedule) could label it in words.
2. Wall pieces read as openings. Of the openings left not classified on the 10 Ruffles poche sheets, 8 are a black or grey wall piece 728 to 940 mm wide (their rectangle is 80 percent wall-coloured). They count as openings and the framing builds around them.
3. A tag convention that is not read. Ruffles pages 13, 20 and 21 print "12-30asw", "21-24SD", "30-30roller door" and "870 CSD" beside their openings: height then width in decimetres (12-30 is 1200 high by 3000 wide, which matches the 2997 mm gap it stands beside; 21-24 matches the 2438 mm gap) then a type code. The tag reader reads only "1200H -1510W ASW" and "870 @ 2040". These tags would give kind, size and head to roller doors, sectional doors, cavity sliding doors and sliding windows that no line rule can separate. This is the next real gap on the public sheets.
4. The 3.6 m bare gap on Ruffles page 9 (opening 11) is a real gap with nothing drawn in it (a wall removed or a drawing break); it is correctly not classified.

## Proposed wording for the handover (no register row is touched)

Topic 4 wave 9 (openings from drawn evidence): a gap no tag, swing arc or paired-line window classifies is a window when at least 4 separate stroked lines lie between its jambs inside the wall thickness, it is 500 to 1600 mm wide, and it is not wall-coloured (fallback only, dark poche sheets only; `glazing_windows` in `plan_trace.py`, commit 6d24753b, view sentence d0ffac4f, matrix e4caf1b4, proof `proof/growth/2026-10-27-plan-opening-evidence`). Ruffles page 9 reads 3 doors, 5 windows, 3 not classified (was 3, 0, 8); 29 windows on its 7 plan sheets; Crown Wharf unchanged (a structural arrangement: its openings are column bays, no safe rule). Owner's sheet 6 unchanged. Next: tag shorthand "HH-WW type" (decimetres), a structural-sheet label, piers read as openings.

## Reproduce

```
node proof/growth/2026-10-26-plan-coverage/matrix.mjs                         (94 plans; compare with git show HEAD~:proof/growth/2026-10-26-plan-coverage/matrix.json)
PYTHONPATH=engine/python python -B proof/growth/2026-10-27-plan-opening-evidence/analysis/survey.py public/models/ruffles/source.pdf 3 22
node proof/growth/2026-10-27-plan-opening-evidence/fixtures/make-glazed-house.mjs
node proof/growth/2026-10-27-plan-opening-evidence/browser/glazing-windows.mjs http://127.0.0.1:<port>/ [--expect-red --tag=name]
```
