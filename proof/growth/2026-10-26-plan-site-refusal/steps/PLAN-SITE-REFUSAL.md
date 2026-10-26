# Topic 4, wave 6: a site plan is refused in words that say what it is and what to do

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). A site plan (a building drawn as slanted roof shapes, boundaries, trees and water, no square walls) used to get the same generic refusal as any sheet with shapes but no walls: "None of these shapes reads as a wall; single lines, light fills and walls outside 60 to 600 mm are not read yet." That did not say why, and did not say the 2D source lines still show the whole sheet.

## What changed

- **`angle_profile`** (`engine/python/xray/plan_trace.py`) measures a page's long straight lines (15 pt or more): the share of their length that is off square (more than 1.5 degrees from the horizontal or vertical of the page), how many there are, and how many curved segments the page has.
- **`describe_no_walls`** (`plan_trace_protocol.py`) adds one sentence when the checked sheet has at least 10 long lines, at least 40 percent of their length is off square, and they do not share one tilt (a sheet with one tilt has its own wave 3 handling): "Most of the long lines on it (61 percent of their length) run at angles that are neither square to the page nor all tilted the same way, and it has 100 curved segments: it looks like a site or survey plan, or a building with wings at several angles, and those are not read as a building yet. The 2D source lines show everything on the sheet, and a boundary or a fence line can be measured on it in Takeoff." The usual explanation and the Takeoff and Design next steps stay.
- The app already shows the 2D source lines under the refusal; the sentence now points at them. Nothing else changes: no scene, no schema, no TypeScript.

## Proof

- **Real-plan guard** (counts only, nothing from the drawing kept; every sheet on its own): unchanged. Sheet 6 is picked automatically from 10 checked sheets, 27 wall runs, 13 openings, 57 objects, 12 of 13 tags matched; every other sheet gives the same walls, openings and read mode. No sheet of that plan is refused for lack of walls, so none gets the new sentence.
- **Python:** 188 tests in `test_opening_tags`, `test_plan_trace`, `test_plan_trace_protocol` and `test_source_wireframe` pass; 3 new ones cover lines at several angles being called a site or survey plan with the next steps (and the usual explanation staying), a square sheet and a sheet with one shared tilt not getting the sentence, and a few long lines not being enough to say anything about angles. Red runs, each rule undone alone (`red-runs-python.txt`): the sentence never said (1 test fails), any sheet said to have several angles (1), a handful of lines said to be a site plan (1), one shared tilt said to be several angles (1).
- **Browser:** `browser/plan-site-refusal.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(), on a synthetic site plan (`fixture/make-site.mjs`: a triangular building as three filled grey wings, a boundary, 25 trees as circles, a printed 1:250 scale; not a copy of any customer drawing). 4 checks at each size pass: no 3D model is built; the reason names the angles, the curved segments and "site or survey plan"; it names the 2D source lines and measuring in Takeoff and still says the 1:250 scale was read; the 2D source lines button is offered. Evidence: `browser/plan-site-refusal.json` (source commit c09d99fd, clean tree). Red run (`browser/plan-site-refusal-red-no-angles.json`): the sentence removed, the plan is refused with only the generic words and the check "the refusal says what the sheet is" fails.
- All 4 captures were opened and read (`runs/`): the refusal text above the whole synthetic sheet drawn as 2D source lines (the triangle, the three wings, the trees), at both sizes. The 2D source lines are already shown under the refusal, so the second capture of each size repeats the first.

## Self-walk (edge cases tried)

- Lines at five angles with curves; square lines; every line at one tilt; four long lines at two angles; the synthetic site sheet end to end.
- Not tried: a scanned sheet (no lines; it keeps its scan wording); a sheet that has both a floor plan and a site plan (the floor plan reads and no refusal is shown); a very large real site plan (the owner's Nerang sheet has not been run, only its picture was seen).

## Limits

- The sentence is a description, not a reader: a site plan or a building with wings at several angles is still not built in 3D (that needs oriented walls, which are not done).
- The 10 lines and 40 percent figures are rough; a sheet near them may or may not say it.
- No Jev review, and no production, native or hardware claim.
