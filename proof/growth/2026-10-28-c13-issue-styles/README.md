# C-13 review fixes: an issue keeps its plot styles, the issued set names them, and the plot styles panel marks only the box that was refused

Row: C-13 Hatches, lineweights and plot styles. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval. Synthetic fixture only (the built-in
demonstration design). Headless Chromium at desktop 1280x800 and tablet 834x1112, real keyboard and pointer events. No production, native or hardware claim.

Branch `feature/editor-plotstyles-issue-snapshot` (clone `C:\repos\xray-engine-w-editor`), based on 3fc9d691; none of its files differ between 3fc9d691 and the current integration tip 13f9cbe0.
Code commits 2ffab4df (issue snapshot and keywords) and 1e2f8bf1 (the panel, the tests, the PDF reader). Gates and every number are in `tests/gates.txt`.
Source of the findings: `C:\repos\xray-coordination\review-2026-10-28\w-editor.md`, findings 1, 14, 15, 16, 17 and 19 (code) and 2, 18, 20 and 21 (this package's older notes, corrected in
`proof/growth/2026-10-27-c13-plot-styles/README.md` and `tests/gates.txt`).

## What was wrong (from the review, and re-measured here by the red runs below)

1. **The saved issue left out the plot styles** (finding 1, major). `recordDrawingIssue` wrote a snapshot without them and the strict snapshot schema had no field for them, so a drawing recreated from
   the issue (the historical preview and Export issued PDF) plotted in default inks and weights. The styles used at issue time were stored nowhere. While fixing it I found the same gap for **free
   dimensions** (C-12): they were not in the snapshot either, so a recreated issued drawing lacked them.
2. **The issue-set PDF did not carry the plotstyle keywords** (finding 14). A single sheet writes them; the formally issued set, which copies pages into a new document, never did.
3. **A refusal marked both boxes of the row, and nobody could see the mark** (findings 15 and 17). The message was kept per row, so a refused colour also marked the weight box invalid. The mark's
   border colour lost to a more specific workbench rule, so a sighted person saw no difference. A refused text also stayed in its box, unmarked, beside a later "Saved." note.
4. **The "a weight on text" refusal test passed for the wrong reason** (finding 16): the case had no colour, so the schema refused it whether or not a weight on text is allowed.
5. **Evidence covered one view** (finding 19): every PDF comparison used the demonstration's plan at 1:50, so the level role and the drawn role never reached a tested PDF.

## What changed

- `issueHistory.ts`: the snapshot schema takes optional `plotStyles` and `freeDimensions`; `recordDrawingIssue` stores them when the design has them and stores nothing otherwise, so an issue made without
  them is byte for byte what it was (a test pins that). `revisionDelta.ts` `extractProjectModel` passes them on, so `issuedDrawing()` returns a model that plots as the issued sheet did.
- `sheets.ts`: `exportIssueSetPdf` writes the same plotstyle keywords a single sheet writes.
- `PlotStylesPanel.tsx`, `plotStyles.css`: the message names its field; only the refused box is marked; a box goes back to its stored value when a refusal on it is replaced; the mark is forced over the
  workbench rule (border colour and an inset line).
- Tests (`pdfStyleParity.test.ts`, `issuedDrawing.test.ts`): a drawing recreated from an issue, after the live styles are reset and the free dimension removed, has the issued styles and free dimensions and
  plots the same strokes, fills and text as the issued sheet; the issue-set PDF names the declared table; a snapshot without styles has neither key and old records read back unchanged; a weight on
  text beside a valid colour is refused; all ten roles reach the PDF across a plan at 1:50 and 1:200 and a section and an east elevation at 1:100, with a line, a circle and an arc.
- The stream readers of the earlier C-13 package (`pdfStyleParity.test.ts` `contentOperators`, `browser/pdf-marks.mjs`) no longer let a stream that ends in a carriage return fall out. The six committed C-13
  PDFs read identically with the old and the new pattern, so that package's counts stand. `issueSignOff.test.ts` has the same pattern; it is not mine and I left it.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `pdfStyleParity.test.ts` (13), `issuedDrawing.test.ts` (4) | 17 pass; 4 are new here |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 9 of 9 turn a test red; restored 17/17 |
