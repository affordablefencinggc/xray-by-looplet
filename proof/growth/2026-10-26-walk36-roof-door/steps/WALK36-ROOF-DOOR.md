# Walk 36 items 2 and 3: the roof is named when it blocks a start, and an open door can be closed from beside its leaf

No register row is ticked by this package. It closes two open items from the independent walk 36 (HANDOVER-89.md section 3, items 2 and 3) and fixes one layout fault found while taking the captures. It changes files that R-01, R-02 and R-14 depend on, so those three were re-proved on the changed code (their own packages).

## What changed

- **Item 2, a Level 1 start the roof alone refuses.** In the Design workspace, with All levels in 3D and the roof on, the Ground roof passes through Level 1, so a walk start on Level 1 had "no clear, supported landing" and no reason. The roof meshes in the scene are now marked (`userData.kind = "roof"`), and when a walk start is refused, the scene tries the same start again with the roof taken out. If that works, the refusal says: "The roof is in the way of this walking start. Hide the roof to start on this level, or choose another start." A start refused for any other reason (nothing under it, a wall on it) keeps the plain refusal. Code: `roofBlocksWalkStart` and `ROOF_BLOCKS_START_MESSAGE` in `src/studio/architect/walkLevels.ts`, the marks and the wiring in `src/studio/architect/Architect3D.tsx`.
- **Item 3, the door prompt after opening.** An open door was reachable only from the closed doorway (its closed bounds), so standing beside the leaf that had swung away the prompt to close it was gone. The reach is now taken from the union of the doorway and the open leaf. Code: `eligible()` in `src/studio/WalkDoors.ts`. The reach is 1.5 m (REACH) from that union; it is not a setting.
- **Found while taking the captures, fixed.** At tablet width the door prompt (a tall card stacked over the floor strip and the key hint in a short 3D view) rose over the 3D view buttons and hid Walk-through, PNG and Capture mouse. On a narrow screen (up to 900 px) the card now puts its name and button on one row; the status line stays, because it can say why the door will not move. Code: `src/studio/walkDoors.css`.

## Proof

- Unit: `src/studio/WalkDoors.test.ts` (an open door is closed from 1.2 m beyond the free end of the leaf, about 2.1 m from the doorway, and not from 1.8 m; and the narrow-screen card rule) and `src/studio/architect/walkLevels.test.ts` (a start the roof alone refuses is told apart from a start refused for another reason: a roof 1.75 m up leaves less than the 1.8 m of headroom; a wall on the spot, no floor under it, and no roof at all each give a plain refusal; the scene marks both roof faces and roof trims and wires the message).
- Red runs for the tests: the one-line reach fix undone alone (the new door test fails); the roof test made blind to roofs (the diagnosis test fails); the roof marks removed from the scene (the wiring test fails); the narrow-screen CSS removed (the CSS test fails). Each file was restored and compared byte for byte.
- Browser: `browser/walk36-roof-door.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, real clicks and held keys, the pointer-lock guard in the shared boot(). 12 checks at each size, all pass: the closed door offers Open door from 1.4 m; E opens it; at 1.85 m from the doorway wall (past the 1.5 m closed reach, within 1.5 m of the open leaf) the prompt still offers Close door; at 2.5 m or more it is gone; the prompt does not cover any of the 3D view buttons; with a Level 1 slab, All levels in 3D and the roof on, a Level 1 start is refused and the alert says the roof is in the way and to hide it; with the roof hidden the same start walks on Level 1 at 3.000 m; a start with nothing under it (the corner past the slab) is refused without blaming the roof. Evidence: `browser/walk36-roof-door.json` (source commit 202db9a1, clean tree).
- Red runs for the browser journey, one fix undone at a time (`browser/walk36-roof-door-red-*.json`, `runs-red-*`): the door fix undone, the harness fails at "the open door still offers Close door from beside its leaf" (no prompt at 1.87 m); the roof naming undone, it fails at "the refusal names the roof" (the alert is the plain "no clear, supported landing" sentence); the CSS undone, at tablet it fails at "the door prompt does not cover the 3D view buttons" (the prompt box 145,612 to 465,734 covers Walk-through, PNG and Capture mouse).
- All 8 captures were opened and read (`runs/`): the Close door prompt beside the open leaf (desktop and tablet), no prompt 2.5 m back (both), the refusal naming the roof above a view that shows the roof (both), and the same start walking on Level 1 with the roof hidden (both). The tablet prompt now sits under the toolbar with every button visible.
- Re-proofs: R-01, R-02 and R-14 depend on `Architect3D.tsx` (R-02 also on `walkLevels.ts` and its test); each was re-run and re-pinned in this branch.

## Self-walk (edge cases tried)

- A start refused for a wall, for no floor under it, and with no roof in the scene: none of them says the roof (unit tests for the first and third, the browser for the second).
- Roof hidden before the start: no roof meshes in the scene, so the diagnosis is false and the old refusal text, if any, stays.
- A sliding or lifting door: the same union applies (the pose change is the same code path); only the swinging D02 was driven in the browser.
- Not tried: a reach test on the far side of the doorway wall for an open door (the walk-through case is R-02's "the opened doorway can be walked through"); a screen reader reading the refusal (it is a role="alert" paragraph as before); the source-building viewer's door prompt at tablet width (the CSS rule covers it, not driven).

## Limits

- The roof is named only when taking it out makes the start valid; a start blocked by the roof and something else says the plain refusal.
- The 3D canvas in headless captures is software-rendered and mostly flat; the evidence is the controller's telemetry, the prompt and the strip, as in R-02.
- No Jev review, and no production, native or hardware claim.
