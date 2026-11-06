# T-05 the Design quantities export says what each area rests on; T-08 analysis (wk-t05, 2026-11-06)

Rows: T-05 Volumes, slopes and elevations (build + proof) and T-08 Duplicate detection and exclusions (analysis only). Both rows stay PARTIAL; nothing here ticks or edits the register. Jev review is pending and
nothing here claims approval. No production, native or hardware claim. Synthetic data only (the demonstration design and a synthetic sheet; no customer plan, address or imagery).

Branch `feature/takeoff-t05-1106` in `C:\repos\xray-engine-w-services`, from the integration tip `77b3fc60c` (wave 76). Code commit (H0) `b6089584ca7821e26ee811e12796cf3af24fb053`. Every green and red run below ran at that commit
with the source tree clean (`source.commit` in each evidence JSON, `source.changes` empty). Dev server on port 8121 (own clone, own server), headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer events.
Quoted screen and file text writes the app's degree sign as "deg" (the file itself is ASCII).

## Decision per row

- **T-05: a real gap found and fixed, but not the one the register's Remaining text leads with.** The two clauses at the head of the Remaining text (the area editor's "true roof surface remains unverified" sentence beside a pitched roof;
  the Takeoff items row and measurement lists printing no basis) are already closed at the tip; the row's own State text records both fixes (2026-10-29 and 2026-10-30), so the Remaining text is stale. I re-ran the three
  earlier harnesses UNCHANGED on the tip and read their captures (below): they pass. The real gap I found by reading the code against the acceptance sentence is in the Design quantities EXPORT: the CSV and XLSX listed a roof covering's
  sloped surface (73.938 m2) under "Net area" beside the walls' net face areas, and nothing in the file said that 68.310 m2 is the plan area and is not the quantity (only the collapsed on-screen Assembly breakdown said it). Fixed
  with two columns. **The whole acceptance sentence is NOT demonstrated** (volumes, elevations, ramps, sloped slabs and terrain have no basis; the on-screen quantities table and the PDF snapshot still print the roof's
  figure without it): the row stays partial.
- **T-08: analysis only, no build.** The sentence "Overlapping takeoffs are reviewable before totaling" holds for exact overlaps and not for near ones: an executed probe shows the same 20 m run traced twice 5 mm to 5 cm apart is NOT
  held and the total doubles to 40 m. That is a real feature (a tolerance detector), not small (it expires six ticked rows and needs an owner decision on the tolerance), so I did not build it. A proof-only package cannot close the row.
  Details and a concrete minimal design are in the last section.

## What I ran

1. Setup: `git status` clean on `feature/reprove-batch-c`; `git fetch origin`; `git checkout -b feature/takeoff-t05-1106 origin/codex/automatic-live-plan-trace-20261017` (tip `77b3fc60c`; the tip has since moved to
   `bedfe840b` on origin, wave 77, with no file of mine touched). Upstream tracking removed from my branch so nothing can be pushed to the integration branch by accident. Board claim `wk-t05` on this folder and on
   `src/studio/architect/designTables.ts`, `designQuantityBasis.ts`, `designQuantityBasis.test.ts` (no other chat held them).
2. Dev server `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8121` (PIDs 78468 and 9968, recorded with creation times; stopped by identity at the end, see the last section). TEMP and TMP inside the clone.
3. T-05 step 1: the register line read in full; the three newest T-05 packages read (`2026-10-29-roof-sentence`, `2026-10-30-t05-t08-boundaries`, `2026-10-30-t05-markup-basis`) plus `2026-10-22-t05-roof-basis`; the code read
   (`sourceAreaMeasurement.ts` `roofSlopeNotice`, `takeoffAreaBasis.ts`, `TakeoffItemsView.tsx`, `architect/geometry.ts` `roofSurface` and `designQuantities`, `assemblyBreakdown.ts`, `designTables.ts`, `sheets.ts`
   `exportMaterialSnapshotPdf`, `ArchitectWorkspace.tsx` Materials & cost panel). The design quantities table was printed for the demonstration (`designQuantitiesTable`): the roof covering row read 73.938 under "Net area" with no basis.
