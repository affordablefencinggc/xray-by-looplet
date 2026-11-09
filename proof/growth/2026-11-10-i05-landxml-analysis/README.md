# I-05 LandXML and civil exchange: analysis (proof only)

Row: I-05 "Alignments, surfaces and units pass independent readback." (partial, stays partial; moved to POST-V1-BACKLOG by the v1 scope freeze). Written 2026-11-10 by wk-r14 on `feature/proof-i05-1110`, from integration tip `c684ba814`, merged with `9f592bb34`. Read and run only: NO source file, test, register row or manifest was edited, and the old Codex claim files (`model.ts`, `ArchitectCadExchange.tsx`, the wave 51 proof folders) were only read and run. The expected-red runs changed one served module in flight through a browser route; nothing on disk.

## 1. The cited journeys, run unchanged on the tip

Byte-identical copies (checked with `cmp`) of `landxml-proof.mjs`, `retention.mjs`, `deliberate-red.mjs`, `landxml-mva.mjs`, the two fixtures and `read_export_independently.py` from `proof/growth/2026-11-01-i05-wave51` sit in `browser/`, `fixtures/` and `tests/`. The harnesses hard-code `http://127.0.0.1:8136/`, so a plain TCP forwarder (8136 to my dev server on 8121, a scratch script owned by this session) lets them run unchanged; `drift/` holds the logs.

| Cited harness | On the tip, unchanged | What drifted |
|---|---|---|
| `landxml-proof.mjs` (review dialog counts, profile warning, keyboard path to Confirm, store, reload, export, DTD file refused) | PASS: desktop 15 of 15, tablet 18 of 18, 0 console errors, no overflow, 44 px targets | nothing |
| `deliberate-red.mjs` (a served count break) | PASS: the break is caught at both sizes | nothing |
| `retention.mjs` (cancel, authored plus civil retention, second import, reload) | desktop: all 12 substantive checks pass, then the look-only multi-view frame step times out at 60 s; the tablet run is never reached (the harness stops at its first error) | the device frame stays BLANK (capture opened): 3 of 3 attempts, the third through a copy pointed at 8121 (diff kept), so it is not the forwarder. The original recorded the frame showing the read-only session gate. Not a LandXML failure |
| `landxml-mva.mjs` (the frame beside LandXML) | times out at its first `waitForFunction` (the same blank frame) | the same |
| `read_export_independently.py` on the two exports of the cited journey | passes (exit 0) | nothing |

`tests/moved-words-i05.mjs` looks up every role name, sentence (`includes`, regex literals) and class selector the four harnesses use in the non-test source (`tests/moved-words-i05.out.txt`): 14 of 18, 7 of 9, 4 of 4 and 3 of 3 found; the ones not found are viewport names, the harness's own step names, and "1 alignment(s), 1 TIN surface(s) stored", which the app does show (it is built from a template; the cited capture and my captures read it). `tests/renamed-words-search.txt` searches them for the words the chief listed (CSV headers, "Choose", "preview", placedLabel, "unlisted", strip and palette words, "Commands", "Ctrl+K"): the one hit, "preview", is in a check message, not a UI word. Unit suite `landXmlExchange.test.ts`: 14 tests, 14 pass (`drift/unit-landxml.log`); it already covers a curve refused, a US survey foot at 1200/3937, direction precision and gaps, with a fake DOM.

## 2. What the cited proof did not see

It used one metric file with tidy numbers (100 and 200 metres) and read the export back with an independent script. It never used a unit other than metres, coordinates a surveyor would really write, or the one test that closes the loop: offering the app's own export back to the app. This package does those, against exact arithmetic.

## 3. The new journey

`fixture/make_landxml_units.py` (Python standard library, exact rational arithmetic) writes nine files, one per linear unit (millimeter, centimeter, meter, kilometer, inch, foot, USSurveyFoot, yard, mile) holding the same ground points as a surveyor writes them, THREE decimals in the unit (an international foot is exactly 0.3048 m, a US survey foot exactly 1200/3937 m), each with an oblique two-line alignment, `dir` to 12 decimals, `length`, a station start of 1000 units and a TIN with non-sequential ids; plus six variant files. The ground truth in metres is computed there and never read back from the app. `browser-new/i05-landxml-deep-journey.mjs` drives the real app (real file chooser, review dialog and Export LandXML button): per unit it imports and confirms, reads the stored millimetres from localStorage, exports, reads the export with `verify/read_landxml_deep.py` (standard library), and offers the app its own export again.

Results at desktop 1280x800 and tablet 834x1112: 39 of 43 checks each; the same four fail at both and they are a FINDING (section 4). Phone 390x844 (a plain-viewport look, the same stages as observations): 67 readings, the same four noted. After merging the newest tip (`9f592bb34`: 7 commits, none in `src/studio/architect`) the journey was run again at desktop and tablet (tag `green-merged`, `runs/green-merged/`): 78 of 86 checks, the same eight failures (the same four units at each size).

