# C-13 analysis: Hatches, lineweights and plot styles

Row C-13 (register line 138): **"Plot output matches declared styles."** The catalogue states the acceptance more widely: **"Screen and exported output agree on declared styles."** State: partial. This is analysis and proof only: no file under `src/` was changed. The chief asked for it on 2026-11-08 (wave 105), in the same shape as the C-08 and C-12 analyses: run the cited journeys unchanged first and say what drifted, probes on the real exporters, a clause-by-clause verdict, owner questions unnumbered.

Run on 2026-11-08, about 08:12 to 08:25 Brisbane, headless Chromium on my own dev server (port 8127, stopped afterwards), on a tree equal to the integration tip 213239c91 (wave 105). The probes ran on the same tree.

## 1. Verdict

1. **C-13 stays partial. Nothing I ran contradicts what the row claims, and nothing drifted.** All five journeys the row cites were RUN unchanged (byte-identical copies, SHA-256 in section 2), one after another as one browser job: every check holds at desktop 1280x800 and at tablet 834x1112. The oldest one reproduces the October numbers exactly (186 screen lines, 7 distinct styles, all in the PDF at 1:50, 9 held to the 0.18 to 0.9 pt band).
2. **"Declared" means two different things in this row, and they fare differently.**
   - **A person's table** (Design > Drawing sheets > Plot styles: ten roles, a pen colour and a paper weight each) reaches the paper preview, the sheet PDF, the issue-set PDFs and the alteration issue-set PDF **exactly** (0.5 mm is 1.42 pt at 1:50, 1:100 and 1:200; read back from real PDFs in browser journeys at both sizes, and in unit tests across plan, section and elevation at the three scales).
   - **The app's own default weights** ("a weight that follows the sheet scale") are held in a 0.18 to 0.9 pt band. At 1:50 the band moves 9 of 207 stroked marks (4 %); at **1:100 it moves 83 %, at 1:200 92 %**: the hatch lines and the thinnest cut outlines come out at the same 0.18 pt, and an elevation at 1:200 is drawn at one weight throughout. The register's "hatch and outline weights stay distinct on paper" is true at 1:50 only. The existing parity tests cannot see this: they derive the PDF width with the clamp already applied.
3. **The DXF carries no style at all.** In a DXF written with all ten roles declared, none of 227 entities (251 in the rich design) sets a colour, a lineweight, a thickness or a linetype, read by my own reader and by a second one (ezdxf); every layer is colour 7, continuous; hatch lines and outlines differ only by entity type (LINE against LWPOLYLINE). The declared table survives only inside the embedded-model comment lines that X-Ray's own import reads, and is lost as soon as a CAD package saves the file. DWG is the same DXF converted by the local translator (`ArchitectCadExchange.tsx:354`). The app says so itself in "What each export keeps and does not carry" ("plot styles are not written", "outlines only, on colour 7; wall hatching is written as lines", `conversionReport.ts:74-75`), so this is a disclosed limit, not a hidden one. Against the register's "plot output" (the PDFs) the table is met; **against the catalogue's "screen and exported output" the DXF and DWG are not met.**
4. **"Screen".** The paper preview agrees with the PDF by construction (one path, `viewportBox`). The working canvas does not apply plot styles (185 of 227 marks differ from the paper once a table is declared), by design as far as the code and the panel's own words go ("The paper preview and the exported PDF both use them").
5. **Hatches.** Only the hatch lines are a styled role. The pattern is fixed (horizontal for brick, 45 degrees for everything else), the spacing is fixed in model millimetres (120 mm, 70 mm for insulation: 2.4, 1.2 and 0.6 mm on paper at 1:50, 1:100 and 1:200), and the fill colours of the materials are never styled.
6. **Closing the row needs builds and one decision**: the DXF carrying the table, defaults whose hierarchy survives at 1:100 and 1:200, per-layer styles, hatch pattern choice, line types, a pen table; and the standing owner question (ten project-wide roles or per-layer). The proof-only work left is small (section 6). Source fixes need the chief's GO: files, the ticked rows that list them and the first test are in section 5.

## 2. The five journeys, run unchanged