4. Baselines, four earlier harnesses copied UNCHANGED (`cmp` identical, SHA-256 in `browser/`) and run at the code commit, desktop and tablet, 0 browser errors:
   `roof-sentence.mjs` (10 of 10 each), `t05-basis-on-screen.mjs` (15 of 15 each), `t05-markup-basis.mjs` (14 of 14 each), `t05-roof-basis.mjs` (the architect roof line, PASS both), and, as a regression guard on the
   ticked row whose package also exercises this export, the I-09 `tabular.mjs` (16 checks, 2 runs, PASS).
5. Build, test first (see "What I changed"), then the new journey `browser/t05-design-export-basis.mjs`: green, five expected-red breaks, and a look-only multi-view audit.

## Step 1: each Remaining clause against the acceptance sentence ("3D quantity basis distinguishes projected from actual surface")

| Remaining clause in the register | State at the tip | Against the sentence |
|---|---|---|
| The area editor says "The true roof surface remains unverified" beside a true roof surface that has pitch evidence | Closed 2026-10-29 (`64ea469da`, `roofSlopeNotice`). Re-run unchanged on the tip: `roof-sentence.mjs` 10 of 10 each size. Captures `01-roof-with-pitch-no-sentence.png`, `02-roof-without-pitch-sentence.png` read: no sentence beside "True roof surface 21.10 m2"; the sentence beside "Unverified". | Not a gap. Stale text. |
| The Takeoff items row and measurement lists print no basis next to a counted area | Closed 2026-10-30 (`09cf7f18`, `af0d05d0`, `88cea253`, markup list `0aa01401`). Re-run unchanged: `t05-basis-on-screen.mjs` 15 of 15 and `t05-markup-basis.mjs` 14 of 14 each size. Captures read. | Not a gap. Stale text. |
| An item that mixes plan areas and sloped surfaces is not flagged | Closed 2026-10-30 (same harness, check "Roofing ... is flagged with both figures"). | Not a gap. Stale text. |
| `construction/quantity.ts` has no caller in the app and no pitch input | Still true: `grep` finds no caller of `calculateQuantity` outside its tests and `construction/index.ts`. | Not a gap against the sentence: no screen or file prints its quantity. |
| Slabs and walls state no basis | Partly stale: the on-screen Assembly breakdown already says "Net face area: openings deducted ..." for walls and "Slab plan area times 150 mm ..." for slabs (`assemblyBreakdown.ts`). They are flat and vertical, so projected equals actual. The export now says it per row too. | Not a gap (closed in words); now also in the export. |
| The architect's roof line states both areas | True on screen, and only there: the Assembly breakdown roof line. The quantities table above it, the CSV/XLSX and the PDF snapshot printed the roof's sloped figure with no basis. | **A real gap (the export half fixed here).** |
| Volumes, elevations, ramps, sloped slabs and terrain are not modelled | Unchanged. | Real, but a feature set, not a small fix: needs an owner decision on what the sentence requires. Not built. |
| The sample or ambiguous drawing area fix is proved in unit tests, not a browser | Unchanged; the 2026-10-30 package shows a person cannot put an area on a sample drawing. | Not reachable by a person. |

## What I changed

Files (code commit `b6089584ca7821e26ee811e12796cf3af24fb053`, message ends `# checkpoint: T-05-h0`):

- `src/studio/architect/designQuantityBasis.ts` (new): `designRowAreaBasis(project, row)` gives the words and the plan area for one Design quantities row. A roof covering: "sloped roof surface at 22.5 deg pitch (this is the
  quantity; the plan area is smaller and is not the quantity)" (a range "20 to 35 deg" when edges differ), or, when sloped and projected areas are equal (every pitch 0): "roof surface at 0 deg pitch, flat, so equal to the
  plan area (this is the quantity)", with the roof faces' plan area. A wall layer: "wall face, net of openings (a vertical surface)". The flat slab: "plan area of a flat slab (the slab has no slope, so this is also its
  surface)" and its plan area. A roof trim: "trim face area from the authored profile (not the roof surface)". An element missing from the design: "basis not established", no plan area. It reuses `roofSurface`, the one
  function the on-screen Assembly breakdown uses, so the file and the screen cannot disagree about which faces a plan area covers.
- `src/studio/architect/designTables.ts` (one hook): `designQuantitiesTable` appends two columns after the previous nine, "Area basis" (text) and "Plan (projected) area" (m2). Both the CSV and the XLSX come from this one table. The
  first nine columns and their values are unchanged (tested row by row).
