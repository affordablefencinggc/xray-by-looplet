# Topic 4, wave 5 (framing): every stacked floor is framed on its own floor

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). It finishes the stacking work in `../../2026-10-26-plan-storeys/steps/PLAN-STOREYS.md`, whose first version framed only the ground floor of a stacked set and left the upper floors as traced. Now the framing stands each floor's walls on that floor.

## What changed

- **The wall runs are found one floor at a time** (`runsFromTrace` in `src/studio/traceFraming.ts`). Walls of two floors can share a line, and each floor stands at its own height, so they never join into one run. Each run now carries its storey id, the height its floor stands at above the ground (`baseM`) and whether it is the ground floor or an upper one. Openings and meetings (corners and junctions) are matched within a floor. A scene with no floors (every one-sheet scene) is one floor at height 0, which is what it always was.
- **The members stand on the floor of their wall:** the studs rest on the bottom plate of the floor their wall is on (`run.baseM` plus the plate thickness), and every frame part carries its wall's storey and level (ground or upper), not the ground's.
- **A window or door head is measured from its own floor.** The trace builds an opening's box at its floor's elevation; its head was read from the bottom of that box, which on a first floor is 3 m too high. A head that comes from a window or door tag is already measured from the floor and is unchanged.
- **Wall runs are named with their floor** when there is more than one ("Ground floor | Wall run 2 | ...", "First floor | Wall run N | ..."), so a framing note about a wall says which floor it is on.
- **The old note is gone:** "Only the ground floor is framed: the 4 walls on the upper floors are shown as traced, not framed." is no longer true and is no longer shown; the view now says "Framing puts each floor's walls on that floor."
- Code: `src/studio/traceFraming.ts` (runs, openings, member heights, part storeys), `src/studio/LiveWireframeViewer.tsx` (one sentence), `src/studio/traceFraming.test.ts`.

## Proof

- **Unit tests** (`traceFraming.test.ts`, 13 pass): a scene of two stacked floors gives two runs (not one), the upper one at 3 m and named "First floor"; framed with a fake framer that numbers each wall's members apart, each floor has the same number of members, the ground floor's stay between 0 and 3 m, the first floor's between 3 and 6 m, every part belongs to its own storey and level; an upper-floor opening whose box starts 2.1 m above its floor reads as a head of 2.1 m, not 5.1 m. Red runs, each rule undone alone (`red-runs.txt`): members standing on the ground, heads read from the ground, floors framed in one pass, every part put in the ground storey, runs not named by floor (each fails the new tests, 1 test each).
- **Gates:** `node scripts/run-src-tests.mjs` 4,351 tests, 4,350 pass, 0 fail; `npx tsc --noEmit` clean. No Python changed.
- **Real-plan guard** (the owner's plan, counts only, nothing from the drawing kept): the single-storey path is unchanged. Framing is still 611 parts, with the same 6 notes (1 wall under 100 mm, the 4 openings that sit in no wall, 1 wall framed without its junctions), 13 openings, and the same openings text.
- **Browser:** `browser/plan-storeys-framing.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(), real clicks, a real mouse drag to orbit and ctrl + wheel to zoom; 8 checks at each size pass on the synthetic two-sheet house (sheet 1: the house, sheet 2: its four outer walls as a first-floor plan) and a one-sheet house. One sheet frames as 705 parts; stacked, the same screen frames 1,289 parts (584 more, for the first floor); nothing on the screen says the upper floors were left unframed; the framing notes name no wall of the first floor; pressing "Back to one sheet" frames exactly 705 parts again; a single sheet offers no floors and frames as before. Evidence `browser/plan-storeys-framing.json` (source commit 1f770f35, clean tree). Red run (`browser/plan-storeys-framing-red-ground-only.json`, only the ground floor framed): both floors frame as 705 parts, the check that the stacked floors make more parts fails.
- All 6 captures were opened and read (`runs/`): the stacked and framed model with both floors, the ribbon plate between them and one roof on top, from above, and (after dragging the viewpoint down) from the side, where the first floor's framing stands one level height above the ground floor's, at both sizes.

## Self-walk (edge cases tried)

- One sheet; two stacked sheets; unstacking; a single-sheet house; an upper-floor opening with a head measured from its own floor; walls of two floors sharing a line; the real plan (single storey) end to end.
- Not tried: three or four floors in the browser (the run and height rules are floor by floor and do not depend on the count); an upper floor whose openings carry tags (a tagged head is used as given); an upper floor whose walls are framed differently from the floor below (the same rules apply to each).

## Limits

- The members of the first floor stand at the first floor's elevation (3 m); the gap between the top of a floor's walls (the trace's assumed wall height) and the next floor's bottom plate, which is visible in the side capture, comes from the 3 m level height assumed in the stacked scene; it is not a drawn floor slab. No floor, joist or slab members are made.
- Floors are only as aligned as the sheets are: the stacking assumes one origin and scale, which nothing checks.
- The takeoff of walls from the model still counts lengths only.
- No Jev review, and no production, native or hardware claim.
