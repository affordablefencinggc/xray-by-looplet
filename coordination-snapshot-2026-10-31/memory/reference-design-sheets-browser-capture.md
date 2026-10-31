---
name: reference-design-sheets-browser-capture
description: "Headless captures of Design > Drawing sheets: the page is a fixed layout with an inner scroller, so header-clearance checks need elementFromPoint; viewport shots not element shots; bottom bars at 834x1112; PDF-as-plotted trick"
metadata:
  node_type: memory
  type: reference
  originSessionId: 6a8836eb-d065-4e60-a679-b68dca5b7e81
  modified: 2026-10-27T12:09:21.220Z
---

Learned 2026-10-27 while proving C-13 (proof/growth/2026-10-27-c13-plot-styles/browser/plot-styles.mjs has the working helpers `clearance`, `scrollClear`, `fullyClear`).

- The app is a fixed-height layout: the top bar, tabs and sub-bar are NOT sticky or fixed, the content scrolls inside its own container. A "bars" detector that looks for position sticky/fixed finds no header, aims the target at 8 px from the top of the screen and leaves it clipped under the header. My first "is it visible" check passed on a screenshot where it was not.
- What works: clip the target by every scrolling ancestor (overflow auto/scroll/hidden/clip), subtract fixed bars in the lower half of the screen (the Live assistant bar stacks above the Diagnostics bar and neither touches a corner exactly), scroll with real `page.mouse.wheel` events over the content until the target is inside, then assert `document.elementFromPoint` at three points of the target returns the target or a child.
- Element screenshots of a panel taller than the viewport get the app header composited into the middle of the image. Use viewport screenshots after scrolling instead (two of them for a tall panel).
- At 834x1112 the fixed Live assistant and Diagnostics bars cover the bottom ~70 px of scrolled content; a control at the very end of a panel can sit under them.
- Sheets panel layout: the plot-styles style panel sits above the paper preview; at 834 px wide the left column is only ~527 px with the sheet settings column to its right.
- Independent look at an exported PDF: open it with the app's own "Open drawing" file chooser (walk-lib `openDrawing`) and screenshot the Drawings tab (pdf.js renders it); this does not depend on my own PDF reader.
- Reading a sheet PDF's marks: pdf-lib writes each primitive inside q..Q; a path goes through `cm` with a scale and `w` is in path units, so effective width = w x sqrt(|det|); text is `BT .. Tf .. Tj .. ET` with the fill from the `rg` before BT. The reader is in the same folder (browser/pdf-marks.mjs) and in src/studio/architect/pdfStyleParity.test.ts.

Related: [[feedback-headless-browser-only]], [[feedback-regex-backslashes-in-generated-edits]].
