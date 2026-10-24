# The Visualise 3D canvas gets more of the window

First of the candidate fixes in `proof/growth/2026-10-25-panel-sizes/SURVEY.md` (Daniel's complaint that headers and panels leave only a sliver of the
plan; the Visualise 3D viewer is the screen for the plan-to-3D work).

## Before

At 1280x800 the 3D canvas started at y=552 and was a fixed 320 px tall (`min-h-80` in `src/studio/SourceModelViewer.tsx`), under a four-line
description, so the model was cut off at the bottom of the window. At 834x1112 it was also 320 px.

## What changed

- `src/studio/SourceModelViewer.tsx`: the canvas area is `min-h-[clamp(20rem,60vh,48rem)]`: at least 320 px, 60% of the window height, at most 768 px.
- `src/studio/LiveWireframeViewer.tsx`: the four-line description ("Automatic, source-linked 3D from the drawing's own vector plan marks ...") is shown
  above the canvas only while there is no model; once a model exists it is the first paragraph inside "How this model was generated" (still one click away).

## Proof

- Browser, desktop 1280x800 and tablet 834x1112: `browser/canvas-room.json` and `runs/`. Canvas 506 px from the top and 480 px tall at desktop (was 552 and 320),
  559 px from the top and 667 px tall at tablet (was 623 and 320). The description is not above the canvas and is under the details when opened.
  Capture inspected: `runs/desktop-1280x800/01-visualise-canvas.png`.
- Red run against a server without the change (`browser/canvas-room-red.json`): canvas 552 px from the top and 320 px tall, description above it.
- `npx tsc --noEmit` clean; full src suite 450 tests, 0 failures; `proof:expiry` clean; the four plan-trace journeys (locked scale, always ask,
  discovery, framing messages) still pass at both sizes on this layout.

## Limits

- On a short desktop window the first screen still shows only about 250 px of the canvas: the header, tabs, the "Active job" row, the heading row and
  the status or framing message still sit above it (about 500 px). The canvas is bigger once the person scrolls. The next fixes in the survey
  (collapsing those rows by default, or a drag bar under the canvas) are not done.
- No unit test: the change is a style clamp and a moved paragraph, proved by the browser journey, which fails without it.
- No Jev review, no production or native claim.
