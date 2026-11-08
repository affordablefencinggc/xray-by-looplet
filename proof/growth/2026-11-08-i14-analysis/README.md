# I-14 analysis (2026-11-08): what the conversion reports cover, what they leave out, and what the journeys still hold

Written for: the chief (xray-engine-1c), who decides what to do with I-14; also for Daniel, who owns the question at the end.

Proof only. No source file changed. Branch `feature/proof-i14-analysis-1108` on the integration tip `bdcfbb130` (wave 111), clone `C:\repos\xray-engine-w-editor`. Same shape as the T-08, T-05 and C-11 analyses: run the cited journeys unchanged, then ask what the row's sentence still lacks. Headless Chromium on my own dev server (port 8127), one browser job at a time, desktop 1280x800 and tablet 834x1112 (and phone 390x844 look-only on the journeys that already had a phone run). The register is not touched.

Row I-14, "Compatibility and loss reports": "Every conversion lists supported scope and detected losses." State: **partial**.

## Verdict in six lines

1. **I-14 stays partial, and its open items are now measured.** The reports that exist match their files: every journey that can run holds its report against the file the exporter writes (CAD exchange and PDF 34 checks, issued set at three sizes, GeoJSON and BCF 20 checks plus 10 on a phone).
2. **Two of the three cited journeys (the CAD exchange and PDF one, and the issued-set one) fail unchanged on the tip, and both are drift of the harness, not of the app.** The CAD exchange footer now holds a second "keeps and does not carry" disclosure (GeoJSON, wave 89), so the journey that counts exactly one finds two; and the issued-set journey injects a device-frame script that was rewritten after it. Corrected copies (exact `diff -u` kept) pass.
3. **IFC is the one report that leaves whole categories unnamed.** On a design that holds a little of everything, the IFC file carries 4 of 24 categories; its report counts 11 of the other 20 (in 7 entries), names 2 only in a generic phrase, and **names 7 nowhere**, with no one-line "everything else stays in X-Ray" to cover them (the DXF, PDF and GeoJSON reports each have one). The seven: drawing layers (names, hidden, locked), parameters and constraints, project origin and local origins, issued-set history, a saved alteration draft, the design's notes, project address and design revision.
4. **The DXF import tells the person about some skips and not others.** Seven entity types the parser reads but the importer cannot use are named ("ELLIPSE entities are not editable reference geometry and were skipped.") with no count. **Ten types the parser does not read (HATCH, LEADER, XLINE, RAY, MLINE, WIPEOUT, IMAGE, VIEWPORT, TOLERANCE, REGION) vanish with no warning at all** whenever the file also holds something importable. The static footer sentence "Blocks, text and unsupported entities are reported when skipped" is therefore not true as written.
5. **The register's owner question now has numbers:** the app has 62 download lines in 46 source files; 3 of those files (5 lines) show a conversion report, 43 files (57 lines) do not.
6. **Nothing here needs an owner decision to proceed, but three questions are open** (end of this file), and each candidate fix says which ticked rows it would expire.

## 1. The cited journeys, on the tip

All five harness runs were first made from byte-for-byte copies (`cmp`, SHA-256 prefixes below) in their own folders and run as they are. Before trusting any of them I searched the five harness files for words the app has renamed since they were written (the U-11 CSV unit headers, the T-14 Choose box, the U-10 preview names, the wave 105 placedLabel names, any CSV or item-table read): none of them reads a CSV or an item table or any of those controls (the only hits are Playwright's own `filechooser` event and the multi-view-audit frame's "issue-preview" label). The two failures have other causes, named below. A derived copy changes only the stale lines, carries a marker comment on top, and has its `diff -u` in `browser/diffs/`.

