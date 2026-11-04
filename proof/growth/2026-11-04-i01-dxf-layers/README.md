# I-01 DXF import/export: author layers, polyline, spline, block, arc, circle and text read by ezdxf, and a foreign DXF in inches imported (wk-i01, 2026-11-04)

Requirement: **I-01 DXF import/export** - "Independent reader verifies supported geometry, layers and units."

Earlier proof this builds on: `proof/growth/2026-10-22-i01-i03-independent-readers/` (ezdxf reads the exported demonstration: millimetres, audit 0, one `LEVEL_Ground` layer) and
`proof/growth/2026-10-30-codex1-reprove-I-01/` (the same on `b614b730`). Both read a design with **one layer per level** and imported nothing from outside X-Ray. Since then C-06
(`proof/growth/2026-10-30-c06-drawing-layers/`, code `dce2f907`) made layers author-defined, and C-01, C-02 and C-10 added polylines, splines and blocks to the DXF. No I-01 run had read
author layers, polylines, splines or blocks with ezdxf, and no DXF from a writer that is not X-Ray's had been imported in the browser. This package does both, on one journey per size.

No application source was changed (`src/**` clean before, during the green run and after every expected-red run; each break is restored byte for byte and checked).
No defect was found that makes the row's acceptance false. Observations are listed under "Defects and observations".

## What I ran

My own clone `C:/repos/xray-engine-codex-1`, branch `feature/proof-i01-1104`, created from the integration tip `e2de7e438` and fast-forwarded (it had no commits of its own) to `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`
(wave 60) before the run reported here. That merge brings in only a parameter-fields change (`ParametersSection.tsx`, `parameterSchema.ts`, `parameters.ts`, `parametersLength.test.ts`); `exchange.ts` and `dxfLayers.ts`,
the two files the breaks edit, are byte-identical to what they were at `e2de7e438`. Dev server `vite dev` on 127.0.0.1:8125 from that clone, started by me on 2026-11-05: `nohup` 59508, `with-app-env` node 33984,
`cmd` 60456, vite 62624, created 05:34:36 to 05:34:56 +10:00 (stopped at the end after an identity check). Headless Playwright Chromium at desktop
1280x800 and tablet 834x1112, real pointer events on the plan (`page.mouse`), real typing, the file chooser for imports. Python 3.12.10 with ezdxf 1.4.4, always `python -I`. Nothing was installed.

How this run came about, for the record: the first complete run of everything below was made on 2026-11-04 on `e2de7e438` (green 78/78 at both sizes, tamper 16/16, nine red runs confirmed, one of them after a rerun for a page-load
timeout). That session was then interrupted and its dev server died with it. I did not rely on those results: after the merge I deleted every result file and ran the whole sequence again, start to finish, on `52c69cbf4`
with `browser/run-all.sh` (log: `browser/run-all.out.txt`, every step exit 0, 19:37Z to 20:11Z). Everything in this package is from that one run.

