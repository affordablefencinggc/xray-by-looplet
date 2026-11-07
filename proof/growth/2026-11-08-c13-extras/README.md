# C-13 extras: plot styles at 1:50, 1:100 and 1:200 with a section and an east elevation, the real Export DXF download, and the same piece of paper at 100 percent

Proof only, new files only, one folder. No file under `src/` changed (`git status -- src` is empty; the journey's evidence records the source files clean). C-13 stays **partial**; nothing here ticks it.
Pin: integration tip `08ef2b434` (wave 107), branch `feature/proof-c13-extras-1108`, not pushed. Run on 2026-11-08, one browser job at a time on my own dev server (port 8127, stopped by an identity-checked script afterwards).

This is the delivery the chief ordered after the C-13 analysis (wave 106): (1) the October plot-styles idea at 1:100 and 1:200 with a section and an elevation viewport, through the real Export sheet as PDF button, both sizes; (2) the DXF facts on the real Export DXF download; (3) PDF captures at 100 percent that show what happens to hatching. It is a NEW journey, not an edit of the October one (that one was run unchanged in the analysis and is untouched).

## Result in one screen

One A3 sheet of the demonstration design: the plan, a section (A-A) and an east elevation, three viewports added with the real "Add viewport" button, "Sheet default scale" set to each scale. The three viewports draw **481 stroked marks** (plan 207, section 169, east 105).

**1. With no style declared, the PDF's legible band (0.18 to 0.9 pt, `sheets.ts:147`) moves most strokes at 1:100 and 1:200, and hatching ends up with the same weight as a cut outline.** Read back from the PDFs the real button downloaded (every one of the 481 marks is in the file at the width the band gives it, 485 strokes read back, the extra four are the page frame, title rule, scale bar and north arrow):

| Scale | Strokes the band moves | plan | section | east | Hatching (pt) | Cut outlines (pt) | Does hatching keep a weight of its own? |
|---|---|---|---|---|---|---|---|
| 1:50 | 23 of 481 (5 %) | 9 of 207 | 14 of 169 | 0 of 105 | 0.23 | 0.28, 0.45, 0.57, 0.9 | yes |
| 1:100 | 424 of 481 (88 %) | 172 of 207 | 155 of 169 | 97 of 105 | 0.18 | 0.18, 0.23, 0.28, 0.45, 0.68 | no: 0.18 is also an outline weight |
| 1:200 | 450 of 481 (94 %) | 190 of 207 | 155 of 169 | 105 of 105 | 0.18 | 0.18, 0.23, 0.34 | no |

These are the same numbers the node probe in the analysis gave (`2026-11-08-c13-analysis/probe/pdf-weight-bands.out.txt`), now through the real button, at both sizes, with three viewports on one sheet. After each export the page says "PDF export does not carry: the editable X-Ray design" (and, at 1:50 only, "17 drawn elements" cut off at their frame); it says nothing about weights.

**2. The paper preview does not apply the band. This corrects one sentence of my wave 106 analysis.** The analysis README said the preview "agrees with the PDF by construction (one path, `viewportBox`)", and the register's C-13 text says the table "is applied once so the paper preview and the exported PDF are drawn from the same marks". That holds for the marks, the inks and a DECLARED weight. It does not hold for a default weight: `DrawingPrimitives.tsx:19` paints every stroke at its model width (true to scale), and only the PDF writer clamps it. On the real page, 481 of 481 preview strokes were painted at their true-to-scale width at every scale (check "the paper preview paints every stroke at its true-to-scale width"). So with nothing declared, what the person sees and what prints differ for the strokes the band moves. Hatching, for one: on the preview it is 0.080 / 0.040 / 0.020 mm of paper at 1:50 / 1:100 / 1:200, in the PDF 0.081 / 0.063 / 0.063 mm (3.2 times heavier than the preview at 1:200).

**3. A declared table is exact at all three scales, in all three views, in the PDF and on the preview.** Typed into the Plot styles panel: cut outlines 0.5 mm #112233, hatching 0.09 mm #445566, dimensions 0.18 mm #aa1100. At 1:50, 1:100 and 1:200 the PDF holds all 140 cut-outline strokes at 1.42 pt, all 295 hatch lines at 0.26 pt and all 20 dimension strokes at 0.51 pt, each in its declared ink, and the preview paints the same strokes at the same declared weights. The three weights stay three different weights at every scale; that is the way to get the hierarchy back today.

**4. The real Export DXF download (227 entities) carries no plot style, and the app says so.** Details under "The DXF" below. A second reader (ezdxf 1.4.4, already installed) agrees with mine.

**5. The same 40 x 25 mm of paper, drawn from the downloaded PDFs at 100 percent and at 600 percent**, default weights beside the declared table (36 crops; the tablet run's 18 are byte-identical to the desktop run's): under "The crops" below.

**6. Three deliberate breaks, each served to the page by a Playwright route (the working tree is never touched), each caught at its named check at both sizes** (6 of 6 runs). The first attempt of the `band` break never reached the page: the dev server prints `.18`, not `0.18`, so my pattern matched nothing and the run came back green. The journey now counts, per size, how often the broken module was served and refuses to call a red run red unless it was served in both.

## The journey: `browser/c13-plot-scales.mjs`

41 checks per size, 82 in all, 0 browser errors, result PASS (`browser/c13-plot-scales.json`, console `browser/c13-plot-scales.out.txt`). Real pointer and keyboard events on buttons and text boxes; the two drop-downs (viewport projection, sheet scale) are set with Playwright's `selectOption`, which makes the browser fire its own change event. The PDFs are read with the October reader `pdf-marks.mjs` (byte-identical to the one the October journey used, SHA-256 starts 7d4787780c32, last changed in 1e2f8bf1d). What the app's own code draws is read in the page by importing `sheets.ts` and `model.ts` from the dev server (`viewportBox`, `sheetViewports`): the "predicted" width of each mark is my own transcription of the formula at `sheets.ts:147`, so the check compares the PDF with an independent statement of the rule, not with the writer itself.

1. Fresh design: no plot styles stored; Add viewport twice (section, east): the sheet holds plan, section, east.
2. At each of 1:50, 1:100, 1:200 with nothing declared: all three viewports at that scale; the real Export sheet as PDF; every mark in the file at the band's width; the preview paints true-to-scale widths; the share the band moves and whether hatching keeps a weight of its own (the numbers above are asserted as ranges: under 10 %, over 80 %, over 90 %); a 40 x 25 mm window of paper around a wall corner lies inside each viewport. Captures `01-sheet-1to50-default.png` and `02-sheet-1to200-default.png`.
3. The table typed with the keyboard; saved; at 1:200, 1:100, 1:50 the real export again: every cut-outline, hatch and dimension stroke in the PDF and on the preview at the declared weight and ink, three different weights. Capture `03-sheet-1to200-declared.png`.
4. The real Export DXF button: the file is `architect-design.dxf` (AC1027, 227 entities); entity-level colour, true colour, lineweight, thickness, linetype are all absent; one layer, colour 7, CONTINUOUS, no lineweight; no DIMENSION, HATCH or SOLID; only the CONTINUOUS line type declared; the table appears only in the embedded model (the 54 comment lines of group 999) and equals the saved design's; the notice the page shows after the download names "the declared pen colours and line weights"; the footer's own disclosure, opened, says "plot styles are not written" and the other three statements the file confirms (fills "outlines only, on colour 7", dimensions "not dimension entities", "only the CONTINUOUS line type"). Captures `04-dxf-notice.png` and `05-dxf-report-plot-styles.png`.

Red runs (`--expect-red=<name>`, files `browser/c13-plot-scales.red-<name>.json` and `.out.txt`, failure captures and the file the broken page produced in `runs-red/<name>/<size>/`):

| Break (one module served broken) | What it does | Caught at | Both sizes |
|---|---|---|---|
| `band` (`sheets.ts`) | the PDF writer's band 0.18 to 0.9 pt is widened to 0.01 to 9 pt | "1:50: every stroke ... in the downloaded PDF at the width the band gives it": 23 missing (the ones the check prints are all 0.9 pt) | yes |
| `weights` (`sheets.ts`) | the PDF writer ignores a declared paper weight | "1:200 declared: every cut outline, hatch line and dimension stroke ... at its declared paper weight and ink": 0 of 140 cut-outline strokes at 1.42 pt | yes |
| `dxf` (`dxfLayers.ts`) | the layer table is written with colour 1 instead of 7 | "every layer of the DXF is colour 7, CONTINUOUS and has no lineweight": colour "1" | yes |

Note on the `weights` break: only the cut outlines go red, because `applyPlotStyles` also sets the stroke's width to `weightMm x scale`, so a declared weight that already lies inside the 0.18 to 0.9 pt band (hatching 0.26 pt, dimensions 0.51 pt) prints exactly even without `weightMm`. Only a declared weight outside the band (here 0.5 mm = 1.42 pt) depends on the `weightMm` path. That is how the code works, not a defect; it is why the red check is the cut outline.

## The DXF

The file the real button downloads (`runs/<size>/architect-design-declared.dxf`, 32,750 bytes, the table declared) read two ways: as plain groups by the journey, and by ezdxf (`probe/ezdxf-read-downloads.py`, output `probe/ezdxf-read-downloads.out.txt`).

- 227 entities in the model space: LINE 186, LWPOLYLINE 15, TEXT 20, ARC 2, CIRCLE 4. No DIMENSION, HATCH, SOLID or MLEADER.
- Entities that set a colour: 0; a true colour: 0; a lineweight: 0; a linetype: 0; a thickness: 0.
- One layer in the file, `LEVEL_Ground`: colour 7, CONTINUOUS, no lineweight. (ezdxf lists layers `0` and `Defpoints` as well because it adds them when it reads; its audit says 0 errors, 2 fixes.) Line types: CONTINUOUS only (ezdxf adds ByBlock and ByLayer). What a plot would use: all 227 entities by layer, colour 7, no lineweight.
- The declared inks appear nowhere in the file except inside the embedded model (base64 in 54 comment lines, group 999), where `plotStyles` equals the saved design's.
- On screen, after the download: "Exported architect-design.dxf. DXF export does not carry: heights of 5 walls, 1 roof, 5 dashed lines, 4 dimensions, fill colours of 6 walls and slabs, the declared pen colours and line weights, 1 drawing sheet." The opened report says under Does not carry: "The declared pen colours and line weights: plot styles are not written"; "Fill colours of 6 walls and slabs: outlines only, on colour 7; wall hatching is written as lines"; "4 dimensions: written as lines and text, not dimension entities"; "5 dashed lines: ... the file declares only the CONTINUOUS line type". Every one of these is true of the file.
- The Export DWG button is disabled in this web run ("DWG conversion is available in the Windows desktop app. Use DXF on the web."): the DWG route was not exercised.

So a CAD user who opens the file sees one layer, one colour, no weights. Whether the table should travel in the DXF is the owner decision already waiting (the chief's fix A); this adds the measured picture of what the file is today.

## The crops

`probe/render-crops.mjs` draws the PDFs the journey downloaded the way a viewer draws them (pdf.js 6.3.289 in headless Chromium; the same node http server pattern as `2026-11-06-c13-alteration-pdf/browser/render-pdf-pages.mjs`, which it is derived from; nothing leaves the machine). Each picture has two panels of the SAME 40 x 25 mm of paper around a wall corner of the viewport (the corner nearest the middle of the viewport), default weights on the left, the declared table on the right, at 100 percent (96 pixels per inch, 4/3 pixel per point, what a viewer shows at "100 %") or 600 percent (8 pixels per point). A window of paper, not of model: at 1:50 it holds 2 x 1.25 m of building and at 1:200 it holds 8 x 5 m, so the three scales show the same piece of paper. `crops/crops.json` has every crop's window in PDF points, its pixel size and SHA-256. The crops drawn from the desktop run's PDFs and from the tablet run's PDFs are byte-identical, 18 of 18 pairs (`probe/render-crops.out.txt`).

What the pictures show (opened: `plan-1to50`, `plan-1to100` and `plan-1to200` at 600 %, the same three at 100 %, `section-1to100` at 600 %, `east-1to200` at 600 %):

- `plan-1to50-600pct.png`: default: wall outlines (dark grey) clearly heavier than the thin grey-green hatch lines across the tan wall. Declared: heavy navy outlines hugging the wall, the hatch still readable as fine diagonal lines inside.
- `plan-1to100-600pct.png`: default: outline and hatch are the same fine grey line (0.18 pt hatch, 0.18 to 0.28 pt outlines); the wall reads as a pale tan strip with a faint edge. Declared: heavy navy outlines, fine hatch between them.
- `plan-1to200-600pct.png`: default: everything is the same hairline; the wall between STUDIO and WORKSHOP is a tan sliver with a hatch pattern and edges that cannot be told apart. Declared: 0.5 mm outlines on a wall that is 1 mm of paper wide close it into a solid dark bar; the hatching (0.09 mm) inside is not visible. That is the declared table overshooting at a small scale, not the app: plot styles are project-wide, so the 0.5 mm that suits 1:50 is also applied at 1:200 (owner question below).
- `section-1to100-600pct.png`: default: the cut wall and the floor slab have outlines and hatch in one fine grey weight. Declared: heavy outlines, fine hatch.
- `east-1to200-600pct.png`: default: the whole elevation (roof edge, eaves, wall) is one hairline. Declared: one heavy weight for the whole silhouette (an elevation's roof, eaves and wall all carry the same role, so a table cannot tell them apart).
- The 100 percent crops are small (151 x 94 pixels a panel) and show the same differences at actual size: at 1:50 the hatched wall has a visible edge in the default panel and a dark edge in the declared one; at 1:200 the default wall is a pale sliver and the declared wall a dark bar.

pdf.js draws a stroke at its true width (a 0.18 pt line is about a quarter of a pixel at 100 %, drawn as a light line). Other viewers may thicken hairlines to one device pixel, so how faint the default looks at 100 % depends on the viewer. The widths in the file (the table above) are the facts; the pictures show one renderer's reading of them.

## What I opened and what I relied on

Opened (looked at with my own eyes): all 10 green captures (five per size), all 6 red failure captures, 8 of the 36 crops (the eight listed above; the other desktop crops and, by the byte-identity above, all the tablet crops were not opened one by one), the ezdxf output, and these lines of the app: `sheets.ts:133-197` (the PDF writer; `:147` the stroke width), `DrawingPrimitives.tsx:19`, `plotStyles.ts:63-77` (`applyPlotStyles`), `conversionReport.ts:67-100` (the DXF report), `ArchitectSheets.tsx:1154-1186` (the preview) and `:1046-1062` (Sheet default scale sets every viewport), `ArchitectCadExchange.tsx:311-339` and `:521`.
Relied on (not re-proved here): the October reader `pdf-marks.mjs` and `walk-lib.mjs` (byte-identical, SHA-256 start 6a8efe66fd23 for the latter), pdf.js's rendering, ezdxf 1.4.4, the C-13 analysis's own findings about the canvas and the DWG route.

## Limits

One design (the demonstration), one paper (A3), three viewports at one level (no north, south, west or schedule viewport), three of the ten roles declared (the other seven were not exercised here; the analysis covered all ten). The table I declared is mine. Chrome's own PDF viewer, Acrobat and a CAD application were not used: the crops are pdf.js, the DXF was read by two readers I run (the journey's groups and ezdxf), neither a CAD product. No phone-width look (nothing in the UI changed). The DWG route is not available in this run. Jev review is pending and nothing here claims it.

## Owner questions (unnumbered; the chief numbers them on relay)

- **Default weights, preview against PDF.** With nothing declared, the paper preview draws every stroke at its true-to-scale width and the PDF moves 5, 88 and 94 percent of them into 0.18 to 0.9 pt (hatching 0.040 and 0.020 mm on screen against 0.063 mm printed at 1:100 and 1:200). Should the preview show what will print (apply the same rule on screen), or should the PDF print true widths? Whatever default-weight rule is chosen (the questions already on the ROAD list that gate fix B), one function should apply it so the preview and the PDF cannot differ.
- **One table for every scale.** Plot styles are one table for the project. The 0.5 mm cut outline that gives a clear 1:50 sheet closes a 200 mm wall at 1:200 into a solid bar and hides its hatching. Should a weight be able to follow the viewport's scale (or should a table be per scale or per viewport), or is one table per project right?
- **Say it in the PDF report.** "What the PDF keeps and does not carry" counts the elements cut off at a frame but is silent on strokes the band moved (424 of 481 at 1:100). Should it say how many strokes printed at the legible minimum or maximum, and name hatching and cut outlines when they end up the same weight?

## Proposed register wording (the chief decides; I do not edit the register)

Update 2026-11-08 (w-editor, proof only; stays partial): the real Export sheet as PDF and Export DXF buttons were pressed on one A3 sheet holding a plan, a section and an east elevation of the demonstration design (481 stroked marks) at 1:50, 1:100 and 1:200, at desktop 1280x800 and tablet 834x1112 (41 checks per size, 0 browser errors; red against three deliberate breaks served to the page). With no style declared the PDF's 0.18 to 0.9 pt band moves 5, 88 and 94 percent of the strokes, and from 1:100 up hatching prints at the weight of the thinnest cut outline; the paper preview does not apply the band (it paints true-to-scale widths), so for default weights it and the PDF differ (this corrects the clause that they agree by construction: that holds for marks, inks and declared weights). A declared table (cut outlines 0.5 mm, hatching 0.09 mm, dimensions 0.18 mm) is exact at every scale in plan, section and elevation, in the PDF and on the preview. The downloaded DXF (227 entities) sets no colour, true colour, lineweight, thickness or linetype on any entity, has one layer in colour 7 and only the CONTINUOUS line type, carries the table only inside the embedded model, and says so in its notice and report; ezdxf agrees. Proof: `proof/growth/2026-11-08-c13-extras/README.md`.

## Files

- `browser/c13-plot-scales.mjs` the journey (also `--expect-red=band|weights|dxf`, `--only=desktop`); `.json` evidence (green, and `red-<name>`); `.out.txt` console.
- `runs/<size>/`: the captures `01` to `05`, the six PDFs the real button downloaded (`export-default-1to<N>.pdf`, `export-declared-1to<N>.pdf`), the DXF, `crop-geometry.json` (the windows, in PDF points with y from the bottom).
- `runs-red/<break>/<size>/`: the failing check's screenshot and the file the broken page produced.
- `probe/render-crops.mjs` (+ `.out.txt`), `probe/ezdxf-read-downloads.py` (+ `.out.txt`), `crops/<size>/<view>-1to<scale>-<100|600>pct.png` and `crops/crops.json`.
- `run-chain.sh` the order the runs were made in. Screenshots (and the crops) are also filed in the library under C/C-13/2026-11-08 (labels `c13-plot-scales`, `c13-plot-scales-red-<break>`, `c13-crop`; the tablet crops were skipped as byte-duplicates of the desktop ones).

Re-run, from the clone, with the dev server up on 8127 (`export PATH="$PWD/node_modules/.bin:$PATH"; node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`): `node browser/c13-plot-scales.mjs`, then (server stopped) `node probe/render-crops.mjs` and `python -I probe/ezdxf-read-downloads.py`.
