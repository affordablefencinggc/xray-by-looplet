# C-08 Move, rotate, scale and copy: the selected objects are moved, turned, scaled and copied by typed values, with a preview of exactly what changes before it changes and one Undo after

Rows: C-08 (Move, rotate, scale and copy: "Transform and undo preserve dimensions and IDs"), now gap in the register. The delivery proposes partial, with its remaining boundary named below; no row is ticked or unticked here and the register is not edited. One ticked row expires with this change (D-07, whose file list names `ArchitectInspector.tsx`; see "Expiry"). Jev review is pending and nothing here claims approval. No production, native or hardware claim.

Branch `feature/editor-transforms` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 0c23bdb0b and brought up to 07a71cc8d (wave 10) by a merge. Commits: 003831c2c (the C-12 part 1 module that resolves what a dimension end follows, with its tests; it is on this branch because the transform engine reads it, and C-12 part 1 itself still waits for `model.ts`), b17d680c9 (the transforms), 242d56494 (merge of wave 10), 403ebb28a (the wall length display the chief passed on from w-quality), d705dcb01 (the tests, the panel style and the length rounding moved into files of their own, see "Expiry"); the proof commit follows them. No `model.ts` or `ArchitectWorkspace.tsx` edit (both were held when this was written, and neither is needed). Gates and every number are in `tests/gates.txt`.

## What was missing

The register said it plainly: move, rotate, scale, copy and array were not implemented as transforms; offset and mirror each derive one copy, which does not satisfy the row. In practice a person who wanted a wall 500 mm further east edited its two ends, one number at a time; to move five objects they did it five times, and there was no way to turn, scale or copy a selection or to make a row of copies.

## What changed

