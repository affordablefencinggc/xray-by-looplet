# PH-01 Element lifecycle status: slabs, roofs, a second level, copy, backup and restore (wk-ph01, 2026-11-06)

Requirement: **PH-01 Element lifecycle status** - "Existing, demolished, new and repaired elements stay visually and quantitatively distinct."

This is a second independent journey. The first one (`proof/growth/2026-11-04-ph01-lifecycle/`, 47 of 47 checks per size, eight breaks) proved
walls and openings in the 3D view and in the schedules on the Courtyard studio demonstration. Its own Limits list what it did not run: a
demolished or new slab and roof, a repaired opening or roof, more than one level, and anything past a reload. This package runs those, and the
stored-data cases (copy, design backup and restore, a tampered backup, reload). No application source was changed: `git diff -- src` is empty
before the green run, after it and after every expected-red run (recorded in each evidence JSON).

## Analysis first: is the sentence already met? (decided before anything was built)

1. **The 13 files the 2026-11-04 pin lists are byte-identical to that pin.** `git diff --stat 52c69cbf4 HEAD -- <the 13 files>` is empty at the
   integration tip `0ad9b5455`, so the earlier 47-check journey still describes the code. Nothing needed re-proving for currency.
2. **Read as written, the sentence is met in the shipped app** for the four kinds of element it names (walls, openings, slabs, roofs) in the 3D
   view and in the quantities the app computes for each status: the lifecycle wall volume breakdown (walls), the demolition, salvage, repair,
   materials and stage-opening schedules, the per-status counts in the panel, its CSV and the 3D legend. The code for demolished and new slabs
   and roofs and for repaired openings, slabs and roofs existed (`alterationSchedules.ts`) and had unit tests, but had never been driven in a
   browser. That was the proof gap, so the decision is **proof only**.
3. **Two readings are not mine to decide** and are written as OWNER-QUESTIONS below: whether "visually distinct" includes the 2D plan and the
   sheets (they do not paint by status), and whether a repaired slab or roof, which has an "In-situ" row and no extent, counts as
   "quantitatively distinct". Neither is a defect found by this journey; both are what the app does by design.
