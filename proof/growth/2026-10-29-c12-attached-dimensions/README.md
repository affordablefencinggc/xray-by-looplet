# C-12 part 1: a free dimension picked on the end of a wall or line, the centre of a circle or arc, or the end of an arc follows it, so its reading changes when that geometry is edited

Rows: C-12 (Dimensions, leaders and text: "Annotation values update and plot legibly at scale"), partial in the register. This delivery keeps it partial and names what is still missing below; no row is ticked or unticked here and the register is not edited.

Branch `feature/editor-attached-dimensions` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 0c23bdb0b and brought up to bdf0a98ce (wave 11, with C-08 and U-05) by the merge 9f7f1eef4. The module `dimensionAnchors.ts` and its four tests were delivered earlier inside the C-08 branch (003831c2c, merged in wave 11); this branch uses it. Commits against bdf0a98ce: ce67b548e (the feature and its design tests), 1a673fdf3 (the issued-drawing test), 378286fd8 (two tests that combine C-12 with the transforms of C-08) and the commit of this proof package. `model.ts` is changed in three hunks only, with the chief's go-ahead ("disjoint hunks, chief-approved" on the board); `newWall` is untouched.

## What was missing

The Free dimension tool (the first slice of C-12) stored two fixed points. A person who dimensioned the length of a wall and then changed the wall (typed another end, moved it, turned it, ran the assistant) was left with a dimension reading the old length: the number on the sheet no longer matched the drawing, and nothing said so.

## What changed

**Picking an end that follows.** When the Free dimension tool is clicked on the end of a wall or a reference line, the centre of a circle or an arc, or the end of an arc (the plan's endpoint and centre snaps put the click exactly there; a point within 0.01 mm of the end counts), the dimension keeps a reference to that element and that end, next to its two points. The match looks at walls first, then lines, circles and arcs, on the dimension's own level only. A point on empty paper, or anywhere else on an element, stays a fixed number as before.

**The reading follows.** Validating a design (`validateProject`) first re-reads each following end from its element and then checks the dimension as before. Every edit made in the editor ends in `revise`, which validates; so do the transforms of C-08, the assistant's drafts (`architectBridge.ts`) and the opening of a saved or imported design. So typing a wall's End X in the inspector, moving the wall with the Move panel, undoing and reloading the saved design all end with the dimension reading the wall as it now is. The stored points are the followed ones, so the drawn text, the PDF and the takeoff see one number.

**Said in words.** The inspector of a free dimension says what each end follows ("Point A follows the start of Wall 1; point B follows the end of Wall 1. The reading changes when that geometry changes.") or that both points are fixed numbers. "Stop following the drawing" keeps the points where they are and drops the references, and one Undo gives them back.

**Deleting.** Deleting an element takes the dimensions that follow it, never a dimension that follows something else. The wall delete confirmation counts them with the dimensions the wall hosts ("This also removes 1 hosted window and 2 dimensions."); deleting a reference line, circle or arc that has followers asks first and says how many; the batch delete and its preview list them. One Undo brings everything back with the references intact.

**Refusals.** An edit that would leave a following dimension shorter than 1 mm is refused in words and the design is unchanged. A reference to an element that is not in the design, is on another level, or has no such end is refused with a message when the design is validated.

**Issued drawings.** A drawing recreated from a saved issue keeps the following dimension at the reading it was issued with, although the live wall has moved since (unit test).

**With C-08.** A following dimension is moved, turned or scaled together with its element and is not moved on its own when only the dimension is selected; a copy of a wall and its dimension follows the copy (two tests in `transforms.test.ts`).

Files: `model.ts` (the optional `aRef` and `bRef` of a free dimension, `followAnchors(p)` in `validateProject`, the delete cascade), `dimensionAnchors.ts` (the module), `ArchitectWorkspace.tsx` (the references taken when the dimension is placed; the delete confirmation for a line, circle or arc), `ArchitectInspector.tsx` (the note and the Stop button), `batchEdit.ts` (the batch delete, and the preview of a changed point), `editingFeedback.ts` (the wall delete count). Old designs load unchanged: both references are optional.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/architect/freeDimensions.test.ts` (15 tests: 4 for the module, 10 for the design, 1 older), `transforms.test.ts` (16, two of them with C-12) | 177 of 177 pass on the 15 suites of the gate (`tests/gates.txt`). |
| Deliberate breaks | `tests/red-mutations.mjs`, `.json`, `.out.txt` | 15 of 15 faults, each in one place, turn at least one of the 31 tests red (the fewest failing: 1, the most: 9); restored 31 of 31. List below. |
| Browser, green | `browser/attached-dimensions.mjs`, `.json` | desktop-1280x800 and tablet-834x1112, headless Chromium, real pointer and keyboard events, each scenario from a freshly loaded demonstration design: follow 11 checks, delete 11, stop 6, fixed 5, moved 7 at each size; 0 browser errors; 14 captures; run on 378286fd8 with a clean tracked tree. |
| Browser, red | `browser/attached-dimensions.red.json` | the five source files put back from bdf0a98ce (`model.ts`, `ArchitectWorkspace.tsx`, `ArchitectInspector.tsx`, `batchEdit.ts`, `editingFeedback.ts`): 10 of 10 scenario runs fail, each at the first check that needs a reference; 10 captures in `runs-red/`. |
| Gates | `tests/gates.txt` | `run-src-tests` 5374 tests, 5373 pass, 0 fail, 1 skipped (nothing to add to the manifest); `tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34; expiry check run. |
| Expiry | `tests/newly-expired.mjs`, `.txt` | 7 ticked rows newly expired by this branch against bdf0a98ce: C-03, C-04, C-09, C-14, T-07, T-12 (all list `ArchitectWorkspace.tsx`) and D-07 (`ArchitectInspector.tsx`). |

The 15 deliberate breaks: a curve's end read at its start angle; a 0.6 mm tolerance for matching an end; matching an end on any level; a reference to an element on another level, or to one that is not in the design, ignored; only the first end of a dimension followed; "Stop following" leaving the second reference; the dimensions that follow an element found by their first end only; the design not following at all when it is validated; deleting an element leaving the dimensions that follow it; the stored dimension losing its second reference; the batch delete leaving the followers; a transform moving a follower on its own although its element is not selected; a copy of a wall and its dimension still following the original wall; the wall delete count missing the followers.

### The scenarios

- **follow.** The Free dimension tool is clicked on the two ends of wall 1. The stored dimension has a reference to the start and one to the end of wall 1; the inspector says so; the plan reads 9000. The wall's End X is typed as 9500 and the dimension reads 9500; its Start Y is typed as 500 and it reads 9513 (the wall's own length is 9513.149). The saved design, read back from storage, validates and still follows. One Undo gives 9500 back.
- **delete.** Deleting wall 1 asks first and says it takes 1 hosted window and 2 dimensions (the one it hosts and the one that follows it); Cancel changes nothing; Confirm removes them and nothing else; one Undo brings all of it back with the reference intact. A reference line with a dimension on its ends asks the same and takes the dimension.
- **stop.** "Stop following the drawing" keeps the points and drops the references; the next edit of the wall leaves the dimension at 9000; one Undo gives the references back.
- **fixed.** A dimension placed on empty paper has fixed points, says so, and does not move when the wall next to it does.
- **moved.** The Move panel of C-08 moves wall 1 down 500 mm: the preview lists the wall and the dimension that follows it, Apply moves both, the dimension still reads 9000, one Undo gives both back.

