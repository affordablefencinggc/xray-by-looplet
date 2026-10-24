# How much of the window the working surface gets

Read-only survey, 25 Oct 2026, at commit 7eb34dd9. Nothing was changed. Daniel's complaint: headers and panels leave only a sliver of
the plan. Measured by `browser/panel-sizes.mjs` (real clicks to reach each screen, a synthetic plan with a printed scale, desktop 1280x800 and
tablet 834x1112). "Working surface" is the largest plan image or 3D canvas in view; "share" is the part of it inside the window.

| Window | Screen | Working surface | Share of window | Scrolling area height (px) |
|---|---|---|---|---|
| desktop | Drawings > Sheets & files | 777x549 starting at y=321 | 36% | 576 |
| desktop | Takeoff (measure) | 596x360 starting at y=545 | 15% | 588 |
| desktop | Design (sketch & redesign) | 996x360 starting at y=543 | 25% | 576 |
| desktop | Visualise > 3D viewer | 1278x320 starting at y=552 | 31% | 588 |
| desktop | Estimate (costs & pricing) | 373x119 starting at y=588 | 4% | 576 |
| tablet | Drawings > Sheets & files | 755x534 starting at y=335 | 43% | 888 |
| tablet | Takeoff (measure) | 810x360 starting at y=545 | 31% | 945 |
| tablet | Design (sketch & redesign) | 810x471 starting at y=567 | 41% | 888 |
| tablet | Visualise > 3D viewer | 832x320 starting at y=623 | 29% | 900 |
| tablet | Estimate (costs & pricing) | none found | - | 888 |

(The Estimate screen has no plan or canvas; its measured element is a small chart block, so its row says nothing about plan space.)
Captures: `runs/<window>/*.png`, inspected for Takeoff and Visualise on desktop.

## What the numbers say

- **On desktop (800 px tall) the plan or 3D canvas starts around y=545-552** on Takeoff, Design and Visualise. The top 180 px is the app header, tabs
  and sub-tabs; the next 365 px is cards and text stacked above the surface, so only about 200 px of it is visible without scrolling.
  - **Visualise > 3D viewer:** an "Active job" row, a heading row with its buttons, a four-line description, a status line and any framing message
    all come before the canvas, which is a fixed 320 px tall. This is the screen for the plan-to-3D work, and the model is cut off at the bottom of the window.
  - **Takeoff (measure):** the scale card, the snapping note, the tool buttons, "Measurement paused" and "Set the scale" cards and "Saved views" all
    come first. The plan is a 596x360 box starting at y=545, 15% of the window.
  - **Design:** the plan is 996x360 at y=543.
- **On tablet (1112 px tall) it is better** (29-43% of the window), because the window is taller, but the surfaces are still fixed at 320-471 px.
- **Drawings > Sheets & files is already the best case** (36% desktop, 43% tablet) after the resize work.

## Candidate fixes, smallest first (not done)

1. Visualise: move the four-line description into the existing "How this model was generated" details and make the canvas height follow the window
   (for example 55-60% of the window height, at least 320 px). Gains about 60 px above the canvas and 160-350 px of canvas.
2. Takeoff: collapse the two "paused / set the scale" cards to one line once they are understood, or put them beside the plan on wide windows.
3. Reuse the Drawings drag-bar pattern (`SizeHandle`) under the Visualise canvas and the Takeoff plan so a person can make them as tall as they like.

Limits: one synthetic plan, one window pair, and the share counts only the part of a surface inside the window at the time of the capture.
