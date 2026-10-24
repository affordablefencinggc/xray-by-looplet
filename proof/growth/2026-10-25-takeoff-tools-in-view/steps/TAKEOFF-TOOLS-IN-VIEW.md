# The Takeoff tool row stays in view above the plan

Follow-up to `proof/growth/2026-10-25-takeoff-plan-room/` from the Chrome re-walk 17 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`): with the taller plan
scrolled into view on desktop, the tool row (Run, Area, Gate, Marker, Rectangle, ... Snap, Finish trace) scrolled out of the window, so the tools and the plan could not be
seen together and the keyboard shortcuts were the only way to switch tool.

## What changed

`src/styles.css`: `.measure-tools` is sticky at the top of the scrolling area on every width (it already was below 760 px). The tool row stays visible while the plan below it is scrolled.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real mouse: `browser/tools-in-view.json` and `runs/`. With the plan box scrolled fully into view the Run button is inside the visible area
  and the plan is in view too. Capture inspected: `runs/desktop-1280x800/01-tools-and-plan-together.png` (the tool row at the top, the plan below it).
- Red run against a build without the change (`browser/tools-in-view-red.json`): the Run button sits at y -24 to 4, above the visible area (it scrolled away).
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; the plan-room, locked-scale and Visualise-gate journeys still pass at both sizes. U-05 (which lists `src/styles.css`) is re-proved.

## Limits

- The sticky row is two lines tall on desktop (about 85 px), so it covers that much of the top of the scrolling area; the plan's file-info strip slides under it.
- Only the tool row sticks; the notices and Saved views above the plan still push the plan down on a short window.
- No Jev review, no production or native claim.