Each copy sits in its own folder `proof/growth/2026-11-08-c13-analysis-<name>/browser/` with the output of this run (`<harness>.out.txt`), the evidence JSON and the captures in `runs/`; each folder has a short README. The copies are byte-identical to the originals (SHA-256 first 12 characters compared, helpers included); each journey's own red run (deliberate breaks of src) was not repeated.

| # | Journey (copy) | Original package | SHA-256 | What it asserts | Desktop | Tablet |
|---|---|---|---|---|---|---|
| 1 | `c13-screen-pdf-style-parity.mjs` | `2026-10-22-c13-screen-pdf-style-parity` | e60795c4e0a6 | the plan's screen lines against the strokes in the exported PDF at 1:50: 186 lines in 7 width and colour styles, all in the PDF in the same colour at the scale's width, 9 held to the 0.18 to 0.9 pt band | PASS (186, 7, 9) | PASS (186, 7, 9) |
| 2 | `plot-styles.mjs` (+ `pdf-marks.mjs`) | `2026-10-27-c13-plot-styles` | 67ec568f1cbe | a person declares styles with the keyboard: the panel (ten kinds, text colour only, fits the width, touch size), saved styles, the paper preview strokes (#112233 at 0.5 mm, #445566 at 0.09 mm, #aa1100 at 0.18 mm), the exported PDF (1.417 pt, keywords naming the table), refusals with reasons, a reload, Undo and Redo named, Reset | 42/42 | 42/42 |
| 3 | `c13-issue-styles.mjs` | `2026-10-28-c13-issue-styles` | 04ddc35d2358 | Part A: a refusal marks only the box that caused it. Part B: a drawing set issued with styles keeps them: the PDF set names them and the saved issue, opened later, draws and exports with the issued inks and weights although the live design was reset | 27/27 | 27/27 |
| 4 | `c13-alteration-pdf.mjs` (+ `pdf-pages.mjs`, `render-pdf-pages.mjs`) | `2026-11-06-c13-alteration-pdf` | a390211f62dd | the real Download Issued PDF button on the alteration set: seven pages, every mark drawn (293 strokes on a plan), declared weights and colours exact per role, every other stroke inside the band, text coloured, right way up at the registered 1:100; a set registered 1:20 is drawn at 1:75 or 1:50 and says so | plotted 22/22, fit 7/7 | plotted 22/22, fit 7/7 |
| 5 | `hide-show-journey.mjs` (+ `activity-harness.mjs`, `hide-hook.mjs`) | `2026-11-06-cleanup-only-effects` | bfc2d64e0cbf | not about plot styles: the four cleanup-only effects found on the way (wk-effects, wave 84), the real components under React's Activity (its captures are the journey's own harness page, not product screens); the row cites it | confirm 5/5, takeoff 7/7, archive 6/6, ncc 3/3, strict 4/4 | the same |

Journey 4 also compares the operators of the PDFs downloaded at the two sizes: identical. Output lines of every run are quoted in the folder READMEs.

## 3. The sentence, clause by clause

| What is declared, and where it should show | Evidence | Verdict |
|---|---|---|
| **A person's table on the paper preview** | journey 2 reads the preview's strokes from the page; `pdfStyleParity.test.ts:226` | met |
| **A person's table in the sheet PDF**: colour and paper weight exact, text colour, the table named in the keywords | journey 2 (1.417 pt for 0.5 mm); the unit tests over plan 1:50, section 1:100, east 1:100 and plan 1:200 on A1 (`:309`); probe section 4b (0.5, 0.09 and 0.18 mm read back at 1:50, 1:100 and 1:200) | met |
| **In an issue-set PDF and in a saved issue** (the issue keeps the table it was made with) | journey 3 | met |
| **In the alteration issue-set PDF** | journey 4 | met |
| **On the working canvas** | `ArchitectWorkspace.tsx:431` takes `primitives()` without `applyPlotStyles`; probe 4c: 185 of 227 marks differ | not applied, by design; owner question |
| **In the DXF** (and so the DWG) | `exchange.ts:31` takes `primitives()` without styles; `dxfLayers.ts:49` writes colour 7 for every layer; probe 4d, read by two readers: no entity carries a colour, lineweight, thickness or linetype; the export report discloses it (`conversionReport.ts:74-75`) | **not met**, and disclosed |
| **The app's own defaults in the PDF**: "a weight that follows the sheet scale" | `sheets.ts:147` (the band); probe 4a | holds at 1:50 (4 % moved); at 1:100 and 1:200 83 % and 92 % are moved and the hierarchy collapses |
| **Hatching** | role `hatch` styled (colour and weight); pattern, spacing and fills not | partly; no pattern choice |
| **Per layer, per object, per sheet, line types, screening, a pen table** | `plotStyles.ts`: ten project-wide roles only | not built |
| **A style change between two issues** | the revision delta cannot report one (register) | not built |

