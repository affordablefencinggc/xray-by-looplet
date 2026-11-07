# Ripple triage: the 16 failing checks of the curves and review-findings journeys

Worker: w-editor (chat xray-engine-dd). Date: 2026-11-07. Branch feature/editor-u10-naming. The chief's order (after the U-10 delivery): classify each of the 16 failing checks of `curves.mjs` (12 of 100) and `review.mjs` (4 of 36) as (a) a real regression since 2026-10-30, (b) harness drift (an assertion on wording or timing, or on behaviour that was changed on purpose), (c) environment; with file:line.
Analysis only. Nothing was changed, no harness was edited, no row is ticked or edited. Jev review is pending.

## Result

**All 16 are (b) harness drift. None is a regression (a). None is environment (c).** Eight distinct checks, each failing at both sizes (desktop 1280x800 and tablet 834x1112): six in `curves.mjs`, two in `review.mjs` (the second of those is the crash that follows the first).
Two causes, both product changes made on purpose after the journeys were written:
1. **The inspector heading** (4 of the 16): the curve's name moved out of the text the harness reads.
2. **X-Ray's own polylines and splines now come back from a changed drawing as polyline and spline OBJECTS** (12 of the 16): the journeys were written when a changed or foreign drawing brought them back as straight lines only.

How I know: the failing checks and the values they read are recorded in the evidence files (`proof/growth/2026-11-07-u10-ripple-curves/browser/curves.json`, `proof/growth/2026-11-07-u10-ripple-review/browser/review.json`; the identical failures on the panels as they were before the U-10 change are in the `-baseline` folders, so neither U-10 nor the click I added is a cause). I read each failing assertion in the original harness and the app code that produces what the harness read, dated the app change with `git log`, and found the unit suites and browser proof packages that assert the new behaviour on purpose.

## The eight checks

`H` is the original harness (`proof/growth/2026-10-30-c01-c02-polyline-spline/browser/curves.mjs`, `proof/growth/2026-10-30-review-findings-15-17/browser/review.mjs`); the copies in the ripple folders carry the same lines plus the one added click.

| # | Check (as the harness names it) | H file:line | What the harness read (recorded) | Why it fails now | Class |
|---|---|---|---|---|---|
| 1 | the inspector names it and its length | curves.mjs:114 | `4 points . 7,400 mm long . closed Closed (the last point joins the first) Point ...` | The regex is anchored on `^Polyline 4 points`. Since `d30a1884d` (2026-10-30, the polyline and spline editor became part of the right-hand inspector) the name is the inspector's HEADING (`ArchitectInspector.tsx:367`, `curve?.heading`; `DraftingEditor.tsx:33-34` "it has no heading of its own"), and the text the harness reads starts at "4 points". Every fact the check wants (4 points, the length, closed) is still there. | (b) |
| 2 | the inspector says cubic, within 1 mm | curves.mjs:206 | `6 control points . 6,557.9 mm long . cubic, within 1 mm Tolerance mm (0.01 to 100) ...` | The same: `^Spline 6 control points`. "cubic, within 1 mm" is in the text. | (b) |
| 3 | a changed drawing is read as geometry: no polyline and no spline object, only lines | curves.mjs:275 | `q.lines.length` 247 | The check requires zero polylines and splines. Since `851011648` (2026-10-31, C-01) X-Ray marks the LWPOLYLINEs it writes for its own polylines and a changed drawing brings back the MARKED ones as polylines, and since `819fa38f0` (2026-10-31, C-02, `exchange.ts:307`) an X-Ray-form SPLINE (cubic, clamped uniform knots) is read as a spline object. The chief decided both (my lane memory, deliveries 10 and 11): unmarked LWPOLYLINEs stay lines because walls write LWPOLYLINE outlines. | (b) |
| 4 | the polyline came back as its four separate lines, exact | curves.mjs:276 | the four expected edge keys (it looked for them among the lines) | The polyline is no longer four lines: it is one polyline object (cause of 3). | (b) |
| 5 | the spline came back as straight pieces, every end and every middle within 1 mm of the true curve | curves.mjs:281 | `{ pieces: 0, worst: 0 }` | No straight pieces: the spline is one spline object (cause of 3). | (b) |
| 6 | and the import says so | curves.mjs:282 | `DXF vectors changed: embedded design discarded. Imported actual geometry as references. TEXT entities are not editable r...` | The sentence "Splines were read as straight segments within 1 mm of the curve; only a cubic with clamped uniform knots, as X-Ray writes it, is read as a spline ..." (`exchange.ts:317`) is added only when some spline WAS read as segments. X-Ray's own spline is not. | (b) |
| 7 | the spline is read as straight lines, more than two | review.mjs:167 | `0` lines | `splineDxf()` (review.mjs:65-66) writes a degree-3 SPLINE with the knots 0,0,0,0,1,1,1,1 and four control points: X-Ray's own clamped uniform cubic. Since `819fa38f0` that is a spline object, so no lines come back. | (b) |
| 8 | the scenario ran to its end (Cannot read properties of undefined (reading '0')) | review.mjs:169 | `TypeError` | Follows from 7: `segments[0][0]` of an empty list in the "lines run end to end" check. Not an independent failure. | (b), consequence of 7 |

