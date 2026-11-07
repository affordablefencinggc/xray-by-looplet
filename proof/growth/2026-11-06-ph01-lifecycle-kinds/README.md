# PH-01 Element lifecycle status: slabs, roofs, a second level, copy, backup and restore; two defects found and fixed (wk-ph01, 2026-11-06)

Requirement: **PH-01 Element lifecycle status** - "Existing, demolished, new and repaired elements stay visually and quantitatively distinct."

This is a second independent journey. The first one (`proof/growth/2026-11-04-ph01-lifecycle/`, 47 of 47 checks per size, eight breaks) proved
walls and openings in the 3D view and in the schedules on the Courtyard studio demonstration. Its own Limits list what it did not run: a
demolished or new slab and roof, a repaired opening or roof, more than one level, and anything past a reload. This package runs those, and the
stored-data cases (copy, design backup and restore, a tampered backup, reload).

Order of events, so the evidence is read in the right order:

1. **First run, on unchanged code** (integration tip `0ad9b5455`, committed as `f02b8faec`): green 73/73 per size and twelve one-line breaks each red as
   predicted. It found two small defects, recorded then as observations with checks that described the wrong behaviour.
2. **The chief gave a go to fix both**, test first, each in its own commit, after merging the integration tip `508132819` (merge `8e85261d8`):
   - `7ca7a08bb`: the Repair schedule listed a repaired window on the level "General" instead of the level of its host wall (one line in
     `alterationSchedules.ts`; new suite `repairScheduleLevel.test.ts`, 2 of 2 red on the previous code, 2 of 2 green, red again with the fix broken on purpose).
   - `f5652fa44`: the copy preview said "Copies start as new work" while the copy is Unassigned; it now says "Copies start unassigned: an existing,
     demolished, new or repaired status is not copied." (one line in `transforms.ts`, the C-08 test's regex follows; new suite `copyLifecycleNote.test.ts`,
     1 of 2 red on the previous code, 2 of 2 green, red again with the note broken on purpose). Logs: `unit/`.
3. **Second run, on the fixed code** (`f5652fa44`): the two checks that described the old behaviour now assert the right behaviour and pass at both sizes,
   and each fix has its own expected-red variant. The figures below are from this run. The first run's evidence stays in git history (`f02b8faec`).

## Analysis first: is the sentence already met? (decided before anything was built)

1. **The 13 files the 2026-11-04 pin lists were byte-identical to that pin** (`git diff --stat 52c69cbf4 0ad9b5455 -- <the 13 files>` empty), so the
   earlier 47-check journey still described the code. Nothing needed re-proving for currency.
2. **Read as written, the sentence is met in the shipped app** for the four kinds of element it names (walls, openings, slabs, roofs) in the 3D
   view and in the quantities the app computes for each status: the lifecycle wall volume breakdown (walls), the demolition, salvage, repair,
   materials and stage-opening schedules, the per-status counts in the panel, its CSV and the 3D legend. The code for demolished and new slabs
   and roofs and for repaired openings, slabs and roofs existed (`alterationSchedules.ts`) and had unit tests, but had never been driven in a
   browser. That was the proof gap, so the decision was **proof only**; the two defects it found are cosmetic-to-schedule-labelling and were fixed afterwards on the chief's order.
3. **Two readings are not mine to decide** and are OWNER-QUESTIONS below: whether "visually distinct" includes the 2D plan and the sheets (they do
   not paint by status), and whether a repaired slab or roof, which has an "In-situ" row and no extent, counts as "quantitatively distinct".