- `src/studio/architect/designQuantityBasis.test.ts` (new suite, 8 tests). **New suite path for the chief to register in `scripts/src-test-files.json`: `src/studio/architect/designQuantityBasis.test.ts`.**

How the test was red, then green (`unit/`):

- `unit/red-1-no-module.txt`: the suite written first, with no module: `ERR_MODULE_NOT_FOUND` for `designQuantityBasis.ts` (1 file failed).
- `unit/red-2-module-no-hook.txt`: the module written, the table hook not: 5 module tests pass and exactly the 3 table tests fail (the nine-plus-two columns, the CSV text, the pitch change moving the cells).
- `unit/green.txt`: the hook added: 37 of 37 pass across the new suite and its neighbours (`tabular.test.ts`, `drawingLayers.test.ts`, `roofBasis.test.ts`, `assemblyBreakdown.test.ts`, `i09TabularExports.test.ts`).
- `unit/red-mutations.mjs` / `.json` / `.txt`: eleven deliberate breaks, one at a time, each by plain string replacement and put back byte for byte (SHA-256 compared): all eleven turn at least one test red (A roof described as a slab,
  B plan area given as the sloped area, C range collapsed to the lowest pitch, D flat roof described as pitched, E wall described as a roof surface, F trim described as a roof surface, G missing element says nothing,
  H slab plan area zero, I the two columns dropped, J plan area left empty, K basis text left empty); afterwards the suite is 8 of 8 again.
