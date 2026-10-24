# The whole Visualise viewer scrolls, so the full 3D canvas can be reached

Follow-up to `proof/growth/2026-10-25-visualise-canvas-room/` from the Chrome re-walk 14 (`proof/growth/2026-10-24-chrome-checklist/RESULTS.md`).

## Problem

After the canvas was made taller (480 px at 1280x800), the Visualise pane itself did not scroll; only the model panel scrolled, by about 50 px. So about 180 px of
the canvas always sat under the fixed Diagnostics and Live assistant bars and the model, which is centred in the canvas, was cut off at the footer edge. With
the framing view on and its notes list open on a 24-page plan, the canvas started below the footer line and showed 0 px on the first screen.

## What changed

- `src/studio/liveWireframe.css`: `.live-wireframe` scrolls (`overflow-y: auto`) and the model panel no longer scrolls inside itself (`flex: none; overflow: visible`),
  so scrolling the viewer brings the whole canvas above the footer.
- `src/studio/LiveWireframeViewer.tsx`: the "Framing notes (N)" list starts collapsed, so it no longer pushes the canvas down; it is one click away.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112: `browser/scroll-reach.json` and `runs/`. After scrolling the viewer to its end the canvas bottom is at y 581 against a
  footer edge of y 755 on desktop, and y 893 against 1067 on tablet: the whole 480 px / 667 px canvas is clear of the footer. Capture inspected:
  `runs/desktop-1280x800/01-canvas-scrolled-into-reach.png` (the whole model visible).
- Red run against a server without the change (`browser/scroll-reach-red.json`): after scrolling to the end the canvas bottom is still at y 933 against a footer edge of y 755.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` clean; the canvas-room, locked-scale, always-ask, discovery and framing-messages
  journeys all still pass at both sizes.

## Limits

- On a short desktop window the first screen still shows about 250 px of the canvas without scrolling: the rows above it (header, tabs, Active job, heading, status) are unchanged.
- The collapsed framing notes are not proved in a browser: it needs a sheet that frames walls and produces notes, and none of the synthetic fixtures does. It is one attribute.
- No unit test; the browser journey proves the layout and fails without the change.
- No Jev review, no production or native claim.