| # | Journey (source package, SHA-256 prefix) | Unchanged on bdcfbb130 | Cause | Derived copy | Result |
|---|---|---|---|---|---|
| 1 | i14-conversion-reports, `2026-10-29-exchange-i14` (3268b9935e76) | **FAIL** at its first count check: `the-report-is-offered-before-export: 2 report control(s)` (expects 1) | since wave 89 the CAD exchange footer holds the GeoJSON disclosure too | `-conversion-reports-derived/browser/step-1-selector-only/`: only the two locator lines changed | FAIL at its next check, `pdf-report-says-the-name-will-print-with-a-question-mark`: the report now lists only the editable design, because the sheet PDF has drawn a macron since the Unicode PDF font; the D-03 re-proof of 2026-10-30 (journey 2) already corrected that expectation. The app is right; the 10-29 harness predates it. |
| 2 | the same journey as corrected for that font, `2026-10-30-w-editor-d03-i14-unicode` (71411359dc03) | **FAIL** at the same first check, `2 report control(s)` | the same footer | `-conversion-reports-derived/`: this file with the two locator lines changed to `details.conversion-report[data-conversion-report~="dxf"]` | **PASS, 34 checks, 12 captures** (6 desktop, 6 tablet), all captures inspected |
| 3 | issued-reports, `2026-10-30-exchange-i14-issued-reports` (f07aa8b25c65) | **FAIL**: `page.waitForFunction: Timeout 30000ms exceeded.` right after its first capture | its look-only device-frame step injects the multi-view-audit `inject.js`, rewritten on 2026-11-01 (after the journey), and the app does not start inside that frame when run headless (the note on the phone looks below) | `-issued-reports-derived/`: one line, `if (false && ...)` around that step | **PASS at desktop 1280x800, tablet 834x1112 and phone 390x844**; 12 captures, all inspected |
| 4 | i14-reports (GeoJSON and BCF), `2026-11-06-i13-i14` (73b60814f1f6) | **PASS** 20 of 20 (10 desktop, 10 tablet) | none | none | 8 captures, all inspected |
| 5 | i14-phone-look, same package (d2d49c7b3892) | **PASS** 10 of 10 at 390x844, look only | none | none | 4 captures, all inspected |

What the captures show, read by eye on every one: the DXF, DWG and IFC reports in the CAD exchange footer with their counts (desktop and tablet); the notices after each export ("Exported architect-design.ifc. IFC export does not carry: 2 room tags, 4 dimensions, 4 grid lines, hinge side and swing of 2 doors, 1 drawing sheet.", the DXF and PDF equivalents, the BCF one); the issue-set report with the one text that prints as a question mark (a CJK character in the purpose, the current way to provoke that entry); the recreated issued sheet; the GeoJSON report. **One thing the captures show that no journey checks:** after Export GeoJSON the notice reads only "Exported 1 reference line(s) as anchored GeoJSON." (tablet capture 02): the losses sit in the report, not in the notice. That is the register's open item "the notice after the GeoJSON export", unchanged.

Note on the phone looks: the global multi-view-audit device frame cannot host this app headless (the `$_TSR` error recorded in memory), so each phone look is a plain 390x844 viewport, look only, no write actions.

## 2. What each report covers on a design that holds a little of everything (`probe/carry-matrix.ts`)

