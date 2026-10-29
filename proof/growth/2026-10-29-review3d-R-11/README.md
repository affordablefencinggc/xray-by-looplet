# R-11 Design options and comparisons: an option made in Design, compared in 3D (w-services, 2026-10-29)

Acceptance: "Alternative model changes are inspectable against baseline."

Base: integration e36bd114, branch `feature/review3d-rows`. The comparison is codex-b's Topic 3 work (`src/studio/modelComparison.ts`,
`src/studio/ModelReviewControls.tsx`), merged in b38cd18c. Codex-b's run (proof/growth/2026-10-28-review-3d-review) changed the model with a
script step (`setDesignedBuilding`). This package makes the alternative with the Design workspace's own controls and found two defects on the
way, both fixed here.

## Code in this package

- `d7d17442b` `src/studio/architect/model.ts`: a new wall was named "Wall " + (number of walls + 1), so a wall drawn after a deletion repeated
  an existing name (the first run drew "Wall 5" next to the existing Wall 5; the Design objects list and the comparison both showed two
  "Wall 5"). It now takes the first "Wall N" from that number up that no wall uses. Test (in `src/studio/architect/designedScene.test.ts`,
  already registered): delete Wall 2 of the demonstration design, draw a wall, it is "Wall 6"; a renamed "Wall 7" is skipped too; the new
  wall's 3D parts are the only ones called Wall 6; with no deletion the numbering is unchanged (Wall 1, 2, 3).
  - `tests/red-before-code.log`: red before the fix ('Wall 5' !== 'Wall 6').
  - `tests/red-break-name-check.diff` / `.log`: the check broken on purpose (it looks for "Wall6", without the space): red again.
  - `tests/green.log`: 9 of 9 pass. All architect suites (497 tests) pass with it.
- `e36e1d670` `src/studio/ModelReviewControls.tsx`: at desktop 1280x800 the Baseline revision list kept the width of its longest option, so
  it ran under "Compare with current" and past the window's right edge (`tests/red-before-layout-fix/desktop-1280x800-01-baseline-saved.png`:
  the list from x 914 to 1310 in a 1280 px window, the button on top of it at x 1106 to 1247). The list now shrinks to its column
  (`w-full min-w-0`, label `min-w-0`). The browser check measures both boxes: `tests/red-before-layout-fix.json` / `.log` is the run before
  the fix (desktop fails at that check, tablet passes); after the fix the list is x 914 to 1098 and the button x 1106 to 1247.

No register row names either file, so no ticked row expires through them.

## The journey (browser/r11-design-option.mjs)

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131, real clicks, typing and pointer
clicks on the plan.

1. The demonstration design is shown in the 3D viewer and saved as the baseline "Option A" in Model revision comparison.
2. In Design, with the UI: Wall 2 is chosen in Design objects and deleted with "Delete selected wall"; the app's review dialog ("Delete Wall 2?
   This also removes 1 dimension. The room boundary or area on this level will also change. Undo remains available. Continue?") is confirmed;
   Wall 3 is chosen and its "Wall height mm" field typed from 2700 to 3000; the W key picks the Wall tool and two clicks on the plan draw a new
   wall. The saved design (read only) must then have one new wall with a name no other wall has, no Wall 2, and Wall 3 at 3000 mm.
