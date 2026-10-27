# Opening schedule: marks beside openings, sized by the sheet's own schedule

No register row is ticked by this work. It is Topic 4 (a PDF plan makes a trustworthy 3D model). Synthetic fixture and one public plan only; no customer drawing.

## What changed

- `engine/python/xray/opening_tags.py`: a sheet that prints no size tags (`900H -1200W ASW`, `870 @ 2040`) may mark its openings (`D1`, `W01`) and list them in a schedule (a header line naming MARK, HEIGHT and WIDTH in either order, then one row per mark; `D0-1` is D0 and D1). Every mark on the plan that the schedule defines becomes a tag with the listed kind and size (`scheduled: true`). The rows stop at the first line that is not a row; a size outside an opening's, a mark defined twice with different sizes, or a row that says both door and window is left out. A sheet that does print size tags keeps only those. A door taller than an ordinary door (a roller door) does not set the sheet's door head.
- `engine/python/xray/plan_trace.py`: nothing new is matched. The existing strict matcher gives a mark to an opening only when the mark sits within 1.5 m of a gap of about the listed width; a mark at no opening is counted and said, never turned into geometry. `summary.openingTags.fromSchedule` says the sizes came from a schedule. A sheet that lists openings but has no gap in its walls gets one sentence saying so.
- `src/studio/planTraceNotes.ts`, `src/studio/sourceBuilding.ts`: the note under the model says the schedule sized the marks, or that the listed openings found no opening in the walls and that "a mark gives a size, not a position, so none was placed".
- `proof/growth/2026-10-26-plan-coverage/matrix.mjs`: four new cases (87 plans). The 83 earlier plans read exactly as before.

## Evidence

- Python: `engine/python/xray/test_opening_tags.py` (schedule parsing, header order, ranges, kinds, conflicts, text pages and a real PDF) and `ScheduledOpeningSceneTests` in `test_plan_trace.py`. 15 deliberate breaks of the reader were each caught; 2 more for the no-gap sentence.
- TypeScript: `planTraceNotes.test.ts` and `planTrace.server.test.ts`; 3 deliberate breaks caught.
- Matrix: `proof/growth/2026-10-26-plan-coverage/matrix.json`, 87 plans, 0 of the earlier 83 changed; the new cases: marks with no schedule read nothing, a schedule with marks sizes 1 door and 2 windows, a mark away from every gap is counted not placed, printed tags win over a schedule.
- Owner's real plan (local only, counts only): all 14 sheets give the same counts as before (sheet 6: 27 wall runs, 14 openings, 58 objects, 13 tags).
- Browser `browser/opening-schedule.mjs`, desktop 1280x800 and tablet 834x1112, headless, every capture read: green `browser/opening-schedule.json` (12 checks, 4 captures in `runs/`, 0 browser errors, clean tree at f332bc76). Red runs, each failing as expected: `opening-schedule-red-no-schedule.json` (schedule reader off: the house shows 3 openings not classified), `opening-schedule-red-wording.json` (note ignores the schedule: it claims printed tags), `opening-schedule-red-no-zero-opening-sentence.json` (the shed note loses its sentence).
- A fourth break (the Python no-gap sentence) did not change what the browser shows, because the screen's note is built in TypeScript; it is covered by a Python test instead and its browser run was discarded.

## Limits

- The public shed plan (`engine/fixtures/shed-manners-aline.pdf`) lists its 4 doors (roller doors D0 to D2, personal access door D3) in a schedule, but they are drawn inside walls with no gap, so the model still has 0 openings and says so. Placing a scheduled opening on an unbroken wall would put it where the mark is, not where a drawn gap is; that is not done and needs the owner's decision.
- Only schedules whose rows come out of the PDF text as one line per row are read; a table whose cells come out column by column is not.
- Marks on a sheet are read only when no size tag is printed anywhere on the page.
- Development browser only. No production, native or hardware claim. Jev review is pending and no approval is claimed.