4. Nothing here needed an engine, an account service or an install.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-ph01-1106`. First run: from `0ad9b5455`; dev server on 127.0.0.1:8122 (chain
63680 > 80668 > 58120, created 07:22 on 2026-11-07, stopped by me after a PID, creation time and command line check). Second run: after the merge and the two
fixes, on a restarted dev server (chain 72660 > 53372 > 63640, created 13:32 on 2026-11-07, stopped by me at the end after a PID, creation time and command line check). Installed Chromium
driven headless by Playwright, a fresh profile per run, desktop 1280x800 and tablet 834x1112, `requestPointerLock` refused in the page. Buttons, rows, the plan
and checkboxes are clicked with Playwright pointer clicks; native selects are chosen with `selectOption` and text fields filled with `fill` (as the
2026-11-04 journey did). Nothing installed. Synthetic fixture only: the built-in Courtyard studio demonstration.

`browser/ph01-kinds.mjs` is the one journey file (SHA-256 `bbcfced3cf5cc0d1dca2bbbf38211f30aa2aa7621477da6ef3fc52d2038343e3`); the green run and all
fourteen expected-red runs of the second run use that same file (each evidence JSON records the hash). Checks are soft. In a red run the harness builds
and classifies scenario A with the unbroken application, leaves the page, writes one one-line break into `src`, waits until the dev server serves the
changed module and the page has fetched it with a stamp newer than the write (`break-modules-fetched-fresh`), loads the stored design again and runs
everything else under the break. After each size it restores the file from the bytes it read first and records that the SHA-256, the served module and
`git hash-object` equal the HEAD blob.

## The inputs and the independent figures

Nothing expected is read back from the app. The harness writes the design as constants (one level 2700 high; ground slab 9000 x 6000 x 150, concrete;
a hip roof on the same rectangle, 22.5 degrees on every edge, eaves 450; the five walls and three openings of the demonstration), first checks them
against the stored project (`design-inputs-match-constants`), and computes every expected figure itself:

| Figure | Computed from | Value |
|---|---|---|
| Slab area, volume | shoelace on the four points, x 150 | 54 m2, 8.1 m3 |
| Roof slope area | four faces built in 3D from the ridge height and measured by cross product; second route: plan area incl. eaves over cosine of the pitch | 73.93821 m2 (the two routes agree to 1e-9) |
| D02 door | 870 x 2100, through the 90 mm lining | 1.827 m2, 0.16443 m3 |
| Wall solid volume (all five walls retained) | `polygon-clipping` over polygons the harness builds, band by band; second route by hand (ring trapezoids less the window and the front door, the lining wall less its door, less the two 90 x 30 overlaps) | 9.40359 m3 (the two routes agree to 2e-6) |
| Scenario A demolition totals | D02 + slab + roof | 8.26443 m3, 129.76521 m2 |
| Elements a stage leaves out | new elements leave Before, demolished leave Proposed, except a demolished opening kept as a void | A: 0 before, 2 proposed; B: 1 and 0; C: 1 and 1 |

Page figures are shown to three places (two for the area total), so they are compared within 0.0005 (0.005 for the 2-place total).

## The journey, per size (73 checks each)

**A. Floor and roof removed.** Walls, D01 existing; W01 repaired; D02 demolished with a retained aperture; Ground slab and Main roof demolished.
Counts existing 6, demolished 3, repaired 1 (roof hidden: demolished 2), same in the panel and the legend. 3D: with the roof hidden the floor
is red and the walls blue with nothing green; with it shown the demolished roof is red (13 percent of the canvas). Hiding the proposed phase removes
nothing (nothing is new) and hiding Before removes exactly the demolished elements (ids compared with the stored ids). The wall breakdown reads
Existing 9.40359 at both stages and nothing else. The stage leaves out 0 elements before and 2 proposed (slab and roof; D02 stays as a void).
Stage openings before and proposed (D02 demolished then a retained void). Demolition (3): D02 1.827 m2 / 0.164 m3, Ground slab 54.000 m2 / 8.100 m3,
Main roof Covering 73.938 m2, totals 8.264 m3 and 129.77 m2. Salvage (3): net 8.264, each gross equals net times the bulking factor the row shows.
Repair (1): the window, level **Ground** (the fix), "In-situ", 0.000 m3. Materials (0). Self-walk: the same status applied twice changes nothing; a
change to New and one Undo put Demolished back in the panel, store and legend; Clear assignment makes the slab Unassigned and the review refuses naming
exactly that element.

**B. A new floor and a repaired roof, nothing demolished.** The new floor is the one green thing (about 2 percent of the canvas); the repaired roof is amber
(16 percent). Hiding the proposed phase removes exactly the one new element; hiding Before removes nothing. Demolition (0). Materials (1): Ground slab
(Concrete) new, 54.000 m2, 0 percent waste, order area 54.000, 8.100 m3; total net 8.100 m3, order area 54.00 m2; the repaired roof is not in the
materials list. Repair (1): Main roof, "In-situ". The stage leaves out 1 element before (the new slab) and 0 proposed.

**C. A second level.** "+ Level" adds Level 1; its legend is empty. The Ground slab (New) is copied to Level 1 through "Move, rotate, scale or copy"
> Copy as To another level: the preview says "Copies start unassigned: an existing, demolished, new or repaired status is not copied." (the fix), the original
is untouched and the copy "Ground slab 2" is stored on Level 1 with no status (Unassigned). Level 1 reads Unassigned 1, Ground is unchanged. The copy is
classified Demolished: Level 1 reads Demolished 1 (floor red, nothing else), Ground unchanged, "All levels in 3D" reads existing 8, demolished 1, new 1,
repaired 1. Demolition (1): Ground slab 2, slab, **Level 1**, 54.000 m2, 8.100 m3; Salvage (1) 8.100 m3; the stage leaves out 1 element before and 1
proposed; Materials (1) still the Ground slab; Repair (1) still the roof.

**D. Backup, restore, reload, tampered files.** "Backup" downloads the design JSON; an independent read of the file (levels, statuses, references, the
level of each element) equals the stored project and the scenario table. "Load demonstration" replaces the design (after its confirmation); "Restore" shows
what the file holds (2 levels, 5 walls, 3 openings, 2 slabs, 1 roof) against what it replaces; confirmed, every status, the second level and the per-level
legends come back, and restoring the same file again changes nothing. After a reload the same. Three tampered backups are each refused in words with "The
design was not changed" and leave the stored design equal: a roof with an empty survey reference, a slab with the status "planned", and a retain-void left on
a door that is not demolished. No horizontal overflow.

## Results (second run, on the fixed code `f5652fa44`)

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| **Green** `browser/green.json` | **PASS 73/73** | **PASS 73/73** | 0 | PASS; `changesAfterRun` "", `srcDiffAfterRun` "" |

Fourteen expected-red runs, each one one-line break in application source, each at both sizes; the failing set equals the predicted set at both sizes
and is identical between the sizes, `redCheck` has no unexpected and no missing check, the file is restored (SHA-256, served module and git blob equal the
HEAD blob), and `git diff --stat -- src` is empty afterwards. All fourteen are `EXPECTED-RED-CONFIRMED` (`browser/expect-red-<variant>.json`):

| Variant | The one-line break (file) | Checks that went red (74 checks per run; same at both sizes) |
|---|---|---|
| `slab-colour` | the 3D slab mesh gets no status (`Architect3D.tsx`) | a-hue-floor-red-roof-off, b-hue-floor-green-roof-off, c-hue-level1-floor-red (3) |
| `roof-colour` | the 3D roof covering gets no status (`Architect3D.tsx`) | a-hue-roof-red-roof-on, b-hue-roof-amber-roof-on (2) |
| `legend-slab` | the legend counts a slab as Unassigned (`lifecycleAppearance.ts`) | a-legend-roof-on, a-legend-roof-off, a-undo-restores-slab, b-legend-roof-on, b-legend-roof-off, c-legend-ground-after-copy, c-legend-ground-unchanged, c-legend-level1-demolished, c-legend-all-levels, d-restore-legend-by-level, final-reload-legend-by-level (11) |
| `legend-level` | the legend ignores the level in view (`lifecycleAppearance.ts`) | c-legend-level1-empty, c-legend-level1-copy-unassigned, c-legend-ground-after-copy, c-legend-level1-demolished, c-legend-ground-unchanged, d-restore-legend-by-level, final-reload-legend-by-level (7) |
| `demolition-slab` | the demolition schedule picks New slabs, not demolished (`alterationSchedules.ts`) | a-demolition-schedule, a-salvage-schedule, b-demolition-none, b-salvage-none, c-demolition-copy, c-salvage-copy (6) |
| `demolition-roof` | the demolition schedule picks repaired roofs, not demolished (`alterationSchedules.ts`) | the same six |
| `materials-slab` | the materials schedule picks repaired slabs, not new (`alterationSchedules.ts`) | b-materials-new-slab, c-materials-new-slab (2) |
| `repair-other` | the repair schedule's openings, slabs and roofs pick New, not repaired (`alterationSchedules.ts`) | a-repair-window, a-repair-level-is-the-hosts, b-repair-roof, c-repair-roof (4) |
| `stage-slab` | the stage resolver stops dropping slabs (`alterationStage.ts`) | a-stage-excluded, b-stage-excluded, c-stage-excluded (3) |
| `copy-keeps-status` | a copy keeps its source's status (`transforms.ts`) | c-copy-stored-unassigned, c-copy-note-says-start-unassigned-and-copy-is-unassigned, c-copy-panel-row-unassigned, c-legend-level1-copy-unassigned (4) |
| **`repair-level-general`** | **fix 1 undone: an opening has no level again (`alterationSchedules.ts`)** | **a-repair-level-is-the-hosts (1)** |
| **`copy-note-wording`** | **fix 2 undone: the old sentence (`transforms.ts`)** | **c-copy-note-says-start-unassigned-and-copy-is-unassigned (1)** |
| `backup-drops-lifecycle` | the design backup file omits every status (`ArchitectWorkspace.tsx`) | d-backup-file-holds-lifecycle, d-restore-statuses, d-restore-panel-counts, d-restore-legend-by-level, d-restore-again-same, d-tampered-design-unchanged, final-reload-statuses, final-reload-panel-counts, final-reload-legend-by-level (9) |
| `restore-reference` | a status may have an empty reference (`model.ts`) | d-tampered-reference-refused (1) |

On the first run two of my predictions were wrong on the first draft and were corrected before any red run (not after): the copy-note check and the
"tampered design unchanged" check depend on the copy and the backup too. The repair-level fix is proved on one level only in the browser (the window is on
Ground); a window on Level 1 is proved by the unit test `repairScheduleLevel.test.ts` (a Level 1 window reads Level 1, a Ground window reads Ground).

## Captures

Green, `runs-green/<size>/` (20 per size, from the second run). Capture 12 shows only the top of the copy panel (the preview is below the fold), so
capture 20 is taken by the small separate script `browser/copy-note-capture.mjs` (result `browser/copy-note-capture.json`), which prints the same sentence
at both sizes. The red runs keep only the captures the red steps take (the repair and copy captures are not among them; the new variants are proved by
their checks in the evidence JSON).

Opened and read by me. From the second (fixed) run: desktop and tablet 07 (the repair schedule: W01, opening, level Ground, In-situ) and 20 (the new
sentence, legend Unassigned 9, New 1). From the first run on unchanged code, whose captures are identical in content to the second run's except 07 and 20
(same figures in the checks): desktop 02 to 16, 18 and 19, tablet 01, 06, 10, 15, 16 and 19, and the red captures `runs-expect-red-slab-colour/desktop`
01, `runs-expect-red-demolition-slab/desktop` 02 and `runs-expect-red-materials-slab/tablet` 04. Not opened: the rest of the second run's captures and
the other red captures.

- 02 A, roof shown: the whole roof is red (demolished) over blue walls; legend Existing 6, Demolished 3, Repaired 1.
- 03 and 04 A, Before hidden: the floor and the door leaf are gone, the amber window stays, legend still Demolished 2 (the legend ignores the phase filter);
  the filter list shows Before off, Proposed on, "hidden: 1 kind".
- 05 A breakdown: Before 9.40359, Proposed 9.40359, change 0; Existing 9.40359 both; Demolished 0 and a dash; New a dash and 0; Repaired and shared 0.
- 06 A demolition: the three rows with 54.000 m2 / 8.100 m3 for the slab and 73.938 m2 for the roof (volume a dash); totals 8.264 m3 and 129.77 m2.
  At tablet the narrow columns break words ("openin g", "Groun d").
- 07 A repair (fixed run): W01, opening, **Ground**, Existing dimensions, Remediated in-situ, In-situ (it read "General" on unchanged code).
- 08 and 09 B: the new floor is green with the roof hidden; the repaired roof is amber with it shown. 10 B materials: Ground slab (Concrete), new, 54.000 m2,
  0 percent, 54.000, 8.100 m3. 11 B repair: Main roof, In-situ.
- 13 C Level 1 view: only the red upper slab, legend Demolished 1. 14 C all levels: roof amber, red upper slab, legend Existing 8, Demolished 1, New 1,
  Repaired 1. 15 C demolition: Ground slab 2 (Concrete), slab, Level 1, 54.000 m2, 8.100 m3.
- 16 restore preview: the file holds 2 levels, 5 walls, 3 openings, 2 slabs, 1 roof against 1 level and 1 slab to be replaced. 18 reload legend.
- 19 tampered status refused: "Slab 1 lifecycle status invalid option: expected one of ... The design was not changed."
- 20 the copy preview with "Copies start unassigned: an existing, demolished, new or repaired status is not copied." beside the Ground slab as New in the legend.

Filed in `C:/Users/danie/Pictures/xray/xray/PH/PH-01/2026-11-07/` (first run as `ph01-kinds-<size>-green-<name>` and `ph01-kinds-red-<variant>-...`, second run as
`ph01-kinds-fixed-...`; the filer skips byte-identical captures).

## Observations left (not fixed; none makes the sentence false)

1. A repaired slab or roof has a row and no quantity: the repair schedule gives an opening, slab or roof "In-situ" with delta 0 and "Existing dimensions";
   nothing says how much was repaired because the model has no extent for a repair. An Existing slab or roof appears in no schedule. The materials schedule
   lists a New slab and a New roof covering but not a repaired roof or slab. By design (see OWNER-QUESTIONS 2).
2. The Alteration schedule still says "quantities and drawings are not phase-filtered" above a before/proposed preview that phase-filters quantities
   (observation 6 of the 2026-11-04 package, still there).
3. A restore refusal reads "needs at least 1 characters". Cosmetic.
4. The legend counts ignore the phase filter (by design, said on screen).
5. At 834 wide the Demolition and Repair tables break words in the narrow Kind and Level columns ("openin g", "Groun d").
6. The existing C-08 test still says "a copy is new work, not another existing wall" in the message of its status assertion; the assertion is right
   (a copy has no status), only the message wording is older than the note.

## What I did not verify (limits)

- **The 2D plan and the sheets.** Not looked at again (the 2026-11-04 journey measured that the plan's paints do not change with status; sheet and
  issue-set PDFs paint every mark through plot styles, `alterationSheetMarks.ts`, with no status).
- **Procurement and pricing.** "Sync to project material register" was not pressed. Lifecycle-aware procurement and pricing are not built.
- **Walls are all Existing in these scenarios on purpose**: the wall figures with mixed statuses are the 2026-11-04 journey's. Here the wall volume only
  proves that slab, roof and opening statuses do not leak into it (all three scenarios read 9.40359 at both stages).
- Not run: a demolished or new roof on a second level, a repaired window on a second level in the browser (unit test only), a new roof, more than two
  levels, a design other than the demonstration.
- Colour evidence is hue-band pixel shares on the default orbit camera (floor about 2 percent, roof 13 to 17 percent, Level 1 floor 10 percent), not a
  per-element pixel identity. A selected element wears the selection colour, so the journey clears the selection first.
- The 3D legend and the phase filter are read from page text and `data-visible-object-ids`; the assistant tools were not driven.
- Full gates were not run here: `node scripts/run-src-tests.mjs` refuses an incomplete manifest until the two new suites are registered (the chief owns the
  manifest). Run instead: the two new suites, `alterationSchedules.test.ts`, `alterationMaterialSync.test.ts`, `alterationLifecycleQuantities.test.ts`,
  `transforms.test.ts`, `transformsRich.test.ts`, `transformCarriedRoofs.test.ts` (all green) and `npx tsc --noEmit` (clean).
- Headless Chromium on a development server at two sizes; no production, native, hardware or customer-data claim. Jev review is pending and this is not an
  approval. A phone look (390x844, 820x1180) was not made; the global device frame cannot host this app headless.
- ASCII: every output in this folder (README, evidence JSON, unit logs) is ASCII. The harness source `browser/ph01-kinds.mjs` has 12 lines and
  `browser/copy-note-capture.mjs` 1 line with typographic characters (dashes, middle dot, multiplication sign, superscripts, an ellipsis) that the page's
  own text uses and the page readers must match; writing them as escapes would change the harness hash and need every run repeated.

## Test suites to register

`src/studio/architect/repairScheduleLevel.test.ts` (2 tests) and `src/studio/architect/copyLifecycleNote.test.ts` (2 tests) in `scripts/src-test-files.json`.

## Rows that would expire (checked at the merged integration tip, then after both fixes)

None. `alterationSchedules.ts`, `transforms.ts` and `transforms.test.ts` are listed by no ticked row in the register text and by no row in
`proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (checked with `scripts/proof-expiry-lib.mjs` `registerRows` and `rows.mjs` at the merged tip), and no row
quotes the old sentence. After both fixes `node scripts/proof-expiry.mjs --register` reads: 24 verified rows, 24 current, 0 expired; 75 ticked rows outside the
pricing-rows package, 75 current, 0 expired. For the files the breaks touch temporarily (restored byte for byte, so nothing expired): `Architect3D.tsx` is
listed by R-03 (register) and R-01, R-02, R-14 (pricing-rows package); `lifecycleAppearance.ts` by R-03; `model.ts` by C-05, C-06, C-10, I-10, R-03 and C-12;
`ArchitectWorkspace.tsx` by C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12 and Z-09, C-12, T-05.