## 4. What the files hold (measured, not read from the code)

Two node probes on the real exporters (4a to 4c are one, 4d the other) and a Python reader for the DXF files the second wrote, in `probe/` (each writes an `.out.txt`; the node ones also a `.json`).

### 4a. The legible band at 1:50, 1:100 and 1:200 (`pdf-weight-bands.mjs`)

The probe takes the marks a PDF is drawn from (`viewportBox`), predicts each stroke's width as the code does (`sheets.ts:147`: model width x 72/25.4 / scale, held to 0.18 to 0.9 pt), exports the real PDF and reads its strokes back the way `pdfStyleParity.test.ts` does (graphics-state aware). Every predicted stroke is in the real PDF in every case; the PDF draws four more (sheet frame, title rule, scale bar), reported as extras. Demonstration house, A3, no table declared:

| View | Scale | Stroked marks | Moved by the band | Hatch weight (pt) | Cut outline weights (pt) | Hatch distinct from every outline? |
|---|---|---|---|---|---|---|
| plan | 1:50 | 207 | 9 (4 %) | 0.23 | 0.28, 0.45, 0.57 | yes |
| plan | 1:100 | 207 | 172 (83 %) | 0.18 | 0.18, 0.23, 0.28 | **no** (the thinnest outline is 0.18) |
| plan | 1:200 | 207 | 190 (92 %) | 0.18 | 0.18 | **no** (one weight) |
| section | 1:50 | 169 | 14 (8 %) | 0.23 | 0.28, 0.9 | yes |
| section | 1:100 | 169 | 155 (92 %) | 0.18 | 0.18, 0.45, 0.68 | **no** |
| section | 1:200 | 169 | 155 (92 %) | 0.18 | 0.18, 0.23, 0.34 | **no** |
| east elevation | 1:50 | 105 | 0 | none | 0.28, 0.57 | n/a |
| east elevation | 1:100 | 105 | 97 (92 %) | none | 0.18, 0.28 | n/a |
| east elevation | 1:200 | 105 | 105 (100 %) | none | 0.18 | n/a: every stroke is 0.18 pt |

Per role in the plan at 1:200: all 15 cut-outline marks (true width 0.07 to 0.14 pt), all 150 hatch lines (0.057 pt), both door swings and all 8 grid lines are raised to 0.18 pt, and so are 12 of the 20 dimension strokes and 3 of the 11 door and window strokes; only the section line (0.26 pt) and the larger door, window and dimension strokes stay above the floor. The band is a deliberate floor ("nothing is hairline"), and the register states the 9 marks at 1:50 as a limit; what is new is how fast it grows with the scale.

### 4b. A declared weight is exact (same probe)

With wall 0.5 mm, hatch 0.09 mm and dimension 0.18 mm declared, the PDF holds 15 strokes at 1.42 pt, 150 at 0.26 pt and 20 at 0.51 pt at 1:50, 1:100 and 1:200 alike: the hierarchy survives every scale once the person declares it. The hatch pattern does not follow the scale, though: its spacing is fixed in model millimetres, so a declared 0.09 mm hatch covers 4 %, 8 % and 15 % of the paper at 1:50, 1:100 and 1:200.

### 4c. Working canvas against paper (same probe)

With three roles declared, the canvas (`primitives(p, level, view)`, as `ArchitectWorkspace.tsx:431`) and the paper (`viewportBox`) hold the same 227 marks; **185 differ** in stroke colour or width, in the roles wall, hatch and dimension.

### 4d. What the DXF carries (`dxf-style-carry.mjs`)

All ten roles declared, real `exportDxf`, read with a plain group-code reader:

