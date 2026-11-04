# C-11 proof (w-editor): a parameter can drive the length of an existing wall

Run date: 2026-11-04 (local).
Branch: `feature/editor-c11-constraints` (clone C:/repos/xray-engine-w-editor), made from the C-12 (c) tip `999adfe31`, with the chief's wave 56 integration tip `0454f5cbb` merged in (merge commit `546b527c1`, no conflicts). Code commit: `6d6294689`. The browser runs below were made on the code before the wave 56 merge (the merge touched no file of this change); the gates were run on the merged tree.
Register: C-11 stays **partial**. This closes one named boundary: "a dimension on the plan cannot be made driving" for a wall's length. Still open: parallel, perpendicular, equal, angle and coincidence constraints between arbitrary objects; openings, slabs, roofs, room tags, drawn shapes and free dimensions are not driven; parameters are plain values (no formulas); a driving length for something that is not a wall.

## What changed

A third constrained case beside the rectangle room and the offset wall: **a wall length**. Select a wall, open Parameters, and "Drive the length of <wall>" offers a parameter name (default Length) and a value (the wall's current length is filled in). Make it and:
- the wall keeps its start and its direction; its end is the start moved along that direction by the parameter. An existing parameter is used as it stands (so two walls can share a length), and the wall takes its value;
- changing the parameter (in the Parameters panel or from the wall's own inspector) lengthens or shortens the wall along its own direction in one undo step ("Undo: change parameters"); a window or door that would no longer sit inside a shortened wall refuses the change in a sentence naming it;
- the wall can still be moved and turned (its length is unchanged); a typed end, a drag of an end or a scale that changes its length is refused with the wall length named ("... is driven by the wall length Length: its length cannot be changed directly. Change the parameter, or remove the constraint ...");
- an offset wall made from it follows when the parameter changes, in dependency order whatever order the constraints are stored in;
- a wall has one driver only (a rectangle wall, an offset wall or a length-driven wall cannot be given a second one); deleting the wall removes the constraint; a parameter in use cannot be deleted; Remove constraint frees the wall where it is.
Code: `parameterSchema.ts` (the new `wallLength` constraint kind and its solver), `parameters.ts` (`addWallLength`, `constraintParams`), `ParametersSection.tsx` (the form and the driven-wall wording). No file is new except the test suite; no file a ticked register row lists changed, so no ticked row expired (proof-expiry on the merged tree: 60 of 60 ticked rows current).

## What I ran

- Unit tests: `src/studio/architect/parametersLength.test.ts`, 10 tests (creation and the values, the parameter change along the direction, move and turn allowed with typed end and scale refused, an offset wall from a length-driven wall in either stored order and the solver called directly, a window that would no longer fit (on change and on giving an existing shorter parameter), one driver only and the refusals, removal, deletion and a parameter in use, the saved record and a mismatching stored wall). 15 of 15 deliberate breaks of `parameterSchema.ts` and `parameters.ts` are caught (`node_modules/.cache/mutate-c11.mjs`; 5 first-round misses were closed with 3 more tests and by removing one guard that duplicated the solver's own). The suite is new so it cannot fail on the old code; the break runner is the evidence it can fail. It must be registered in `scripts/src-test-files.json` (I add it temporarily to run the gates and do not commit the manifest: the chief registers).
- Browser journey `browser/wall-length.mjs`, headless Chromium, desktop 1280x800 and tablet 834x1112, real clicks and typing, the demonstration's right wall (9000, 0) to (9000, 6000): 14 of 14 checks at each size, 0 browser errors (`browser/wall-length.out.txt`, `browser/wall-length.json`): the form with the current length filled in; the constraint and Length 6000 with the wall unchanged; the inspector wording; Length 8000 lengthens the wall to (9000, 8000) in one step and Undo names it and restores 6000; a typed End Y of 7000 refused with the wall length named; the Move panel moves it 500 mm with its length kept; Rotate turns it 90 degrees about its start with its length kept and Length 7000 then lengthens it along the new direction (still on the x axis); Scale 2 refused in the preview with the wall length named and Scale disabled; the constraint survives a reload; Remove constraint frees the wall, which a typed end then moves.
- Red run (`--expect-red`, `browser/wall-length.red.out.txt`): seven deliberate breaks of the source, each restored afterwards, each fails at least one check at both sizes: the length ignoring the parameter, lengthening along the x axis, a moved wall put back at the origin, the refusal saying "ends", the Drive button doing nothing, the length not filled in, the inspector not saying the wall can still be moved or turned.
- Gates on the merged tree `546b527c1`, with `parametersLength.test.ts` temporarily in the manifest: the whole source suite 5,969 tests, 5,968 pass, 0 fail, 1 skipped; `npx tsc --noEmit` exit 0; `npm run build` exit 0; the architect suites alone 876 pass before the merge.

## What I read

The existing C-11 code (`parameterSchema.ts`, `parameters.ts`, `ParametersSection.tsx`, `parameters.test.ts`, the `2026-10-30-c11-parameters` journey) before changing it; the captures: I opened `runs/desktop-1280x800/01-driven-length.png` (the driven wall selected: the inspector's sentence, the parameter box at 6000, Remove constraint, the wall's start and end boxes, the wall highlighted on the plan and in 3D) and `runs/tablet-834x1112/02-scale-refused.png` (the Scale preview for the rotated wall: "Wall 2 b 2500, 0 -> -4500, 0", the refusal in words, Scale disabled). The other two (desktop 02, tablet 01) were not opened.

## What I relied on

The unchanged `revise`, `settleConstraints` and `validateParameters` machinery of the first C-11 wave for what a driven wall may and may not have done to it; the Transform panel (Move, Rotate, Scale previews) and the Design objects list of the earlier journeys. The expected positions in the journey are written out in the harness (a vertical wall of 6000 from (9000, 0)), not read from the app.

## Limits

- Only a wall's length; not a free dimension, an opening, a slab, a roof, a room tag or a drawn shape, and no formula (a parameter is a plain number).
- The length is along the wall's own direction: a wall's direction is not constrained (it can be turned freely); nothing here makes two walls parallel, perpendicular or equal.
- A wall that is also the base of an offset wall: the offset follows the length (proved in unit tests, not in the browser).
- Headless development browser on one synthetic design at two sizes; no production, native or hardware claim. Jev review is pending and nothing here claims approval.

## Self-walk

I selected the right wall, drove its length, changed the parameter, tried to type an end, moved, turned, scaled, reloaded and freed the wall, at both sizes, through the same journey; I did not walk it by hand outside the harness.

## Proposed register wording

C-11 stays partial. Add: "A parameter can drive the length of an existing wall (2026-11-04, w-editor): the wall keeps its start and direction and can be moved or turned, its length is the parameter's, a change of the parameter lengthens or shortens it in one undo step, a typed end or a scale that changes its length is refused with the wall length named, and an offset wall from it follows. Code commit `6d6294689`. Code: `src/studio/architect/parameterSchema.ts`; `src/studio/architect/parameters.ts`; `src/studio/architect/ParametersSection.tsx`; `src/studio/architect/parametersLength.test.ts`. Proof: `proof/growth/2026-11-04-c11-wall-length/README.md`." Remaining stays as the register has it, minus "a dimension on the plan cannot be made driving" for a wall's length.

Pin: Code commit `6d6294689`. Code: `src/studio/architect/parameterSchema.ts`; `src/studio/architect/parameters.ts`; `src/studio/architect/ParametersSection.tsx`; `src/studio/architect/parametersLength.test.ts`. Proof: `proof/growth/2026-11-04-c11-wall-length/README.md`.
