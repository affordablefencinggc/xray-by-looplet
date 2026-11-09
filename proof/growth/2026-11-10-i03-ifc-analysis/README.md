# I-03 IFC geometry and property exchange: analysis (proof only)

Row: I-03 "Declared schema validates with correct object identity." (partial, stays partial; moved to POST-V1-BACKLOG by the v1 scope freeze). Written 2026-11-10 by wk-r14 on `feature/proof-i03-1110`, from integration tip `2db1b7aab`, merged with `ddad18713`. Analysis first, proof only: NO source file, test, register row or manifest was edited. The expected-red runs changed one served module in flight through a browser route; nothing on disk.

## 1. The two cited journeys, run unchanged on the tip

Byte-identical copies (checked with `cmp`) are in `cited/1022` and `cited/1030`; logs in `drift/`.

| Cited harness | Cited by | On the tip, unchanged | What drifted |
|---|---|---|---|
| `i-exchange.mjs` + `read_dxf.py` + `read-ifc.mjs` (2026-10-22, `proof/growth/2026-10-22-i01-i03-independent-readers`) | register: "Independent reader added 2026-10-22" | PASS at desktop 1280x800 and tablet 834x1112 (ezdxf 1.4.4 reads the DXF, web-ifc 0.0.77 reads the IFC) | nothing |
| `i03-ifc-exports.mjs` + its `read-ifc.mjs` (2026-10-30, `proof/growth/2026-10-30-exchange-i03-ifc-reread`) | register: "Re-checked 2026-10-30" | PASS at desktop, tablet (keyboard Enter) and phone: 6 of 6 checks, 0 console errors; the multi-view audit frames worked headless here (see 6) | nothing |

My copies sit one folder deeper than the originals, so the harnesses' own `sourceChanges` / `srcChanges` fields (a `git status` with relative paths) are empty and say nothing; the git warning is in the logs. I checked `git status` myself: nothing under `src/` was changed. `tests/moved-words.mjs` looks up every UI string and data attribute the harnesses wait for in the non-test source: `i-exchange.mjs` 4 of 4 found, `i03-ifc-exports.mjs` 6 of 6 found. `tests/renamed-words-search.txt` searches both harnesses and their readers for the words the chief listed as renamed or added by other lanes (CSV headers, "Choose", "preview", placedLabel, "unlisted", the strip and palette words, "Commands", "Ctrl+K"): none appears, so none of those renames can touch these journeys.

IFC-related unit suites on the tip (nine files: `architect.test.ts`, `ifcReportCollective.test.ts`, `conversionReport.test.ts`, `bcfExchange.test.ts`, `retainedApertureRendering.test.ts`, `alterationInfill.test.ts`, `alterationPartialInfill.test.ts`, `exportLog.test.ts`, `assistant/exportTools.test.ts`): 120 tests, 120 pass (`drift/unit-ifc.log`).

## 2. What the cited readers did not look at

Both cited harnesses compare counts, units, names and the wall tags, plus 22-character unique GlobalIds. They never read the GEOMETRY the engine meshes (sizes, heights, positions), the door and window attributes, the voids and fills by wall, the material layers, the containment, or whether an id stays the same after an edit. A tolerant parser will also read a mirrored or shortened model happily, so counts alone do not show "correct object identity". That is what this package adds.

## 3. The new reader and journey