4. Nothing here needed an engine, an account service, an install or a hook-in, so nothing was built.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-ph01-1106` from the integration tip
`0ad9b54558d63dc4fb366903633fe0611c7fb18c`. Dev server `vite dev` on 127.0.0.1:8122 started by me through `scripts/with-app-env.mjs` (process chain
63680 > 80668 > 58120, created 07:22:12 to 07:22:13 on 2026-11-07), stopped by me at the end after an identity check. Installed Chromium driven
headless by Playwright, a fresh profile per run, desktop 1280x800 and tablet 834x1112, `requestPointerLock` refused in the page (the owner rule).
Buttons, rows, the plan and checkboxes are clicked with Playwright pointer clicks; native selects are chosen with `selectOption` and text fields
filled with `fill` (the same way the 2026-11-04 journey did). Nothing installed. Synthetic fixture only: the built-in Courtyard studio
demonstration. Claims for the board: only this folder and `proof/growth/2026-11-06-f10-timesheets`.

`browser/ph01-kinds.mjs` is the one journey file (SHA-256 `e215d753e5905f9d3cc83c6929af24c600ba58d8ddc23cccc4f763581609820a`); the green run and
all twelve expected-red runs use that same file (each evidence JSON records the hash). Checks are soft (a failed check is recorded and the journey
goes on). In a red run the harness builds and classifies scenario A with the unbroken application, leaves the page, writes one one-line break into
`src`, waits until the dev server serves the changed module and the page has fetched it with a stamp newer than the write
(`break-modules-fetched-fresh`), loads the stored design again, and then runs everything else under the break. After each size it restores the file
from the bytes it read first and records that the SHA-256, the served module and `git hash-object` equal the HEAD blob.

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
Repair (1): the window, "In-situ", 0.000 m3. Materials (0). Self-walk: the same status applied twice changes nothing; a change to New and one Undo
puts Demolished back in the panel, store and legend; Clear assignment makes the slab Unassigned and the review refuses naming exactly that element.

**B. A new floor and a repaired roof, nothing demolished.** New floor is the one green thing (about 2 percent of the canvas); the repaired roof is amber
(16 percent). Hiding the proposed phase removes exactly the one new element; hiding Before removes nothing. Demolition (0). Materials (1): Ground slab
(Concrete) new, 54.000 m2, 0 percent waste, order area 54.000, 8.100 m3; total net 8.100 m3, order area 54.00 m2; the repaired roof is not in the
materials list. Repair (1): Main roof, "In-situ". The stage leaves out 1 element before (the new slab) and 0 proposed.

**C. A second level.** "+ Level" adds Level 1; its legend is empty. The Ground slab (New) is copied to Level 1 through "Move, rotate, scale or copy"
> Copy as To another level: the preview says "Copies start as new work: an existing, demolished or repaired status is not copied", the original is
untouched and the copy "Ground slab 2" is stored on Level 1 with no status (Unassigned, not New). Level 1 reads Unassigned 1, Ground is unchanged. The copy
is classified Demolished: Level 1 reads Demolished 1 (floor red, nothing else), Ground unchanged, "All levels in 3D" reads existing 8, demolished 1,
new 1, repaired 1. Demolition (1): Ground slab 2, slab, **Level 1**, 54.000 m2, 8.100 m3; Salvage (1) 8.100 m3; the stage leaves out 1 element before
and 1 proposed; Materials (1) still the Ground slab; Repair (1) still the roof.

**D. Backup, restore, reload, tampered files.** "Backup" downloads the design JSON; an independent read of the file (levels, statuses, references,
levels of each element) equals the stored project and the scenario table. "Load demonstration" replaces the design (unclassified, one level, after
its confirmation); "Restore" shows what the file holds (2 levels, 5 walls, 3 openings, 2 slabs, 1 roof) against what it replaces; confirmed, every
status, the second level and the per-level legends come back, and restoring the same file again changes nothing. After a reload the same. Three
tampered backups are each refused in words with "The design was not changed" and leave the stored design equal: a roof with an empty survey
reference, a slab with the status "planned", and a retain-void left on a door that is not demolished. No horizontal overflow.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| **Green** `browser/green.json` | **PASS 73/73** | **PASS 73/73** | 0 | PASS; `changesAfterRun` "", `srcDiffAfterRun` "" |

Twelve expected-red runs, each one one-line break in application source, each at both sizes; the failing set equals the predicted set at both sizes
and is identical between the sizes, `redCheck` has no unexpected and no missing check, the file is restored (SHA-256, served module and git blob
equal the HEAD blob), and `git diff --stat -- src` is empty afterwards. All twelve are `EXPECTED-RED-CONFIRMED` (`browser/expect-red-<variant>.json`):

| Variant | The one-line break (file) | Checks that went red (74 checks per run; same at both sizes) |
|---|---|---|
| `slab-colour` | the 3D slab mesh gets no status (`Architect3D.tsx`) | a-hue-floor-red-roof-off, b-hue-floor-green-roof-off, c-hue-level1-floor-red (3) |
| `roof-colour` | the 3D roof covering gets no status (`Architect3D.tsx`) | a-hue-roof-red-roof-on, b-hue-roof-amber-roof-on (2) |
| `legend-slab` | the legend counts a slab as Unassigned (`lifecycleAppearance.ts`) | a-legend-roof-on, a-legend-roof-off, a-undo-restores-slab, b-legend-roof-on, b-legend-roof-off, c-legend-ground-after-copy, c-legend-ground-unchanged, c-legend-level1-demolished, c-legend-all-levels, d-restore-legend-by-level, final-reload-legend-by-level (11) |
| `legend-level` | the legend ignores the level in view (`lifecycleAppearance.ts`) | c-legend-level1-empty, c-legend-level1-copy-unassigned, c-legend-ground-after-copy, c-legend-level1-demolished, c-legend-ground-unchanged, d-restore-legend-by-level, final-reload-legend-by-level (7) |
| `demolition-slab` | the demolition schedule picks New slabs, not demolished (`alterationSchedules.ts`) | a-demolition-schedule, a-salvage-schedule, b-demolition-none, b-salvage-none, c-demolition-copy, c-salvage-copy (6) |
| `demolition-roof` | the demolition schedule picks repaired roofs, not demolished (`alterationSchedules.ts`) | the same six |
| `materials-slab` | the materials schedule picks repaired slabs, not new (`alterationSchedules.ts`) | b-materials-new-slab, c-materials-new-slab (2) |
| `repair-other` | the repair schedule's openings, slabs and roofs pick New, not repaired (`alterationSchedules.ts`) | a-repair-window, a-repair-level-reads-general, b-repair-roof, c-repair-roof (4) |
| `stage-slab` | the stage resolver stops dropping slabs (`alterationStage.ts`) | a-stage-excluded, b-stage-excluded, c-stage-excluded (3) |
| `copy-keeps-status` | a copy keeps its source's status (`transforms.ts`) | c-copy-stored-unassigned, c-copy-note-says-new-work-yet-copy-is-unassigned, c-copy-panel-row-unassigned, c-legend-level1-copy-unassigned (4) |
| `backup-drops-lifecycle` | the design backup file omits every status (`ArchitectWorkspace.tsx`) | d-backup-file-holds-lifecycle, d-restore-statuses, d-restore-panel-counts, d-restore-legend-by-level, d-restore-again-same, d-tampered-design-unchanged, final-reload-statuses, final-reload-panel-counts, final-reload-legend-by-level (9) |
| `restore-reference` | a status may have an empty reference (`model.ts`) | d-tampered-reference-refused (1) |

Two of my predictions were wrong on the first draft and were corrected before any red run (not after): the copy-note check and the
"tampered design unchanged" check depend on the copy and the backup too. Every red run's failing set then equalled its tag set.

## Captures

Green, `runs-green/<size>/` (20 per size; capture 12 shows only the top of the copy panel, the preview is below the fold, so capture 20 was added
by the small separate script `browser/copy-note-capture.mjs`, result `browser/copy-note-capture.json`, which prints the same sentence at both sizes).

Opened and read by me from the final green run: desktop 02 to 16, 18, 19 and 20; tablet 01, 06, 07, 10, 15, 16, 19 and 20. Desktop 01 was read from
an earlier run of the same unchanged journey (same figures: red 4299 pixels). Not opened (relied on their checks and on the desktop capture of the
same step): desktop 17; tablet 02 to 05, 08, 09, 11 to 14, 17 and 18. Three red captures opened: `runs-expect-red-slab-colour/desktop` 01 (floor grey, the
door leaf still red), `runs-expect-red-demolition-slab/desktop` 02 ("Demolition (2)", 0.164 m3, 75.77 m2: the slab is gone) and
`runs-expect-red-materials-slab/tablet` 04 ("Materials & sync (0)"). The other red captures were not opened.

- 02 A, roof shown: the whole roof is red (demolished) over blue walls; legend Existing 6, Demolished 3, Repaired 1.
- 03 and 04 A, Before hidden: the floor and the door leaf are gone (white floor), the amber window stays, legend still reads Demolished 2 (the legend
  ignores the phase filter); the filter list shows Before off, Proposed on, "hidden: 1 kind".
- 05 A breakdown: Before 9.40359, Proposed 9.40359, change 0; Existing 9.40359 both; Demolished 0 and a dash; New a dash and 0; Repaired and shared 0.
- 06 A demolition: the three rows with 54.000 m2 / 8.100 m3 for the slab and 73.938 m2 for the roof (volume a dash); totals 8.264 m3 and 129.77 m2.
  At tablet the narrow columns break words ("openin g", "Groun d").
- 07 A repair: the window in one row, "In-situ", level "General" (observation 1). Tablet breaks "General" across two lines.
- 08 and 09 B: the new floor is green with the roof hidden; the repaired roof is amber with it shown.
- 10 B materials: Ground slab (Concrete), new, 54.000 m2, 0 percent, 54.000, 8.100 m3; totals 8.100 and 54.00.
- 11 B repair: Main roof, In-situ. 13 C Level 1 view: only the red upper slab, legend Demolished 1. 14 C all levels: roof amber, red upper slab, legend
  Existing 8, Demolished 1, New 1, Repaired 1. 15 C demolition: Ground slab 2 (Concrete), slab, Level 1, 54.000 m2, 8.100 m3.
- 16 restore preview: file holds 2 levels, 5 walls, 3 openings, 2 slabs, 1 roof against 1 level and 1 slab to be replaced. 18 reload legend.
- 19 tampered status refused: "Slab 1 lifecycle status invalid option: expected one of ... The design was not changed." 20 the copy preview sentence.

Filed in `C:/Users/danie/Pictures/xray/xray/PH/PH-01/2026-11-07/` (green as `ph01-kinds-<size>-green-<name>`, each variant as
`ph01-kinds-red-<variant>-<size>-red-<name>`; the filer skipped byte-identical captures).

## Observations (found by this journey, not fixed; none makes the sentence false)

1. **A repaired window reads level "General" in the Repair schedule** although it is on Ground (host Wall 1). An opening has no level of its own and
   `calculateRepairSchedule` looks up `"levelId" in el` (false for an opening), so the level is empty and prints as General. The stage openings table
   reads the level from the host and is right. Fix: look up the host wall's level (two lines in `alterationSchedules.ts`). Rows that would expire:
   none by either method (neither the register text nor `rows.mjs` lists `alterationSchedules.ts`; PH-01 itself is not ticked). The check
   `a-repair-level-reads-general` records the observed wording and will go red when it is fixed (then replace it with "Ground").
2. **The copy preview says "Copies start as new work", but the copy is Unassigned** (grey, counted Unassigned), not New. The status is not copied
   at all. The wording is the thing to change (`transforms.ts`; no ticked row lists it). Unassigned is the safer behaviour: a copy of a demolished
   element does not arrive demolished.
3. **A repaired slab or roof has a row and no quantity.** The repair schedule gives an opening, slab or roof "In-situ" with delta 0 and "Existing
   dimensions"; nothing says how much was repaired because the model has no extent for a repair. An Existing slab or roof appears in no schedule.
   The materials schedule lists a New slab and a New roof covering but not a repaired roof or slab. By design (see OWNER-QUESTIONS).
4. The Alteration schedule still says "quantities and drawings are not phase-filtered" above a before/proposed preview that phase-filters quantities
   (observation 6 of the 2026-11-04 package, still there, visible at tablet in capture 16).
5. A restore refusal reads "needs at least 1 characters". Cosmetic.
6. The legend counts ignore the phase filter (by design, said on screen).
7. At 834 wide the Demolition and Repair tables break words in the narrow Kind and Level columns.

## What I did not verify (limits)

- **The 2D plan and the sheets.** Not looked at again (the 2026-11-04 journey measured that the plan's paints do not change with status; sheet
  and issue-set PDFs paint every mark through plot styles, `alterationSheetMarks.ts`, with no status).
- **Procurement and pricing.** "Sync to project material register" was not pressed. Lifecycle-aware procurement and pricing are not built.
- **Walls are all Existing in these scenarios on purpose**: the wall figures with mixed statuses are the 2026-11-04 journey's. Here the wall
  volume only proves that slab, roof and opening statuses do not leak into it (all three scenarios read 9.40359 at both stages).
- A demolished or new roof on a second level, a repaired window on a second level, a new roof, a New slab copy, more than two levels, a design
  other than the demonstration, a demolished wall with a slab and roof of the same level removed together were not run.
- Colour evidence is hue-band pixel shares on the default orbit camera (floor at about 2 percent, roof at 13 to 17 percent, Level 1 floor 10
  percent), not a per-element pixel identity. A selected element wears the selection colour, so the journey clears the selection first.
- The 3D legend and the phase filter are read from page text and `data-visible-object-ids`; the assistant tools were not driven.
- Headless Chromium on a development server at two sizes; no production, native, hardware or customer-data claim. Jev review is pending and this is
  not an approval. A phone look (390x844, 820x1180) was not made for this package; the global device frame cannot host this app headless.

- ASCII: every output in this folder (README, evidence JSON) is ASCII. The harness source `browser/ph01-kinds.mjs` has 12 lines and
  `browser/copy-note-capture.mjs` 1 line with typographic characters (dashes, middle dot, multiplication sign, superscripts, an ellipsis) that
  the page's own text uses and the page readers must match; writing them as escapes would change the harness hash and need every run repeated.

## Test suites to register

None. No source or test file was added or changed.

## Rows that would expire

None: nothing in `src` changed. If observation 1 or 2 were fixed: `alterationSchedules.ts` and `transforms.ts` are listed by no ticked row in the
register text and by no row in `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (checked with `scripts/proof-expiry-lib.mjs` `registerRows` and
`rows.mjs` for the whole list below). For the files this proof breaks only temporarily: `Architect3D.tsx` is listed by R-03 (register) and R-01, R-02,
R-14 (pricing-rows package); `lifecycleAppearance.ts` by R-03; `model.ts` by C-05, C-06, C-10, I-10, R-03 and C-12; `ArchitectWorkspace.tsx` by C-03, C-04,
C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12 and Z-09, C-12, T-05. They were restored byte for byte, so none expired.

