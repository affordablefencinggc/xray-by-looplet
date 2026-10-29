# I-14 Compatibility and loss reports

Worker `w-exchange`, branch `feature/exchange-imports-exports` (from integration `9c388764`), own clone `C:\repos\xray-engine-w-assistant`. The register was not edited: the wording at the end is a proposal for the chief. Synthetic design only (the app's own demonstration design). Development browser only: no production, native or hardware claim. Jev review is pending; nothing here is an approval.

## The named boundary

"DWG, IFC and PDF conversions do not produce a comparable supported-scope and loss report." Before this change the only report was the DXF import's list of skipped entity types; the exports said nothing about what the other side would not see (the CAD footer had one fixed paragraph, the same for every design).

## What changed (code `c34ff1db`)

- `src/studio/architect/conversionReport.ts` (new): for each conversion of a design (DXF, DWG, IFC, vector PDF) a report computed from THAT design: the supported scope in one sentence, what the file keeps, and every loss the design actually has, each with its count. Only detected losses are listed (a design with no grid lines is not told that grid lines are lost).
  - IFC: keeps storeys, walls with their layer build-ups (material layer sets), doors, windows, unfilled openings, slabs and roofs. Detects: room tags (no IfcSpace is written), wall and free dimensions, grid lines (no IfcGrid), drafted lines, circles and arcs, door hinge side and swing (written as the NOTDEFINED operation type), existing/new/demolished status, demolition dispositions, layer rates and supplier references, and the drawing sheets.
  - DXF: keeps the plan of each level on one layer per level and the embedded X-Ray design (restored by X-Ray while the drawing is unchanged). Detects, for another CAD application: wall heights (a 2D plan), roofs (not drawn on the plan), dashed lines drawn continuous (every grid line and the section line; only the CONTINUOUS line type is declared), dimensions written as lines and text rather than dimension entities, fill colours, declared plot styles, and the drawing sheets.
  - DWG: the DXF's drawing translated by the desktop app, without the embedded design (always named as lost), plus every DXF loss. The scope says it runs only in the desktop app.
  - PDF (the sheet's vector PDF): keeps the viewports at their scales, the title block and the placed callouts. Detects: the editable design (always), text holding a character the PDF font cannot draw (each shown as it will print, from the same `printable` function the exporter uses), levels with drawn elements and no plan viewport on the sheet, and drawn elements that run past their viewport frame and are cut off.
- `src/studio/architect/ConversionReportDetails.tsx`, `conversionReport.css` (new): the report as a fold-out list.
- `src/studio/architect/ArchitectCadExchange.tsx`: the CAD exchange footer shows "What each export keeps and does not carry" (DXF, DWG and IFC for the design on screen) before any export; after Export DXF, Export DWG and Export IFC the notice names every detected loss with its count.
- `src/studio/architect/ArchitectSheets.tsx`: Drawing sheets shows "What the PDF keeps and does not carry" under the plot styles; after Export vector PDF the notice names what the PDF does not carry.
- Tests: `src/studio/architect/conversionReport.test.ts` (new, 9 tests; register it in `scripts/src-test-files.json`). Each report is held against the file the exporter writes: what a report keeps is counted in the IFC text, and what it calls lost is absent from the file (no IFCSPACE, IFCGRID or annotation; door operation NOTDEFINED; no DXF DIMENSION entity; only the CONTINUOUS line type; no colour but 7).

## Evidence

Headless Chromium, fresh context per viewport, real pointer and keyboard events, at 1280x800 and 834x1112, against the app's own dev server (port 8133, started and stopped by the harness). Journey `browser/i14-conversion-reports.mjs`; evidence `browser/i14-conversion-reports.json`. Every expectation is derived by the harness from the design record the app saved, never from the app's report code, and every downloaded file is read by a reader that is not X-Ray's: web-ifc (IFC), ezdxf 1.4.4 (DXF), PyMuPDF 1.28.2 (PDF); the readers are in `verify/`.

Green, on code commit `c34ff1db` with no uncommitted change to the source paths it exercises: **34 checks, 12 captures, PASS at both viewports**, zero browser errors.

Steps, at each viewport: load the demonstration design (5 walls, 2 doors, 1 window, 1 slab, 1 roof, 2 room tags, 4 dimensions, 4 grid lines); open the footer report and compare each count with the saved design (IFC: 2 room tags, 4 dimensions, 4 grid lines, hinge and swing of 2 doors, 1 sheet; DXF: heights of 5 walls, 1 roof, 5 dashed lines = 4 grid lines + the section line, 4 dimensions, fill colours of 6 walls and slabs, 1 sheet; DWG: the same plus the editable design); click Export IFC: web-ifc finds IFC4 with 1 storey, 5 walls, 5 material layer sets, 2 doors, 1 window, 1 slab, 1 roof and 3 opening voids (2 doors + 1 window), and 0 spaces, 0 grids, 0 annotations, both door operation types NOTDEFINED: what the report keeps is there and what it calls lost is not; the notice reads "Exported architect-design.ifc. IFC export does not carry: 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet. ..."; click Export DXF: ezdxf reads units 4 (mm), audit 0 errors, no DIMENSION entity, every entity's line type resolves to CONTINUOUS, colours only 7 and BYLAYER, one layer LEVEL_Ground; the notice names the six losses; Export DWG is disabled in the web app and its report says so; type the design name "K" + U+014D + "whai studio" in the inspector with the keyboard, open Drawing sheets: the PDF report says '"K(o-macron)whai studio" prints as "K?whai studio"'; click Export vector PDF: PyMuPDF extracts "K?whai studio" from the one A3 page (Helvetica) and not the original spelling, so the report's prediction is what the file holds; the notice reads "Exported A-101.pdf. PDF export does not carry: the editable X-Ray design, 1 text."

Captures (`runs/<viewport>/`), each opened and read: `01` the footer report, DXF and DWG sections; `02` the IFC section (keeps 1 storey, 5 walls, 2 doors, 1 window, 1 slab, 1 roof; does not carry the five losses above); `03` the notice after Export IFC; `04` the notice after Export DXF; `05` the PDF report with the question-mark line; `06` the notice after Export vector PDF (it is printed in the sheet register above the paper, where this page shows its notices). The downloaded files are kept in `runs/<viewport>/files/`.

### Red runs (each fails at BOTH viewports; reproduce by applying the edit by hand and running the journey with `--expect-red --tag=<tag>`, then `git checkout` the file)

| Tag | Break | What failed |
|---|---|---|
| `no-report` | `ConversionReportDetails.tsx` renders nothing | the-report-is-offered-before-export: 0 report controls |
| `silent-room-loss` | `conversionReport.ts`: the IFC report counts 0 room tags | ifc-report-names-each-loss-with-its-count: the room-tag loss is missing against the 2 room tags in the saved design |
| `no-pdf-characters` | `conversionReport.ts`: the PDF report detects no unprintable text | pdf-report-says-the-name-will-print-with-a-question-mark: only "the editable X-Ray design" is listed |
| `no-ifc-notice` | `ArchitectCadExchange.tsx`: no notice after Export IFC | the notice never appears (60 s wait) |

Each red run keeps only its `runs-red-<tag>/<viewport>/red-at-the-failed-check.png` and its `browser/i14-conversion-reports-red-<tag>.json`; all eight captures were opened (the room-tag red shows the opened report with its IFC section below the fold: the failure is in the counts the check reads).

### Unit breaks

`tests/breaks.mjs` applies 11 more breaks one at a time against `conversionReport.test.ts` (and runs the four browser reds above); all 15 went red (`tests/breaks.json`): room tags, door operation, status/rates/demolition, a claimed wall the file does not hold, the section line among dashed lines, the DWG keeping the embedded design, unprintable text, a level with no plan, clipping, the IFC notice and the PDF report's place on Drawing sheets.

## Ticked rows this change expired, re-run here

`ArchitectSheets.tsx` is in the file lists of five verified rows. Each row's own harness (copied unchanged from its 2026-10-29 re-proof package into `proof/growth/2026-10-29-exchange-reprove-<row>/browser/`) was run against this branch's committed tip on this worker's server (`tests/reprove.mjs`, results `tests/reprove.json`):

| Row | Harness | Result |
|---|---|---|
| D-03 Add and duplicate drawing sheets | `d03-add-duplicate.mjs` | PASS at both viewports; 10 captures read |
| D-07 Title blocks and templates | `d07-title-blocks.mjs` | PASS at both viewports; 10 captures read |
| D-08 Viewports and per-view scale | `d08-viewport-scales.mjs` | PASS at both viewports; 6 captures read |
| D-13 Batch printing and issue sets | `d13-issue-sets.mjs` | PASS at both viewports; 10 captures read |
| D-15 Visual and vector revision delta | `d15-chrome-audit.mjs` | PASS at both viewports; 14 captures read |

All on tip `c34ff1db`. In the first attempt D-03, D-07, D-08 and D-13 timed out on their 20-second first page load against a cold dev server (the harness was not at fault and nothing failed a check); `reprove.mjs` now loads the page once before running the harnesses, and the four were re-run, all PASS (both attempts are in `tests/reprove.json`). The captures show the new "What the PDF keeps and does not carry" fold under the plot styles on the sheet, closed; nothing else on the sheet moved. `verify.mjs` and the steps files of those rows were not touched: re-pinning is the chief's.

## Gates

Logs in `tests/`, each headed with the tip it ran on (`c34ff1db`).

| Gate | Result |
|---|---|
| Source tests | the repo runner logic with the repo's manifest plus `conversionReport.test.ts` (not yet registered): 513 files, 5,062 tests, 5,061 pass, 0 fail, 1 skipped as before (`src-tests.log`) |
| `npx tsc --noEmit` | exit 0 (`tsc.log`) |
| `npm run build` | exit 0; 3,028 client modules transformed in that run (`build.log`) |
| Planning suites (five files) | 34 of 34 (`planning.log`) |
| `node scripts/proof-expiry.mjs` and `--register` | pricing rows 15 of 15 current; register: 39 current, 5 expired = D-03, D-07, D-08, D-13, D-15, all re-run above and waiting for the re-pin (`proof-expiry.log`) |

## Proposed register wording (I-14 stays partial)

Remaining: Partial. Every design conversion now states its supported scope and the losses it detects for the design on screen, before the export and in the notice after it: DXF and DWG (the CAD exchange footer), IFC, and the sheet's vector PDF (Drawing sheets), with each loss counted (for the demonstration design, IFC: 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet). Browser run at 1280x800 and 834x1112 with the downloaded files read by web-ifc, ezdxf and PyMuPDF: what each report keeps is in the file and what it calls lost is absent from it (the PDF prints the design name exactly as its report predicted); red when the report, a counted loss, the PDF character check or the export notice is removed (`c34ff1db`, `proof/growth/2026-10-29-exchange-i14/README.md`). Still open: the DWG report was not held against a translated DWG file (the translator runs only in the desktop app, which was not run); the issued drawing-set PDF and the recreated issued sheet carry no report; there is no IFC import, so no IFC import report; detected losses are those of X-Ray's own model categories, not of every property a receiving application might expect.

## Limits

- No desktop app, no native translator: the DWG report is computed and shown, the DWG file was not made.
- The PDF character check follows the exporter's own `printable` function: when the drawings embed a Unicode font (decision of 2026-10-29, w-editor), the same check reports nothing for those characters, as it should.
- A drawing element counts as cut off when any of its points lies outside its viewport frame; a text's extent is its anchor point only (as the sheet's own drawing bounds measure it).
- Levels without a plan on the sheet are reported only for plan viewports; an elevation or section viewport does not count as showing a level.

## Commits

- `c34ff1db` code and tests (conversionReport.ts and its test, the report component and its stylesheet, the CAD exchange footer, Drawing sheets).
- The proof commit that adds this package and the five re-proof packages (`proof/growth/2026-10-29-exchange-reprove-D-03`, `-D-07`, `-D-08`, `-D-13`, `-D-15`).
