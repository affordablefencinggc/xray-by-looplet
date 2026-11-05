# PH-01 Element lifecycle status: one end-to-end journey that shows existing, demolished, new and repaired work distinct (wk-ph01, 2026-11-04)

Requirement: **PH-01 Element lifecycle status** - "Existing, demolished, new and repaired elements stay visually and quantitatively distinct."

The register text for this row is stale (it still lists "phase visuals" and "phase quantities" as open and says the assistant cannot author an
infill). The code now has lifecycle colours and per-status counts in the 3D view, a before/proposed preview, a per-status wall volume
breakdown and demolition, salvage, repair, material and stage-opening schedules. What was missing was a current-standard journey that shows
them together and checks them against figures that were not read back from the page. This package is that journey.

No application source was changed (`src/**` clean before the green run, after it, and after every expected-red run; the break files were
restored byte for byte and the served modules were checked to be restored).

## What I ran

All in my own clone `C:/repos/xray-engine-w-plan`, branch `feature/proof-ph01-1104`. I started from the integration tip `e2de7e438`; the
session was interrupted part-way (the first dev server died with it, `src` was found clean, nothing of mine was still running), so I
fast-forwarded the branch to the new integration tip **`52c69cbf49e894d2a8a38c18a24195e66b7f2e67`** and **re-ran every run below from scratch
at that commit** (the evidence JSON and captures in this folder are all from `52c69cbf4`; the four source files that changed between the two
tips are `ParametersSection.tsx`, `parameterSchema.ts`, `parameters.ts` and a new test, none of them used by this journey). The integration branch moved again to `7e1d0872b` (wave 61) while the runs were going; between `52c69cbf4` and `7e1d0872b` only
`src/studio/LiveAssistant.tsx` (3 lines) and its scope test changed, none of the 13 pinned files, so I did not repeat the runs. Dev server
`vite dev` on 127.0.0.1:8124 from that clone, started by me through `scripts/with-app-env.mjs` (process chain 53660 > 45868 > 55916, created
05:30:31 to 05:30:32 on 2026-11-05; stopped at the end after an identity check), installed Chromium driven headless by Playwright, a fresh
profile per run, desktop 1280x800 and tablet 834x1112. Buttons, rows and the plan are clicked with
Playwright's pointer clicks; native selects are chosen with `selectOption` and text fields filled with `fill` (one key press is typed for
the over-limit test). Nothing installed. Synthetic fixture only: the built-in Courtyard studio demonstration design.

1. **Baseline, the newest earlier lifecycle harness unchanged.** `browser/r04-visibility-baseline.mjs` is a byte-for-byte copy (`cmp`
   identical, SHA-256 `cde2d6df62936b335dc18006e505313e4d63990ea9464bc0bf5bfadaf92e7102`) of
   `proof/growth/2026-10-28-r04-visibility/browser/r04-visibility.mjs`. Run as `--model=design` it assigns existing and new to two walls
   through the Alteration schedule, hides the proposed phase in the 3D view and checks the same set after a reload. **PASS at both sizes**
   (log `browser/baseline.log`, captures `runs-baseline/`, two files).
2. **The journey** `browser/ph01-lifecycle.mjs` (one file; green and every expected-red run use the same file, SHA-256 in each evidence
   JSON). Checks are soft (a failed check is recorded and the journey goes on) and each reads page text, stored state, a downloaded CSV or
   canvas pixels.