| Design | Entities | Carrying a colour (62), lineweight (370), thickness (39) or linetype (6) | Layer table | Where the table is |
|---|---|---|---|---|
| demonstration house | 227 (186 LINE, 15 LWPOLYLINE, 20 TEXT, 4 CIRCLE, 2 ARC) | **0** | `LEVEL_Ground`: colour 7, CONTINUOUS, no lineweight | only in 48 comment lines (group 999) of the embedded model |
| rich design (4 drawing layers, curves, notes, blocks) | 251 by ezdxf's count (255 group-code records: ATTRIB and SEQEND counted too) | **0** | General, Annotation, Existing, Frozen: all colour 7, CONTINUOUS, no lineweight | only in 273 comment lines |

**A second reader.** `probe/ezdxf-read.py` (ezdxf 1.4.4, already installed; Python in isolated mode, the script outside the data folder) reads the two files the probe wrote (`probe/dxf/`): for every entity, no colour, no true colour, no lineweight, no linetype and no thickness is set on the entity itself (0 of 227 and 0 of 251), the layers have colour 7 and no lineweight, so a plot takes every entity "by layer" with the CAD default weight; `$ACADVER` is AC1027 (R2013), which allows lineweights and true colours, so the format is not what stops it. ezdxf's audit: 0 errors.

X-Ray's own import of the untouched file keeps the table; after a CAD package adds one entity and saves, the import gives references only and the table is gone (null).

## 5. What is short, and what kind of work it is

| Item | Kind | Files, and the ticked rows that list them | The first test I would write |
|---|---|---|---|
| **The DXF carries the declared table** (and, if wanted, the defaults) | build, moderate; needs an owner decision (true colour 420 or the nearest ACI index; weights rounded to the 24 standard lineweights; what an undeclared role writes) | `exchange.ts` (C-05, C-06, C-10, I-01); the mapping in a NEW module (nothing lists it) | a new suite: a design with the table of the unit tests; every LINE, LWPOLYLINE, CIRCLE and ARC of a declared role carries group 420 and 370 equal to its declaration (nearest standard weight), TEXT the text colour; a design with no table exports byte for byte as before; red today (0 entities carry either) |
| **Defaults whose hierarchy survives 1:100 and 1:200** | build, small; needs an owner decision (a paper-weight step for each role, or a lower floor) | `sheets.ts:147` (I-08, D-08, D-12) and/or `drawing.ts` default widths (C-06, C-07, C-10) | at 1:100 and 1:200 the hatch weight is below the thinnest cut outline in plan, section and elevation (red today: equal) |
| **The working canvas shows the table** (an option) | build; design decision | `ArchitectWorkspace.tsx` (11 ticked rows: C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12) or a prop into `DrawingPrimitives.tsx` (none, but the workspace still passes it) | the canvas strokes a declared role at the declared width in canvas units |
| Per-layer or per-object styles, hatch pattern choice, line types, screening, a pen table, a per-sheet table | build, large | `plotStyles.ts` (none), `drawing.ts`, `sheets.ts`, the panel | per feature |
| A style change in the revision delta | build, small | `revisionDelta.ts` | a changed role shows as a change |
| The band's growth and the DXF facts in a browser, from the app's own downloads | proof only | new harness files | section 6 |

The expiry lists are the register's code lists (counted by grep, before the real check, which also reads the package code lists). I did not build or edit anything for this.

## 6. Scenarios I would add (all proof only)

| # | Scenario | State |
|---|---|---|
| P1 | The band table of 4a as a fact table (not a test: a test now would pin 83 % and 92 %, which the owner may want changed) | done as a node probe |
| P2 | The DXF facts of 4d read by a second reader (ezdxf, installed here) | done on the files the exporter writes (`probe/ezdxf-read.py`); NOT done on the app's real Export DXF download in a browser |
| P3 | The same journey as the October one but at 1:100 and 1:200 and with a section and an elevation viewport, from the Export sheet as PDF button: closes "the browser journey is the demonstration plan at 1:50 (sections, elevations and other scales are unit-tested only)" | not done |
| P4 | Captures of the exported PDF at 100% in a viewer, default against declared, hatch and outline at 1:50, 1:100 and 1:200: what the collapse looks like on paper | not done |

## 7. Observations (not blockers)