| Browser journey, green | `browser/c13-issue-styles.mjs` / `c13-issue-styles.json` | 27 checks pass at each viewport, 0 browser errors |
| Red, previous panel and stylesheet | `browser/c13-issue-styles.red-panel.json` | both viewports fail "only the colour box is marked invalid, not the weight box beside it" |
| Red, previous issue code and keywords | `browser/c13-issue-styles.red-snapshot.json` | both fail "the issued PDF set names the declared styles in its keywords" |
| Red, previous issue history and delta only | `browser/c13-issue-styles.red-history.json` | both fail "the issue is recorded with its styles in the saved design" |

The journey: declare Cut outlines #112233 at 0.5 mm; type the word red as a colour (refused, only that box marked and drawn with the refusal border, its neighbour not, the word kept for correcting);
type 5 as a weight (now only the weight box is marked and the refused word has gone from the colour box); type a valid colour (saved, the refused weight is not left behind: the box shows the stored 0.5, nothing
is marked, the stored weight is still 0.5). Then reset, declare three styles, issue A-101 with Review issue and Export issue PDF: the set names the styles in its keywords and draws the cut outlines in
#112233 at 1.417 pt; the saved issue holds the styles. Reset the live styles; open the saved issue with Inspect layout: the historical preview still draws the cut outlines in #112233 at 25 drawing units,
the dimensions in #aa1100 and the text in #005588, with no cut outline in the default ink; Export issued PDF draws them the same way, names the styles in its keywords and has the same number of issued-ink
cut outlines as the set that was issued; Return to live design and the preview is the default.

### Captures, opened and what I saw (`runs/<viewport>/`)

- `01-refused-colour-marked.png`: the Cut outlines row. Swatch dark navy; the colour box holds "red" with a dark red border (and the blue focus ring); the weight box beside it holds 0.5 with an ordinary border;
  under the row's name, full width, in dark red: "A colour is six hex digits such as #112233. Nothing was saved." The rows below show Default boxes and dashed swatches. On the tablet the boxes sit on their own line
  under the name; the picture is otherwise the same.
- `02-saved-after-refusal.png`: the same row after "445566" is typed: swatch slate, colour "#445566", weight "0.5", in green "Saved. The paper preview and the next PDF export use it."; no box marked.
- `03-issued-preview-keeps-styles.png`: the saved issue opened after the live styles were reset. Desktop: the A3 sheet with dark navy cut outlines over the beige fills, red dimension lines and blue labels, title block
  "A-101 / REV A / A3", the Drawing sheet panel's "Current issued sheet" above. Tablet: the "HISTORICAL ISSUE" banner ("Viewing issued drawing for Rev A ... issued on 2026-10-27", Return to live design),
  Export issued PDF, and the same styled sheet at the small size.
- `runs-red-panel/*`, `runs-red-snapshot/*`, `runs-red-history/*`: `red-state.png` where each red run stopped. They show the page, not the failure; the failing check is in the result JSON.
- `runs/<viewport>/issue-set-rev-A.pdf` and `issued-drawing-recreated.pdf`: the two PDFs the real buttons produced.

## Limits (what this does not show)

- The browser journey is the demonstration's plan at 1:50. Sections, elevations and the 1:100 and 1:200 scales are covered by the unit test of the PDF marks, not by a browser run.
- The D-15 revision delta still cannot report a style change between two issues (finding 1's last point). The snapshot now holds the styles, so it could; I did not touch D-15, a verified row.
- The alteration drawing-issue set PDF (`alterationIssueExport.ts`) still draws every line at one weight in one grey and ignores the table; C-13 stays partial for that reason, among others.
- Callouts (D-12) are not part of a snapshot, so a recreated issued drawing carries none; that is D-12's own limit.
- The refusal message is still printed under the row's name, not directly under the box.
- No paper print; one synthetic design; headless Chromium at two sizes.

## Found outside my slice

- `src/studio/architect/issueSignOff.test.ts` line 14 finds PDF streams with a byte pattern whose optional carriage return can drop a stream that ends in one (see `reference-pdf-link-readback` in my notes). It reads
  fine today; it is not mine.
- The free dimensions missing from the snapshot (item 1 above) is the same defect as the plot styles and was not in the review.

## Reproduce

    node --experimental-strip-types --test src/studio/architect/pdfStyleParity.test.ts src/studio/architect/issuedDrawing.test.ts
    node proof/growth/2026-10-28-c13-issue-styles/browser/c13-issue-styles.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-28-c13-issue-styles/tests/red-mutations.mjs

The three red browser runs use `--expect-red=panel`, `--expect-red=snapshot` and `--expect-red=history` with the previous files put back (`git show 3fc9d691:<path>`) and restored afterwards.
