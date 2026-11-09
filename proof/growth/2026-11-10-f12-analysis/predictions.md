# F12 predictions, written BEFORE any measurement of this analysis (2026-11-10)

Tip: 61179d86b (wave 137; contains the wave 136 pin of the diagnostics strip at 940 px and under). Dev server, my own port 8127. Synthetic drawing only. Proof only: nothing under src is edited.

What the earlier note (narrow-strip-fix README, F12) already says: on Design at 834x1112 eight controls of the plan canvas toolbar (five icons, Snap ON, Vectors, Manual) read 0 of 25 points visible at their boxes (y 1067 to 1111 of 1112).

Predictions:

- P1. The eight are the WHOLE toolbar (IsoCanvas.tsx: Previous page, Next page, Zoom out, Zoom in, Reset view, Snap, Vectors, Manual). Every one is covered, so a touch user on tablet Design cannot page, zoom, reset, snap or switch the two layers.
- P2. The toolbar is `position: absolute; bottom: 5px` (workspacePanels.css `.workbench .canvas-toolbar`) inside the plan canvas, whose bottom edge is the bottom of the Design column. The column ends at the viewport bottom, where the pinned strip (45 px, wave 136) is pinned. So the toolbar sits exactly in the strip's row, and the launcher and the status light sit on the rest.
- P3. The covering elements at the button centres: the strip bar or its toggle or its text for the five icons, the assistant status light for Snap, the Live assistant launcher for Vectors and Manual (as the earlier probe read).
- P4. Before the wave 136 pin (the strip then lay below the viewport at this width) only Snap, Vectors and Manual were covered (launcher and status light); the five icons were reachable. If so, the pin made F12 worse for the five icons. (Not sure; this is the check that would say it.)
- P5. No ancestor of the toolbar can scroll at tablet Design (overflow hidden up the chain), so a swipe cannot bring the toolbar clear.
- P6. Other routes: the keyboard S key toggles snap (the button title says so); Vectors and Manual have no key; the command list has no entry for any of the eight; zoom by wheel exists on the canvas, pinch is not known (to be read from the code, not assumed).
- P7. Extent: the problem needs width at or under 940 px (the strip pinned). At 1024x768, 1112x834 and 1280x800 the toolbar is clear (25 of 25) and at 390x844 it does not reach the bottom row (the earlier probe). Portrait tablets 768, 820, 834 and 912 wide are covered.
- P8. Other screens with the same toolbar (the Takeoff document preview has its own rule, `bottom: 8px`, in a column that scrolls): not covered at 834x1112. Uncertain.
- P9. A candidate fix by a new stylesheet (no edit of the toolbar's own file): at 940 px and under, raise the toolbar above the strip's row and the launcher with a bottom offset, so all eight read 25 of 25 at 834x1112 and nothing else moves. To be tried only as a route-served stylesheet in this analysis, not committed under src.
