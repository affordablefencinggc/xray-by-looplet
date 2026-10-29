# Naming of new objects: a roof, slab, door, window or grid line drawn after a deletion or a rename takes the first unused name; it no longer repeats "Roof 3", "Slab 3" or grid "B", and a door no longer gets a random mark

Rows: none is ticked or unticked, and no row's wording has to change (no row describes the old rule); a line that could go under C-08's naming sentence is proposed below. The flaw for walls was fixed under R-11 (3e0095725, `unusedWallName` in `model.ts`). The chief asked for the same for roofs, slabs and door and window marks; the grid labels count the same way, so they are fixed in the same change.

Branch `feature/editor-entity-names` (clone `C:\repos\xray-engine-w-editor`), started from the C-12 part 1 tip c5d248f88 as the chief asked, with integration 51e2de37e (wave 12) merged in (75a067f9a, no conflicts). Code commit `e6295c94a`, the only commit of this change that touches source. The C-12 package is `proof/growth/2026-10-29-c12-attached-dimensions/`; the seven re-proofs this delivery carries are `proof/growth/2026-10-29-wave13-reprove-<row>/`.

## What was wrong

The tools named a new object by counting: "Roof N" and "Slab N" from `roofs.length + 1` and `slabs.length + 1`, a door or window mark from the number of that kind (D01, W01), a grid label from the number of lines on its axis (A, B, C for the vertical lines; 1, 2, 3 for the horizontal). After something was deleted the count points at a name that is still taken:

- Roof 2 and Roof 3 drawn, Roof 2 deleted, a third roof: "Roof 3" again (and "Slab 3" the same way). Two objects with one name in the Design objects list, the 3D parts and a revision comparison, which is what R-11 fixed for walls.
- D01, W01, D02 and D01 deleted: the next door is counted as D02, which is taken, so the code chose "D" and a random number: D130 in one run, D183 in another. A different mark each time, out of order with the schedule.
- Vertical grid lines A and B with A deleted: the next vertical line is counted as B, and B is taken.
- A mark was compared with its case: a door renamed "d03" did not stop the tool giving "D03", which the design then refuses ("Door/window tags must be unique", whatever the case).
- After 26 vertical lines the letters ran on into punctuation: "[", then a backslash.

## What changed

`src/studio/architect/entityNames.ts` (new, three functions) and three call sites in `ArchitectWorkspace.tsx` (the import, `completeBoundary` for roofs and slabs, `place` for doors and windows and for grid lines; 4 insertions and 12 deletions there). The rule is R-11's: count up from the number of its kind and stop at the first name that nothing carries.

- `unusedBoundaryName(p, "roof" | "slab")`: "Roof N" or "Slab N". Every wall, slab and roof name counts as taken, so a slab someone renamed "Roof 2" is not repeated by a roof.
- `unusedOpeningTag(p, "door" | "window")`: "D01" or "W01", two digits, counted per kind, the first mark no door or window carries, compared without regard to case as `validateProject` requires. No random fallback.
- `unusedGridLabel(p, "x" | "y")`: A, B, C, ... (AA after Z) for the vertical lines, 1, 2, 3, ... for the horizontal ones; the first from the number of lines on that axis that no grid line carries.

Without a deletion or a rename the numbering is exactly what it was: Roof 2, Roof 3 after the demonstration's "Main roof"; D01, D02; W01; A, B, C; 1, 2, 3.

