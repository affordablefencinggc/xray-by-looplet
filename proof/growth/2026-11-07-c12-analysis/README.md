# C-12 analysis: Dimensions, leaders and text

Row C-12 (register line 137): **"Annotation values update and plot legibly at scale."** State: partial. This is analysis and proof only: no file under `src/` was changed. The chief asked for it on 2026-11-07 ("decide from the sentence what is met and what is short; RUN notes.mjs and attached-dimensions.mjs").

Run on 2026-11-08, about 06:49 to 07:00 Brisbane, headless Chromium on my own dev server (port 8127, stopped afterwards), on a tree equal to commit 009f9a50c. The branch this is delivered on is based on the integration tip 610f2540f (wave 104), which differs from that tree in three files outside `src/studio/architect/` (`SourceModelViewer.tsx`, `traceDigestState.ts` and its test), in the naming commits of `transforms.ts` (delivered separately: the two sentences of the Transform card that name a free dimension, and the follow-ups after them) and in docs and proof folders. None of the six journeys asserts a sentence those commits changed: the only check on that card, `attached-dimensions.mjs:233`, is a negative one (the card must NOT say "not attached"). I did not re-run the journeys on the final tree.

## 1. Verdict

1. **C-12 stays partial.** Nothing I ran or read contradicts the sentence for what exists.
2. **All six journeys the row cites were RUN, unchanged** (byte-identical copies of the original harnesses, SHA-256 in section 2), one after another as one browser job: every check holds at desktop 1280x800 and at tablet 834x1112. None is stale, so no derived copy was needed. `notes.mjs` and `attached-dimensions.mjs`, which the C-08 audit had only read, were run.
3. **"Annotation values update"** is met for the two dimension kinds that exist (the wall-hosted dimension, and the free dimension that follows the end of a wall or a line or the centre or an end of a circle or an arc) and is proved in a browser at both sizes. A free dimension of fixed points does not update, by design (the person chose Stop following, or never attached it). It is not met for what does not exist: aligned, horizontal, vertical, angular and radial dimensions, a leader that belongs to an element, anything that is not one of those ends or centres.
4. **"plot legibly at scale"** is met for **notes** at 1:50, 1:100 and 1:200, in the PDF and the DXF (unit tests and a browser journey at both sizes). For **dimension readings and every other text drawn in model size** it depends on a number nobody has written down. As built, the PDF floors that text at 5.5 pt (1.94 mm em, 1.35 mm tall digits) from 1:100 up and the DXF writes it at 130 model mm (1.3 mm on paper at 1:100, 0.65 mm at 1:200). Against the code's own floor it is legible; against 2.5 mm letters it is not. That is an owner question (section 8).
5. **Closing the row needs builds**: the other dimension kinds, leaders, dragging, a paper height for dimension text (if the owner wants one). The proof-only work left is small (section 6). C-12 is in Codex's topic 1, wave 6 (`codex-work/TOPIC-1-drawing-and-takeoff-editing.md:73`), so a build is not mine to start.

## 2. The six journeys, run unchanged

Each copy sits in its own folder `proof/growth/2026-11-07-c12-analysis-<name>/browser/` with the output of this run (`<harness>.mjs.out.txt`), the evidence JSON and the captures in `runs/`. The copies are byte-identical to the originals (SHA-256 first 12 characters compared).

