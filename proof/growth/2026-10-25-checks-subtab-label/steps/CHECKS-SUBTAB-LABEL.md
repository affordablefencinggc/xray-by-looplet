# The Checks sub-tab "Evidence & exports" is no longer cut off on tablet

Found by the Chrome-walk chat in its broad pass over the app (re-walk 19, `proof/growth/2026-10-24-chrome-checklist/RESULTS.md`); it was already there in the first walk's tablet captures.

## Cause

`.workflow-context` (`src/studio/workflowNavigation.css`) is a three-column grid with the sub-tabs on the left, a centred hint in the middle and nothing on the right, so at 834 px the tab row got
275 px and the second sub-tab ran 23 px past its edge ("Evidence & expor").

## What changed

At 940 px wide and below the grid is two columns: the tabs take the room they need and the hint takes the rest, right-aligned and cut with an ellipsis if it must be.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real clicks: `browser/subtab-label.json` and `runs/`. Both sub-tabs are shown whole on both sizes (no overflow, no tab past the edge). Capture inspected:
  `runs/tablet-834x1112/01-checks-sub-tabs.png`.
- Red run against a build without the change (`browser/subtab-label-red.json`): tab row 275 px wide, "Evidence & exports" cut off by 23 px.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` checked after committing, before merging.

## Limits

- The hint text is right-aligned and may be cut with an ellipsis on a very narrow window; the sub-tabs are not.
- Only the Checks pair was measured; other workspace sub-tab rows have different labels and were not changed.
- No Jev review, no production or native claim.