### Captures (every one opened and described)

Each viewport has seven in `runs/<viewport>/`; the red runs keep one `red-state-*` capture per failed scenario in `runs-red/<viewport>/`.

- `01-attached-dimension.png`: the free dimension just placed on wall 1, selected (red) across the top of the studio and reading 9000; the inspector reads "Free dimension: 9000 mm between its two picked points. Point A follows the start of Wall 1; point B follows the end of Wall 1. The reading changes when that geometry changes.", with the Stop following the drawing button, the offset 650 and Delete selected element. At tablet size the toolbar shows the Free dimension tool active and Undo reads "Undo: add free dimension".
- `02-dimension-follows-the-wall.png`: wall 1 after End X 9500 and Start Y 500 were typed (inspector: Revision 3, Wall length mm 9513.149): the wall rises to the right and the free dimension runs along it reading 9513, as does the wall's own dimension. At tablet size Undo reads "Undo: edit wall and free dimension".
- `03-delete-wall-asks.png`: "Review design change. Delete Wall 1? This also removes 1 hosted window and 2 dimensions. The room boundary or area on this level will also change. Undo remains available. Continue?" with Cancel change and Confirm design change.
- `04-stopped-following.png`: after Stop following the drawing: the inspector reads "Both points are fixed numbers, so the reading does not change when the drawing does. A dimension placed on the end of a wall or a line, or the centre of a circle, follows it." and the Stop button is gone; the dimension still reads 9000. At tablet size Undo reads "Undo: edit free dimension".
- `05-fixed-dimension.png`: a 3000 mm dimension placed on empty paper inside the studio, with the same "fixed numbers" text.
- `06-move-wall-with-its-dimension.png`: the Move panel with 0,500 typed: "Move 1 wall by 0, 500 mm. 2 items will change. Nothing has changed yet." listing Wall 1 and the Free dimension (a 0, 0 to 0, 500 and b 9000, 0 to 9000, 500 for each) and "The areas of the closed rooms on Ground change.", with Move and Cancel. The plan still shows the wall where it was.
- `07-wall-and-dimension-moved.png`: after Move: wall 1 at Start Y 500 and End Y 500, length 9000; the plan shows the wall and its dimension 500 mm lower, the dimension still reading 9000. At tablet size Undo reads "Undo: edit wall and free dimension".
- `runs-red/<viewport>/red-state-*.png`: the plan and inspector of the previous code at the moment each scenario failed. The free dimension is drawn and selected, but its inspector has no "follows" note, no "fixed numbers" text and no Stop button (in `red-state-stop` the inspector is scrolled to the Design objects list with the free dimension selected).

