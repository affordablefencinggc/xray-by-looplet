# Q-04 Model geometry validation: the second slice (2026-10-27, worker w-quality)

Branch `feature/quality-model-check` in `C:\repos\xray-engine-w-quality`, branched from `codex/automatic-live-plan-trace-20261017` at 532cc6a4.
Code commits: `57fd484d` (the check, the panel, the tests), `7dee23bb`, `6c3f2283` and `a1e0d540` (more tests and one wording fix). Evidence is committed after them.
Nothing here is ticked and the register was not edited. Jev review is pending and no approval is claimed. Development browser only: no production, native or hardware claim.

## The named remaining boundary (from the register row)

1. "This is not a solid-geometry validator. There is no B-rep in the app, so invalid solids, non-manifold edges and missing faces on an imported model (DXF, IFC) are not detected, and the check looks only at the saved architectural design."
2. "The open-room test is necessary, not sufficient: a room passes if some wall lies to its east, west, north and south, which does not prove the walls form a closed loop. A room open at a corner can pass."

## What was wrong (measured on synthetic designs with the app's own geometry)

- **A room open at a corner passed.** Four walls of 110 mm, the south wall stopping 100 mm short of the west wall: `rooms()` (the app's own room finder) returns no room, so the app has no floor area for it, and the old check reported nothing. At a 50 mm gap the walls overlap and `rooms()` finds the room (19.02 m2), which is also correct.
- **The duplicate-wall message was false.** It said the wall "area and cost count twice". Measured: `designQuantities` gives 13.50 m2 for the first wall and 0.00 m2 for the second (the second is already occupied). What does double is the exports: the IFC lists two `IFCWALL` entities (one without the copy) and the DXF draws two wall outlines (one without). The overlap message said "the length is counted twice", which is false for the same reason (the overlapped 2000 mm is taken out of the second wall: 8.10 m2, not 13.50).
- **Two overlapping slabs are counted twice and nothing said so.** Slab A 5000 x 4000 and slab B 3000..8000: the design quantities list 20 m2 and 20 m2 for 32 m2 of floor (8 m2 counted twice).
- **A design the loader refuses was explained in three words.** A slab that crosses itself gave only "Boundary crosses itself." The panel said it could not read the design and nothing more.

## What changed

`src/studio/architect/modelCheck.ts` (check), `src/studio/ModelCheckPanel.tsx` (panel), `src/studio/architect/modelCheck.test.ts` (24 tests). Each finding names the elements in words and gives the measured numbers (also on `issue.numbers`).

- `room-not-enclosed` (new): the tag must lie inside a closed space of the union of the wall footprints, the app's own definition. The four-direction test stays as the first, plain explanation ("no wall to its east"). A break is named with its coordinates and distances, for example: `wall "Wall 1" ends at (0, 0) mm, 250 mm from the centre line of wall "Wall 4" (170 mm clear of its face)`. Gaps smaller than half the wall thickness are closed by the walls and are not reported; a corner that overshoots is not reported; a gap inside a closed box is not reported.
- `room-tag-in-wall` (new), `room-no-floor` (new: only when the design draws slabs at all, and a slab counts if its top is within 300 mm of the room's level), `overlapping-slabs` (new: overlap m2, the two listed areas and the area they cover), `overlapping-roofs` (new: same level and height, overlap in plan), `wall-no-material` (new: only void layers).
- `duplicate-wall` and `overlapping-walls` (corrected): "The design quantities count 16.08 m2 for "Wall 2" and 0.00 m2 for "Wall copy", but the DXF and IFC exports contain both walls in full, so a program reading those files adds 32.40 m2 of wall face where 16.20 m2 is drawn." The quantity figures are read from `designQuantities` when the check runs, and the unit tests assert that claim against `designQuantities`, `exportIfc` and `exportDxf`, so the message cannot drift from what the app does.
- `explainRefusedDesign` (new): reads the stored text of a design the loader refuses and lists every problem it can find, by element, with numbers (slab edges that cross and where, an opening outside its wall with where it runs and how long the wall is, a duplicate identity, a re-entrant roof, and so on), then the loader's own rule by path for anything else. The panel shows them, and the stored bytes are not touched.
- The panel only re-runs the check when the stored text changed (it polled and recomputed every two seconds before).

## Evidence

- Unit: `gates/unit-modelcheck.log` (24/24). Break-on-purpose: `gates/mutations.json`, 14 edits to `modelCheck.ts`, each turned at least one test red, file restored after each (closed-loop test off: 2 red; old "counts twice" claim restored: 3 red; slab overlap off: 1; room-no-floor nagging a design with no slabs: 7 red; refusal findings off: 1 to 2 red).
- Browser, headless Chromium, real clicks, fresh profile per size, desktop 1280x800 and tablet 834x1112: `browser/model-check.mjs`; green result `browser/model-check.json` (PASS, 24 checks, 6 captures, 0 browser errors, source commit 6c3f2283, `source.changes` empty).
  1. no design saved: "nothing to check".
  2. Design > Architectural workspace > Load demonstration, then Checks > Review issues: "No problems found in 5 walls and 2 rooms. Also checked: 1 slab and 1 roof." (`runs/*/01-sound-design-no-problems.png`).
  3. The stored design is damaged in ways the loader accepts (the harness writes the stored design the way a bad import or a slip would; the loader accepts all of it): west wall stops 250 mm short, east wall drawn twice, a wall along the partition for 3000 mm, a patio slab overlapping the ground slab, the ground slab shortened so it no longer reaches the workshop. The panel says "5 problems found in 7 walls and 2 rooms" and lists them (`runs/*/02-five-problems-explained.png`). I read both captures: the five findings are in view in full at both sizes, the numbers are the ones above, and nothing is cut off.
  4. The damage is taken away: "No problems found" again.
  5. A slab that crosses itself is stored (the loader refuses it): the panel says it could not be read and is preserved, and lists "The slab "Ground slab" crosses itself: edge 1 (0, 0)-(9000, 6000) crosses edge 3 (9000, 0)-(0, 4000) at about (3600, 2400)." The stored bytes are equal before and after (`runs/*/03-refused-design-explained.png`).
- Red runs (expected to fail, each failed at both viewports, each with a capture of the state at the failing check in `runs-red-*/*/99-state-at-the-failing-check.png`, all read):
  - `browser/model-check-red-no-closed-loop.json`: the closed-loop test switched off in the code; the panel shows 4 problems and the STUDIO room is missing.
  - `browser/model-check-red-old-claim.json`: the old claim put back; the panel says "Its wall area and cost count twice." with no numbers.
  - `browser/model-check-red-no-refusal-explanation.json`: the refusal findings switched off; the panel shows only "The loader refused the design: Boundary crosses itself."
- Gates: `gates/gates.txt`.

## Limits

- Not a solid-geometry validator and not claimed to be. The app holds no B-rep and imports no solid model: DXF import reads lines and polylines into the authored design (which this check then covers once saved), IFC is export only, assistant attachments in DXF or IFC are kept as references and not mounted as models, and the site import reads a glTF site file that is not treated as a building solid. Manifold and missing-face tests on an imported mesh have no model to run on. This part of the boundary is NOT closed.
- "Enclosed" means the tag lies in a closed space of the wall footprints. It does not prove the walls around a room are the right walls, and two room tags in one open-plan space are not reported (that is normal in a house).
- `room-no-floor` is silent when no slab is drawn at all, and counts a slab as the floor of a level when its top is within 300 mm of the level elevation.
- Walls are straight segments, compared by 1 mm tolerances; the check reads the saved design every two seconds while Review issues is open, not the unsaved state of the Design screen.
- Q-04 is now `stale` in `node scripts/proof-expiry.mjs` because its code changed (expected; the old package needs the chief's re-proof and re-pin).
- Design numbers in the damaged-design capture (16.08 m2, 13.94 m2, 8.80 m2) are the app's own junction-adjusted quantities; the "drawn" figures (16.20, 24.30) are centre-line length times height.

## Proposed register wording (the chief decides)

Q-04, state stays **partial**. Replace the Remaining text with: "Partial: still not a solid-geometry validator. The app holds no B-rep and imports no solid model (DXF import reads lines and polylines into the authored design, IFC is export only), so non-manifold edges and missing faces on an imported model have nothing to run on. Closed since the earlier assessment: a room is now judged by the app's own room finder (a closed space of the wall footprints), so a room open at a corner is found and the break is named in mm; a stored design the loader refuses is explained element by element." Add to the description: the new findings and the corrected duplicate and overlap wording above, code commits `57fd484d` (and `7dee23bb`, `6c3f2283`, `a1e0d540`), proof `proof/growth/2026-10-27-quality-model-check/README.md`.