3. **Green** `node ph01-lifecycle.mjs http://127.0.0.1:8124/ green`: `browser/green.json`, captures `runs-green/`.
4. **Expected red**, nine named breaks (`--expect-red=<variant>`), each at both sizes. The harness refuses to start if `git status` shows a
   change outside this folder or `src` is not clean. It builds and classifies the design with the **unbroken** application, then leaves
   the page, writes the break, waits until the dev server serves the changed module (compared with what it served before) and the page has
   fetched it (an import stamp newer than the write, a full network response), loads the stored design again and goes on with the checks.
   After each size it restores every edited file from the bytes it read first, checks SHA-256 equality and that the served module is the
   original again, and the final evidence records `git diff --stat -- src` empty.

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| Baseline (unchanged earlier harness, `--model=design`) | PASS | PASS | 0 | PASS (log `browser/baseline.log`, re-run at `52c69cbf4`) |
| **Green** `browser/green.json` | **PASS 47/47** | **PASS 47/47** | 0 | **PASS**; `source.changes` "", `changesAfterRun` "", `srcDiffAfterRun` "" |
| Red `all-layers` | 26/48 (22 red) | 26/48 (22 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `legend-count` | 45/48 (3 red) | 45/48 (3 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `colour` | 43/48 (5 red) | 43/48 (5 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `one-colour` | 39/48 (9 red) | 39/48 (9 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `panel-schedule` | 44/48 (4 red) | 44/48 (4 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `breakdown` | 45/48 (3 red) | 45/48 (3 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `stage-resolver` | 39/48 (9 red) | 39/48 (9 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `demolition-schedule` | 46/48 (2 red) | 46/48 (2 red) | 0 | EXPECTED-RED-CONFIRMED; restored: true, `srcDiffAfterRun` "" |
| Red `materials-status` | 48/48 (none red) | 48/48 (none red) | 0 | MASKED-AS-PREDICTED-NO-CHECK-FAILED; restored: true, `srcDiffAfterRun` "" |

Green evidence: `source.commit` `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`, harness SHA-256 `59462b4998533635be3bd1ea7efdded87f8ff8a07260381294b04bbb671a6b0a` (the same file for the green and all nine red runs).

### The nine breaks and exactly which checks went red

| Variant | The one deliberate break | Checks that went red (identical at both sizes) |
|---|---|---|
| `all-layers` | demolished counts as new at every layer: colour, legend count, panel and CSV schedule, quantity breakdown, stage resolver, demolition and material schedules | `breakdown-demolished`, `breakdown-existing`, `breakdown-headline`, `breakdown-new`, `colors-off-removes-all-four-hues`, `csv-rows`, `demolition-schedule`, `hue-demolished-gone-when-before-hidden`, `hue-demolished-present`, `hue-new-gone-when-proposed-hidden`, `legend-counts-roof-off`, `legend-counts-roof-on`, `legend-swatches-distinct`, `materials-schedule`, `panel-counts`, `panel-rows`, `reload-figures-same`, `reload-legend-counts`, `reload-panel-counts`, `salvage-schedule`, `stage-excluded-counts`, `stage-openings-schedule` |
| `legend-count` | the 3D legend counts a demolished element as New (counts only) | `legend-counts-roof-off`, `legend-counts-roof-on`, `reload-legend-counts` |
| `colour` | the Demolished swatch and mesh colour is the New green (colour only) | `colors-off-removes-all-four-hues`, `hue-demolished-gone-when-before-hidden`, `hue-demolished-present`, `hue-new-gone-when-proposed-hidden`, `legend-swatches-distinct` |
| `one-colour` | Existing, Demolished, New and Repaired all take the Unassigned grey (every status one colour) | `colors-off-removes-all-four-hues`, `hue-demolished-gone-when-before-hidden`, `hue-demolished-present`, `hue-existing-present`, `hue-new-gone-when-proposed-hidden`, `hue-new-present`, `hue-repaired-present`, `hue-roof-new-shown-green`, `legend-swatches-distinct` |
| `panel-schedule` | the Alteration schedule (panel counts, rows and CSV) reports demolished as new | `csv-rows`, `panel-counts`, `panel-rows`, `reload-panel-counts` |
| `breakdown` | the lifecycle volume breakdown puts demolished wall volume in the New bucket | `breakdown-demolished`, `breakdown-parts-sum-to-total`, `reload-figures-same` |
| `stage-resolver` | the stage resolver treats a demolished element as new (it is dropped from Before and kept in Proposed) | `breakdown-demolished`, `breakdown-existing`, `breakdown-headline`, `breakdown-new`, `breakdown-parts-sum-to-total`, `materials-schedule`, `reload-figures-same`, `stage-excluded-counts`, `stage-openings-schedule` |
| `demolition-schedule` | the demolition schedule no longer picks demolished walls and openings | `demolition-schedule`, `salvage-schedule` |
| `materials-status` | the materials schedule maps a demolished wall to new (masked by the stage resolver, which already removes it from Proposed) | none (masked, as predicted) |

Each red run is `redCheck` clean in its JSON: the failing set equals the set tagged for that variant, with no unexpected and no missing check, at both sizes. A break is accepted as live only when the served module text changed and the page fetched it with a stamp newer than the write (`break-modules-fetched-fresh`, a check in every red run). `materials-status` is recorded as `MASKED-AS-PREDICTED-NO-CHECK-FAILED`: the proposed-stage resolver already removes a demolished wall before the materials schedule sees it, so that one layer cannot show the break alone; it is listed so the mask is stated, not hidden, and `all-layers` includes it.

## The independent figures

Nothing expected is read back from the page. The harness holds the Courtyard studio geometry as constants (one level 2700 mm high; four
perimeter walls of 110 mm solid brickwork plus 50 mm void cavity, chained counter-clockwise from (0,0), 9000 x 6000; one internal
90 mm lining wall at x = 6000; a window W01 2400 x 1400 at sill 1000 in Wall 1, a door D01 1800 x 2400 in Wall 3, a door D02 870 x 2100 in
Wall 5), first checks them against the stored project (`design-inputs-match-constants`), and computes every expected figure itself:

- **Counts** come from its own status table (below), not from the page.
- **Volumes** by two routes that must agree before the page is looked at (`independent-figures-agree`): hand-worked closed forms
  (trapezoid and rectangle areas, for example Wall 2 before = (6080 + 5970) / 2 x 110 x 2700 = 1.789425 m3, with a square end at the north
  corner because the new north wall is absent from the before stage), and a clipping run (`polygon-clipping`, which only does boolean
  maths) over polygons the harness builds itself, band by band through the height cuts, with the existing mitre rule for equal-thickness
  chained walls that are present in the stage. Pure existing, demolished, new, repaired and shared-junction volumes are defined as the part
  of one category not covered by any other, and the union of pairwise overlaps.
- Demolition, salvage and repair figures are simple arithmetic from the geometry on the definition each tab states (centre-line length x
  full thickness x height for demolition; solid layer thickness for salvage; the change in height for repair).

Honest note on independence: I read the app's mitre rule in `src/studio/architect/geometry.ts` to model the corners, and I had looked at
the page's figures once while exploring, before I wrote the model. The model was then derived on paper and by clipping and the harness
asserts that the two agree with each other before comparing with the page; the page's six-decimal figures match to 1e-6 at both sizes.

Status table the journey assigns with the Alteration schedule (the 10 authored elements; each with a typed reference):

| Element | Status | Why this one |
|---|---|---|
| Wall 1 (south, window W01) | existing | retained wall with a retained window |
| Wall 2 (east) | demolished | removed wall; its end is square in the before stage |
| Wall 3 (north, door D01) | new | new wall with a new door |
| Wall 4 (west) | repaired, before-repair height 2400 mm | repaired wall: before 2400 high, proposed 2700 |
| Wall 5 (internal, door D02) | existing | retained internal wall; overlaps the new north wall (shared junction) |
| W01 window | existing | |
| D01 door | new | |
| D02 door | demolished, full infill with the host wall's layers | demolished fixture in a retained wall |
| Ground slab | repaired | |
| Main roof | new | |

Counts: Unassigned 0, Existing 3, Demolished 2, New 3, Repaired 2 (New 2 with the roof hidden).

## The journey (per size)

1. **Start, nothing classified (self-walk: empty).** Legend: Unassigned 10, the rest 0; no element has a stored lifecycle. Apply with no
   status chosen: "Choose a work status and enter a survey or client brief reference." and nothing stored. The before/proposed review with
   nothing typed: "Enter a reference and confirm ..."; typed, with nothing classified: ten blockers ("Unassigned lifecycle prevents a
   complete before/proposed model.") and "Volume comparison unavailable".
2. **Classify** all ten elements through the panel, plus the before-repair height (Wall 4) and the full infill disposition (D02). The stored
   project then holds exactly the table above, with the typed references, the repair basis (2400 mm and its reference) and the infill
   disposition (`assigned-stored-lifecycle`).
3. **Leave the page, (red runs) write the break, load the stored design again** and open the Architectural workspace.
4. **Panel and CSV**: counts, the ten rows with their status and reference, and the downloaded alteration CSV (kind, status, reference,
   `draftOnly` true, `quoteEligible` false, counts per status) against the table. The plan's paints (every fill and stroke, computed style)
   are the same before and after classification and none is a lifecycle colour (`limit-2d-plan-does-not-paint-by-status`).
5. **3D view** (selection cleared with a click on empty plan so no element wears the selection colour): legend rows equal the counts
   (roof shown, then roof hidden: New 3 to 2), five distinct swatches; with the roof hidden each of the four assigned colour families
   (blue, red, green, amber) covers at least 1 percent of the canvas (measured 2.5 to 6.6 percent); hiding the proposed phase removes
   exactly the new elements' identities (`data-visible-object-ids` equals the set the harness computes from the stored ids and its table)
   and the green family drops to 0 while red, blue and amber stay; hiding the before phase removes exactly the demolished ones and the red
   family drops to 0; colours off returns the source materials and all four families go to 0; roof shown, the green family more than
   doubles (the roof is New).
6. **Before/proposed preview**: review with a typed reference; Before 6.984555, Proposed 7.75632, Change 0.771765 m3; Existing 3.60453 /
   3.754245, Demolished 1.789425 / none, New none / 2.197935, Repaired 1.5906 / 1.79685, shared junctions 0 / 0.00729 with its notice; the
   parts add up to the totals; "4 elements excluded from this stage" before, "3" proposed, both drawn; Stage openings before D02
   demolished and W01 existing, proposed D01 new and W01 existing; Demolition (2): 2.756 m3 and 18.03 m2; Salvage 1.946 m3; Repair
   0.288 m3 (Wall 4 H 2.400 to 2.700) with the slab "In-situ"; Materials (3): Wall 3 new 2.205 m3, Wall 4 repaired 1.797 m3, Main roof
   new, nothing for the demolished or existing walls.
7. **Self-walk**: duplicate (the same status and reference applied again to Main roof changes nothing and counts it once; Review pressed
   twice gives the same figures), huge (a 500 character reference is stored whole, the 501st key is refused by the field, no horizontal
   overflow).
8. **Reload**: stored statuses, references, repair basis and infill unchanged; panel and legend counts the same; the stage review is
   session-only so the breakdown is not shown until it is made again ("Review a referenced geometry basis ..."); made again, every figure is
   the same.

## What I read myself

I opened each of these captures and read it (not only the JSON). Desktop is 1280x800, tablet 834x1112; every capture has the same file name at both sizes.
The 3D captures (06, 07, 09, 11) are element screenshots of the 3D box (toolbar, model and legend) and the two filter captures (08, 10) are element
screenshots of the visibility panel, so those are narrower than the window; every other capture is the full window.

Green, `runs-green/<size>/`, all 19 at both sizes (38 files):

- `01-start-nothing-classified.png`: Design > Architectural workspace with the Courtyard studio loaded, nothing classified. The 3D model is
  all grey; legend "Unassigned 10, Existing 0, Demolished 0, New 0, Repaired 0" and the Alteration schedule counts say the same. At tablet the
  inspector column is narrow and the table caption is clipped to "Element assignments - counts or" (observation 3).
- `02-start-stage-refused.png`: the before/proposed preview with nothing classified: "Volume comparison unavailable" and "Stage preview
  unavailable", each with ten lines "<element id>: Unassigned lifecycle prevents a complete before/proposed model." (raw ids, observation 2).
- `03`, `04`, `05` `alteration-table-top|middle|bottom.png`: the element table scrolled through its three positions (it scrolls inside a
  320 px box) beside the 3D view with the roof on. Together they show all ten rows with their status: Wall 1 Existing, Wall 2 Demolished,
  Wall 3 New, Wall 4 Repaired, Wall 5 Existing, D01 New, W01 Existing, D02 Demolished, Ground slab Repaired, Main roof New; counts
  Existing 3, New 3, Demolished 2, Repaired 2; legend "Existing 3, Demolished 2, New 3, Repaired 2". The model is green (the new roof)
  with a red east wall showing under it.
- `06-3d-four-statuses-roof-hidden.png`: roof hidden, the four colours are visible together: blue internal and rear walls and the window
  wall (existing), red east wall (demolished), green south wall with its door (new), amber west wall and floor (repaired); legend New 2.
- `07-3d-proposed-hidden.png` and `08-3d-proposed-hidden-filter.png`: the Proposed phase button is off ("hidden: 1 kind"): the green south wall
  and the new door are gone, the red east wall and everything else stay; the legend still reads New 2 (observation 4).
- `09-3d-before-hidden.png` and `10-3d-before-hidden-filter.png`: the Before phase button is off: the red east wall and the demolished D02
  door leaf are gone and the green wall stays. The internal wall stays too, with its door aperture now open and the amber floor showing
  through it, because the phase filter hides elements and does not rebuild the wall (the screen says so).
- `11-3d-roof-on-legend.png`: roof shown: the model is mostly green (the new roof) with the red east wall, legend New 3.
- `12-stage-wall-breakdown.png`: Before 6.984555, Proposed 7.75632, Change 0.771765 m3; Lifecycle work breakdown Existing 3.60453 /
  3.754245, Demolished 1.789425 / dash, New dash / 2.197935, Repaired 1.5906 / 1.79685, Shared category junctions 0 / 0.00729, and the
  shared-junction notice; tabs Demolition (2), Salvage (2), Repair (2), Materials (3), Stage openings (2), Stage rooms (0).
- `13-stage-before-drawing.png` and `14-stage-proposed-drawing.png`: the two stage plans. Before: the east wall is drawn, the new north
  wall is absent (4 elements excluded) and D02 is shown in the internal wall; Proposed: the north wall with D01 is drawn, the east wall and
  D02 are gone (3 excluded) and the studio room tag shows. No status colours on either plan.
- `15-stage-openings-before.png`: Stage opening schedule (before), 2 openings: D02 door Wall 5 demolished "scheduled-for-demolition", W01
  window Wall 1 existing "existing-retained".
- `16-demolition-schedule.png`: Demolition (2): "Demolished solid volume 2.756 m3", net area 18.03 m2; Wall 2 (2.592 m3, demolish-wall) and D02
  (door) (0.164 m3, infill (host layers span opening)); two hazard and shoring caveats.
- `17-self-walk-long-reference.png`: Main roof selected with a 500 character reference in the field (the 501st key refused); the roof wears the
  selection colour instead of its New green (a selected element does, see Limits); the counts are unchanged; no horizontal overflow.
- `18-after-reload-panel-and-legend.png`: after a page reload and reopening the workspace: the panel counts and legend are
  Existing 3, New 3, Demolished 2, Repaired 2, the model colours are back.
- `19-after-reload-breakdown.png`: the stage review made again after the reload ("... after reload" as its reference): the same figures,
  digit for digit, as `12`.

Expected red, `runs-expect-red-<variant>/<size>/`, the capture at the failing step (6 per size):

- `all-layers` (all 12 files read): the table (`01`) shows Wall 2 as New and the counts "Demolished 0, New 5"; the model (`02`, `03`, `04`) has no
  red anywhere, the east wall is the same green as the new walls, and hiding Before changes nothing for it; the breakdown (`05`) reads Before
  5.352135, Proposed 9.56802, Demolished "0 m3", New 4.00221; the Demolition tab (`06`) reads "0 elements" and "No demolished elements in this
  project", with "7 elements excluded from this stage". Tablet shows the same.
- `legend-count` (01, 02, 05 desktop; 02 tablet read): the legend reads "Demolished 0, New 4" (5 with the roof) while the east wall is still
  red in the model and the Alteration schedule and the breakdown are unchanged (Wall 2 Demolished, Demolished 1.789425 m3). Only the 3D
  count is wrong.
- `colour` (02 at both sizes read): the counts are right (Demolished 2, New 2) but the east wall, the door and the Demolished swatch are the
  New green, so the two statuses cannot be told apart by colour.
- `one-colour` (02, 03 desktop; 02, 04 tablet read): the whole model and all five legend swatches are the same grey; the counts are right
  and hiding a phase still removes the right elements, so only the colour distinction is lost.
- `panel-schedule` (01, 02 desktop; 01 tablet read): the Alteration schedule says Wall 2 is New and the counts read "Demolished 0, New 5"
  while the 3D legend and model still show Demolished 2 and the red wall (the two views disagree, which the checks catch); the CSV
  check fails in the JSON.
- `breakdown` (05 at both sizes, 02 desktop read): the headline totals (6.984555 and 7.75632 m3) and the model are unchanged but the
  Demolished row reads "0 m3" (should be 1.789425).
- `stage-resolver` (05, 06 desktop; 05, 06 tablet; 02 desktop read): the totals move (Before 5.352135, Proposed 9.56802), Demolished reads 0,
  New reads 2.20536 (Wall 2 now stays in Proposed and changes the corner Wall 3 is mitred to), "Stage openings (1)" instead of 2, "7
  elements excluded"; the Demolition (2) tab and the 3D view are unchanged.
- `demolition-schedule` (05, 06 at both sizes, 02 desktop read): "Demolition (0)", "Demolition schedule - 0 elements", "No demolished
  elements in this project"; the breakdown, totals and model are unchanged.
- `materials-status` (02, 05 desktop; 05, 06 tablet read): identical to green (Materials & sync (3), every figure the same). The break is
  masked by the stage resolver, as predicted, and no check goes red.

Filing: all 148 captures (38 green, 108 expected-red, 2 baseline) are also in `C:/Users/danie/Pictures/xray/xray/PH/PH-01/2026-11-05/` (90 files; the shot filer skips byte-identical captures, so the 58 that repeat another capture are not copied twice). Green is `ph01-lifecycle-<size>-green-<name>`, each variant is `ph01-red-<variant>-<size>-red-<name>`. The filer names a capture by label, size and file name only, so I filed each variant under its own label; filing the whole folder at once let variants overwrite each other, which I noticed and repaired (only my own twelve files were removed).

## What I relied on

- The page's own text and controls (legend, Alteration schedule, CSV download, before/proposed preview tabs), the stored project in
  localStorage (`xray:architect:v1:<job id>`), `data-visible-object-ids` and `data-lifecycle-colors` on the 3D canvas, and canvas pixels
  classified into four colour families by hue (strongly coloured pixels only).
- The independently computed figures above, and my reading of the code for the rules they model (`lifecycleAppearance.ts`,
  `Architect3D.tsx`, `AlterationPanel.tsx`, `lifecycle.ts`, `AlterationStagePreview.tsx`, `alterationStage.ts`, `alterationQuantities.ts`,
  `alterationSchedules.ts`, `alterationCoordination.ts`, `geometry.ts`).
- The unchanged earlier harness `r04-visibility.mjs` for the baseline and the shared helpers in
  `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs`.

## Limits

- **One synthetic design.** The built-in Courtyard studio demonstration: one level, five walls, three openings, one slab, one roof. A
  demolished slab or roof, a new slab, a repaired opening or roof, a second level and "all levels in 3D" are not exercised.
- **Visual distinction is the 3D view only.** The 2D plan does not paint by status (the plan's paints are identical before and after
  classification, check `limit-2d-plan-does-not-paint-by-status`), and the before/proposed stage drawings separate the stages by which
  elements are present (a before plan without the new north wall, a proposed plan without the demolished east wall), with no status colours.
  Sheets and exports were not looked at.
- **The lifecycle volume breakdown is wall solids only**, by its own note ("Slabs, roofs, contents and fixtures are outside this
  calculation"). The repaired slab has no quantity ("In-situ" in the Repair schedule); the new roof has a covering area in the Materials
  schedule (73.9 m2 with 5 percent waste) and no volume; no weights (the brick density is unspecified), no pricing, no procurement list.
  "Sync to project material register" was not pressed (it writes). Lifecycle-aware procurement is therefore not shown.
- **Three different "demolished volume" figures exist for the same wall** (see Observations), each on its own stated basis.
- **Colour evidence is hue-band pixel counts** on the default orbit camera (roof hidden for the four walls, floor and doors; roof shown for
  the roof), not a per-element pixel identity check. A selected element wears the selection colour instead of its status colour (the
  legend says so); the journey clears the selection first.
- **The phase filter does not rebuild geometry** (the screen says so): hiding Before hides D02's door leaf but its wall keeps the cut.
- **Survey and brief references are typed text**, stored as typed (up to 500 characters); nothing checks them against a survey or brief.
- **Assignment uses native select choice and `fill`** for the status and the reference; buttons, rows and the plan use real pointer
  clicks. Headless Chromium on a development server; no production, native, hardware or customer-data claim. Jev review is pending and
  this is not an approval.
- **ASCII**: every output in this folder (README, evidence JSON, logs) is ASCII. The harness source `browser/ph01-lifecycle.mjs` is not
  strictly: 11 lines hold typographic characters (dashes, middle dot, multiplication sign, the minus in "Change (proposed - before)",
  superscript 2 and 3) that its text cleaner and page readers must recognise, as the shared `walk-lib.mjs` also does. Writing them as
  escapes would change the harness hash and need every run repeated, so I left them and say so here.
- **Expected-red scope**: each break changes one of the layers that handles the status (legend count, colour, panel and CSV schedule,
  quantity breakdown, stage resolver, demolition schedule) or all of them. A break in the 3D phase filter, the CSV writer's other columns or
  the assistant tools was not tried.

## Observations (not fixed; none makes the row's sentence false)

1. **"Demolished solid volume" is not the demolished solid volume.** For Wall 2 the Demolition tab shows 2.592 m3 (6.000 m centre line x
   160 mm full thickness x 2.700 m, which includes the 50 mm void cavity), the Salvage tab 1.782 m3 (Wall 2 / Brickwork, 6.000 x 110 x
   2.700) and the Wall breakdown 1.789425 m3 (the mitred brick layer). Each follows its own stated basis, but the label on the first says
   "solid" for a figure that includes a void.
2. **The stage refusal names raw ids**, not elements ("a697020d-...: Unassigned lifecycle prevents a complete before/proposed model."), ten
   times in each of two boxes. The Alteration schedule above does show which element is unassigned.
3. **Tablet 834 wide: the table caption "Element assignments - counts only" is clipped to "counts or"** in the narrow inspector column
   (tablet captures 01 and 03).
4. **The legend counts ignore the phase filter**: with the proposed phase hidden it still reads New 2 although both new elements are
   gone from the model. The legend says its counts are visible authored elements by level and roof, so this is by design.
5. **The register text is stale** in three places (see the proposed wording): "phase visuals" exist in 3D, the assistant tools do accept
   infill (read in `appTools.ts` and `architectBridge.ts`, not run here: `set-opening-disposition` takes retain-void, infill and
   partial-infill, and `set-wall-repair-basis` exists), and
   phase quantities exist after a reviewed basis.
6. **On-screen copy on the Alteration schedule is partly stale**: "Classification only; quantities and drawings are not phase-filtered.
   Material sync is blocked until phase quantities are reviewed." sits above a before/proposed preview that does phase-filter quantities
   once a basis is reviewed. Not edited.

## Self-walk

- **Empty**: Apply with nothing chosen is refused with a sentence and stores nothing; the stage review with no reference typed is refused;
  with nothing classified it is refused naming ten blockers; Existing, New and the rest read 0 and Unassigned 10 before any status exists.
- **Duplicate**: the same status and reference applied twice to Main roof leaves the counts, the stored record and the single table row
  unchanged; the stage review pressed twice gives the same figures; D02 carries both a status and a disposition and is counted once.
- **Huge**: a 500 character reference is kept whole in the stored project; the field refuses a 501st character; the page has no
  horizontal overflow (0 px).
- **Reload**: see step 8; the classification, the before-repair height and the infill survive, the session-only stage review has to be
  made again, and its figures are identical.

## Proposed register wording

**Is the whole acceptance sentence demonstrated?** Yes, as the sentence is written, on the synthetic demonstration design, with the limits
above: the four statuses are visually distinct in the 3D view (a colour and a count each, with before/proposed phase filtering) and
quantitatively distinct in the alteration schedule and CSV, the lifecycle wall volume breakdown (existing, demolished, new, repaired and
shared junctions, both stages) and the demolition, salvage, repair, material and stage-opening schedules, all agreeing with figures
computed independently from the geometry at desktop and tablet, surviving a reload, and going red at every layer that handles the
status when a break makes demolished count as new (or every status one colour). It is **not** shown for the 2D plan or sheets, for
slab and roof volumes, for any design but this one, or for lifecycle-aware procurement and pricing. If the owner reads "visually" as
including 2D drawings, keep the row partial with that boundary; if 3D plus schedules is what PH-01 means, it can be ticked on this proof.

Replacement for the stale State and Remaining text of PH-01 (the SH-01 reconciliation paragraph can stay as history):

> State: verified on the synthetic Courtyard studio demonstration (run 2026-11-05 at `52c69cbf4`, `proof/growth/2026-11-04-ph01-lifecycle/README.md`) at
> desktop 1280x800 and tablet 834x1112. Walls, openings, slabs and roofs carry an explicit lifecycle status with a typed survey or brief
> reference (assigned in the Alteration schedule and exported in its CSV, including a full-infill opening disposition and a before-repair
> height; the assistant tools `set-lifecycle`, `set-opening-disposition` with retain-void, infill or partial-infill, and
> `set-wall-repair-basis` accept the same fields per `appTools.ts` and `architectBridge.ts`, read but not run in this proof), stored with the
> design and kept across a reload. The 3D view colours each status (existing blue, demolished red,
> new green, repaired amber, unassigned grey), counts elements per status in a legend that follows the level and the roof, and filters
> before and proposed membership. After a reviewed basis the before/proposed preview, the wall-solid lifecycle breakdown (existing,
> demolished, new, repaired, shared junctions, before and proposed) and the demolition, salvage, repair, material and stage-opening
> schedules agree with figures computed independently from the geometry. Breaking the status handling at the legend count, colour, panel
> and CSV schedule, quantity breakdown, stage resolver or demolition schedule turns exactly the matching checks red. Remaining: the 2D
> plan, stage drawings and sheets do not paint by status; the lifecycle breakdown is wall solids only (slab and roof volumes are outside
> it, a repaired slab or roof has no quantity); lifecycle-aware procurement and pricing; designs other than the demonstration, more than
> one level, and demolished or new slabs and roofs; Jev review pending.

The first two files are the ones the register line names. The journey does not drive the assistant tools (`architectBridge.ts` applies its lifecycle edits with its own inline code, not through `lifecycle.ts`), so those two are pinned because the row names them and not because they ran here; the rest are the files the journey really exercises, through the Alteration schedule panel.

Pin: Code commit `52c69cbf49e894d2a8a38c18a24195e66b7f2e67`. Code: `src/studio/assistant/architectBridge.ts`; `src/studio/assistant/appTools.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/lifecycle.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/AlterationPanel.tsx`; `src/studio/architect/AlterationStagePreview.tsx`; `src/studio/architect/alterationStage.ts`; `src/studio/architect/alterationQuantities.ts`; `src/studio/architect/alterationSchedules.ts`; `src/studio/architect/alterationCoordination.ts`; `src/studio/architect/geometry.ts`; `src/studio/modelVisibility.ts`. Re-proof: proof/growth/2026-11-04-ph01-lifecycle/README.md.
