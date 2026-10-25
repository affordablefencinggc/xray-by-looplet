# Plan trace 3D: hidden parts no longer block a click, and a near-miss picks the nearest object

Follow-up to `proof/growth/2026-10-25-trace-visibility/` (the Walls / Openings / Roof toggles) after the Chrome re-walk 21, which found that hiding the walls and roof still did not let a scan pick an opening (484 grid clicks, no opening) and that a wall under a hidden roof took 273 to 486 clicks.

## Correction to the toggles' own steps note

The trace-visibility note says that with the roof hidden "no click lands on it" and that a wall is picked. Both are true, but it understated the fault: a hidden part was still in the click's way. The ray caster does not skip invisible objects, the nearest hit was the hidden roof, and the pick was dropped because that part was hidden, so a wall or opening under a hidden roof could be picked only at pixels the roof does not cover. The toggles removed the roof from the picture and from the selection, not from the click path.

## What changed

- `src/studio/pickAssist.ts` (new; its tests are in `src/studio/planTraceVisibility.test.ts`, which is already in the test manifest):
  - `firstVisible` walks the hits nearest first and returns the first one that is visible, instead of stopping at the nearest hit.
  - `pickWithAssist` leaves a click that hits alone; a click that hits nothing looks at eight points on a ring 6 px and then 12 px around it and takes the first object found (an opening is a box about 25 x 8 px, so near-misses were common).
- `src/studio/SourceModelViewer.tsx`: the click handler uses both (the same handler serves the plan trace, framing and source-linked views).

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real clicks (`browser/pick-assist.json`, captures in `runs/`; each probe first clicks a reset object so a miss leaves that object selected):
  1. With only the roof hidden, a scan of the middle of the canvas finds a wall (first at click 1209 desktop, 1125 tablet) and none of the clicks lands on the roof.
  2. A grid of 24 x 14 clicks over the model: with the roof hidden, 77 of 336 select a wall on desktop and 130 of 336 on tablet (the harness requires 60).
  3. With walls and roof hidden, two different openings are found by scanning (about 2000 to 2900 clicks, a coarse scan of the canvas centre), and the band of rows through an opening whose click selects it is 30 px tall on desktop and 33 px on tablet (a bare box is about 8 px; the harness requires 24).
  4. A click in the centre of that band still selects the same opening.
- Red run against the build without the change (`browser/pick-assist-red.json`): with the roof hidden, the same scan over the same pixels finds no wall in 1500 clicks, so the journey stops at its first check. That is the blocked click path, measured.
- Unit tests: five new cases in `src/studio/planTraceVisibility.test.ts` (nine in that file); `npx tsc --noEmit` clean. The visibility, Show on the plan, polish, wheel guard, scroll reach, canvas room, first screen, framing messages and locked scale journeys still pass at both sizes.

## Limits

- The 12 px reach is a choice, not a measurement of people; it makes openings forgiving without letting a click far from anything select something. A click that misses by more than 12 px still does nothing.
- A near-miss between two objects picks the first found on the ring (nearest ring first), not necessarily the nearest in space.
- The scans are coarse (4 px steps) and slow; they prove the path is open, not how a person aims.
- The tests sit in an existing registered file, so the shared test manifest was not touched (another chat held it).
- No Jev review, no production or native claim.