| # | Journey (copy) | Original package | SHA-256 | What it asserts | Desktop | Tablet |
|---|---|---|---|---|---|---|
| 1 | `c12-free-dimensions.mjs` | `2026-10-22-c12-free-dimensions` | 0c0338af3e45 | Free dimension tool: two clicks draw a diagonal dimension whose drawn text equals the distance between the stored points (4243 mm desktop, 3803 mm tablet); offset 650 -> 1200 leaves points and reading; it survives a reload; deleting it removes only it and a wall-hosted dimension placed afterwards still works | PASS | PASS |
| 2 | `attached-dimensions.mjs` | `2026-10-29-c12-attached-dimensions` | dd9bb0cc65c3 | follow (11): two clicks on the two ends of Wall 1 keep a reference to each end; typing End X 9500 and Start Y 500 moves the dimension and the plan reads 9500 then 9513; the saved design validates and still follows; two Undos. delete (11): deleting a wall or a line asks first and says it also removes the dimension that follows. stop (6): Stop following keeps the points and drops the references, the wall then changes and the dimension stays 9000. fixed (5): a dimension of fixed points reads 3000 and offers no Stop. moved (7): the C-08 Move takes the wall and the dimension that follows it | all held (11, 11, 6, 5, 7) | all held (11, 11, 6, 5, 7) |
| 3 | `q07.mjs` | `2026-10-30-q07-heading` | 8a175753082c | heading (9): the inspector is headed Free dimension, Dimension, Arc or the wall's own name; consistency (7): an issue that did not record its free-dimension list is reported as "free dimensions were not measured", and one that did is measured | 9/9 and 7/7 | 9/9 and 7/7 |
| 4 | `notes.mjs` | `2026-10-31-c12-notes-entity` | ddb139bf026f | 30 checks: Notes panel, refusals in words, add, update, leader, height range, Undo, move, DXF holds the text, delete, backup and restore, select all of a kind | 30/30 | 30/30 |
| 5 | `issued-notes.mjs` | `2026-11-01-c12b-issued-notes` | e1a539ed717e | 15 checks: an issue freezes its notes; the sheet draws a 5 mm and a 3.5 mm note at the same paper height at 1:50, 1:100 and 1:200; the issued PDF and the live PDF at 1:100 print each note at its paper height (a 1.5 mm note is not lifted to the 5.5 pt floor); the DXF writes the 5 mm note 500 high and the 3.5 mm note 350 high at 1:100 and 1000 and 700 at 1:200 | 15/15 | 15/15 |
| 6 | `note-tool.mjs` | `2026-11-04-c12c-note-click-tool` | ea2e578f235b | 13 checks: the Note tool places a note by clicks (leader by a second click, Enter for none, Escape cancels, a bad height is refused, one Undo) | 13/13 | 13/13 |

Journey 2 prints "ATTACHED DIMENSIONS GREEN RUN PASS", exit 0; journeys 3 to 6 print "PASS: all checks held", exit 0; journey 1 prints "C-12 PASS", exit 0.

## 3. The sentence, clause by clause

### "Annotation values update"

| Annotation | Does its value update? | Evidence |
|---|---|---|
| Wall-hosted dimension | Yes: the reading is the wall's length (`drawing.ts:191`) | journey 2 (the hosted dimension on Wall 1 reads 9513 beside the free one after the edit, capture 02); `2026-11-07-c08-dimensions` S1; probe `values-update-in-exports.mjs` |
| Free dimension that follows the end of a wall or a line, the centre of a circle or an arc, or the end of an arc | Yes: re-read from the element whenever the design is revised (`dimensionAnchors.ts`, called from `revise`); one Undo restores; deleting the element takes it with a counted confirmation | journey 2 (follow, delete, moved), `freeDimensions.test.ts` (15 tests), probe |
| Free dimension of fixed points | No, by design: the reading is the distance between its two stored points; the inspector says so | journey 2 (stop, fixed), journey 1, probe (stays 9000 when Wall 1 goes to 9500) |
| Note (text, height, leader) | The person edits it (Update note); it carries typed words, so it shows no model value | journey 4 |
| Notes and dimensions in an issued set | Frozen on purpose: an issue records them and re-creates them as issued; the comparison names what changed since | journey 5, journey 3 (consistency) |
| Through the plotted files | Yes: after Wall 1 goes from 9000 to 9500 the PDF and the DXF both read 9500 for the hosted dimension and the attached one, and the fixed one stays 9000 | probe `values-update-in-exports.mjs` (node, real exporters; not yet driven by clicks and downloads in a browser, section 6 P3) |

