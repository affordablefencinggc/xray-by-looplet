# No cut-off buttons above the sticky Takeoff tool row

Cosmetic follow-up to `proof/growth/2026-10-25-takeoff-tools-in-view/` from the Chrome re-walk 18 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`): on desktop about 18 px of the
file-info strip (the Rotate left / Rotate right buttons) showed above the sticky row as slices of two cut-off buttons.

## Cause

On desktop the measure column scrolls itself and has 12 px of padding (`.workspace-rails .measure-main-column`, `src/studio/workspacePanels.css`). A sticky row sticks inside that
padding, so the row sat 12 px below the top of the column and content scrolled into the strip above it.

## What changed

`src/studio/workspacePanels.css`: above 940 px wide the tool row sticks 12 px higher and has 12 px more top padding (`top: -12px; padding-top: 18px`), so it covers that strip.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112: `browser/sticky-gap.json` and `runs/`. On desktop, with the plan scrolled into view, the row's top equals the top of the scrolling column (gap 0, was 12 px).
  On tablet the page scrolls and the row already stuck at the top, so there is nothing to measure there. Capture inspected: `runs/desktop-1280x800/01-sticky-row-top-edge.png` (no slices above the row).
- Red run against a build without the change (`browser/sticky-gap-red.json`): gap 12 px.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` clean; the tools-in-view, plan-room and locked-scale journeys still pass at both sizes.

## Limits

- The file-info strip still slides under the row's lower edge when scrolled, which is ordinary scrolling behind a sticky bar; only the strip above it is removed.
- The check measures the row's position (gap), not pixels of the strip.
- No Jev review, no production or native claim.
