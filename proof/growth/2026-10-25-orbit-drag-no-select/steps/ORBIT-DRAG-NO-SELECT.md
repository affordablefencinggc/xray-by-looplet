# Plan trace 3D: turning the model no longer selects what the drag ends over

Found by the Chrome-walk chat in re-walk 23 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`): an orbit drag that starts on a wall selects it on release (1 of 4 starts at each size; drags that start on the empty background were fine).

## Cause

A drag on the canvas ends with a `click` event, and the viewer's click handler (`selectPart` in `src/studio/SourceModelViewer.tsx`) picked whatever was under the release point, with no check of how far the pointer had travelled. Turning the model could therefore change the selection, and the selection drives the "Traced object" panel and Show on the plan.

## What changed

- `src/studio/pickAssist.ts`: `movedLikeADrag(down, up, threshold)` with `DRAG_PX = 5`: a press and release further apart than 5 px are a drag. No recorded press (a keyboard-activated click) is never a drag.
- `src/studio/SourceModelViewer.tsx`: the canvas notes where the pointer went down; the click handler ignores a click whose release point is more than 5 px from it. The same handler serves the plan trace, framing and source-linked views.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112, real mouse events (`browser/drag-no-select.json`, captures in `runs/`): a wall is picked through "Find a source element"; the pointer is pressed on the model, dragged about 70 px in ten steps and released over the roof; the wall is still the selected object (before: the roof became selected). A plain click on the same spot still selects the roof.
  Capture inspected: `runs/desktop-1280x800/01-after-drag.png`.
- Red run against the build without the change (`browser/drag-no-select-red.json`): after the same drag the selection changed from "2822 mm wall - wall-h-1" to "Estimated hip roof ... roof-estimated-main".
- Unit tests: one new case in `src/studio/planTraceVisibility.test.ts` (ten in that file); `npx tsc --noEmit` clean. Still green at both sizes: trace visibility, Show on the plan, its polish, the wheel guard and pick assist.

## Limits

- The 5 px distance is a choice. A very shaky click that moves more than 5 px between press and release is treated as a drag and selects nothing.
- Touch is covered only as far as the browser reports it as pointer events; no real touch device was used.
- The drag guard stays out of the way of orbit itself: the camera still moves exactly as before.
- No Jev review, no production or native claim.