Passes, at both sizes: all nine import reviews offer "Add 1 straight alignment(s) and 1 TIN surface(s)"; the stored millimetres equal the exact arithmetic within 10 nm for all nine units (the US survey foot is converted at 1200/3937, about 14 mm different from the international foot at these coordinates); the export reads back independently in metres within 5.1e-7 m for all nine (Northing then Easting, station start, TIN points and faces; the file's ids 10, 7, 21 come back as 1, 2, 3 in stored order); the five variants behave as the code says (section 5).

## 4. Finding: the app refuses its OWN export when the alignment came from inches, feet, US survey feet or yards

Offering the exported file back through the file chooser, millimeter, centimeter, meter, kilometer and mile are accepted; inch, foot, USSurveyFoot and yard are refused with "LandXML Survey centreline USSurveyFoot line direction does not match its coordinates." (captures opened: the alert sits at the top of the design workspace, far from the LandXML panel at the bottom of the page, and does not say the file is the app's own export). The cause, read in `landXmlExchange.ts` and then measured: the export writes each line's `dir` (nine decimals) from the stored, unrounded millimetre points, but writes the coordinates rounded to a micrometre; the importer recomputes the azimuth from the coordinates as written and allows about 1.5e-9 degrees. A coordinate that is already on the micrometre grid (metres, millimetres, centimetres, kilometres, miles at three decimals) does not move; one that is not (3-decimal feet, inches, yards, survey feet give 304.8, 25.4, 914.4 and 304.8006... mm per thousandth) moves by up to half a micrometre. Measured with independent arithmetic on the exported files (`how-far-the-exported-dir-is-from-the-exported-coordinates` observations): the exported dir differs from the exported coordinates by 4.9e-8 to 4.0e-7 degrees for the four units, against at most 3.2e-10 degrees for the five that pass. Break L5 confirms the cause: with an inch of exactly 25 mm the inch coordinates stay on the micrometre grid and the export is accepted (I had predicted the opposite; the miss is the evidence). Break L4, a preview of the fix served in flight (`dir` computed from the same rounded coordinates the file carries), turns all four into acceptances with nothing else red (all 43 checks pass at both sizes). Whether a second application would also refuse the file is not known; only X-Ray's own importer was tried.

## 5. Variants (no ground truth; observations and refusal checks)

A curved alignment: refused in words ("contains Curve, which is not supported; only straight lines are imported"), the saved design byte-identical. A LandXML 1.1 file and a file with no namespace: refused with "File must use the LandXML 1.2 namespace." (for the 1.1 file the namespace is also the 1.1 one, so the sentence talks about the namespace, not the version). A file with no Units: refused ("units are required; no coordinate scale was guessed"). A root written with a namespace prefix (`lx:LandXML`): accepted. A line without `dir` and `length` attributes: accepted.

## 6. Expected-red: six one-string breaks of the served `landXmlExchange.ts` (`browser-new/run-breaks.mjs`, `breaks-result.txt`)

`predictions-breaks.json` (committed first, `e7e41230c`, before any red run) lists ALL checks predicted red per break, the four baseline failures included. Five of six break sets matched exactly at both sizes (10 runs); one did not.

| Break | Predicted | Found |
|---|---|---|
| L1 US survey foot taken as 304.8 mm | 6: the 4 baseline, survey-foot stored, survey-foot export | as predicted |
| L2 station start written as 0 | 13: the 4 baseline and all 9 export checks | as predicted |
| L3 TIN face index off by one in the export | 18: all 9 export checks and all 9 own-export acceptances | as predicted |
| L4 `dir` from the rounded coordinates (FIX PREVIEW) | 0 | as predicted: all 43 checks green |
| L5 inch as 25 mm | 6: the 4 baseline, inch stored, inch export | 5: the inch own-export acceptance turned GREEN (explained in section 4) |
| L6 TIN northing and easting swapped in the export | 13: the 4 baseline and all 9 export checks | as predicted: the app's own re-import accepts the swapped TIN (a TIN has no direction attribute to contradict), only the independent read sees it |

One capture per size per red run (`X1-US-survey-foot-imported`, and where the app refused, the alert).

## 7. Who lists which file (`node scripts/who-lists.mjs`)

`landXmlExchange.ts` and `landXmlExchange.test.ts`: only the unticked I-05, so a change there expires no ticked row. `ArchitectCadExchange.tsx`: ticked I-01 and I-10 (do not edit); `model.ts`: ticked C-05, C-06, C-10, I-10, R-03 (do not edit).

## 8. What was opened and what was relied on

Opened and read (image): desktop X1 own export offered again (the alert), tablet X1 survey foot imported (the "1 alignment(s), 1 TIN surface(s) stored" line), phone X1 own export offered again, and the cited retention step's failure capture (blank frame). Not opened: the other captures of the green runs and the break runs, and the cited harnesses' own captures. Every number above comes from the stored project and from the exported files, read by independent code (`runs/green/*-fixtures/`, `export-<unit>.landxml`, `truth.json`), not from pixels. The multi-view frame was not usable (blank). Phone is a plain 390x844 viewport.

Every non-duplicate capture is also filed in the screenshot library `C:/Users/danie/Pictures/xray/xray/I/I-05/2026-11-10/` with `shot-filer.mjs` (labels landxml-deep, landxml-merged, cited-wave51, cited-retention-frame, break-L1 to break-L6).

## 9. Owner questions

- Should the LandXML export write each `dir` from the coordinates it writes (one expression in `landXmlExchange.ts`, no ticked row to re-prove; break L4 shows it works), so that an imperial survey can be exported and read back?
- Should the export keep a TIN point's original id instead of renumbering 1..n?
- Should an import refusal be shown next to the LandXML control (today it appears at the top of the workspace)?
- Is a real civil application available to open the exported file (the row's own remaining boundary)? Installing one is Daniel's to approve.

## 10. Limits

Synthetic files; straight alignments and TINs only (as the row says); one design; headless Chromium at two sizes plus a plain phone look; only X-Ray's own importer was offered the app's own export; no second civil application; the multi-view frame blank; Jev review pending and nothing here claims approval; no survey-accuracy, engineering, production or native claim.

Pin: Code commit `5a2f2a77c845b689c116421a2abaa57574d35110`. Code: `src/studio/architect/landXmlExchange.ts`; `src/studio/architect/ArchitectCadExchange.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/landXmlExchange.test.ts`. Re-proof: `proof/growth/2026-11-10-i05-landxml-analysis/README.md`.