**`src/studio/architect/transforms.ts`, the engine.** It builds a draft of the whole design (the design given is never changed), so the shared preview, the design's own refusals and a single Undo apply as they do to every batch edit.
- Move by x,y (the typed-entry forms of C-04 work: `500,250`, `@500,250` and `1200<45`), rotate by an angle about a typed point or the centre of the selection's box, scale by a factor about the same point, and copy: a row of copies at a step, a rectangular array (columns by rows, the original is one corner) and copies round a point (each turned a step more than the last). Angles run from the X axis toward +Y, the sense typed polar entry already uses, which is clockwise on the plan.
- Ids are kept by a move, a turn or a scale. A copy is new objects with new ids; a copied wall is the next free name (the copy of "Wall 1" is "Wall 6" when 2 to 5 exist), its windows and doors the next free tag ("W01" gives "W02"), a grid line the next free label, a wall's layers new layer ids, and a copy starts as new work: an existing, demolished or repaired status is not copied (and the preview says so).
- What goes with what: a wall takes the doors and windows it hosts and the dimensions it hosts (they are stored against the wall, so they follow without being touched); a door, a window or a hosted dimension selected without its wall stays where it is and is named in a note, and a selection of nothing else is refused in words. A copied wall brings its doors, windows and hosted dimensions. A grid line moves across itself only, scales its position, and turns only by a half turn (it stays square to the sheet). The section line is moved but not copied (a design has one).
- A scale changes where things are, not what they are: positions and curve radii scale; wall thickness, door and window sizes and dimension offsets stay; a door or window keeps its place along its wall in proportion to the wall's new length, and a scale that would leave one outside its wall is refused with the design's own words ("Opening must fit within its host wall.").
- Free dimensions: one that follows an element (C-12 part 1) is moved only together with that element and a copy of it follows the copy; one that is fixed numbers is told as staying where it is when it was picked on the end of a wall that moves. The engine handles the references already (tested on drafts); the schema that stores them arrives with C-12 part 1.
- Notes say what a person should hear before applying: the closed rooms that change (a move that opens a corner takes the room's name and area off the plan: "The closed rooms on Ground change: 2 before, 0 after."), the doors that turn with their wall, the dimensions that stay.
- Positions are kept to a millionth of a millimetre, which removes the noise of a turn (a quarter turn of a 4000 mm wall is exactly 4000, not 3999.9999999999995).
- Limits of the request: at most 100 copies at a time; a factor from above 0 to 1000; every other request that changes nothing or cannot be read is refused in words.

**`src/studio/architect/TransformPanel.tsx`, the panel.** A collapsed "Move, rotate, scale or copy" section of the inspector for any selection (one object or several). Fields for the move, the point to turn or scale about (placeholder says "centre of the selection (x,y)"), the angle, the factor and the copy plan; each button (`Move...`, `Rotate...`, `Scale...`, `Copy...`) shows the shared affected-items preview, and only its Apply button changes anything, in one saved change. After a copy the copies are the selection. Style in `transformPanel.css`; the mount is five lines in `ArchitectInspector.tsx`.

**`src/studio/architect/batchEdit.ts`.** The preview of a changed point now says where it was and where it will be ("a 9000, 0 to 9500, 250"), where it said "a changed".

**The wall length.** The inspector showed "Wall length mm 4676.225999999999" for a wall that is not square to the sheet (w-quality's report, passed on by the chief). It is shown to a thousandth of a millimetre now (`shownMm`, `displayNumbers.ts`).

**`src/studio/architect/dimensionAnchors.ts`.** The module of C-12 part 1 (a dimension end follows a wall or line end, a circle or curve centre, a curve end), with its four tests in `freeDimensions.test.ts`. Nothing in `model.ts` uses it yet.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/architect/transforms.test.ts` (new suite, 14 tests), `freeDimensions.test.ts` (4 new) | 138 of 138 pass on the 10 suites of the gate. The engine tests assert exact numbers: a quarter turn lands on exact values, a 30 degree turn keeps lengths and turns directions by the angle, a scale of 1.5 gives 4500 for a door at 3000 of a 6000 wall, a row, a rectangular array and copies round a point land on their expected coordinates, the next free names and tags, new ids, new layer ids, no copied status, takeoff rows keep their ids (a move keeps every quantity). |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 31 of 31 turn at least one test red; restored 22 of 22 (the two suites that carry the tests). List below. |
| Browser, green | `browser/transforms.mjs` / `transforms.json` | desktop-1280x800 and tablet-834x1112, headless Chromium, real pointer and keyboard events: move 24 checks, turn 16, copy 15, hosted 7, length 5, at each size; 0 browser errors; 18 captures. |
| Browser, red | `browser/transforms.red.json` | the previous `ArchitectInspector.tsx` put back (it has no panel): 10 of 10 scenario runs fail at the first panel check, at both sizes. |
| Browser, red for the length | `browser/transforms.length-red.json` | only the length display put back to the worked-out value: the length scenario fails at "the Wall length field reads 6000", at both sizes. |
| Gates | `tests/gates.txt` | `run-src-tests` 5348 tests, 5347 pass, 0 fail, 1 skipped (with the new suite listed in the manifest for the run, see below); `tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34; expiry check run. |
| Expiry | `tests/newly-expired.mjs` / `.txt` | 1 row newly expired by this branch: D-07. |

The 31 deliberate breaks, each one fault in one file: a move adds the X step to Y too; a turn goes the other way; positions are not rounded; a scale leaves a circle's radius, a curve's radius, or the doors and windows along their wall; a turn does not turn a curve's angles; a grid line moves by both steps; a grid line is turned by any angle; a door selected without its wall is not held back; a dimension that follows an element that is not selected is moved anyway; the closed rooms that change are not mentioned; a loose free dimension is not mentioned; a scale of 1 and a turn of 360 degrees are accepted; the centre of a selection is its lower left corner; a copy keeps the id of the original; a copied window keeps its tag; a copied wall keeps its layer ids; a copy keeps the existing or demolished status; a copied wall does not bring its dimension; the section line is not left out of a copy; a copied dimension keeps following the original's wall; a copied dimension whose wall was not copied keeps its references; any number of copies is accepted; every copy in a row is placed at the first step; an array puts the columns down and the rows across; copies round a point are all turned by the same step; a copy takes the first name that carries on without checking it is free; the screens show a worked-out length with all its digits; the preview says an end changed, not where.

### Captures (every one opened and described)

Each viewport has nine in `runs/<viewport>/`; the red runs keep one `red-state-*` capture per failed scenario in `runs-red/<viewport>/` and `runs-red-length/<viewport>/`.

- `01-move-preview.png`: the inspector with the Move, rotate, scale or copy panel open and "Move by" 500,250 typed after a window selection took walls 2 and 5, the door D02 and the WORKSHOP tag. The preview reads "Move 2 walls, 1 opening, 1 room tag by 500, 250 mm", "3 items will change. Nothing has changed yet.", lists Wall 2 ("a 9000, 0 to 9500, 250, b 9000, 6000 to 9500, 6250"), Wall 5 and the WORKSHOP tag ("point 7500, 3000 to 8000, 3250") by id and label, the note "The closed rooms on Ground change: 2 before, 0 after.", and Move and Cancel. The plan beside it is unchanged, with the selection in the selection colour (at tablet size the plan and the 3D view are stacked in a column on the left and the inspector is a narrower column on the right, so the preview's lines wrap more).
- `02-move-applied.png`: the plan after Apply: walls 2 and 5 are 500 mm to the right of and 250 mm below where they were, with the door D02 on wall 5 and the dimensions where their walls are; the room names have gone from the plan (the status line says 0 closed rooms), as the note said. At tablet size the toolbar's Undo reads "Undo: edit 2 walls and room tag".
- `03-turn-preview.png`: "Rotate 2 walls, 1 opening, 1 room tag by 90 degrees about 4500, 3000", Wall 2 "a 9000, 0 to 7500, 7500, b 9000, 6000 to 1500, 7500", Wall 5 and the tag listed, the notes "1 door or window hosted by the walls turns with them." and the closed-rooms note, and Rotate and Cancel.
- `04-turn-applied.png`: wall 5 now runs across the plan at y 4500 with the door D02 on it, wall 2 below the building, the tag below them; the fields keep the typed values.
- `05-scale-refused.png`: "Scale 2 walls, 1 opening, 1 room tag by 0.1 about 0, 0": four items (the walls, D02 "offset 3000 to 300" and the tag), the notes, and in a red box "Opening must fit within its host wall." with the Scale button greyed out.
- `06-copy-preview.png`: "Copy 1 wall 3 times, 0, 7000 mm apart": nine items added (Wall 6, 7, 8, the windows W02, W03, W04 and three dimensions), Copy and Cancel; wall 1 is the selection on the plan.
- `07-copy-applied.png`: the plan with the first copy of wall 1 (with its window W02) below the building in the selection colour, "Selected: 3 walls", "Design objects (29)"; the 3D view shows the three copies in a column. At tablet size the toolbar's Undo reads "Undo: add 3 walls, 3 windows and 3 dimensions".
- `08-door-alone-refused.png`: only the door D02 selected and a move of 100,0 asked for: "Nothing would change.", the note "D02 moves with its wall, Wall 5, which is not selected, so it stays where it is.", in red "Nothing selected can be changed on its own. Select the wall that carries it as well.", Move greyed out. The inspector below it shows the door's own fields (tag D02, host wall Wall 5).
- `09-wall-length-after-turn.png`: wall 5 after a 30 degree turn about 1000,1000: the plan draws it diagonally with its door; the inspector fields read Start 5830.127019, 2633.974596, End 2830.127019, 7830.127019 and Wall length mm 6000.
- `runs-red/<viewport>/red-state-*.png` (previous inspector): the plan and an inspector with no Move, rotate, scale or copy section, at the moment each scenario failed.
- `runs-red-length/<viewport>/red-state-length.png`: the same state as capture 09 with the previous display: the Wall length field reads 6000.000000254065 (at tablet size the toolbar's Undo reads "Undo: edit wall").

## Limits (what this does not show)

- Typed values only. There is no picking of a base point and a destination on the plan, no dragging an object or its handles, and no ghost of the result drawn on the plan before Apply (the preview is a list of what changes). Rotation and scaling turn about a typed point or the centre of the selection's box.
- Scaling is uniform only; non-uniform scaling and mirroring are not offered here (the Precision modify tools still mirror a line).
- Copies stay on the level of the originals; copying to another level is not offered.
- Free dimensions that follow the geometry arrive with C-12 part 1 (it needs `model.ts`, held by another chat). Until then a free dimension is fixed numbers: moving the wall it was picked on leaves it where it was, and the preview says so. The engine's handling of references was tested on drafts, not through the saved design or the browser.
- Designs with alteration drafts or issued sets were not driven through a transform; the frozen issued copies are unaffected by construction, but I did not run it.
- The wall quantities are not turn-invariant, which is how the design already counts and not something this change introduced: where two walls meet, the overlap goes to the wall that comes first in plan order (`compareWallsByPlan` in `geometry.ts`), so turning the whole demonstration by 90 degrees changes wall 1's area by -0.066 m2 and wall 5's by +0.216 m2. The takeoff row ids do not change, a move changes no quantity, and the test says so.
- The closed-rooms note looks at the levels of the walls that move or are copied.
- The Undo wording is the design's generic one ("edit 2 walls and room tag" for a move).
- One synthetic design (the demonstration), headless Chromium at two sizes; no paper print.

## Expiry

1 ticked row is newly expired by this branch (`tests/newly-expired.txt`: expired at the branch tip 1, already expired at 07a71cc8d 0):

- **D-07**, pinned at e73ecfd8: `ArchitectInspector.tsx` changed (the mount of the panel and the wall length display).

Three earlier drafts of this branch also expired C-03, C-04, C-09 and R-02, because the tests were first added to `architect.test.ts`, the length helper to `precision.ts` and the panel style to `architect.css`; those three files are exactly as the integration tip has them now. `transforms.test.ts` is a new suite: it has to be listed in `scripts/src-test-files.json` (the chief's file), and `run-src-tests` refuses a manifest that does not list it. The gate numbers above were taken with that one line added to the manifest for the run and the manifest put back from HEAD afterwards.

## Proposed register wording (not applied)

C-08, gap to partial: "Move, rotate (about a typed point or the centre of the selection) and scale (uniform, about the same) and copy (a row of copies, a rectangular array, or copies round a point) work on the selected objects by typed values in the inspector's Move, rotate, scale or copy section, each showing the objects that would change, with where each end was and will be and the closed rooms that would change, before anything changes, and one Undo reverses it. Ids are kept; a copy has new ids, the next free names and tags and new layer ids and starts as new work; a wall takes its doors, windows and hosted dimensions; a door or dimension selected without its wall stays and is named; a scale that would leave a door outside its wall is refused. Takeoff rows keep their ids. Remaining: base and destination points are typed, not picked on the plan; no dragging or handles; no non-uniform scale or mirror; copies stay on their level; free dimensions follow the geometry only once C-12 part 1 lands; not run on designs with alteration drafts or issued sets; one synthetic design in headless Chromium at two sizes."

Code commits 003831c2c, b17d680c9, 242d56494, 403ebb28a and d705dcb01 (replace with your merge commit). Proof: `proof/growth/2026-10-29-c08-transforms/README.md`.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands. The unit command needs `transforms.test.ts` in the manifest only for `run-src-tests`, not for running it directly:

    node --experimental-strip-types --test src/studio/architect/transforms.test.ts src/studio/architect/architect.test.ts src/studio/architect/freeDimensions.test.ts
    node proof/growth/2026-10-29-c08-transforms/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-c08-transforms/tests/newly-expired.mjs 07a71cc8d
    node --experimental-strip-types proof/growth/2026-10-29-c08-transforms/browser/transforms.mjs http://127.0.0.1:8127/
    node --experimental-strip-types proof/growth/2026-10-29-c08-transforms/browser/transforms.mjs http://127.0.0.1:8127/ --expect-red    (with the previous ArchitectInspector.tsx put back: git show 07a71cc8d:src/studio/architect/ArchitectInspector.tsx; restore with git show HEAD:<path>)
    node --experimental-strip-types proof/growth/2026-10-29-c08-transforms/browser/transforms.mjs http://127.0.0.1:8127/ --scenario=length --expect-red --runs=runs-red-length --out=<file>    (with the wall length line of ArchitectInspector.tsx put back to value={distance(w.a, w.b)})

The deliberate-break runner puts the files back from their own bytes; run it on a clean tree and do not run other tests while it works.