Per size the count is 6 (curves) + 2 (review) = 8; both sizes 16.

## Evidence that the new behaviour is the intended one (so (b), not (a))

- `src/studio/architect/dxfSplineImport.test.ts:33` "a cubic SPLINE with clamped uniform knots in a foreign file is read as a spline object" and `:103` "every other SPLINE is read as straight pieces within a millimetre, with the warning, as before": finding 16's segmenting is unchanged for every spline that is not X-Ray's form, so the review harness can still exercise it with a SPLINE that is not (other knots, other degree).
- `src/studio/architect/dxfPolylineMark.test.ts:66` marked polylines come back as polylines, `:86` an unmarked LWPOLYLINE is read as separate lines, exact; `:100` the mark has to be exactly ours.
- Browser journeys that assert the new behaviour: `proof/growth/2026-10-31-c01-polyline-mark/` and `proof/growth/2026-10-31-c02-spline-import/` (the follow-up deliveries), so the exchange scenario of the 10-30 journey is superseded by them; only the two wording checks (1 and 2) have no newer browser proof of their own, and `src/studio/architect/inspectorCurves.test.ts:60-63` asserts the headings "Polyline" and "Spline".
- All three suites pass in the full runner (6143 tests, 0 failed, on this branch before the naming change; unchanged since).

## What would unblock C-01 and C-02 (not done; the chief decides)

C-01 and C-02 are partial and list these two packages. A derived harness copy with the exact diff kept would pass them:
- checks 1 and 2: drop the `Polyline ` / `Spline ` prefix from the two regexes and add a check on the inspector's heading (two lines);
- checks 3 to 6: assert what happens now (one polyline object with the exact four vertices, one spline object with its six control points and tolerance, no segment warning) or point at the two 10-31 packages that already do; this is the larger edit (about eight lines);
- review.mjs 7 and 8: write the finding's cubic with a knot vector that is not X-Ray's form (so the import segments it), or assert the spline object; plus a guard so a missing line list cannot crash the scenario.
I did not make these edits: they change the proof of two partial rows (and they are the Codex topic 1 rows C-01/C-02), and the chief asked for a classification.

## What I did and did not do

Read: the two evidence JSON files and the baseline ones, the original harness lines named above, `exchange.ts:300-320`, `DraftingEditor.tsx`, `ArchitectInspector.tsx:360-370`, the three unit suites' test names, `git log` for `819fa38f0`, `851011648`, `d30a1884d` and the harness commits `7650f29b9` and `c7ce0cd2d`.
Not done: I did not re-run either journey for this triage (the recorded runs from the U-10 delivery are the evidence); I did not open the captures of those runs (the checks are text checks); I did not verify the inspector's heading in a browser here (the unit test and the recorded text show it).
