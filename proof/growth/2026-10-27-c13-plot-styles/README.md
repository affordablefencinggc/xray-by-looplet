# C-13 Hatches, lineweights and plot styles: a plot-style table a person can declare, and every kind of mark compared

Prepared for: the chief (xray-engine-ad). Worker: w-editor. Date: 2026-10-27.
Branch: feature/editor-plot-styles, clone C:\repos\xray-engine-w-editor, based on 532cc6a4.
Nothing here ticks a row or claims approval. Jev review is pending. Nothing was printed on paper: no production, native or hardware claim.

## Corrections after the independent review (2026-10-28)

An independent review (C:\repos\xray-coordination\review-2026-10-28\w-editor.md) found faults in this note and in the code it describes. What is corrected, and where:

- **Issue snapshots dropped the plot styles** (and, found while fixing it, the free dimensions), so a drawing recreated from a saved issue, the historical preview and Export issued PDF, plotted
  in default inks. Fixed on feature/editor-plotstyles-issue-snapshot (proof/growth/2026-10-28-c13-issue-styles/). The Limits line below that says the table styles every PDF made through
  exportDrawingPdf "(single sheet, issue set, issued drawing)" was not true for the issued drawing until that fix.
- **The issue-set PDF did not carry the plotstyle keywords**; the keywords sentence below was true for a single sheet only. Fixed in the same branch.
- **"The refused box is marked invalid"** (fb49d93d, below) was wrong in two ways: both boxes of the row were marked, and the mark could not be seen, because a more specific workbench rule
  hid it. A refused text also stayed in its box beside a later "Saved." note. All fixed in the same branch: only the refused box is marked, the mark shows, and a refused text goes back to the
  stored value when the refusal is replaced.
- **Capture 04**: the refusal is printed full width under the row's name, from the left edge of the row. It is not "directly under" the box; at desktop it ends well to the left of it.
- **"a weight on text" test**: it failed for want of a colour, not because a weight on text is refused. A case with a valid colour beside a weight was added.
- **Coverage**: every PDF comparison here used the demonstration's single plan viewport at 1:50, so the level role (section and elevation) and the drawn role (lines, circles, arcs) never reached
  a tested PDF. A unit test now covers all ten roles across a plan at 1:50 and 1:200 and a section and an east elevation at 1:100, with a line, a circle and an arc. The browser journey is
  still the demonstration's plan at 1:50 only.
- **"Clean commit"**: the green run's source record lists six files. The run also depends on editingFeedback.ts (the Undo and Redo labels) and plotStyles.css (the tablet layout), which that
  record leaves out; plot-styles.mjs now lists them.
- **Gates**: tests/gates.txt cites "the log" for the C-13 test lines but no raw log is committed; the numbers are from my runs. The chief re-ran the combined tree.
- **Register wording**: the proposal below offered a tick. It must not: see "Proposed register wording" and the question after it.

## The row's named boundary, in one sentence

The register (2026-10-22) says C-13 stays partial because there is no user control of lineweight, colour or plot style, and only straight
lines were compared with the PDF (filled-path outlines, circles, arcs and text were not read back).

## What was wrong (measured)

1. There was no way to declare a pen colour or a line weight. A stroke's paper weight was its model width times the sheet scale, held to 0.18 to 0.9 pt.
   A 0.5 mm pen is 1.417 pt, 57 percent over that ceiling, so it could not be drawn even by editing the file.
2. The two parity tests that existed compare straight lines only. tests/red-mutations.json shows that three real PDF drifts leave both of them green
   (0 of 2 fail each time): text 10 percent too large, the stroke width of every filled path and arc 50 percent too wide, circle strokes halved.
3. Found while looking at my own first browser captures (not a defect in the base): the refusal of a bad value was written at the bottom of the panel,
   about 900 px below the box that was refused and off screen, and my first "is it visible" check passed on a picture where it was not (the page is a
   fixed layout whose content scrolls in a container, so my header test found no header). Both are fixed and the check now asks the browser what it paints.

