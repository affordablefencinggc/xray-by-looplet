# In the plan trace and framing 3D views, the wheel zooms only with Ctrl

Follow-up to `proof/growth/2026-10-25-visualise-scroll-reach/` from the Chrome re-walk 15 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`).

## Problem

Once the whole Visualise viewer scrolled, the 3D canvas filled the width of that page, so a plain mouse wheel over the canvas zoomed the model
instead of scrolling the page, and the person could not scroll past it. On tablet the same wheel steps shrank the model to a speck.

## What changed

`src/studio/SourceModelViewer.tsx`: in the plan trace and framing views only, a wheel without Ctrl (or Cmd) over the canvas is not passed to the orbit controls, so
the page scrolls; with Ctrl or Cmd it zooms. A trackpad pinch arrives as Ctrl+wheel, so pinch-to-zoom is unchanged. The on-screen hint and the accessible label now
say "Ctrl + scroll to zoom". The component-model view (other modes) keeps its plain wheel zoom.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real mouse wheel: `browser/wheel-guard.json` and `runs/`. With the canvas under the pointer, a plain wheel scrolled the viewer
  (scrollTop 235 to 0 on desktop, 163 to 0 on tablet) and left the model picture identical; Ctrl+wheel changed the model picture (zoomed).
- Red run against a build without the change (`browser/wheel-guard-red.json`): a plain wheel changes the model picture (it zoomed).
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` clean; the scroll-reach, canvas-room, locked-scale and discovery journeys still pass at both sizes.

## Limits

- Zoom needs Ctrl in these two views now; a person who expects a plain wheel to zoom will not get it there (the hint says so). A mouse without a Ctrl key within reach, or touch, uses drag to orbit and pinch.
- Detection is by comparing screenshots of the canvas, not by reading the camera.
- The drag-to-orbit and click-to-select behaviours were not changed and are covered by earlier journeys, not this one.
- No Jev review, no production or native claim.
