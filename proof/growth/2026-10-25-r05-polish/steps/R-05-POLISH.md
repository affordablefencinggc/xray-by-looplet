# R-05 polish: the button row stays whole after Show on the plan; the search list names an object by its own label

Follow-up to `proof/growth/2026-10-25-r05-show-on-plan/` from the Chrome re-walk 20 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`), which gave exact steps for a cosmetic cut and noted a confusing search list.

## Problems

1. Desktop, printed-scale fixture: scroll the viewer until "Find a source element" is on screen, pick a wall, press Show on the plan. The viewer scrolled from scrollTop 405 to 88 (centring the highlight) and the view's button row
   (Source page, Interactive 3D, 2D source lines, Zoom, Fit, Compare original) had its top 21 px cut off under the rows above. Reproduced here with the same numbers (scroll 88, 21 px).
2. The search list showed "opening - opening" for every opening (and "wall - wall"): it printed the type and the layer, which are the same word.

## What changed

- `src/studio/LiveWireframeViewer.tsx`: after Show on the plan the viewer goes back to its top (so the button row is whole) and then scrolls only as far as the highlight needs (`nearest`), instead of centring it.
- `src/studio/SourceModelViewer.tsx`: each search result shows the object's own label when it has one ("opening - 2822 mm opening", "wall - 2822 mm wall"), and the layer or id only when it has none.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112: `browser/polish.json` and `runs/`. After the same steps the viewer is at scrollTop 0 (was 88), no button of the row is cut (was 21 px), and the highlight is still in view; the search list names openings with their sizes.
  Capture inspected: `runs/desktop-1280x800/01-after-show-on-plan.png`. The earlier Show on the plan journey (`proof/growth/2026-10-25-r05-show-on-plan/`) still passes at both sizes.
- Red run against a build without the change (`browser/polish-red.json`): the list reads "opening - opening"; with only the label fixed the cut reproduces exactly (scroll 88, 21 px).
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` checked after committing.

## Limits

- Openings are still hard to pick by clicking the 3D canvas: the roof is nearest from the usual view, so most clicks land on it (870 clicks hit roof and walls, never an opening). Picking an opening works through "Find a source element". Making openings clickable through the roof (for example Alt+click or a roof visibility switch) is not done.
- The labels carry sizes, not positions: two openings of the same width read the same.
- No unit test: the behaviour is a scroll position and a text; the browser journey proves it and fails without the change.
- No Jev review, no production or native claim.