## What changed (code commits on the branch, oldest first)

- 57d2e325 role-tagged marks and the table. Every mark primitives() makes names one of ten roles (wall, hatch, opening, swing, dimension, drawn, grid, section, level, text).
  An optional project field plotStyles holds a pen colour and a paper weight (0.05 to 2 mm) per role; text takes a colour only. viewportBox() applies it once, so
  the on-screen paper preview and the PDF are drawn from the same marks. A declared weight is drawn exactly. The declared table is written into the PDF keywords
  (plotstyle:wall:#112233:0.5mm). A record with no table, or an empty one, plots exactly as before (tested field by field).
- ff9e79a5 the Plot styles panel in Design > Drawing sheets, under the paper, scale and export controls. Colour (six hex digits, the hash is optional), weight, Reset
  per row and Reset all. Saving goes through the workspace commit, so it is validated, revised, stored and undoable. Hidden while an issued sheet is inspected.
- 79f38969 Undo and Redo say "change plot styles" instead of "change design settings" (editingFeedback.ts).
- fb49d93d a refusal or a save note sits in the row that caused it; the refused box is marked invalid and Escape clears it; a narrow panel gives each name its own line.
  (Corrected 2026-10-28: both boxes of the row were marked, and the mark could not be seen; see the corrections above.)
- Source files: drawing.ts, model.ts, sheets.ts, plotStyles.ts (new), PlotStylesPanel.tsx (new), plotStyles.css (new), ArchitectSheets.tsx, editingFeedback.ts,
  pdfStyleParity.test.ts. No file claimed by another chat was touched. No new test file: the tests were added to the registered pdfStyleParity.test.ts.

## Tests (H0), and the red runs

- pdfStyleParity.test.ts went from 2 tests to 10. The reader follows the PDF graphics state (q, Q, cm, w, RG, rg, d, Tf) so a path drawn through a scale transform is
  measured as the paper sees it. New tests: every mark kind matches (strokes of lines, filled paths, circles and arcs; fill colours; text size and colour), every mark
  names a role, schema round trip and refusals (unknown role, bad colour, weight out of range, empty entry, weight on text, unknown field), declared styles reach the PDF
  without the clamp, undeclared roles are untouched, preview and PDF share one path, the table is in the PDF keywords, Undo names the change.
- The expectation in the declared-style test comes from the declaration and the unstyled marks, never from applyPlotStyles, so it cannot agree with a bug by construction.
- tests/red-mutations.mjs breaks one thing at a time and records which tests go red: 9 of 9 caught, files restored, suite 10/10 afterwards (tests/red-mutations.json).
  The all-kinds test already passes on the base code: screen and PDF were in parity for every kind before this change. That is the proof-only half of the boundary,
  and the three drifts above show the new test can fail where the old ones could not.

## Browser journey (headless Chromium, desktop 1280x800 and tablet 834x1112, real keyboard and pointer events)

browser/plot-styles.mjs. Green run at clean commit fb49d93d: 42 checks per viewport, 0 browser errors (browser/plot-styles.json).
It loads the demonstration design, opens Drawing sheets, exports the default PDF, opens Plot styles and types four styles (the first colour without its hash), then:

- the paper preview strokes cut outlines in #112233 at 25 drawing units (0.5 mm at 1:50), hatching in #445566 at 4.5, dimensions in #aa1100 at 9, text in #005588;
  no cut outline is left in the default ink;
- the exported PDF carries them at the same counts as the preview (15 cut-outline strokes, 150 hatch lines, 20 dimension strokes) at 1.417, 0.255 and 0.510 pt;
  swing arcs and grid bubbles, which were not declared, are drawn exactly as in the default PDF; the keywords name the table;
- "red" typed as a colour and 5 as a weight are refused with the reason, in the row, on screen, nothing is saved, Escape clears it;
- after a reload the boxes and the preview still show the styles; Undo reads "Undo: change plot styles" and removes only the last step; Redo restores it;
- Reset on one row and Reset all return the design to the default sheet, mark for mark; the stored design has no plotStyles again.

Red run (browser/plot-styles.red.json): the old sheets.ts from 532cc6a4 restored with git show; both viewports fail at "the preview strokes cut outlines in #112233
at 0.5 mm on paper" after 10 checks pass (the panel itself works; the sheet ignores it). The evidence records "M src/studio/architect/sheets.ts" as the break.

### Captures I opened and what I saw (runs/ and runs-red/, one set per viewport)

- 01-sheets-before: Drawing sheets page before any style (sheet register, Export sheet as PDF, cross-sheet references).
- 02a-plot-styles-top and 02b-plot-styles-bottom: the panel. Cut outlines navy swatch #112233 / 0.5, Hatching slate #445566 / 0.09, Dimensions dark red #aa1100 / 0.18,
  Text blue #005588; undeclared rows have a dashed swatch, "Default" placeholders and a greyed Reset; the last row shows a green "Saved." and Reset all, above the bottom bars.
  On the tablet the name has its own line and swatch, colour, weight and Reset share the next.
- 03-paper-preview-declared: the A3 preview with heavy dark-navy cut walls (the material fills still show), thin red dimension lines, blue room labels.
- 04-invalid-colour: "red" in the Cut outlines box and, under the row's name from the left edge of the row (not directly under the box), in dark red, "A colour is six hex digits such as
  #112233. Nothing was saved." The swatch is still navy. The box itself looks like every other box in this capture (the refusal mark was hidden by a stylesheet rule; fixed 2026-10-28).
- 05-after-reload: the same three declared rows after a reload.
- 06-pdf-as-plotted: export-declared.pdf opened in the app's own drawing viewer (pdf.js, not my reader): dark walls, red dimensions, blue labels.
- runs-red/*/red-paper-preview.png: the same declared table, but the paper preview is back to tan-grey walls, grey dimensions and dark-teal labels.
- runs/*/export-default.pdf and export-declared.pdf: the two PDFs the real button produced.

## Gates

tests/gates.txt has the numbers. Source tests 4407 (4406 pass, 0 fail, 1 skipped), tsc 0, build 0, planning 34/34, proof-expiry 15 verified current / 0 expired / 0 unpinned.
Python engine suite not run (no engine/python change).

## Rows made stale (they still say partial) and nothing else

C-13 (this row), D-12, Q-07 and Q-10 now show stale in proof-expiry because ArchitectSheets.tsx, sheets.ts, drawing.ts or model.ts moved. No verified row expires; I re-proved nothing.
C-12 was already stale from an earlier edit to ArchitectWorkspace.tsx and also lists drawing.ts and model.ts, which this branch changes.

## Limits

- The table styles sheets: the paper preview and every PDF made through exportDrawingPdf (single sheet, issue set, issued drawing). It does not restyle the working canvas in the
  Drawing studio, the DXF, DWG or IFC exports, or the alteration drawing-issue set PDF (alterationIssueExport.ts draws a simplified single-weight grey line set of its own and
  never used a primitive's colour or width; I left it alone).
- Styles are per kind of mark for the whole project: ten roles. Not per layer or per object (there are no drawing layers yet, C-06), not per sheet or viewport, no pen-table
  (CTB or STB) import, no hatch pattern choice, no line type or screening control. Fills are material colours and are never changed by a style.
- A declared weight is drawn as typed between 0.05 and 2 mm. A 0.05 mm line may not print on every printer and the panel does not warn. Undeclared roles keep the old scale-derived
  weight held to 0.18 to 0.9 pt, and text keeps its 5.5 pt floor.
- The PDF check uses my own graphics-state reader; the independent look is the app's pdf.js viewer in capture 06. No paper print was made.
- With the panel open, the preview sits below it: on the tablet that is about 1,300 px of scrolling to see an edit. I kept the panel directly under the Export button, where a person
  who is plotting looks for it, and left it closed by default.
- Headless Chromium only, two sizes. No physical device.

## Proposed register wording (the chief applies it; I do not edit the register)

C-13 Hatches, lineweights and plot styles. Keep State: partial. It stays partial whatever the answer to the question below: the alteration drawing-issue set PDF still ignores the table,
and nothing was printed on paper (corrected 2026-10-28; this line first offered a tick).
Proposed text for the end of the row:

  A person can declare a pen colour and a paper line weight in millimetres for each of ten kinds of mark (cut outlines, hatching, doors and windows, door swings, dimensions,
  drawn lines circles and arcs, grid, section line, level lines; text takes a colour only) in Design > Drawing sheets > Plot styles. The table is stored in the design in an optional
  plotStyles field (earlier records have none and plot exactly as before), applied once in viewportBox so the paper preview and the exported PDF are drawn from the same marks, written
  into the PDF keywords (the issue-set PDF too), undoable ("Undo: change plot styles") and kept across a reload. An issued set keeps the styles it was made with: the saved issue stores them, so
  a drawing recreated from it plots as the issued one did (feature/editor-plotstyles-issue-snapshot). A declared weight is drawn exactly in the PDF (0.5 mm is 1.417 pt, beyond the old 0.9 pt ceiling).
  The parity tests now read the PDF with a graphics-state-aware reader and compare every kind of mark (strokes of lines, filled paths, circles and arcs; fill colours; text sizes and
  colours); three drifts the old lines-only tests could not see (text size, filled-path width, circle width) now fail. In the browser at both viewports with real keyboard events:
  four styles typed, the paper preview and the PDF carry them at the same counts (15 cut-outline strokes, 150 hatch lines, 20 dimension strokes), bad values are refused in the row,
  styles survive a reload, Undo and Redo name and reverse one step, Reset returns the default sheet mark for mark; the exported PDF opened in the app's viewer shows them. A green
  run at commit fb49d93d and a red run against the old sheets.ts at both viewports. Code commits 57d2e325, ff9e79a5, 79f38969, fb49d93d.
  Remaining: Partial: styles are per kind of mark for the whole project, not per layer or per object (no drawing layers yet), with no pen-table import, no hatch pattern choice, no
  line-type or screening control and no per-sheet table. They apply to the sheet preview and sheet PDFs, not to the working canvas, DXF, DWG or IFC exports, or the alteration
  drawing-issue set PDF, which still draws every line at one weight in one grey. The browser evidence is the demonstration's plan viewport at 1:50; sections, elevations and the 1:100 and 1:200
  scales are covered by a unit test of the PDF marks only. Nothing was printed on paper; no production, native or hardware claim.

Other rows: no wording change. D-12, Q-07, Q-10 and C-12 only show stale (above).

## Collisions, questions, things outside my slice

- Collision: w-ux holds ArchitectWorkspace.tsx, ArchitectInspector.tsx and src/styles.css (U-09). C-13 needed none of them. It does block the editor half of C-12 (placing text,
  leaders and new dimension kinds needs a tool in ArchitectWorkspace.tsx and an inspector section); I have not touched either file.
- OWNER-QUESTION (chief's call, safe default applied: row stays partial): do ten project-wide roles count as "declared styles" for "Plot output matches declared styles", or should that wait
  for per-layer styles after C-06? Either answer leaves the row partial for now: the alteration drawing-issue set PDF does not honour the table and no paper plot was checked. The answer only
  matters once those two are closed. (Corrected 2026-10-28: this note first said my own reading was that the sentence is demonstrated for what is declared; that overclaimed.)
- Choices I made that are easy to change: the weight range 0.05 to 2 mm, the pen sizes offered (0.13, 0.18, 0.25, 0.35, 0.5, 0.7, 1), and the ten roles (plotStyles.ts).
- Outside my slice, not fixed: at 834x1112 the app's fixed Live assistant and Diagnostics bars cover the last 70 px or so of any scrolled content, so a control at the very end of a panel
  can sit under them (my panel is not last, so it is not affected). The npm ci rule differs between CLAUDE.md and the guardrail hook; I told you earlier.
