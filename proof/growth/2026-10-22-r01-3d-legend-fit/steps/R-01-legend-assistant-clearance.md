# R-01 / R-02 re-walk note: the 3D legend and the fixed Live assistant bar

Re-walk finding (tablet): at one page scroll the legend's counts row sat under the fixed Live assistant bar.

Measured: the bar is fixed over the bottom 45px of the window. The legend is not trapped under it: scrolled to the start, to the centre or to the end of the page it clears the bar (tests/before-clearance-fix.log shows the one failing case). The failing case was a scroll that brings the legend to the bottom edge of the window (a keyboard focus move or a programmatic scroll to end), where it stopped under the bar at tablet (legend bottom 1067 against a bar top of 1043).

Change (`src/studio/architect/architect.css`): the architect scroller gets `scroll-padding-bottom: 60px`, so a scroll that aligns something to the bottom edge stops above the bar. No markup changed.

Evidence (`browser/r01-legend-assistant-clearance.mjs`, desktop 1280x800 and tablet 834x1112, demonstration design): the legend's bottom edge is at or above the bar's top when scrolled to start, centre and end at both sizes (end: 695 against 755 on desktop, 1007 against 1043 on tablet). Break on purpose: with the padding removed the harness fails at tablet (tests/red-scroll-padding-removed.log). The earlier legend-fit harness still passes. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems.

Limits: this does not move the legend; a person who wheel-scrolls to a position that leaves the legend in the bottom 45px of the window still sees the bar over it, as over any content, and scrolls on. The padding applies to the architect workspace scroller only, not to other screens. No register text was edited. Verified in the live development browser at the two viewports only; Jev review is pending.