- Gates at the code commit: full source suite 6043 tests, 6042 pass, 0 fail, 1 skipped (`unit/src-tests.txt`; the repo's `node scripts/run-src-tests.mjs` refuses until the chief registers the new suite, so `unit/run-all-src.mjs` is
  the same batching of the manifest plus the new file); `npx tsc --noEmit` exit 0 (`unit/tsc.txt`); planning suites 34 of 34 (`unit/planning-suites.txt`); `node scripts/with-app-env.mjs vite build` exit 0 (`unit/build.txt`; the `npm run build` script's second step, `db:migrate`, needs `DATABASE_URL` and was not run).

## Rows that expire

None. `node scripts/proof-expiry.mjs --register` after the code commit: 24 of 24 verified rows current, 0 expired; 71 ticked rows outside the pricing package current, 0 expired (`unit/expiry-register.txt`,
`unit/expiry-pricing.txt`). `designTables.ts` and the two new files are listed by no ticked row (`grep -c designTables.ts PROFESSIONAL-A-Z-CHECKLIST.md` is 0). The I-09 package's harness does name `designTables.ts` among its
source paths, though its register Code list does not; I re-ran that harness unchanged (`browser/tabular.mjs`): PASS, 16 checks.

Not done, because it would expire ticked rows (the chief's call): the on-screen "Design quantities & cost" table and its header note ("Net geometry with openings deducted and wall junction overlaps removed" sits above a roof
figure that is a sloped surface) live in `ArchitectWorkspace.tsx`, listed by 11 ticked rows (C-03, C-04, C-05, C-06, C-09, C-14, I-10, R-03, T-07, T-12, D-07); the "AUTHORED DESIGN / QUANTITY EVIDENCE" PDF
(`exportMaterialSnapshotPdf` in `sheets.ts`, listed by I-08, D-08, D-12) prints the same footnote under every row including the roof's. The new module is ready for both: `designRowAreaBasis` gives the words.

## The browser journey (`browser/t05-design-export-basis.mjs`)

Per size, with every expected figure computed in the harness from the STORED design (rectangle corners, eaves, pitches, slab outline) by plain arithmetic, never from the app's area code:

1. A fresh design: Materials & cost > Export quantities CSV: the file is the header alone, eleven columns (empty case).
2. Load demonstration > Materials & cost: the on-screen roof row reads 73.938; Export quantities CSV and Export quantities XLSX (real clicks, real downloads): first nine columns unchanged, eleven columns; rows equal the on-screen
   table's rows and net areas to 3 decimals; the roof covering row: Net area 73.938... = plan 68.310 over cos 22.5 deg (to 1e-9), Plan (projected) area 68.31, Area basis the sloped-surface sentence; five wall rows "wall face";
   the slab row "plan area of a flat slab" with plan = net = shoelace of the stored corners (54); fascia and gutter "trim face area"; the XLSX has the same two headings, the basis as a string cell, the plan area as a number cell, a wall's plan cell empty.
3. Reload: the CSV is byte for byte the same file.
4. The inspector's own "Edge N pitch degrees" fields (typed, Enter): all four 0 > the file says flat, equal to the plan area, plan = net = 68.31 (the on-screen row reads 68.310). Then 20, 35, 35, 35 > "at 20 to 35 deg pitch", plan
   unchanged, net between plan over cos 20 and plan over cos 35.
5. A second roof drawn with the Roof tool and four real presses on the plan (stored corners [1000,1000] to [3000,2500]) and Finish boundary: twelve rows; its covering row says 22.5 deg with its own plan area 6.96 and net = plan over cos 22.5;
   the first roof's row still says 20 to 35 deg with its plan area unchanged.
6. The first roof set to 89.9 deg (the design's maximum): "at 89.9 deg pitch", net = plan over cos 89.9 deg (39138.77 m2, about 573 times), no exponent in any numeric cell, the second roof's row unchanged.

Green (`browser/design-export-basis.json`, `browser/green.log`): **PASS, 38 of 38 checks at desktop 1280x800 and 38 of 38 at tablet 834x1112**, 0 browser errors, `source.commit` b6089584ca7821e26ee811e12796cf3af24fb053, `source.changes` empty.

Expected red (`browser/design-export-basis.red.json`, `browser/red.log`): **PASS: five deliberate breaks of the new code, one layer at a time, each at both sizes, and in every case exactly the checks of the broken layer failed and no
other** (each check carries a kind; a break is defined with the kinds it must turn red; the run compares the set of failed checks with the set of checks of those kinds, name for name). The source was put back byte for byte after each (SHA-256
compared in the run; `git status -- src` empty and the two files' blob hashes equal to those recorded before the run, `browser/blob-hashes-before-red.txt`). Checks are soft in the harness, so one break shows all the checks it turns red.

| Break (restored afterwards) | Layer | Failed, desktop / tablet | Exactly the expected checks |
|---|---|---|---|
| `designQuantityBasis.ts` describes a roof covering as a flat slab's plan area | module, roof words | 8 of 38 / 8 of 38 | yes: the 8 roof-sentence checks (demonstration, XLSX cell, flat, mixed, second roof, first roof, steep, second roof again) |
| `designQuantityBasis.ts` gives the roof's sloped surface as its plan area | module, roof plan area | 7 / 7 | yes: the 7 pitched-roof plan checks; the flat roof's plan check correctly still passes (sloped equals plan when flat) |
| `designQuantityBasis.ts` describes a wall's area as a sloped roof surface | module, wall words | 2 / 2 | yes: the five wall rows and the XLSX wall cell |
| `designTables.ts` drops the two new columns (the previous export) | hook | 24 / 24 | yes: every check that reads the new columns; the 14 that pass are the previous nine columns, the on-screen agreement, the net areas, the reload identity and the stored pitches |
| `designTables.ts` writes the basis text but leaves every plan area empty | hook, plan cells | 9 / 9 | yes: 7 roof plan, the flat roof plan and the slab plan; every sentence check still passes |

Look-only multi-view audit (Daniel's global rule; not proof captures, which stay at desktop and tablet; `browser/audit.log`, `browser/design-export-basis.audit.json`, `runs-audit/`): the multi-view-audit skill's `inject.js` was run over the desktop
page after the journey. The device frame loaded blank over the page (the app allows one window per project through a Web Lock; its "Take Over Session" writes, so it was not pressed): `00-frame-over-the-desktop-page.png`. The frame was closed and the same
project opened in pages of the same profile at phone 390x844 and at the skill's tablet 820x1180, where the only input was the Design, Architectural workspace and Materials & cost tab buttons and scrolling (the export buttons were not pressed there). At both sizes
the two export buttons lie inside the window width and the page has no horizontal overflow (`phone-export-buttons.png`, `tablet-export-buttons.png`); at phone width the quantities table wraps the names and scrolls sideways inside its own region
with the later columns off screen, as before (`phone-roof-row.png`). Nothing on screen changed in this work, so this is a look at the unchanged screen the exports are started from, not a check of the files.

## What I read myself (every capture opened)

New journey, green (`runs/<size>/`), each opened:

- `desktop-1280x800/01-materials-and-cost-export-buttons.png` and `tablet-834x1112/01-...`: Design > Architectural workspace, "Demonstration design loaded", Materials & cost active; "Design quantities & cost", the unchanged header note, the two
  buttons "Export quantities CSV" and "Export quantities XLSX", the three metric tiles; at tablet the table heads (MATERIAL, NET M2 ...) start below the fold.
- `desktop-1280x800/01b-materials-and-cost-roof-row.png` and `tablet-834x1112/01b-...`: the on-screen quantities table, nine rows, "Main roof / covering build-up unspecified" at 73.938 under NET M2 with no basis anywhere in the row (the
  on-screen gap that remains), the Assembly breakdown below it collapsed; at tablet its heading reads "Main roof (roof) . 88.985 m2 net" (covering plus trims, the stated limit).
- `desktop-1280x800/02-exported-csv-demonstration.png` and `tablet-834x1112/02-...`: the downloaded CSV as text: eleven headings ending "Area basis","Plan (projected) area (m2)"; five wall rows "wall face, net of openings (a vertical
  surface)"; "Ground slab / Concrete" 54 with "plan area of a flat slab (...)" and 54; the roof covering 73.93821120197344 with "sloped roof surface at 22.5 deg pitch (this is the quantity; the plan area is smaller and is not the quantity)" and 68.31;
  fascia and gutter "trim face area from the authored profile (not the roof surface)".
- `desktop-1280x800/03-exported-csv-flat-roof.png` and `tablet-834x1112/03-...`: after the four edge fields were typed 0: the roof covering 68.31 for net and order area, "roof surface at 0 deg pitch, flat, so equal to the plan area (this is the quantity)", 68.31.
- `desktop-1280x800/04-exported-csv-two-roofs.png` and `tablet-834x1112/04-...`: twelve rows; "Main roof" 78.44505694669314 "at 20 to 35 deg pitch" with 68.31; "Roof 2" 7.533449714035063 "at 22.5 deg pitch" with 6.959999999999999; four trim rows.
- `desktop-1280x800/05-exported-csv-steep-roof.png` and `tablet-834x1112/05-...`: "Main roof" 39138.766855968184 "at 89.9 deg pitch" with 68.31 (plain decimals), "Roof 2" unchanged.

Earlier harnesses re-run unchanged, each opened: `runs/desktop-1280x800/01-roof-with-pitch-no-sentence.png` (a roof with pitch 22.5, rise 90, reference "Roof plan note 3" ticked: Projected net area 19.50 m2, True roof surface 21.10 m2, no "Unknown slope"
sentence) and `02-roof-without-pitch-sentence.png` (empty fields, the sentence "Unknown slope permits a projected footprint only. The true roof surface remains unverified." beside Apply area basis, True roof surface "Unverified", 55.70 m2);
`01-measurement-list-basis.png` (desktop: "Sloped roof surface at 22.5 deg pitch" under 21.10 m2, "Roof surface not established: the plan area is not the quantity" in red under "not counted"); tablet `03-mixed-item-flagged.png`
(Roofing "Adds 1 plan area (13.62 m2) and 1 sloped roof surface (11.46 m2). A plan area and a sloped roof surface are different measures: check that this item should add them."); desktop `01-markup-list-basis.png` ("Plan area",
"Sloped roof surface at 22.5 deg pitch", "Roof surface not established ..." under each markup); tablet `01-roof-line-states-both-areas.png` (the Assembly breakdown roof line: "Area basis: sloped surface 73.938 m2 (the quantity) . plan
(projected) 68.310 m2 (not the quantity) . pitch 22.5 deg . 4 faces").

Expected-red captures read (`runs-red/<break>/<size>/`; the files are the broken run's downloads, rendered the same way): `module-roof-text/desktop-1280x800/02-...` (the roof covering reads "plan area of a flat slab (...)" beside 68.31);
`module-roof-plan/tablet-834x1112/02-...` (the roof's plan cell reads 73.93821120197344, the same as its net area, under a sentence that says the plan area is smaller); `module-wall-text/tablet-834x1112/02-...` (every wall row reads "sloped
roof surface (this is the quantity)"); `hook-plan-blank/desktop-1280x800/02-...` (all the sentences right, the plan cells of the slab and the roof empty); `hook-no-columns/desktop-1280x800/02-...` and `tablet-834x1112/05-...` (the previous export:
nine headings, the roof at 73.93821120197344 and, at 89.9 deg, 39138.766855968184, with nothing in the file about what either figure is; this is also the "before" evidence for the change).

Audit captures read: `runs-audit/00-frame-over-the-desktop-page.png` (the red device frame, blank, over the desktop Materials & cost page), `phone-export-buttons.png`, `phone-roof-row.png`, `tablet-export-buttons.png`.

All captures are also filed in `C:\Users\danie\Pictures\xray\xray\T\T-05\2026-11-06\` with `shot-filer.mjs` (labels `t05-export-and-baselines`, `t05-audit-lookonly`, `t05-red-<break>`; 85 files).

## What I relied on

- The app's own download path (`download` event; the file bytes are what the Export buttons wrote), `xlsx` (already in `node_modules`, the reader the I-09 harness uses) for the XLSX, my own RFC 4180 reader for the CSV. The captures of the
  file contents are the downloaded bytes rendered as text on a plain page of the same window size (`02-`, `03-`, `04-`, `05-exported-csv-*.png`), not screenshots of the app.
- The earlier T-05 harnesses and walk-lib helpers, unchanged, for the Takeoff-side claims.
- The existing `roofSurface` (tested by `roofBasis.test.ts` and the 2026-10-22 package) for the figures the file prints; the new tests and the harness check the plan area and ratio against independent arithmetic, not against `roofSurface`.

## Limits

- The change is to the exported file only. The on-screen Design quantities table, the Sync to project material register path, the revision comparison and the assistant's export tools were not changed; I read the first and last and did not
  trace the others for basis. The PDF snapshot still prints "Net solid geometry; hosted openings deducted, wall junction overlaps removed." under the roof row.
- The Assembly breakdown's element heading for a roof ("Main roof (roof) . 88.985 m2 net", visible in the tablet capture `01b`) still adds the covering's sloped surface to the fascia and gutter face areas; this was a stated limit of the
  2026-10-22 package and is unchanged.
- Rectangular hip roofs only for the plan-area arithmetic (the harness refuses an outline that is not an axis-aligned rectangle); the mixed-pitch case is checked as bounds, not as an exact figure. A roof with gable edges or an
  L-shaped outline is covered by the unit tests through `roofSurface`, not by the browser journey.
- Synthetic demonstration design, one browser engine (headless Chromium), development server. No standard is encoded; "net" and "authored" mean what the app already said.
- Volumes, elevations, ramps, sloped slabs, terrain: not modelled, no basis. The row stays partial.

## Self-walk

- Empty: a fresh design's export is the header alone with eleven columns (check 1); an element missing from the design reads "basis not established" with no plan area (unit test).
- Duplicate: a second roof beside the first gives each covering row its own sentence and plan area; the first roof's row does not change when the second is drawn (check 5). Exporting the same design twice (before and after a reload) gives the same bytes.
- Huge: a roof at the design's maximum pitch of 89.9 deg writes 39138.77 m2 as a plain decimal, no exponent, with the plan area still 68.31.
- Reload: the CSV is byte for byte the same after a reload (check 3); the stored pitches survive a reload in the earlier `t05-roof-basis.mjs` run.

## Proposed register wording (honest about the whole acceptance sentence)

T-05, stays PARTIAL. The whole acceptance sentence is not demonstrated.

- State, add: "The Design quantities export (Design > Architectural workspace > Materials & cost > Export quantities CSV and XLSX) states what each row's area rests on in two columns after the previous nine: 'Area basis' and 'Plan
  (projected) area (m2)'. A roof covering reads 'sloped roof surface at 22.5 deg pitch (this is the quantity; the plan area is smaller and is not the quantity)' (a range when edges differ; 'roof surface at 0 deg pitch, flat, so equal to the
  plan area' when flat) with its plan area; a wall layer 'wall face, net of openings (a vertical surface)'; the flat slab its plan area; a roof trim 'trim face area from the authored profile (not the roof surface)'. Proved at desktop 1280x800
  and tablet 834x1112 (38 checks each, figures from the stored corners and eaves, the pitches typed into the inspector, a second roof drawn with real presses, the design's maximum pitch, a reload, the XLSX read back), 5 deliberate breaks of the new
  code each fail exactly their checks, 8 unit tests and 11 deliberate breaks. Code commit `b6089584ca7821e26ee811e12796cf3af24fb053`. Proof: `proof/growth/2026-11-06-t05-t08-basis/README.md`."
- Remaining, delete: "the area editor says 'The true roof surface remains unverified' beside a true roof surface that has pitch evidence (the sentence is shown for every roof plane); the on-screen Takeoff items row and measurement lists do not print
  the basis next to a counted area (the area editor does); an item that mixes plan areas and sloped surfaces is not flagged" (all closed 2026-10-29 and 2026-10-30; re-run unchanged on the tip, 2026-11-06), and "slabs and walls state no basis" (the
  Assembly breakdown states them; the export now does too). Replace "the architect's roof line states both areas as before" with: "the on-screen Design quantities table and header note and the material snapshot PDF print a roof's sloped
  figure under 'Net' without its basis (the Assembly breakdown and the export state it)".
- Remaining, keep: `quantity.ts` has no caller; volumes, elevations, ramps, sloped slabs and terrain are not modelled; the sample-drawing case is unit-proved only because a person cannot reach it; the Assembly breakdown's roof heading total adds
  covering and trims on different measures.

T-08, no state change. In Remaining, add the executed fact: "a run traced twice within 5 mm to 5 cm of itself (or tilted 0.2 unit over 40) is not held and its total doubles; only exact collinear overlap is held" (`proof/growth/2026-11-06-t05-t08-basis/analysis/t08-probe.txt`).

## T-08 analysis (no build)

Acceptance: "Overlapping takeoffs are reviewable before totaling." What the code does today, read in `takeoffItems.ts` and run (`analysis/t08-probe.ts`, output `analysis/t08-probe.txt`; a locked 0.5 m per page unit scale, a length
item, runs drawn through the app's own store and totals, so these are store-level facts, not browser facts):

| Pattern | Held for review? | Fence total |
|---|---|---|
| the same 20 m run traced twice, identical | yes (1 pair) | 0.000 m (both withheld until reviewed) |
| the second trace 1e-9 unit off | yes (the collinear test has a 1e-7 tolerance) | 0.000 m |
| the second trace 0.01 unit (5 mm) off | **no** | **40.000 m (counted twice)** |
| the second trace 0.1 unit (5 cm, about 2 px at 1:100) off | **no** | **40.000 m** |
| the second trace tilted, its far end 0.2 unit off | **no** | **40.000 m** |
| the identical run assigned to two different items | no (the scope is one item and sheet, by design) | 20.000 m in Fence |
| two parallel runs 2 m apart (two sides of a fence) | no (correct) | 40.000 m |

So the sentence is demonstrated for exact overlaps (areas by an exact clip at half the smaller area, exactly collinear runs, close markers; 31 unit tests and two browser journeys at both sizes in the earlier packages) and is NOT met for a near
overlap, which is the common way a fence gets traced twice by hand. This is a real detector gap, so a proof-only package cannot close the row: it would have to show a double count that the app lets through.

The remaining boundaries, one by one, with a decision on each:

1. **Near-collinear and near-parallel lines (the smallest real feature; not clearly small, not built).** Minimal design: in `detectTakeoffOverlapPairs`, within the same sheet and item group, after the exact collinear test, a proximity
   test: a pair of segments counts when the angle between them is at most 2 degrees, the shorter segment's end points both lie within T metres of the longer one's line, and they share positive projected length; a pair of runs is held when
   the counted shared length is at least half of the shorter run (the same "at least half of the smaller" rule the areas use, so the person meets one rule). T comes from the locked calibration, not from pixels (so it means the same on every
   sheet). The pair is held through the existing machinery (`TakeoffOverlapPair`, the `include-both` / `exclude-left` / `exclude-right` decisions, the fingerprint of both geometries), with its reason on screen ("these two runs lie within
   T of each other along N% of the shorter run"). A new module (about 120 lines) plus tests plus one hook in `takeoffItems.ts`. Why not built: (a) T and the half rule are the owner's call (too small and a hand trace slips through, too
   large and a double fence run ten centimetres apart is held); (b) the hook is in `takeoffItems.ts`, listed by six ticked rows (T-03, T-06, T-09, T-11, T-13, T-15), so those expire; (c) a browser journey needs snap OFF so the second
   trace's presses land 2 to 3 px from the first instead of snapping onto its corners (snap makes the runs exactly collinear, which is already held), and real presses at two sizes plus a break per layer. Proposal: T = 0.10 m and the half
   rule, as one build row.
2. **Cross-view reconciliation (a quantity on a plan and again from a section or elevation): a real feature, large.** Nothing in the data model says which plan element and which section element are the same wall or roof; a detector needs
   a link first (a person pairs them, or a rule pairs by name and tag), a unit-aware comparison, and a decision store that can hold a plan quantity against an elevation quantity. That is a new model, a new screen and a new rule about which view wins.
3. **Repeated schedule rows: no detector can exist yet.** A takeoff measurement is one of run, sketch, area, gate, marker or perimeter (`takeoffAssignmentSchema` in `domain.ts`); there is no entity for a schedule row. Reading a schedule off a drawing
   into rows needs OCR (owner decision 28 Oct: no OCR; D-11 is partial for that reason), and the architect's own door and window schedule is generated from the design, not a second measurement of it. Without ingestion there is nothing to deduplicate. I did not investigate further which schedule the register has in mind; that is a question for the chief.
4. **Across items (a floor and a ceiling over the same room).** Needs a rule for areas that overlap by design (a pairing of item kinds); not small, and a wrong default would hold honest takeoffs.
5. **Less than half of the smaller area is not held; the 60-area, 500-corner and budget limits.** Design choices, stated as such; the limits hold conservatively.
6. **The screens for the budget hold, the clip failure and a carried decision were not made by a person.** The 2026-10-30 package explains why a person cannot reach them (about 600 presses; corners at particular bit patterns; a decision saved
   under the earlier grid estimate). Unchanged.
7. **"Nothing was printed or priced from this"** and the pricing question the 2026-10-30 package asked (should a held item be refused for pricing?): still the chief's call; `src/studio/pricing/*` is off limits to me.

Whether the whole sentence is demonstrated: **no**. A proof-only package is not enough; item 1 is the smallest build that would make the sentence true for the common case, and needs the owner's tolerance.

## Server and claim

- Server: my dev server on port 8121 was two processes, `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8121` (PID 78468, created 2026-11-06 10:42:31.4345110 +10:00) and its child `vite.js dev ... --port 8121`
  (PID 9968, created 10:42:31.8766330 +10:00). At the end I re-read both processes, matched the recorded creation times to the tick and the command lines (my clone's path and the port), stopped 9968, and 78468 exited with it. Port 8121 has
  no listener now. No other process was touched. My throwaway browser profile in the clone's `node_modules/.cache/w-tmp` and my scratch scripts there were removed; other files in that folder belong to earlier workers and were left.
- Board: claim `wk-t05` released (`node scripts/coord/board.mjs release --chat wk-t05`; the board shows no claim for it).
- Honest note on the first expected-red pass: it found that two XLSX checks compared the workbook with the (broken) CSV, so they passed under the module breaks and the run reported a mismatch for two of the five breaks. I changed those two checks to
  compare with the literal sentence and the stored-corner arithmetic, and re-ran green, red, the audit and the unit breaks from scratch; the records here are from those final runs.
- Git: H0 `b6089584ca7821e26ee811e12796cf3af24fb053` (code and test); the proof folder is a second commit (`# checkpoint: T-05-proof`). Nothing pushed or merged. `src/` has no uncommitted change.

Pin: Code commit `b6089584ca7821e26ee811e12796cf3af24fb053`. Code: `src/studio/architect/designQuantityBasis.ts`; `src/studio/architect/designTables.ts`; `src/studio/architect/designQuantityBasis.test.ts`; `src/studio/takeoffAreaBasis.ts`; `src/studio/TakeoffItemsView.tsx`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/takeoffAreaBasis.css`; `src/studio/TakeoffItemsView.test.ts`. Re-proof: proof/growth/2026-11-06-t05-t08-basis/README.md.