## Limits (what this does not show)

- Only the ends the model stores follow: the two ends of a wall or a reference line, the centre of a circle or an arc, the two ends of an arc. A point picked on a room tag, a grid line, a door or window edge, the middle of a wall, an intersection or a slab or roof corner stays a fixed number.
- Where two walls meet, the dimension follows the first wall (in design order) whose end is there. Deleting that wall deletes the dimension although the corner still exists with the other wall; the confirmation says so by counting it.
- An end cannot be re-attached or dragged afterwards; the way to change what it follows is to delete the dimension and place another, or to use Stop following to make it fixed.
- This is the linear free dimension only. The rest of the row is still missing: aligned, horizontal and vertical dimension types, angular and radial or diameter dimensions, leaders and placed text. The register row stays partial.
- Typed placement of the two points (Exact entry) goes through the same code as a click but was not driven here; the assistant, the DXF import and alteration drafts were not run through a following dimension in the browser (the validation they pass through is covered by the unit tests); the issued-drawing case is a unit test, not a browser run.
- The wall quantities are not turn-invariant, which is how the design already counts (see the C-08 README); it does not change a dimension's reading.
- One synthetic design (the demonstration), headless Chromium at two sizes; no paper print and no PDF compared with the screen for a following dimension.

## Expiry

7 ticked rows are newly expired by this branch (`tests/newly-expired.txt`: expired at the branch tip 7, already expired at bdf0a98ce 0). The code and the tests behave as the proof shows; it is the rows' own proof that is no longer current:

- **C-03, C-04, C-09, C-14, T-07, T-12**, each pinned at 36ca2052: `ArchitectWorkspace.tsx` changed (the references taken when a free dimension is placed, the delete confirmation for a line, circle or arc).
- **D-07**, pinned at 36ca2052: `ArchitectInspector.tsx` changed (the note and the Stop button).

Where the change could go in a new file it did (the module, the tests, the proof). `model.ts`, `batchEdit.ts` and `editingFeedback.ts` change too; no ticked row that was current at bdf0a98ce lists them.

## Proposed register wording (not applied)

C-12 stays partial. Add after the existing text: "A free dimension picked on the end of a wall or a reference line, the centre of a circle or an arc, or the end of an arc follows it: the reading is re-read from the element whenever the design is validated, so typing the wall's end, moving it, undoing and reloading all leave the dimension at the wall's current length; the inspector says what each end follows and Stop following the drawing makes it fixed; deleting the element takes the dimensions that follow it (the confirmation counts them) and one Undo restores them; a drawing recreated from a saved issue keeps the issued reading; the transforms of C-08 move a following dimension with its element. Code commits ce67b548e, 1a673fdf3, 378286fd8 (replace with your merge commit). Proof: `proof/growth/2026-10-29-c12-attached-dimensions/README.md`. Remaining: aligned, horizontal, vertical, angular and radial dimensions, leaders and placed text; following for points other than wall and line ends and circle and arc centres and ends; no re-attaching or dragging an end; not driven through typed placement, the assistant, DXF import or alteration drafts in the browser."

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/architect/freeDimensions.test.ts src/studio/architect/transforms.test.ts
    node proof/growth/2026-10-29-c12-attached-dimensions/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-c12-attached-dimensions/tests/newly-expired.mjs bdf0a98ce
    node --experimental-strip-types proof/growth/2026-10-29-c12-attached-dimensions/browser/attached-dimensions.mjs http://127.0.0.1:8127/
    node --experimental-strip-types proof/growth/2026-10-29-c12-attached-dimensions/browser/attached-dimensions.mjs http://127.0.0.1:8127/ --expect-red    (with the five previous files put back: git show bdf0a98ce:<path> > <path> for model.ts, ArchitectWorkspace.tsx, ArchitectInspector.tsx, batchEdit.ts and editingFeedback.ts; restore them from HEAD afterwards)

The deliberate-break runner puts the files back from their own bytes; run it on a clean tree and do not run other tests while it works.