## OWNER-QUESTIONS (for the chief; not decided here)

1. Does "visually distinct" include the 2D plan and the sheets? Today only the 3D view colours by status. If yes, PH-01 stays partial and the 2D paint is a
   build (plan primitives per status in `drawing.ts`, sheet marks, the stage drawings).
2. Is a repaired slab or roof with an "In-situ" row and no extent "quantitatively distinct", or must the model carry an extent (area repaired)? And must an
   Existing slab or roof appear in a schedule? If no: the quantities are distinct for every status that has a quantity.

(The two other questions of the first draft, the copy note wording and the repair level of an opening, were answered by the chief's order to fix them.)

## Proposed register wording (for the chief)

If the owner reads "visually" as the 3D view and "quantitatively" as the schedules the app computes: the sentence is met for walls, openings, slabs and
roofs on the synthetic Courtyard demonstration, on one and two levels, through copy, a design backup and its restore and a reload, at 1280x800 and 834x1112,
with this package's 73 checks per size (0 browser errors) and fourteen one-line breaks each turning exactly its predicted checks red at both sizes, on top
of the 2026-11-04 package; two defects it found (a repaired window listed under "General", a copy note that said "new work") were fixed test first
(`7ca7a08bb`, `f5652fa44`). Remaining: the 2D plan, stage drawings and sheets do not paint by status; a repaired slab or roof has no extent; lifecycle-aware
procurement and pricing are not built; one design; Jev review pending. No source-verification promotion.

Pin: Code commit `f5652fa44c256209b5869b6de2e83a9f994c02eb`. Code: `src/studio/architect/lifecycle.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/AlterationPanel.tsx`; `src/studio/architect/AlterationStagePreview.tsx`; `src/studio/architect/alterationStage.ts`; `src/studio/architect/alterationQuantities.ts`; `src/studio/architect/alterationSchedules.ts`; `src/studio/architect/alterationCoordination.ts`; `src/studio/architect/geometry.ts`; `src/studio/architect/model.ts`; `src/studio/architect/transforms.ts`; `src/studio/architect/TransformPanel.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/designedFacets.ts`; `src/studio/modelVisibility.ts`; `src/studio/ModelVisibilityControls.tsx`; `src/studio/architect/repairScheduleLevel.test.ts`; `src/studio/architect/copyLifecycleNote.test.ts`; `src/studio/architect/transforms.test.ts`. Re-proof: proof/growth/2026-11-06-ph01-lifecycle-kinds/README.md.