The journeys use the demonstration design. This probe builds a design with a little of everything (the C-08 rich design: three layers, curves, a block twice, notes, free dimensions, an issued set, a saved alteration draft; plus a rectangle room driven by parameters, a project origin and a local origin, plot styles, a wall rate, the design's notes, a drafted line and circle) and asks, for 24 categories, **does the exported file change when that category changes?** (that is "carried"), then **does the format's own report name the category?** No report text is trusted for the first question.

Method safeguards, all in the output file: the DXF is compared without its embedded-model lines (the whole design for X-Ray itself, listed apart); the PDF by its text streams (page content with coordinates, colours, widths and drawn text); the only two normalisations are the two time stamps the exporters write (IFC `FILE_NAME`, PDF `CreationDate` and `ModDate`), and a third source of noise turned up and was measured: one binary font-program stream differed between two exports of the same design in some runs and not in others (probably a time the font subsetter writes; I did not look further), so binary streams are left out of the compared form and the drawn text is still compared through the page content. Two exports a second apart give the same file after that; an unchanged copy gives the same file ("Control" line); and six runs of the probe give byte-identical output. The word match from a category to a report entry prints the matched fragment so each match can be judged by eye.

| Format | carried | not drawn, kept in the embedded model | dropped, an entry names it | dropped, only the collective line covers it | dropped, named nowhere |
|---|---|---|---|---|---|
| DXF (drawn entities) | 15 | 9 | (the 9 are covered by "the full X-Ray design ... embedded"; roofs and plot styles also have their own entries) | 0 | 0 |
| IFC | 4 | - | 13 (11 by a counted entry, 2 only by a generic phrase) | no collective line exists | **7** |
| Sheet PDF | 15 | - | 1 (a loose match: objects on a hidden layer, counted; the layer names themselves are not mentioned) | 8 ("the editable X-Ray design: a PDF holds drawn lines and text only") | 0 |
| GeoJSON reference lines | 1 (the export is refused without a drafted line) | - | 12 (11 by a counted entry: walls 9, openings 3, slab 1, roof 1, polylines and splines 5, circle 1, room tags 2, dimensions 6, grid lines 4; 1, the placed notes, only by "annotation is not written") | 11 ("Nothing else in the design is written.") | 0 |

Judged by eye from the printed fragments (the full list is in `probe/carry-matrix.out.txt`):
- **IFC, counted entries (7 entries covering 11 categories):** rooms (2), dimensions (6: the 4 wall and 2 free dimensions), grids (4), drafting (7: line, circle, 4 polylines, spline), blocks (2), element status (10 elements), rates (1 wall layer).
- **IFC, generic phrase only (2):** placed notes (only "annotation is not written", which counts dimensions, not the 2 notes) and plot styles (inside "IFC carries the model, not the sheets, views, title block or plot styles").
- **IFC, named nowhere (7):** see verdict line 3. The IFC writer sets no georeference (its `IFCSITE` leaves the latitude, longitude, elevation and address slots `$`), so a design with a project origin exports an IFC that has lost its place and says nothing.
- **PDF and the roof:** the PDF sheet's plan viewport does not draw the roof; the DXF report says "roofs are not drawn on the plan", the PDF report is silent (covered only by the collective line). Small, but it is the same fact worded in one report and not the other.
- **DXF import is not part of this table**; it is section 3.

## 3. The import side (`probe/import-reports.ts`)

One tiny hand-written DXF per entity type, three entities of the type plus one ordinary line so the importer goes ahead (a file of only unsupported types is refused with the one sentence "No supported reference geometry found.", which names no type). For each, what came in and what the importer said, verbatim.
- Read and kept: LINE, CIRCLE, ARC, SPLINE (with its own warning), INSERT (warning "Blocks were read: 1 block and 3 instances. Nested blocks, mirrored or unevenly scaled INSERTs and entities that are not drafted shapes are left out.").
- A plain LWPOLYLINE or POLYLINE is read as separate lines (3 polylines of 3 vertices came in as 6 lines): **no warning**, so a closed outline arrives as loose lines without being told.
- Bulged polylines: "Bulged polylines skipped; explode these curves in CAD before importing." (named, no count).
- ELLIPSE, TEXT, MTEXT, POINT, SOLID, 3DFACE, DIMENSION: "<TYPE> entities are not editable reference geometry and were skipped." (named, **no count**: the importer keeps a set of sentences, so 3 skipped texts and 300 would read the same).
- **HATCH, LEADER, XLINE, RAY, MLINE, WIPEOUT, IMAGE, VIEWPORT, TOLERANCE, REGION: nothing came in and nothing was said.** The DXF parser the app uses (`dxf-parser`) has a handler for 16 entity types (3DFACE, ARC, ATTDEF, CIRCLE, DIMENSION, ELLIPSE, INSERT, LINE, LWPOLYLINE, MTEXT, POINT, POLYLINE, SOLID, SPLINE, TEXT, VERTEX; read from its `dist/entities`) and none for these ten, so they never reach the importer's own list. HATCH (material fills) is common in architectural drawings.
- The static sentence under the footer's "Exchange coverage" (ArchitectCadExchange.tsx, "External CAD imports supported 2D lines and curves as references. Blocks, text and unsupported entities are reported when skipped.") is out of date in both halves: blocks are read now (C-10), and "unsupported entities are reported" fails for the ten types above.
- There is no IFC import (the register already says so), and the GeoJSON import warnings before the commit are an open register item I did not exercise here.

## 4. Where the app hands a file to the person (`probe/conversion-inventory.mjs`)

A scan of `src/` (tests, specs and fixtures left out): **62 download lines in 46 files**, plus 11 object URLs with no download beside them (previews, readers, audio; listed apart). Lines, not buttons: the CAD exchange footer's one helper serves DXF, IFC, GeoJSON and LandXML.

| Lane (folder) | files | download lines | files that mention a report module |
|---|---|---|---|
| studio, top-level files (takeoff, estimate, price book, material register, backups, model review, evidence ...) | 23 | 31 | 0 |
| studio/architect | 9 | 14 | 3 (ArchitectCadExchange.tsx, ArchitectSheets.tsx, BcfIssuesPanel.tsx; 5 lines) |
| studio/assistant | 3 | 3 | 0 |
| studio/industries (quantity surveying, electrical, construction, HVAC, roofing, structural, the draft host) | 9 | 10 | 0 |
| studio/pricing, studio/persistence | 2 | 4 | 0 |

In the architect lane the downloads with a report are DXF, DWG, IFC, sheet PDF, issue-set PDF, recreated issued PDF, GeoJSON and BCF. Without one: LandXML (a real conversion; the register lists it), the sheet PNG, the opening-schedule and design-quantities CSV and XLSX, the alteration schedule CSV and stage PDFs, the 3D image PNG, the JSON backup. **That is the answer to the register's owner question in numbers:** if the other lanes' CSV, XLSX, JSON, SVG and PNG exports count, 57 download lines in 43 files have no report; if only the architect interchange formats count, the gaps are LandXML, the sheet PNG and the schedule tables.

## 5. What the sentence still lacks, as candidate fixes (none started; each says what it would expire)

- **IFC report: one collective entry plus the project origin** (e.g. "the editable X-Ray design: parameters, drawing layers, issue history, notes, address and design revision stay in X-Ray", and either write the georeference or list the project origin as a detected loss). `conversionReport.ts` is listed by **no** ticked row, so this expires nothing. The unit suite `conversionReport.test.ts` would need the new entries.
- **DXF import: a count per skipped type and a catch-all for types the parser does not read** (scan the ENTITIES text for the type names the parser dropped, one sentence with counts). `exchange.ts` is listed by four ticked rows (C-05, C-06, C-10, I-01): it expires them.
- **The static "Exchange coverage" sentence**: `ArchitectCadExchange.tsx` is listed by I-01 and I-10; changing it expires them. Better as part of the import change above.
- **Sheet PNG, schedule tables, GeoJSON notice, LandXML**: the register's own open items; `ArchitectSheets.tsx` is listed by eight ticked rows (I-08, I-10, D-03, D-07, D-08, D-12, D-13, D-15), `ArchitectCadExchange.tsx` by two.
- **The harnesses**: replace the 10-29 journey with the derived copy (the 10-30 harness plus the two locator lines) and give the issued-set journey a switch for the device-frame step, so the I-14 proof can be re-run without hand edits. New files only.

## 6. Owner questions (unnumbered)

- **The register's open question, with numbers now:** do the CSV, XLSX, JSON, SVG and PNG exports of the estimate, takeoff, electrical, QS and 3D lanes (57 download lines in 43 files) count as "conversions" that must list scope and counted losses, or only the architect CAD, GIS and BIM interchange formats?
- **Should the IFC carry the project origin (a map conversion), or only say it does not?** A design with a project origin currently exports an IFC with no place and no sentence about it.
- **Is a silently dropped HATCH (or LEADER, IMAGE, VIEWPORT) on DXF import acceptable, or must the importer tell the person, with a count, for every entity type in the file it did not read?**

## 7. Limits

Headless Chromium and a development server; no production, native or hardware claim; Jev review pending. The DWG report was not held against a translated file (the translator runs only in the desktop app, which I did not run). The carry matrix tests 24 categories of X-Ray's own model, not every property a receiving application might expect (the register's own caveat). The word match is a finder, not a judge: fragments are printed so each is judged by eye, and the judgements above are mine.