1. **Baselines, unchanged copies** (`cmp` identical to the originals; all green at `52c69cbf4`; I did not open the baseline captures and rely on the harnesses' own checks only):
   - `browser/i-exchange-baseline.mjs` (+ `verify/read_dxf.py`, `verify/read-ifc.mjs`): the newest earlier I-01 harness, `2026-10-30-codex1-reprove-I-01/browser/i-exchange.mjs`. PASS, 3 checks per size,
     `browser/i-exchange.json`, captures in `runs/<size>/`. The unchanged harness has a phone 390x844 context built in; it passed too, but phone is outside the evidence policy, so I deleted its captures
     and rely on nothing from it (its record stays in `browser/i-exchange.json`). It uses installed Chrome (`channel: "chrome"`).
   - `browser/layers-baseline.mjs` + `browser/editor-lib.mjs`: the C-06 harness, `2026-10-30-c06-drawing-layers/browser/layers.mjs`. PASS, 5 scenarios x 2 sizes, 128 checks, `browser/layers.json`,
     `browser/layers-baseline.out.txt`, captures in `runs/<size>/`. (`readers/ezdxf-read-c06.py` and `readers/tamper-check-c06.mjs` are unchanged copies of the C-06 reader and its tamper script, kept as the
     base the new reader extends; they read the exports of three other packages, so I did not run them.)
2. **The journey** `browser/i01-layers.mjs`, green: `node browser/i01-layers.mjs http://127.0.0.1:8125/` -> `browser/green.json`, `browser/green.out.txt`, captures and files in `runs-green/<size>/`.
   **78 of 78 checks at desktop and 78 of 78 at tablet, 0 browser errors.** Every check reads page text, saved state or a file; none is a picture. (Earlier development runs of this harness, before the
   final version, also passed; their outputs were discarded.)
   - *export*: a design is built from the loaded demonstration with the tools, never by typing a design into storage. Three author layers are made (Drafting, Existing, Proposed). Drafting holds a **circle**
     (Circle tool), two lines and the **arc** a Fillet makes between them (Precision modify, radius 300), and a **spline** (Spline tool, then six control points and a 0.25 mm tolerance typed into the inspector).
     Existing holds a closed **polyline** (Polyline tool, four vertices typed exactly: 500.5/-1100.25 and so on) and a **text** (a note typed in the Notes panel: EXISTING WALL, 4 mm letters). Proposed holds a **block**
     (two lines and a circle drawn, taken with a window drag, made into the block Tick with the attribute NO; value A-7), a second instance of it turned 90 degrees and scaled 2 (value B-2), and a second note (NEW STORE).
     Then **Existing is hidden and Proposed is locked** (Hide and Lock buttons). The saved design is read from browser storage (membership of every object, states, the typed values). The demonstration's own
     objects stay on General. **Export DXF is clicked** (real click, real download, file named `architect-design.dxf`).
     `readers/read_i01_export.py` (ezdxf) reads the downloaded file against an expectation file the journey writes from the SAVED design (`runs-green/<size>/expected-export.json`, never from the export). 42 reader checks:
     audit with 0 errors, DXF version, `$INSUNITS` 4 and ezdxf's own unit reading MM, the layer table (exactly the design's layers, no `LEVEL_` layer), each layer frozen or locked as in the design (Existing frozen
     and not locked, Proposed locked and not frozen, Drafting and General neither, all switched on), every entity on a declared layer, **entity counts per layer by type** (Drafting 2 LINE, 1 ARC, 1 CIRCLE, 1 SPLINE;
     Existing 1 LWPOLYLINE, 1 TEXT; Proposed 2 INSERT, 1 TEXT; General exactly what the untouched demonstration's own export holds, read by ezdxf before anything was added: 186 LINE, 15 LWPOLYLINE, 20 TEXT,
     2 ARC, 4 CIRCLE; the whole file their sum), then every coordinate in millimetres, through ezdxf's own unit reading, against the design with y negated: the polyline's four vertices to the digit and closed;
     the spline's degree, six control points, clamped uniform knots 0 0 0 0 1 2 3 3 3 3 and fit tolerance 0.25; the circle's centre and radius; the two lines; the arc's centre, radius, **its two ends as ezdxf
     computes them from the angles, its middle, and that each end is an end of one of the two lines**; both notes' text, insertion point and height (paper height times sheet scale); the block definition
     (2 LINE, 1 CIRCLE, ATTDEF NO default 1); both INSERTs (layer, point, scale 1 and 2 in x, y and z, ATTRIB values A-7 and B-2) and **the shapes of each INSERT where ezdxf places them** (turn and scale applied) against
     the placement the harness computes from the stored definition and instance.
   - *tamper*: the exported file with one coordinate 0.1 mm out is imported (real click, preview read, confirm). The preview and the notice say "DXF vectors changed: embedded design discarded. Imported actual
     geometry as references.", and the polyline comes back with its first vertex at 500.6.
   - *foreign*: `readers/make_foreign_dxf.py` writes a DXF with ezdxf in **inches** (`$INSUNITS` 1) with layers A-WALL, A-DIM (frozen), S-BEAM (locked), A-OFF (switched off), A-FURN and A-TEXT, a closed
     LWPOLYLINE 20 x 10 in, an open LWPOLYLINE, a LINE on A-DIM, a LINE on layer 0, a CIRCLE (centre 12,5 in radius 3 in), an ARC (centre 5,5 in radius 2 in, 30 to 120 degrees), a TEXT and an INSERT of the block
     BOLT (at 15,12 in, scale 2, turned 90 degrees). The same script computes what X-Ray must make of it two ways that must agree (it refuses to write the expectation otherwise): **by hand** (the inch numbers times
     25.4, y negated) and **from the file read back by ezdxf with ezdxf's own unit factor**. The file is imported by a real click through the file chooser, its preview is read, and it is confirmed. The saved design is
     compared with the expectation: 8 lines (each end, to 1e-6 mm), the circle (304.8, -127) r 76.2, the arc (centre, radius, both ends and middle), the block BOLT's members and the INSERT's placed shapes, the layers
     made (General then A-WALL, A-DIM, S-BEAM, A-OFF, A-FURN in the file's table order, and none for A-TEXT), A-DIM and A-OFF hidden, S-BEAM locked, each object on the layer of its DXF layer's name (layer 0 is General),
     the TEXT skipped and said so, and the notice's sentences. After a **reload** the layers, their states and the lines are as they were and the panel shows them.
   - *edge files* (also by ezdxf): a DXF with `$INSUNITS` 0 is refused with a sentence; a DXF holding only a TEXT is refused; a file with a 69-character layer name and one layer used as "Walls" and "WALLS".
3. **Independent reader tamper test** (`readers/tamper-check.mjs`, both sizes, `readers/tamper-check-<size>.json`): the reader passes the untouched exported file (42 of 42) and fails each of **16 copies with one thing
   changed**, on the check that names the change (hidden layer not frozen, locked layer not locked, units 4 to 1, the hidden layer's entities moved onto General, a polyline vertex 0.1 mm out, the polyline open, a spline
   control point 1 mm out, the spline tolerance, the circle radius, the arc end angle, a line end 0.1 mm out, a note's last letter, a note 1 mm out, an attribute value, an INSERT scale, an INSERT turn). PASS at both sizes.
   A first version of this script mis-wrote two of its own copies (a literal `$1` in a regex replacement) and one pattern matched two lines; the script was fixed and rerun, and the readers' answers were right each time.
4. **Expected red**, nine single breaks (`node browser/i01-layers.mjs <url> --expect-red=<name>`, all nine by `browser/run-expect-red.sh`). The harness refuses to start if any tracked file is modified, checks each text matches
   exactly once, applies the break, runs both sizes in the phases the break can show in, then restores each file from the bytes it read first and checks SHA-256 equality and `git diff --stat -- src` empty. It requires
   that the checks that fail are **exactly** the named ones (`mustFail` in the harness, written before the runs): at both sizes the failed ids must equal the set, no more and no fewer.

   | Variant | The one deliberate break | Phase | Checks that must go red (and no other) |
   |---|---|---|---|
   | `names-null` | `dxfLayerNames` ignores the design's layer table: no layer names, so one `LEVEL_` layer per level, in the layer table AND on every entity (two layers of the writer at once) | export | 18 reader checks: layer table, all four layer states, counts per layer, one-ness of each author object, lines, arc |
   | `entity-layer` | the layer table is still written, but every entity goes on its level's `LEVEL_` layer (the entity layer alone, so the table cannot mask it) | export | 14: entity-layers, counts per layer, one-ness of each author object |
   | `frozen-flag` | a hidden layer is written without the frozen flag | export | 1: `state-Existing` |
   | `locked-flag` | a locked layer is written without the locked flag | export | 1: `state-Proposed` |
   | `export-units` | `$INSUNITS` is written 1 (inches) for coordinates written in millimetres; the reader reads through the declared units, so the units check and every coordinate check go red together | export | 13: units, vertices, spline points and tolerance, circle, lines, arc (3), both texts, both INSERT places |
   | `import-inches` | the importer's factor for inches is 1, not 25.4 | foreign | 5: lines, circle, arc, block definition, block placement (layers, states and sentences stay green) |
   | `import-hidden` | the importer reads a frozen or switched-off layer as shown | foreign | 2: hidden layers, the "hidden here" sentence |
   | `import-locked` | the importer reads a locked layer as unlocked | foreign | 2: locked layers, the "locked here" sentence |
   | `import-membership` | the importer makes the layers but puts every object on the default layer | foreign | 1: membership |

   The export breaks are not masked by a second layer because the reader reads the file, not the app: the table and the entity layer are broken separately (`entity-layer`, then both in `names-null`), the units
   declaration is broken at the one place it is written, and each flag has its own break. On the import side the one factor feeds every kind of object (lines, circles, arcs, block members and instances), so one break
   covers them, and the layer-table, state and membership breaks are separate from it.

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Source after |
|---|---|---|---|---|
| Baseline I-01 (unchanged) | PASS 3/3 | PASS 3/3 | 0 | clean |
| Baseline C-06 (unchanged) | PASS 64/64 | PASS 64/64 | 0 | clean |
| **Green** `browser/green.json` | **PASS 78/78** | **PASS 78/78** | 0 | `source.changes` and `source.changesAfterRun` empty |
| Reader tamper (16 copies) | caught 16/16, untouched passes | caught 16/16, untouched passes | n/a | n/a |
| Red `names-null` | 19/37 held, 18 red as named | same 18 | 0 | restored, hashes equal, `git diff -- src` empty |
| Red `entity-layer` | 23/37, 14 red as named | same 14 | 0 | same |
| Red `frozen-flag` | 52/53, 1 red (`state-Existing`) | same | 0 | same |
| Red `locked-flag` | 52/53, 1 red (`state-Proposed`) | same | 0 | same |
| Red `export-units` | 36/49, 13 red as named | same 13 | 0 | same |
| Red `import-inches` | 11/16, 5 red as named | same 5 | 0 | same |
| Red `import-hidden` | 14/16, 2 red | same 2 | 0 | same |
| Red `import-locked` | 14/16, 2 red | same 2 | 0 | same |
| Red `import-membership` | 15/16, 1 red | same 1 | 0 | same |

Every red run is `EXPECTED-RED-CONFIRMED` (`redResult` in `browser/expect-red-<name>.json`): at both sizes the failed ids equal the named set exactly, and the source was restored (`restoredByteForByte` true, the SHA-256
of each edited file before and after equal, `git diff --stat -- src` empty, and `git hash-object` of `exchange.ts` and `dxfLayers.ts` equal to their blobs at HEAD). The nine red runs were made on the harness that made the
green run, in the same sequence, and each ran once: no variant was repeated in this run.

Green evidence: `source.commit` `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`, `source.changes` `""` (everything under `src/`), `source.changesAfterRun` `""`, `harness.sha256` and the two Python files' hashes recorded in the JSON
(the same harness file produced the green run and all nine red runs).

## What I read myself

I opened each of these captures and read them. Desktop is 1280x800, tablet 834x1112. The captures are of the app; the independent read is the reader's JSON (`runs-green/<size>/reader-export.json`).

Green, `runs-green/<size>/` (10 captures at each size, 20 files; every one opened):

- `01-layers-panel.png`: the Layers panel after the design is built and the states set: General 20 objects, Drafting 5 objects (spline, circle, arc, two lines; the spline is selected), **Existing 2 objects, struck through
  with a Hidden badge**, **Proposed 3 objects with a Locked badge** (two block instances and a note), the pressed Hide and Lock buttons, and the sentence "Layer "Existing" hidden.". The same at tablet (the panel
  is narrower, the buttons keep their rows).
- `02-plan-hidden-not-drawn.png`: the plan with the spline selected: the demonstration building, the circle, the arc and its two lines, the block, the note NEW STORE and the spline are drawn; **the polyline and the
  note EXISTING WALL are not** (they are on the hidden layer and are in the file). At tablet the plan is full width above the 3D view.
- `03-export-done.png`: the CAD exchange footer after the click: "Exported architect-design.dxf. DXF export does not carry: heights of 5 walls, 1 roof, 5 dashed lines, 4 dimensions, fill colours of 6 walls
  and slabs, 1 drawing sheet." (it does not mention layers or text).
- `04-tampered-preview.png`: the Review design change dialog for the edited export: "248 lines 5 circles 3 arcs 1 polyline 1 spline", Not imported: "DXF vectors changed: embedded design discarded. Imported
  actual geometry as references.", TEXT skipped, polylines and splines read as such, "Blocks were read: 1 block and 2 instances", Existing named as hidden and Proposed as locked. (The page behind shows the layers.)
- `04-foreign-preview.png`: the dialog for the foreign inch file: a drawing of the rectangle, the beam polyline, the circle, the arc and the block; "Extent 508 x 508 mm"; "8 lines 1 circle 1 arc"; Not imported: TEXT
  skipped, "Blocks were read: 1 block and 1 instance", "hidden here: A-DIM, A-OFF", "locked here: S-BEAM", the references sentence. Extent 508 mm is 20 in (the file's 0 to 20 in in x and -4 to 16 in in y).
- `05-foreign-imported-layers.png`: the Layers panel after the import: General 1 object, A-WALL 4, A-DIM 1 (Hidden), S-BEAM 2 (Locked), A-OFF 1 (Hidden), A-FURN 2.
- `06-foreign-notice.png`: the workspace heading: "Design: Imported DXF reference geometry", 0 walls, and the notice with the same sentences as the dialog.
  At desktop the plan below it shows nothing at this scroll; at tablet the plan shows a speck (the 508 mm drawing on a plan sized for a house) above the section line.
- `07-after-reload.png`: the same Layers panel after a reload, with the same badges (identical in content to 05 as it should be; the reload evidence is the stored-state check `f-reload-keeps`). At tablet it also shows
  the inspector's Blocks section "BOLT 2 shapes, no attributes, 1 instance".
- `08-no-units-refused.png`: the alert "Error: DXF must declare millimetres, centimetres, metres, inches or feet ($INSUNITS)." above the drawing; the design is still the imported one (0 walls, Imported DXF
  reference geometry).
- `09-edge-names-layers.png`: General 0 objects, the 60-character layer name (1 object; it wraps on two lines at tablet) and Walls 2 objects (the objects on "Walls" and "WALLS" share one layer).

Expected red: each red run keeps one capture per size (`03-export-done.png` for the five export breaks, `05-foreign-imported-layers.png` for the four import breaks). The red evidence is the per-check result in
`browser/expect-red-<name>.json`; the pictures can only show what the page shows. I opened five of the eighteen:
`runs-expect-red-frozen-flag/desktop-1280x800/03-export-done.png` (the same footer as green: the missing flag is in the file, not on the page);
`runs-expect-red-import-hidden/desktop-1280x800/05-foreign-imported-layers.png` (A-DIM and A-OFF **no longer carry the Hidden badge**, S-BEAM still Locked);
`runs-expect-red-import-locked/desktop-1280x800/05-foreign-imported-layers.png` (S-BEAM **no longer carries the Locked badge**, A-DIM and A-OFF still Hidden);
`runs-expect-red-import-membership/tablet-834x1112/05-foreign-imported-layers.png` (all six layers are made but **General holds 11 objects and every other layer 0**);
`runs-expect-red-import-inches/tablet-834x1112/05-foreign-imported-layers.png` (the layers panel is the same as green: the wrong factor shows in the geometry, which the checks read, not in this panel).
I did not open the other thirteen and do not rely on them.

Other files: `runs-green/<size>/architect-design-i01.dxf` (the exported file), `architect-design-demonstration.dxf`, `architect-design-i01-tampered.dxf`, `foreign-main.dxf`, `foreign-edge-*.dxf`, `expected-export.json`,
`foreign-*-expected.json`, `reader-export.json`.

## What I relied on

- The reader's own JSON (`reader-export.json`: each check with its id, text and, on failure, the values it saw) and the journey's JSON (`browser/green.json`: each check with the page text or stored value it read).
  The expectation for the exported file comes from the saved design in browser storage; the expectation for the foreign file comes from ezdxf and from inch numbers written by hand in `make_foreign_dxf.py`.
- ezdxf 1.4.4 as the one independent DXF reader. It has nothing to do with the app's `dxf-parser`.
- The application's own rules as I read them (`exchange.ts`, `dxfLayers.ts`, `dxfBlocks.ts`, `dxfCurves.ts`, `notes.ts`): y negated on export, a note's TEXT height is paper height times the sheet scale
  (default 1:50), a block member sits on layer 0 inside the BLOCKS section and the INSERT carries the layer, a hidden layer is written frozen, a layer is written colour 7 and linetype CONTINUOUS. I changed none of them.
  The note-height and block-placement rules are also written out in the harness (not taken from the app).
- `git status` and `git diff` for "source clean", and SHA-256 of each edited file before and after each break.
- The earlier packages for what C-06, C-01, C-02 and C-10 prove about the editor (not re-run here beyond the unchanged C-06 baseline). Unit tests were not re-run; this package is browser and reader proof only.

## Limits

- One independent reader: ezdxf 1.4.4. No desktop CAD application (AutoCAD, BricsCAD, LibreCAD) opened these files, and no DWG is involved. ezdxf's audit finds 0 errors but **repaired 3 things** in the exported file
  (the table-head handles of the LTYPE, LAYER and APPID tables are missing; `readers/audit-fixes-observation.txt`).
- Headless Playwright Chromium at desktop 1280x800 and tablet 834x1112 only; no phone, no other browser, no touch hardware. I did not use the multi-view-audit skill (it drives the owner's real browser; this is an
  unattended headless proof under the proof-worker brief). Desktop and tablet are reported separately above.
- Synthetic data only: the demonstration design, a synthetic note text and block, and a file I wrote with ezdxf.
- One foreign writer (ezdxf, DXF R2013 / AC1027) and one foreign unit (inches, `$INSUNITS` 1). Centimetres, metres and feet are factors in the importer (10, 1000, 304.8) that I read and did not exercise. Foreign
  files with other versions, bulged polylines, MTEXT, hatches, dimensions, nested or mirrored blocks and non-uniform INSERT scale are not exercised (the importer names them as skipped; I read that, I did not run it).
- A foreign **TEXT is skipped** (the preview and the notice say so), and an X-Ray export's notes come back only while the file is unchanged (an edited file, such as the tampered copy, loses them: "TEXT entities ... were
  skipped"). Layer **colour, linetype and lineweight are not carried**: every layer is written colour 7, CONTINUOUS (read from the file with ezdxf), and a file's layer colours are not read (only frozen, off and locked).
- A layer cap (100) and the 12 MB file limit are not exercised here (C-06's own proof and unit tests cover the layer rules).
- The arc check compares ends and middle with the design's, and that the arc closes the fillet; it does not re-measure the 300 mm radius against the two lines' original corner.
- Notes are typed (no sign-in); no standard is encoded, no qualified review has been done and Jev review is pending; no production, native-app or hardware claim.

## Self-walk (empty, duplicate, huge, reload)

- **Empty**: a DXF that declares no units (`$INSUNITS` 0) is refused with "DXF must declare millimetres, centimetres, metres, inches or feet ($INSUNITS)." and the design is untouched (revision unchanged, capture
  08, check `e-no-units-refused`). A DXF holding only a TEXT is refused with "No supported reference geometry found." and the design is untouched (`e-text-only-refused`). A design with no author layers still
  exports as before: the untouched demonstration is one `LEVEL_Ground` layer with 227 entities (`b-demo-read`).
- **Duplicate**: objects on the layers "Walls" and "WALLS" in a file become one layer, Walls, holding both lines (capture 09, `e-case-one-layer`).
- **Huge**: a 69-character layer name is cut to 60 characters and the import says "Layer names are at most 60 characters, so these were shortened" (capture 09, `e-long-name-shortened`). A hidden layer's
  content is still in the file (the polyline and the note on Existing, counted by the reader). Not exercised: 100 layers, a 12 MB file.
- **Reload**: after a reload the imported layers, their hidden and locked states and the lines are as they were and the panel shows them (capture 07, `f-reload-keeps`).

## Defects and observations

No defect that makes the row's acceptance false, and the foreign import found no bug: every value matched the independent computation, including the 90-degree turn and scale 2 of the INSERT (stored as a turn of
270, the plan's own convention) and the arc. Observations, none fixed:

1. ezdxf's audit says 0 errors but **repairs 3 table-head handles** (LTYPE, LAYER, APPID) in every export (2 in the demonstration export). `readers/audit-fixes-observation.txt`. The earlier I-01 runs report "audit 0 errors" without this.
2. A **foreign TEXT is skipped**, and so are an X-Ray export's own notes once the file has been edited (the notes live in the embedded design). Said in the preview, not in the export notice (capture 03 does not mention text
   or layers).
3. **Layer colour, linetype and lineweight are not modelled**: every layer is written colour 7, CONTINUOUS; the layer colours of a foreign file are dropped.
4. The exported layer table does not list layer **0**, although the block definitions put their shapes on it; ezdxf adds it. (CAD applications create it themselves; I did not test that.)
5. ezdxf's own inch-to-millimetre factor is 25.400000000101603, not 25.4 (it goes through a metre of 39.3701 in). The harness therefore compares against the exact international inch (25.4) by hand and against ezdxf's
   factor to nine places; both agree to 1e-6 mm at these sizes.

## Proposed register wording (for the chief)

**Is the whole acceptance sentence demonstrated?** Yes for the DXF at desktop 1280x800 and tablet 834x1112, with the boundaries below: an independent reader (ezdxf) verifies the supported geometry (LINE, LWPOLYLINE,
CIRCLE, ARC, SPLINE, TEXT, and BLOCK/INSERT with attributes), the **author layers** (names, frozen, locked, entity counts per layer) and the **units** (millimetres) of the file the app exports, against the saved design
and with 16 tampered copies each caught; and the app's import of a DXF written by ezdxf in inches is compared with values computed independently. Not demonstrated, and still the remaining boundary: any other reader
(no desktop CAD application), layer colour/linetype/lineweight, foreign text, and units other than inches.

Replacement for the stale text. The register line says "Remaining: layer support is limited by the absence of CAD layers (C-06)." and the 2026-10-30 update says "still one layer per level, not author-defined CAD
layers". Both are out of date since C-06 (`dce2f907`). Accurate words:

> Layers (since C-06, `dce2f907`): an author-defined layer table (name, hidden, locked) is exported as one DXF layer per layer under its name, a hidden layer written frozen (its objects stay in the file) and a locked layer
> locked, every object on its own layer; a changed or foreign DXF's layers come back as drawing layers (frozen or switched off is hidden, locked is locked, layer 0 and `LEVEL_` layers are General, names are cut to 60
> characters with a sentence). Not carried: layer colour, linetype and lineweight (every layer is written colour 7, continuous; a file's are not read), and text from a foreign DXF (skipped, and said in the preview).

Suggested text to append to the row (state stays the chief's call):

> Update 2026-11-04 (wk-i01): author layers, polyline, spline, block, arc, circle and text read by ezdxf, and a foreign DXF in inches imported, at desktop 1280x800 and tablet 834x1112 (headless Chrome, real pointer
> events, 0 browser errors, 78/78 checks at each size, code `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`). A design built with the tools (three layers: Existing hidden, Proposed locked; a polyline, a spline, a filleted arc, a
> circle, a block with attributes turned and scaled, two notes) is exported by a real click; ezdxf 1.4.4 reads it against the saved design: audit 0 errors (3 table-head handles repaired), `$INSUNITS` 4, the layer
> table, Existing frozen and Proposed locked, entity counts per layer (General exactly the demonstration's 227 entities), every coordinate to the digit or 1e-6 mm, the block shapes where ezdxf places them, the text,
> the attribute values (42 reader checks, 16 tampered copies each caught on the check that names the change). A DXF written by ezdxf in inches with a frozen, a switched-off and a locked layer, polylines, a circle, an arc
> and a block is imported: 8 lines, the circle, the arc and the block land where inches times 25.4 puts them, each object on its layer, the frozen and off layers hidden and the locked layer locked, the text skipped
> and said so, all kept after a reload; a unitless file, a text-only file are refused, a 69-character layer name is cut to 60. Nine expected-red runs (each a single break of the layer or unit code, source restored
> and verified) turn exactly the named checks red at both sizes. Remaining: one reader only (ezdxf; no desktop CAD application), layer colour/linetype/lineweight not carried, foreign text skipped, only inches
> exercised among the non-metric units, headless Chrome at two sizes, Jev review pending; no production, native or hardware claim. Proof: `proof/growth/2026-11-04-i01-dxf-layers/README.md`.

## Files

- `browser/run-all.sh` and `browser/run-all.out.txt`: the whole sequence in order (both baselines, green, tamper at both sizes, the nine red runs) and its log.
- `browser/i01-layers.mjs`: the journey, green and `--expect-red=<name>`; `browser/run-expect-red.sh` runs only the nine.
- `browser/green.json`, `browser/green.out.txt`; `browser/expect-red-<name>.json` and `.out.txt` (nine); `browser/i-exchange-baseline.out.txt` and `browser/layers-baseline.out.txt`.
- `readers/read_i01_export.py` (the independent reader, extends `verify/read_dxf.py`), `readers/make_foreign_dxf.py`, `readers/tamper-check.mjs` with `readers/tamper-check-<size>.json` and `.out.txt`,
  `readers/audit_fixes.py` with `readers/audit-fixes-observation.txt`.
- `runs-green/<size>/` (10 captures and the files above at each size), `runs-expect-red-<name>/<size>/` (nine variants).
- ASCII: this README, the scripts and the records are ASCII. Three JSON records the harnesses wrote (`browser/green.json`, `browser/i-exchange.json`, `browser/layers.json`) held a close-button glyph read from the page and
  were re-encoded with ASCII escapes after the run (the parsed values are equal). The `.dxf` files are the app's own output, kept byte for byte; the exported ones hold the UTF-8 square-metre sign in two room texts
  ("34.31 m2 | P 23.43 m"), which is valid in an AC1027 file and which ezdxf read.
- Baselines, unchanged: `browser/i-exchange-baseline.mjs`, `browser/layers-baseline.mjs`, `browser/editor-lib.mjs`, `verify/read_dxf.py`, `verify/read-ifc.mjs`, with their outputs in `browser/` and `runs/`.
- Screenshots were also filed in `C:/Users/danie/Pictures/xray/xray/I/I-01/2026-11-04/` and `.../2026-11-05/` with `shot-filer.mjs` (duplicates by SHA-256 skipped). The earlier, interrupted run's captures went into
  the 2026-11-04 folder; the ones from this run that differ by even a pixel (a line id in the Precision modify list) went into 2026-11-05.

Pin: Code commit `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`. Code: `src/studio/architect/exchange.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfCurves.ts`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/ArchitectCadExchange.tsx`. Re-proof: proof/growth/2026-11-04-i01-dxf-layers/README.md.