`verify/read-ifc-deep.mjs` opens the exported file with web-ifc (third party, not the app's exporter) and reports, per element, its attributes and the axis-aligned box of the solid the engine meshes (millimetres, design frame), plus relationships, material layer sets, units and ids. `browser-new/i03-ifc-deep-journey.mjs` drives the real app (real pointer and keyboard events, the demonstration design, the real Export IFC button, real downloads) and computes every expectation from the design the app stored in localStorage, never from the file.

| Stage | What it proves |
|---|---|
| S1 export and read | IFC4 and millimetre lengths; the element counts; 17 unique 22-character ids that start with 0 to 3 (the valid IFC id range); every wall found by its design id with its design name; every wall solid has its design height, sits on the level elevation, has its layer-sum thickness and lies on its centre line; every wall carries its material layers in order with thickness and the void flag; every opening voids the wall it belongs to; every door and window fills its opening with its overall height and width and a box that spans offset +- width/2 and sill to sill + height; the slab box equals its outline and thickness; the roof surface reaches its eaves and rises above its level offset (loose: a surface); every level is a storey with name and elevation; every element is contained in its level's storey; project, site, building and storeys are aggregated |
| S2 export again | the same file except the time in its header, the same ids |
| S3 edit | Wall 1 selected by a real click on the plan; renamed in the inspector to `Brick's "north" wall - Cafe Unit` with the accented letters (an apostrophe, double quotes, e acute, U umlaut) and made 3000 mm high; nothing else in the design changed |
| S4 export and read | all the S1 checks against the EDITED design (the wall now 3000 high), every id unchanged by the edit, the name back character for character, and the file spells it in STEP escapes (a doubled apostrophe, `\X2\00E9\X0\` and `\X2\00DC\X0\`) |
| S5 reload and export | the edited design survives, every id is still the same, the read-back still equals the design |

Result: desktop 1280x800 40 of 40 checks, tablet 834x1112 40 of 40, 0 console errors; phone 390x844 a plain-viewport look: all 40 readings ok (observations, not checks). The real click (at 270,252 on desktop and 305,474 on tablet) selected Wall 1: a guide line lies exactly on the centre line, so the click lands a quarter of the thickness (40 mm) off it, on the wall's own path.

After merging the newest tip (`ddad18713`: 21 commits, none in `src/studio/architect`) the journey was run again on the merged tree at desktop and tablet (tag `green-merged`, `runs/green-merged/`): 80 of 80 checks, 0 console errors.

My first roof expectation was wrong, and the first run said so: I assumed the roof surface starts at or above its level offset, but the demonstration's roof (offset 2700, eaves 450) has a lowest point at 2373.6 mm, 326 mm below the offset, and its fascia and gutter shells reach 135 mm past the eaves line (the box runs to -585 against a 450 overhang). The check now says what is true (eaves reached, at most 200 mm further, ridge above the offset) and is labelled loose.

## 4. Expected-red: eight one-string breaks of the served `ifc.ts` (`browser-new/run-breaks.mjs`, `breaks-result.txt`)

Predictions were written in `predictions-breaks.json` and committed (`6d4ef6f93`) before any red run. The journey checks that the changed module was really served (twice per run, every run).

| Break | Predicted red (each size) | Actual |
|---|---|---|
| B1 a wall's GlobalId gets a random part (changes every export) | 4: both S2 checks, S4 ids unchanged, S5 ids unchanged | as predicted at both sizes |
| B2 the plan y is no longer negated (the model mirrored north to south) | 7: wall geometry, door and window boxes, slab at S1 and S4, plus the S5 read-back | as predicted |
| B3 walls 100 mm too low | 3 | as predicted |
| B4 non-ASCII letters written raw instead of as `\X2\` escapes | 5 (the name, the layer set name, the name check, the escape check, the S5 read-back); flagged beforehand as the least certain | NOT as predicted: only 1 red, "the file spells the name in STEP escapes". web-ifc reads the raw UTF-8 bytes (8 of them, in the wall name and its layer set name; the green file has none) back as the right name, so the name checks stay green |
| B5 door and window height and width swapped | 3 | as predicted |
| B6 layers 1 mm too thick | 3 | as predicted |
| B7 walls not listed in their storey | 3 | as predicted |
| B8 slab above its level instead of below | 3 | as predicted |

Seven of eight break sets matched exactly at both sizes (14 runs); B4 was the one I said I was unsure of. What it means: a tolerant reader cannot tell a file that breaks the STEP rule for non-ASCII text from one that keeps it, because the name round-trips. Only the byte-level check on the file catches it. A strict reader (an IFC validator) would, and none is installed (see the questions). The B2 capture (opened, `runs/break-B2-plan-y-not-negated/desktop-1280x800-S4-after-the-edited-export.png`) looks identical to the green one: the app has no way to show that the exported model is mirrored; only the independent reader does.

## 5. What the exported IFC carries as "properties", and what it silently drops (`tests/layer-properties-probe.mjs`, `.out.txt`, `.json`)

The file holds attributes (name, description, tag, overall height and width, predefined type) and one material layer set per wall (layer name, thickness, the void flag as "ventilated"; the layer kind "solid", "assembly" or "void" is written in the material's Description, its Category is empty). It holds NO property sets and NO quantity sets: 0 `IFCPROPERTYSET`, `IFCELEMENTQUANTITY` or `IFCRELDEFINESBYPROPERTIES` lines in the file. The probe reads and runs the shipped exporter and its "what this export does not carry" report (`ifcReport`) on the demonstration with ONE layer property changed at a time:

| Layer property | Reaches the IFC file | The IFC report names the loss |
|---|---|---|
| density (kg/m3) alone | no | NO |
| waste allowance (%) alone | no | NO |
| rate revision alone | no | NO |
| supplier reference alone | no | yes ("rates or supplier references") |
| rate per m2 with its supplier reference and revision | no | yes |
| hatch (the drawing pattern) | no | NO |

So the report lists rates and supplier references only when one of them is set, and says nothing about a specified density, a waste allowance or the drawing pattern, which are also lost. The existing I-14 collective line (seven kinds of design information) does not cover them either. This is a gap in what the app tells the estimator, not a defect in the file.

## 6. Identity, as an estimator would meet it

Every id is derived from the design id, so it is stable across exports, edits and reloads (S2, S4, S5). I did not find an IFC GlobalId shown anywhere in the app (not searched exhaustively), but the inspector's "stable ID 9cceb5c0" is the first 8 characters of the wall's id, and the file writes the whole id as the wall's Tag (`'9cceb5c0-c0ef-48a0-...'`, one occurrence in the exported file, found in the run's own capture and file). The export is not byte-stable: its header carries the export time, and that is the only line that differs between two exports (S2). The project's walls all share one local placement at the origin and the storey's elevation is an attribute; with one level the geometry still lands correctly (S1), a model with several storeys was not run here.

The multi-view audit device frames worked headless in the cited 2026-10-30 harness (frame at "Phone 390x844 86%", opened): the frame shows the read-only session gate ("Project is currently open in another window ... Take Over Session"), not the page, so it does not verify the feature; taking over the session would write and was not done (look only). The phone view in this package is a plain 390x844 viewport.

## 7. Who lists which file (`node scripts/who-lists.mjs`)

- `src/studio/architect/ifc.ts`: named only by the unticked I-04, so a change there expires no ticked row. `conversionReport.ts`, `exchangeReports.ts`, `ifcReportCollective.test.ts`: only the unticked I-14.
- `exchange.ts`: ticked C-05, C-06, C-10, I-01 (do not edit without a re-proof plan). `ArchitectCadExchange.tsx`: ticked I-01, I-10. `architect.test.ts`: ticked C-03, C-09, I-01.

Source changes that would help (NOT built, nothing edited): name density, waste allowance and drawing pattern in the IFC loss report (`conversionReport.ts`, expires nothing), or write them as property sets (`ifc.ts`, expires nothing); put the layer kind in the material Category instead of Description; add a byte-level test that the file is pure ASCII (a test only, free). Each of these is a decision, not a fix.

## 8. What was opened and what was relied on

Opened and read (image): desktop S3 inspector (final run; it shows the name, the height 3000 and the stable id), tablet S4 after the edited export and phone S3 inspector (both from the green run before the final one, same journey), the tablet CAD exchange bar and report line in that tablet capture, the cited harness's desktop multi-view capture and its phone after-export capture, break capture B2 desktop S4. Not opened: the other captures of the final green runs (desktop S1 and S4, tablet S1 and S3, phone S1 and S4), the 15 other break captures, and the cited harnesses' other captures (their 2026-10-30 README says it opened all of them; I did not repeat that). The claims rest on the stored-state and file checks, not on pixels: every number above comes from reading the exported file, which `runs/green/*.ifc` and `runs/break-*/` keep.

Every non-duplicate capture is also filed in the screenshot library `C:/Users/danie/Pictures/xray/xray/I/I-03/2026-11-10/` with `shot-filer.mjs` (labels deep-journey, cited-1030, cited-1022, break-B1 to break-B8). Most break captures were skipped as duplicates by SHA-256: they are pixel-identical to the green captures, which is the point made in section 4 (the app shows the same screen whether or not the exported model is wrong).

## 9. Questions for the owner

- May I install an IFC schema validator (IfcOpenShell, from PyPI, for Python) to check the exported files against the IFC4 schema? "Declared schema validates" is the row's first sentence and web-ifc only parses; it does not validate. Nothing is installed here; I need your yes first.
- Should the IFC loss report also name a layer's specified density, waste allowance and drawing pattern, or should they be written to the file as property sets?
- Is a model without property sets and quantities (names, tags, material layer sets only) enough for "property exchange", or should walls, slabs and doors carry the common property sets and base quantities?

## 10. Limits

Synthetic demonstration design; one storey; headless Chromium at two sizes plus a plain phone look; no desktop CAD application and no strict IFC validator opened either file (the row's own remaining boundary stands); web-ifc is a parser and mesher, so structural rules it tolerates (B4) are not tested by it; the roof is checked loosely; Jev review is pending and nothing here claims approval; no production, native or hardware claim.

Pin: Code commit `045e15700d1a92b7095e4a0db46daa0385017c92`. Code: `src/studio/architect/exchange.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/ifc.ts`. Re-proof: `proof/growth/2026-11-10-i03-ifc-analysis/README.md`.