## 8. Reproduce

From the repository root, with a dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`, `node_modules/.bin` on PATH):
- `bash proof/growth/2026-11-08-i14-analysis/run-chain.sh http://127.0.0.1:8127/` (journeys 1, 3, 4, 5 unchanged), then `node i14-conversion-reports.mjs --base=http://127.0.0.1:8127/` from `2026-11-08-i14-analysis-conversion-reports-unicode/browser` (journey 2 unchanged), then `bash proof/growth/2026-11-08-i14-analysis/run-chain-derived.sh http://127.0.0.1:8127/` (the two derived copies; the conversion-report one first ran on the 10-29 file, kept in `step-1-selector-only/`, and was rebuilt on the 10-30 file and run again with the same command).
- `node --experimental-strip-types --no-warnings proof/growth/2026-11-08-i14-analysis/probe/carry-matrix.ts`, `.../probe/import-reports.ts`, and `node proof/growth/2026-11-08-i14-analysis/probe/conversion-inventory.mjs`; each writes its `.out.txt` beside it.

Every non-duplicate capture is also filed in the screenshot library (`C:/Users/danie/Pictures/xray/xray/I/I-14/2026-11-08/`, 33 files; the phone ones are filed by the tool under "other"). The downloaded export files kept under each `runs/<size>/files/` are the app's own output for the demonstration design (a DXF holds the design name with its macron on two lines, as the earlier I-14 packages' do); everything authored here is ASCII.

Folders: `2026-11-08-i14-analysis-conversion-reports` (journey 1), `-conversion-reports-unicode` (2), `-conversion-reports-derived` (2 corrected), `-issued-reports` (3), `-issued-reports-derived` (3 corrected), `-geojson-bcf` (4 and 5), each with its own README.
