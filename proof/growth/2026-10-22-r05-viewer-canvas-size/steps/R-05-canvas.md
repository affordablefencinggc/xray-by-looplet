# R-05 Chrome-walk finding: the Visualise 3D viewer canvas is about 160px tall at desktop

Finding (proof/growth/2026-10-24-chrome-checklist, FIX-LIST item 6, R-05): at 1280x800, Visualise > 3D viewer > Authored design showed a canvas only about 160px tall. Tablet was fine.

Cause: in the fixed-height desktop workbench the heading above the stage took most of the centre column, and the stage's own 300px minimum was cut by the comparison wrapper's overflow: hidden, leaving 157px (measured in tests/before-fix.log).

Change (`src/studio/sourceBuilding.css`): the comparison that holds the canvas now claims at least 360px, and the centre column scrolls when the heading and the stage do not fit together. No markup changed.

Evidence, at desktop 1280x800 and tablet 834x1112 (the design is mounted in Model by calling the app's show_design_in_model tool function, since there is no button for it, then Authored design is chosen with a real click): the canvas is 360px tall at desktop (was 157) and 476px at tablet (unchanged). Break on purpose: with the 360px minimum removed the harness fails at 157px (tests/red-comparison-min-height-removed.log). tsc clean (CSS only), full src suite 0 failures, smoke 90 screens with 0 problems.

Limits: at desktop the heading plus the 360px stage no longer fit in the column, so the view-direction and zoom strip under the canvas is reached by scrolling the column. The canvas is a usable size, not as large as the viewport allows. The fix is in the shared source-building layout, so it also applies to the catalogue models. No register text was edited. Verified in the live development browser at the two viewports only; Jev review is pending.