Short for this clause: the dimension kinds that do not exist (aligned, horizontal, vertical, angular, radial, diameter); a leader that belongs to an element (only a note's optional leader exists: a line and an arrowhead); following for points other than those ends and centres (no corners or intersections), no re-attaching and no dragging of an end; a note cannot show a model value (no field).

### "plot legibly at scale"

| Text | PDF | DXF | Evidence |
|---|---|---|---|
| Note (any height 1.5 to 25 mm) | Exactly its paper height as the font size at every scale, no floor (`sheets.ts:150`, the `paperMm` branch) | Height = paper height x the sheet scale (`exchange.ts:29`, `notes.ts:26`) | `notePaperHeight.test.ts` (8 tests), journey 5 (both sizes), probe |
| Dimension reading, door and window tags, area text, room names | `max(5.5 pt, size x scale)` (`sheets.ts:150`); the dimension text is 130 model mm (`drawing.ts:191`, `:203`), so only 1:50 prints it scaled (7.37 pt) and 1:100 and 1:200 print the 5.5 pt floor | Written at its model size: 130 mm for a dimension reading (`exchange.ts:99`), whatever the scale | `pdfStyleParity.test.ts:136` and `notePaperHeight.test.ts:88` pin the floor ("the legibility floor of 5.5 points"); no test or journey measures the DXF size or says what is legible |

The code has one definition of legible, the 5.5 pt floor. Nothing in the register, the code or the tests gives a minimum letter height on paper. So the clause is **met for notes, and for the rest it is met against the code's own floor and short against a 2.5 mm letter** (the smallest nominal character height of the ISO 3098 series as I know it; not looked up in this session). The pass mark is the owner's.

## 4. What the plot prints (measured, not read from the code)

`probe/plot-text-heights.mjs` builds one synthetic design (the demonstration house, a free dimension, four notes of 1.5, 2.5, 3.5 and 5 mm), sets the sheet scale, writes the **real PDF** (`exportDrawingPdf`) and the **real DXF** (`exportDxf`), and reads the text back out of the PDF (pdf.js through the test reader) and the DXF (TEXT entities, group 40). Node only, A3, one run: `probe/plot-text-heights.out.txt` and `.json`. A PDF font size is the em size. The sheet embeds a subset of LiberationSans (`pdfFonts.ts`); the probe measures the font file itself (`public/pdfjs/standard_fonts/LiberationSans-Regular.ttf`, through the repo's own `@pdf-lib/fontkit`): capitals are 0.688 em (OS/2 capHeight 1409 of 2048) and the digit 0 is 0.698 em, so a reading, which is digits, is shown by its digit height and a note by its capital height. A DXF TEXT height is the capital height.

| Sheet scale | PDF dimension reading | DXF dimension reading (on paper at that scale) | Notes in the PDF (em, capitals) | Notes in the DXF (on paper) |
|---|---|---|---|---|
| 1:50 | 7.37 pt = 2.60 mm em, **1.82 mm** digits | 130 mm -> **2.6 mm** | 1.5 / 2.5 / 3.5 / 5 mm em = 1.03 / 1.72 / 2.41 / 3.44 mm capitals | 1.5 / 2.5 / 3.5 / 5 mm |
| 1:100 | 5.5 pt floor = 1.94 mm em, **1.35 mm** digits | 130 mm -> **1.3 mm** | the same | the same |
| 1:200 | 5.5 pt floor = 1.94 mm em, **1.35 mm** digits | 130 mm -> **0.65 mm** | the same | the same |

At 1:100 and 1:200 the 5 dimension readings and 14 other model-sized texts of the sample sheet (door and window tags, area text, level labels) all sit on the 5.5 pt floor; in the DXF the other texts are 0.57 to 0.95 mm tall at 1:200. The sheet accepts only 1:50, 1:100 and 1:200 (the probe was refused 1:20 and 1:500 by the model's own validation), so those are the scales "at scale" means in the app today.

## 5. What is short, and what kind of work it is

| Item | Kind | Where | A build would expire (by the register's code lists, before the real check) |
|---|---|---|---|
| Other dimension kinds (aligned, horizontal, vertical, angular, radial, diameter) | build, large; Codex topic 1 wave 6 | `model.ts`, `drawing.ts`, `ArchitectWorkspace.tsx`, `ArchitectInspector.tsx` | `model.ts` is listed by 5 ticked rows, `drawing.ts` by 3 (C-06, C-07, C-10) |
| Leader that belongs to an element or a dimension | build | the same | the same |
| Dragging an end of a dimension or a note's text or leader end; a live text preview | build | `ArchitectWorkspace.tsx` | not counted |
| A paper height for dimension text (and other drawing text), if the owner wants one | build, small: notes already show the route (`paperMm` and `noteSize`, `drawing.ts:207`), so the PDF and the DXF would follow with no change to `sheets.ts` or `exchange.ts` | `drawing.ts` (lines 191 and 203, 130 -> a paper height) | `drawing.ts`: C-06, C-07, C-10. If `sheets.ts` and `exchange.ts` were touched as well: I-08, D-08, D-12, C-05, I-01 more |
| DXF carries one scale (the sheet's at export) while the PDF scales each viewport | build | `exchange.ts` | `exchange.ts` is listed by 4 ticked rows (C-05, C-06, C-10, I-01) |
| DXF has no DIMENSION or LEADER entity; text edited in CAD is not read back as a note | build | `exchange.ts` | the same |
| A pass mark for "legible" | owner | section 8 | none |
| The values-update reaching the plotted files, driven by clicks and downloads in a browser | proof only | section 6 P3 | none |

I did not run `proof-expiry` for these builds (nothing was built); the counts come from grepping the register's code lists and will differ from the real check, which also reads the package code lists.

## 6. Scenarios I would add (all proof only)

| # | Scenario | State |
|---|---|---|
| P1 | The plotted text-size table of section 4 | done as a node probe; keep it a fact table until the owner gives a pass mark (a test now would pin 5.5 pt and 130 mm, which the owner may want changed) |
| P2 | Values reach the exports: Wall 1 9000 -> 9500, the PDF and the DXF read 9500 for the hosted and the attached dimension, the fixed one stays 9000 | done as a node probe (`probe/values-update-in-exports.mjs`); can become a unit test in a new file, which the chief would register |
| P3 | The same with real clicks in a browser at both sizes: type End X 9500 for Wall 1, press Export DXF, read the download, and the sheet PDF | not done |
| P4 | A capture of the exported PDF at 100% in Chrome's own viewer at 1:50, 1:100 and 1:200, the same corner of the plan next to a 2.5 mm note: what 5.5 pt looks like on paper, as evidence for the owner's decision | not done |
| P5 | Read the DXF with ezdxf (an independent reader) for TEXT heights and positions | not done |

## 7. Observations (not blockers)

- **Em or capitals.** The PDF prints a note's height as the font size (em); CAD reads a DXF TEXT height as the capital height. So a 2.5 mm note is 1.72 mm tall in capitals in the PDF (LiberationSans capitals are 0.688 em) and 2.5 mm in the DXF, and the Notes panel says "The letters print this size at any sheet scale" (`NotesSection.tsx:67`). Both are the same number typed; the letters are not the same size.
- **A 1.5 mm note is allowed** (the minimum) and the PDF prints it below the floor on purpose (`notePaperHeight.test.ts:76-84`); its capitals are 1.03 mm.
- **Text can overprint.** In the issued-notes capture 02 (Rev A at 1:50, desktop) the second line of "Fire-rated wall / 60 min" prints over the 9000 reading of the top dimension; in the free-dimension tablet capture 01 the diagonal's reading seems to overprint a room tag's area text. Placement is the person's and no check looks for it.
- **Naming.** The Transform card names a free dimension by where it is in its row ("Free dimension from 0, 0 to 9000, 0", journey 2 capture 06); the sentences under it named it (and the elements it follows) by its kind only until the chief's go of 2026-11-08 (delivered separately, in wave 104 and in the follow-ups on this branch; not part of this analysis).
- **Countdown pool.** The countdown counts a partial row as proof work; C-12's remaining items are builds. The chief may want it in the build pool.

## 8. Owner questions (the chief numbers them)

- What does "legible" mean for printed dimension readings and other drawing text: a minimum letter height on paper, and which? As built the floor is 5.5 pt (1.94 mm em, 1.35 mm tall digits); a 2.5 mm tall letter (capital or digit height) is reached by a dimension reading only at 1:50 in the DXF (2.6 mm); in the PDF the digits are 1.82 mm tall at 1:50 and 1.35 mm at 1:100 and 1:200.
- Should a dimension reading be sized on paper like a note (the same height at every scale, with a default the owner names), or stay sized in the drawing with a floor?
- Should "height on paper" mean capitals (as CAD reads it) or the font size (as the PDF is written)?
- Are aligned, horizontal, vertical, angular and radial dimensions and leader objects in the launch scope (category C is), or later?

## 9. What I opened and what I relied on

- Ran: the six journeys (one browser job, 06:49 to about 07:00), the two node probes. Read: `sheets.ts` 120-175, `drawing.ts` 180-210, `exchange.ts` 14-130, `notes.ts`, `notePaperHeight.test.ts`, `pdfStyleParity.test.ts`, `freeDimensions.test.ts` (names), the C-12 register row, the six originals' check names (from the evidence JSON of this run).
- Opened: **26 of the 40 captures**: all 20 desktop captures and six tablet ones (attached 02, notes 02, issued 02, tool 02, free 01, q07 03). The other 14 tablet captures (attached 01 and 03 to 07, q07 01 and 02, notes 01 and 03, issued 01 and 03, tool 01, free 02) are the same states at the other size and I rely on the harness checks for them, which held.
- Not done: the break (red) runs of the six journeys: each original package records its own; I did not repeat them. The journeys were not run on fdddc307e.

## 10. Files

`probe/plot-text-heights.mjs` (+ `.out.txt`, `.json`), `probe/values-update-in-exports.mjs` (+ `.out.txt`), `run-chain.sh` (the chain that ran the six journeys one after another), and the six copies in `proof/growth/2026-11-07-c12-analysis-{free,attached,q07,notes,issued,tool}/` (each with its own short README). Everything I wrote is ASCII; the only non-ASCII bytes are in files I did not write: the PDFs and DXFs the journeys exported (`issued/runs/*/*.pdf`, `notes/runs/*/architect-design.dxf`) and the byte-identical original `c12-free-dimensions.mjs`.
