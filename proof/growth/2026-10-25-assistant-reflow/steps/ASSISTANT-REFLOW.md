# Live assistant (desktop): the content makes room instead of running under the panel

From the Chrome re-walk 21 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`, captures `assistant2-*-open-*.png`), after Daniel reported that the Live assistant "glitches when opened".

## Problem

At 1280x800 opening the Live assistant docks a 400 px panel into the right-hand column (x 880 to 1280, y 168 to 800). Drawings, Design and Visualise have no column of their own there, so the panel ran over the right 400 px
of their content and hid working controls: on Drawings, "Add drawing" and "Sheet controls" and the right of the plan; on Design, "Review drawing register" and "Apply printed scale"; on Visualise, the controls beside the canvas.
The page did not reflow. (Takeoff and Estimate have an inspector column of their own, and the panel docks over it, so their content is not narrowed; the inspector's controls are hidden while the assistant is open, which is the
existing design: the assistant replaces that column.)

## What changed

- `src/studio/assistantRailMode.ts`: `assistantReservesColumn` - true when the docked assistant is open, the right menu is not collapsed, and the pane has no inspector of its own.
- `src/studio/WorkspaceRails.tsx`: records whether the measured pane has a native right inspector and publishes `data-assistant-reserve` on `.workspace-rails`.
- `src/studio/assistantRail.css`: with `data-assistant-reserve="true"` (941 px and wider) `.studio-layout` gets a right margin equal to the panel width, so the whole workspace sits to the left of the panel. Closing the assistant gives the width back.

## Proof

- Browser, desktop 1280x800: `browser/assistant-reflow.json`, captures in `runs/desktop-1280x800/`. On Drawings, Design and Visualise the content now ends at x 880 where the panel starts (before: 1280), the named controls
  ("Add drawing", "Sheet controls", "Review drawing register", "Apply printed scale", "2D source lines", "Regenerate from current PDF") are all reachable by a click on their centre, and closing the panel restores the content width to 1280.
  Captures inspected: `drawings-assistant-open.png`, `design-assistant-open.png`, `visualise-assistant-open.png`.
- Red run against the integration build without the change (`browser/assistant-reflow-red.json`, `runs-red/`): the content still ends at 1280 under a panel that starts at 880, and the plan is cut off (capture `runs-red/desktop-1280x800/drawings-assistant-open.png`).
- Unit tests: three new cases in `src/studio/assistantRailMode.test.ts`; breaking the helper turns one red, restoring it is green. `npx tsc --noEmit` clean; full src suite 0 failures.

## Limits

- Tablet 834x1112 is NOT changed. There the assistant is a floating, movable 360x520 panel (x 458 to 818, y 524 to 1044) and it still covers part of the page: in the recorded captures it covers the Isometric / Plan / Solid / Fit / PNG row on Visualise and the plan's Scope button on Takeoff
  and Design (`browser/assistant-reflow.json`, checks named `*-recorded-controls`). It can be moved or minimised; a docked bottom sheet that reflows the page is an option, not done.
- Pressing the bottom "Live assistant" bar does not close a docked panel on desktop: in docked mode the bar is hidden and the panel's minimise button closes it. Not changed.
- No flicker was reproduced (no layout jump in the first 1.2 s, no page errors), so there is no fix for "glitches" beyond the covered controls.
- No Jev review, no production or native claim.