## OWNER-QUESTIONS (for the chief; not decided here)

1. Does "visually distinct" include the 2D plan and the sheets? Today only the 3D view colours by status. If yes, PH-01 stays partial and the 2D
   paint is a build (plan primitives per status in `drawing.ts`, sheet marks, the stage drawings).
2. Is a repaired slab or roof with an "In-situ" row and no extent "quantitatively distinct", or must the model carry an extent (area repaired)?
   And must an Existing slab or roof appear in a schedule? If no: the quantities are distinct for every status that has a quantity.
3. Should the copy note say "Copies start unassigned" (it says "new work")? One line in `transforms.ts`.
4. Should the Repair schedule give an opening the level of its host wall (observation 1)? Two lines; no ticked row expires.

## Proposed register wording (for the chief)

If the owner reads "visually" as the 3D view and "quantitatively" as the schedules the app computes: the sentence is met for walls, openings, slabs and
roofs on the synthetic Courtyard demonstration, on one and two levels, through copy, a design backup and its restore and a reload, at 1280x800 and
834x1112, with this package's 73 checks per size (0 browser errors) and twelve one-line breaks each turning exactly its predicted checks red at both
sizes, on top of the 2026-11-04 package. Remaining: the 2D plan, stage drawings and sheets do not paint by status; a repaired slab or roof has no
extent; lifecycle-aware procurement and pricing are not built; one design; Jev review pending. No source-verification promotion.

Pin: Code commit `0ad9b54558d63dc4fb366903633fe0611c7fb18c`. Code: `src/studio/architect/lifecycle.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/AlterationPanel.tsx`; `src/studio/architect/AlterationStagePreview.tsx`; `src/studio/architect/alterationStage.ts`; `src/studio/architect/alterationQuantities.ts`; `src/studio/architect/alterationSchedules.ts`; `src/studio/architect/alterationCoordination.ts`; `src/studio/architect/geometry.ts`; `src/studio/architect/model.ts`; `src/studio/architect/transforms.ts`; `src/studio/architect/TransformPanel.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/designedFacets.ts`; `src/studio/modelVisibility.ts`; `src/studio/ModelVisibilityControls.tsx`. Re-proof: proof/growth/2026-11-06-ph01-lifecycle-kinds/README.md.