Files that did not change: `model.ts` and `newWall` (R-11's), `transforms.ts` (a copy already takes the next free name, by its own rule), `geometry.ts`. Keyboard placement (U-05) goes through the same `place()`.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests, red first | `src/studio/architect/entityNames.test.ts` (new suite, 8 tests), `tests/red-first.tap` | The tests were written first and run against the old rules, moved unchanged into the new module: 8 of 8 red, each for the reason named (Roof 4 where Roof 5 was needed, Slab 4 for Slab 5, Roof 2 where Roof 3, a thrown "a new mark must not be chosen at random", D03 where D04, B for C, "[" for AA, and the workspace still counting). With the rule written: 8 of 8 pass. |
| Deliberate breaks | `tests/red-mutations.mjs`, `.json`, `.out.txt` | 13 of 13 faults, each in one place, turn at least one of the 8 tests red (the fewest failing: 1, the most: 3); restored 8 of 8. List below. |
| Browser, green | `browser/new-element-names.mjs`, `.json` | desktop-1280x800 and tablet-834x1112, headless Chromium, real pointer events, each scenario from a freshly loaded demonstration design: roofs 11 checks, slabs 11, marks 10, grids 10 at each size; 0 browser errors; 8 captures; run on e6295c94a with a clean tracked tree. |
| Browser, red | `browser/new-element-names.red.json` | the previous `ArchitectWorkspace.tsx` put back (from 75a067f9a): 8 of 8 scenario runs fail, each at the check that names the repeat: Roof 3 again, Slab 3 again, a random mark, B again; 8 captures in `runs-red/`. |
| Gates | `tests/gates.txt` | the 16 suites 185 of 185; `run-src-tests` 5404 tests, 5403 pass, 0 fail, 1 skipped (with the new suite listed for the run); `tsc --noEmit` exit 0; `npm run build` exit 0; planning suites 34 of 34; expiry check run. |
| Expiry | `tests/newly-expired.mjs`, `.txt`, `newly-expired-over-c12.txt` | 0 ticked rows newly expired by the naming fix on top of C-12. Against integration 51e2de37e the branch expires the seven rows C-12 expires: C-03, C-04, C-09, C-14, T-07, T-12, D-07 (all re-run in the wave 13 packages). |

The new suite has to be listed in `scripts/src-test-files.json` (the chief registers it at merge): `src/studio/architect/entityNames.test.ts`. The gate run added the line for its own run and put the manifest back from HEAD.

The 13 deliberate breaks: a new roof or slab named by counting only; a name checked against the same kind only (so a slab renamed like a roof is repeated); the numbering started at 1; a new door or window marked by counting only; a taken mark replaced by a random one; marks compared with their case; doors and windows counted together; a grid line labelled by counting only; grid letters running on into punctuation after Z; the two axes swapping their kinds of label; and the three call sites in `ArchitectWorkspace.tsx` each put back to the old counting (caught by the suite's check of the workspace source; the browser red run covers their behaviour).

### The scenarios

- **roofs.** Two roofs are drawn with the Roof tool by clicking four corners and the first corner again (Roof 2, Roof 3; the inspector's Roof name shows each), Roof 2 is picked in the Design objects list and deleted, a third roof is drawn: it is Roof 4. The list shows Main roof, Roof 3 and Roof 4, each once.
- **slabs.** The same with the Slab tool: Slab 2, Slab 3, delete Slab 2, then Slab 4.
- **marks.** D01 is deleted from the list; a door placed on the east wall with the Door tool is D03 (not D02, which D02 holds, and not a random mark); a window placed with the Window tool is W02. The inspector's Opening tag shows D03; the saved design validates and no two marks match whatever their case; the plan prints D03 and W02 beside their openings.
- **grids.** Grid lines A and 1 are deleted; the next vertical line (Grid tool, the default axis, clicked at x 3000) is C, and the next horizontal one (axis set to "Horizontal / numeric", clicked at y 4500) is 3.

### Captures (every one opened and described)

- `runs/<viewport>/01-roofs-named.png`: the Design objects list after Roof 2 was deleted and a third roof drawn: Ground slab, Main roof, Roof 3, Roof 4 (selected), Grid A, B, 1, 2, STUDIO, WORKSHOP; each name once; status line "Selected: 1 roof". At tablet size the toolbar shows "Undo: add roof" and the list reads 22 objects.
- `runs/<viewport>/02-slabs-named.png`: the plan with the two new slabs outlined (Slab 3 in grey with its label, Slab 4 selected in red below it) and the list Ground slab, Slab 3, Slab 4 (selected), Main roof; status "Selected: 1 slab". At tablet size the inspector shows Slab name Slab 4 (thickness 150, material Concrete).
- `runs/<viewport>/03-marks-named.png`: the plan with the door D03 (selected, red swing) and the window W02 on the east wall below it, beside W01 and D02; the list W01, D02, D03 (selected), W02, Ground slab, Main roof; status "Selected: 1 opening". At tablet size Undo reads "Undo: add window".
- `runs/<viewport>/04-grids-named.png`: the plan with grid line C (selected, red marker above the plan at x 3000) and line 3 (left margin at y 4500) beside the design's B and 2; the list Grid B, Grid 2, Grid C (selected), Grid 3; status "Selected: 1 grid line". At tablet size the inspector reads Grid label C, Grid position mm 3000.
- `runs-red/<viewport>/red-state-*.png`: the previous workspace file at the failing check. roofs: the second roof called Roof 3 is selected, its Roof name reads Roof 3 (at tablet size the list shows Roof 3 twice); slabs: Slab name Slab 3 for the new slab, the existing Slab 3 on the plan above it; marks: the new door's mark is D130 at desktop size and D183 at tablet size, on the plan, in the list (desktop) and in the Opening tag field (tablet); grids: the new line at x 3000 is labelled B, beside the design's own B.

## Limits (what this does not show)

- The rule counts up from the number of its kind and does not fill a gap: with Roof 1 deleted and Roof 2, Roof 3 left, the next is Roof 4, not Roof 1. That is R-11's rule for walls, kept so the tools agree. A name someone typed that looks like a counted one is respected: it is simply taken.
- Names are only guaranteed different at the moment the tool creates the object. Renaming a roof, slab or grid line to an existing name in the inspector is still allowed (the design requires unique marks, so a door or window cannot be).
- Other creators were not changed: a copy has its own next-free rule in `transforms.ts`; the assistant's operations (`architectBridge.ts`) store the name or mark they are given, and what a request without a name falls back to was not checked; the AI layout proposals use their own scheme (D-AI-1); DXF import was not checked.
- Roofs and slabs were drawn as rectangles with ortho tracking on; other shapes go through the same `completeBoundary` and the same name function. Typed (Exact entry) placement of a door, a window or a grid line goes through `place()` too but was not driven here.
- One synthetic design (the demonstration), headless Chromium at two sizes; no paper print.

## Expiry

The six rows that list `ArchitectWorkspace.tsx` (C-03, C-04, C-09, C-14, T-07, T-12) are the rows C-12 expires already (see its package); this change touches no other file a ticked row lists, so it expires nothing more (`tests/newly-expired-over-c12.txt`: newly expired by this change on top of c5d248f88: 0). The new module, the test and the proof are new files. All seven rows (those six and D-07) are re-run on this tip in the wave 13 packages, each with the pin line to paste.

## Proposed register wording (not applied)

No row needs it. If a line is wanted, it fits C-08's naming sentence: "The Roof, Slab, Door, Window and Grid tools give a new object the first unused name or mark, the rule a copy already follows (e6295c94a)." The C-12 wording is in `proof/growth/2026-10-29-c12-attached-dimensions/README.md`.

## Reproduce

From the clone, with its dev server on 8127 (`PATH=$PWD/node_modules/.bin:$PATH node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/architect/entityNames.test.ts
    node proof/growth/2026-10-29-new-element-names/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-new-element-names/tests/newly-expired.mjs 51e2de37e
    node --experimental-strip-types proof/growth/2026-10-29-new-element-names/browser/new-element-names.mjs http://127.0.0.1:8127/
    node --experimental-strip-types proof/growth/2026-10-29-new-element-names/browser/new-element-names.mjs http://127.0.0.1:8127/ --expect-red    (with the previous workspace file put back: git show 75a067f9a:src/studio/architect/ArchitectWorkspace.tsx > src/studio/architect/ArchitectWorkspace.tsx; restore it from HEAD afterwards)

The deliberate-break runner puts the files back from their own bytes; run it on a clean tree and do not run other tests while it works.
