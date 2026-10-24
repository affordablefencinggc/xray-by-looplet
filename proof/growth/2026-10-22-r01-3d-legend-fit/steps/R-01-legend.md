# R-01, R-02, R-06 fix: the 3D lifecycle legend no longer covers the canvas or the mode toolbar

Defect from the Chrome walk (proof/growth/2026-10-24-chrome-checklist, FIX-LIST item 6): in the Architectural workspace the Lifecycle legend sat in the same top band as the 3D mode toolbar. On desktop it covered the toolbar's last button (Capture mouse, shown in walk-through); on tablet it covered about half of the 320px canvas.

Fix (`src/studio/architect/architect.css`): the legend is now a thin strip along the bottom of the 3D canvas, one row of five statuses beside its Colors toggle (two rows on a narrow canvas), instead of a panel at the top. The walk-through caption sits 88px above the bottom edge (walkDoors.css), so the strip does not meet it. No markup changed: the legend keeps its accessible name, the Toggle lifecycle colors button and the counts.

Evidence, at desktop 1280x800 and tablet 834x1112, real pointer events, the demonstration design:

- Orbit: the legend is wholly below the mode toolbar (so a wider toolbar can never be covered), inside the canvas, and 75px of a 400px canvas on desktop and 75px of 320px on tablet.
- Walk-through (entered by clicking the floor plan twice in the start picker): the legend is below the toolbar and does not overlap the caption.
- Break on purpose: with the legend anchored to the top again, the harness fails (tests/red-legend-at-top.log), as it did before the fix (tests/before-fix.log, legend 122px tall beside the toolbar in the same row).
- tsc clean for the unchanged code, full src suite 0 failures, smoke gate 90 screens with 0 problems.

Limits: the headless run in this package does not show the Capture mouse button (the app only offers it when pointer capture is in its drag state), so the harness proves the layout invariant that protects it (legend wholly below the toolbar) rather than clicking that button. The R-05 note about a roughly 160px source 3D viewer on the Visualise page is a different component (SourceBuildingViewer) and is not changed here. No register row text was edited: R-01, R-02 and R-06 keep their states. Verified in the live development browser at the two viewports only; Jev review is pending.