- **The tests derive the clamp.** `pdfStyleParity.test.ts:45` and `:137` compute the expected PDF width as `clampPt(width x s)`, so the band can never fail them, and the declared-style tests use `have >= members.length`: they prove the PDF has at least as many matching strokes, not exactly as many.
- **The panel is honest.** "The paper preview and the exported PDF both use them. A row left on Default keeps the colour the app gives it and a weight that follows the sheet scale." (capture `02a-plot-styles-top.png`); it does not mention the DXF.
- **The alteration stage PDF** (`exportAlterationStagePdf`) draws through `exportDrawingPdf`, so the table applies there too; I found no exporter that draws strokes without it except the DXF.
- **Fills.** "Fills are material colours, not pen colours, so a style never changes them" (`plotStyles.ts`): a person cannot restyle the wall fill colours; the DXF writes no fill.
- **The embedded model** in the DXF is how X-Ray's own round trip keeps the table; a CAD edit throws it away, with the import's existing warning that the embedded design was discarded.
- **The export report states the DXF's limits itself** (`conversionReport.ts:70-75`, shown by "What each export keeps and does not carry"): grid and section lines, dashed on screen and in the PDF, are continuous in the DXF ("the file declares only the CONTINUOUS line type"); fills are "outlines only, on colour 7; wall hatching is written as lines"; "plot styles are not written". The same report says dimensions are "written as lines and text, not dimension entities: they do not update when the geometry is edited in CAD" (line 73): that bears on C-12's "annotation values update" outside X-Ray, and the C-12 analysis did not record it.
- **Journey 5** is not about the sentence; it passes.

## 8. Owner questions (the chief numbers them)

- The standing question: do ten project-wide roles count as declared styles, or should the row wait for per-layer styles?
- Should the DXF (and so the DWG) carry the declared table, and the defaults? As true colour or the nearest ACI index? Weights rounded to the standard lineweights (a list of 24 values from 0.00 to 2.11 mm as I remember it from AutoCAD, not looked up here), since a free weight such as 0.07 mm has no DXF equivalent?
- For roles left on Default, at 1:100 and 1:200 83 % and 92 % of the strokes sit on the 0.18 pt floor and hatch and outlines look alike: keep the legible band, or give the defaults a paper-weight step per role?
- Should the working canvas be able to show the plot styles (an option), as CAD packages can?
- Hatches: a choice of patterns, spacing that follows the scale, and hatch fills as part of the table?

## 9. What I opened and what I relied on

- Ran: the five journeys (one browser job, about 08:13 to 08:22), two node probes and the Python reader. Read: `plotStyles.ts`, `sheets.ts` 106 to 217, `drawing.ts` (hatch, roles), `exchange.ts` 14 to 200, `dxfLayers.ts`, `pdfStyleParity.test.ts`, `alterationExport.ts`, the C-13 register row, the check names of every journey (from the evidence JSON of this run).
- Opened: **18 of the 56 captures** (14 desktop, 4 tablet): parity desktop 01 and 02; plot-styles desktop 02a, 03, 04 and 06 and tablet 03; issue-styles desktop 01 and 03 and tablet 03; alteration desktop plotted-page-01, -03, -06, fit-1-20-page-01 and the issue-history button and tablet plotted-page-03; effects desktop 02 and tablet 08. The other 38 are the same states at the other size or other steps of the same journeys; I rely on the harness checks for them, which held.
- Not done: the break (red) runs of the five journeys (each original package records its own); the journeys were not run on any other tree.

## 10. Files

`probe/pdf-weight-bands.mjs`, `probe/dxf-style-carry.mjs` (each with `.out.txt` and `.json`), `probe/ezdxf-read.py` (with `.out.txt`) and `probe/dxf/` (the two DXF files the second probe wrote, which the Python reader reads), `run-chain.sh` (the chain that ran the five journeys one after another), and the five copies in `proof/growth/2026-11-08-c13-analysis-{parity,styles,issue,alteration,effects}/` (each with its own short README). Everything I wrote is ASCII; the only non-ASCII bytes are in files I did not write: the PDFs the alteration journey downloaded, the two DXF files the exporter wrote, and the byte-identical original `c13-screen-pdf-style-parity.mjs`.