3. The design is shown in 3D again and compared with Option A. Every added row must be the new wall's (its stable ID and its own name), the
   deleted wall must be listed as removed and the raised wall as changed, each by stable ID and name. The roof is turned off with the viewer's
   Roof button, then "Highlight in model" on the added wall must select that part (the canvas's `data-selected-part`) and change the drawn
   pixels.

There is no button that puts a Design into the 3D viewer; as in walk-lib's openDesignInVisualise, the harness calls the app's own
`show_design_in_model` function (the assistant tool) for that one step.

## Runs

- Green, code commit e36e1d670, clean source tree: `browser/r11-green.json`, `r11-green.log`. PASS at both sizes, no browser errors.
  At each size: "Compared with Option A: 3 added, 1 removed, 2 changed, 12 unchanged". Added: Wall 6's Brickwork, Plasterboard and Stud
  assembly parts (one wall, three layer parts). Removed: Wall 2's Brickwork. Changed: Wall 3's Brickwork (raised) and Wall 1's Brickwork.
  Highlight: the drawn model's pixel hash changes (desktop 564696663 to 29802097; tablet 973997785 to 721811985).
- Why Wall 1 is changed: `checks/why-wall-1-changed.ts` / `.log` builds the demonstration design's 3D scene before and after deleting Wall 2
  with the model's own `removeEntity`. Wall 1's stored record is unchanged, but its brick part ended in a mitred corner with Wall 2 (x 8970 and
  9080 mm) and now ends square at 9000 mm. Its geometry did change, so listing it is correct.
- Expected red: `red-break-geometry-ignored.diff` makes `diffModelRevisions` call an object changed only when its label changes (geometry
  ignored); restored afterwards. `browser/r11-red.json`, `r11-red.log`: RED-AS-EXPECTED, both sizes fail at "the raised wall is listed as
  changed"; `runs-red/tablet-834x1112/03-compared-with-option-a.png` shows "0 changed, 14 unchanged".
- After these runs the harness's three em dash literals were replaced by an ASCII constant (`String.fromCharCode(0x2014)`) to keep the
  proof text ASCII; the strings compared are the same. It is re-run on the final branch code with the other R rows.
- Captures read: all ten in `runs/` (01 baseline saved, 02 design edited, 03 compared, 04 roof off with nothing highlighted, 05 the added
  wall highlighted, at both sizes), `runs-red/tablet-834x1112/03-compared-with-option-a.png`, and the before-fix desktop capture.
  `runs/desktop-1280x800/04-05-highlight-crop-derived.png` is a crop of captures 04 and 05 side by side (made with Pillow, not a browser
  capture): the new inside wall in the left room turns from tan to teal when highlighted, and the right end of the building has no wall.

## Delivery re-run on integration

This package is delivered on its own branch `feature/review3d-r11` (integration 07a71cc8d plus the two fixes and this package, cherry-picked;
code commits there 3e0095725 and 41d86299e). Re-run there at 22a812413, clean source tree, fresh dev server: PASS at both sizes
(`browser/r11-green.json`, `r11-green.log`): Wall 6's three parts added, Wall 2 removed, Wall 3 and Wall 1 changed, the baseline list and
Compare button side by side, the highlight changes the drawn pixels. All ten captures read again and the derived crop regenerated from them.
Gates on that branch (`tests/delivery-gates.log`): 5331 tests, 5330 pass, 0 fail, 1 skipped; tsc clean; proof expiry 15 of 15 verified rows
current, 45 of 45 ticked register rows current.

## Limits

- The design is put into the 3D viewer by the app's `show_design_in_model` function, not a button (none exists).
- One option against one baseline on the bundled demonstration design; the reconstruction and the plan trace were not compared in this run.
- Revisions are local to this browser (20 records, 4 MB); signatures are comparison hints, not a cryptographic integrity guarantee (the panel
  says so).
- At desktop the closed Baseline revision list now shows the start of its text ("Option A . 4616fb9c9c..."); the full text is in the list.
- At tablet the highlighted wall is small and partly under the viewer's toolbars; the Drawing evidence panel below names it ("Wall 6 -
  Brickwork").
- The same count-based naming is still used for new roofs, slabs and door/window marks in `src/studio/architect/ArchitectWorkspace.tsx` (claimed
  by w-quality, not changed here): after a deletion a new one can repeat an existing name or mark.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes (`browser/r11-green.json`, `r11-green.log`): Wall 6's three parts added, Wall 2 removed, Wall 3 and Wall 1
changed, the baseline list beside its Compare button, the highlight changes the drawn pixels. Captures read again; the derived crop
regenerated.

## Proposed register wording (R-11)

partial, proposed for the chief's decision on verified. "On the bundled demonstration design at desktop 1280x800 and tablet 834x1112: the
design is saved as baseline Option A in the 3D viewer's Model revision comparison; in Design a wall is deleted (its review dialog confirmed),
another raised to 3000 mm by typing and a new wall drawn with two clicks; compared with Option A, the new wall's three layer parts are listed
as added under its own name and stable ID, the deleted wall as removed, the raised wall as changed (and the wall whose corner with the deleted
wall was re-formed), and Highlight in model selects the added wall with the roof off. Red when the comparison ignores geometry. Fixed on the
way: a wall drawn after a deletion repeated an existing name; the baseline list ran under its Compare button at desktop. Code:
src/studio/modelComparison.ts, src/studio/ModelReviewControls.tsx, src/studio/architect/model.ts; commits d7d17442b, e36e1d670. Proof:
proof/growth/2026-10-29-review3d-R-11/README.md. Limits: the design is shown in 3D by the app's own function (no button); local revisions
only; one option on the demonstration design."
