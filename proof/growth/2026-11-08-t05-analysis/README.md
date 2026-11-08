# T-05 analysis (2026-11-08): "3D quantity basis distinguishes projected from actual surface" against the tip, one claim at a time

Proof only, new folders only. No file under `src/` changed. T-05 stays **partial**; nothing here ticks it or edits the register.
Pin: integration tip `ac3cf07b2` (wave 109), branch `feature/proof-t05-analysis-1108`, not pushed. Run on 2026-11-08, one browser job at a time on my own dev server (port 8127, stopped by an identity-checked script afterwards).

The chief's order (wave 109): the T-05 analysis in the shape of the T-08 one, with the 2026-11-06 package run unchanged, and every journey I run checked for the renamed CSV column (U-11) and the Choose check box (T-14) before blaming the app.

## Verdict in one screen

1. **The journeys hold.** The six journeys of the newest T-05 package (`2026-11-06-t05-t08-basis`), run unchanged as byte-identical copies, all pass on the tip at desktop 1280x800 and tablet 834x1112: roof sentence 10 of 10 a size, basis on screen 15 of 15, markup basis 14 of 14, the architect's roof line PASS, the Design quantities export 38 of 38, the I-09 tabular guard 16 checks. Four of them are byte-identical to the harnesses of the older cited packages (`2026-10-29-roof-sentence`, `2026-10-30-t05-t08-boundaries`, `2026-10-30-t05-markup-basis`, `2026-10-22-t05-roof-basis`), so those are run as well. None of the six reads a takeoff CSV `Quantity` column or the item table's first input, so neither drift cause (the U-11 header names, the T-14 Choose box) could touch them; I checked by grep and by reading the one check box they use (the area editor's "I checked the pitch" box). The seventh cited journey, `2026-10-27-t05-area-basis-csv`, was run unchanged in the stale-harness sweep: it FAILS on the renamed column and its derived copy passes (20 checks a size); see `2026-11-08-stale-sweep-t05-area-basis*`. I did not run it again here.
2. **The roof's sloped quantity is the true surface.** An independent reading (a grid over the edge planes, never building a face): in ten roofs (the demonstration, mixed pitches, gable ends, flat, 60 degrees, trapezoid, an L and a T outline, one drawn clockwise) the app's sloped area agrees with the grid within 0.02 percent and its projected area equals the offset outline's own area to 0.001 percent. Mixed pitches are the interesting case: the journeys only bound them (between plan over cos 20 and plan over cos 35); the probe checks the figure (78.445 against 78.443). The one worry from reading the code, that a fan of unsigned triangle areas over a concave face would overcount on L and T outlines, did not materialise.
3. **The basis is stated in 7 of 11 places a roof quantity reaches, and not in 4.** The table is under "Where the roof figure goes". Stated: the area editor, the Takeoff items list, the markup list, the evidence CSV, the Design quantities CSV and XLSX, the Assembly breakdown roof line. Not stated: the on-screen "Design quantities & cost" table (73.938 under "Net m2"), the material snapshot PDF (the generic footnote "Net solid geometry; hosted openings deducted"), the material register line ("net geometry. Openings deducted and wall junction overlap removed" on a roof), and the revision comparison (a pitch change from 22.5 to 35 degrees reads as a 12.8 percent increase in "Roof covering" with nothing to say the plan did not change). The Assembly breakdown's element heading also adds the sloped covering to the trims' face areas (88.985 m2 net = 73.938 + 4.704 + 10.343).
4. **The rest of the sentence's nouns are not modelled**: volumes other than a wall layer's face area times its thickness and a slab's plan area times its thickness (a roof covering's volume stays "Unspecified" on purpose), elevations as a quantity, ramps, sloped slabs, terrain. Ground slope of a fence run is a specification field; stock lengths for a sloping run are refused with a sentence; the run length is the plan length (SO-05's territory).
5. So the sentence is **demonstrated for roofs in the takeoff and in two outputs of the design, short in four outputs, and not attempted for anything but roofs**. The row stays partial and the next step is an owner decision, not more proof.

## What I ran

| Journey (byte-identical copy in its own folder) | Result on the tip, both sizes | Also byte-identical to |
|---|---|---|
| `roof-sentence.mjs` (1aed92bcf892) | PASS 10 + 10 | `2026-10-29-roof-sentence` |
| `t05-basis-on-screen.mjs` (3cbf56260ead) | PASS 15 + 15 | `2026-10-30-t05-t08-boundaries` |
| `t05-markup-basis.mjs` (1a9135ac913a) | PASS 14 + 14 | `2026-10-30-t05-markup-basis` |
| `t05-roof-basis.mjs` (f05b92c2b659) | PASS (roof line "sloped 73.938 m2 (quantity), projected 68.31 m2, ratio 1.0824, pitch 22.5 deg"; flat roof "sloped 68.31 = projected 68.31") | `2026-10-22-t05-roof-basis` |
| `t05-design-export-basis.mjs` (a98384efd588) | PASS 38 + 38 | (new in the 11-06 package) |
| `tabular.mjs` (d348243d3e82, the I-09 guard) | PASS 2 runs, 16 checks | |

Folders `2026-11-08-t05-analysis-<name>/` (roof-sentence, basis-on-screen, markup-basis, roof-basis, design-export-basis, tabular): the copy, its run, its README. Every evidence JSON records commit `ac3cf07b2` and no source change. The package's own red runs (deliberate breaks of src) were not repeated; they belong to the 11-06 package and edit src.

## The independent check of the number (`probe/roof-area-integral.ts`, output `probe/roof-area-integral.out.txt`)

For each roof the app's `roofSurface` (faces from `roofFaces`, shoelace for the projected figure, a fan of 3D triangle cross products for the sloped figure) is compared with a grid of 10 mm cells over the eaves-offset outline (rebuilt in the probe from the stated rule: each edge pushed out by the eaves, neighbours intersected), where each cell takes the lowest edge plane there and adds its area divided by cos of that plane's pitch. No face is built. Areas in m2:

| Roof | app sloped | grid sloped | app plan | outline plan |
|---|---|---|---|---|
| demonstration, 9 x 6 m, 22.5 deg all edges | 73.938 | 73.938 | 68.310 | 68.310 |
| 9 x 6 m, pitches 20 / 35 / 35 / 35 | 78.445 | 78.443 | 68.310 | 68.310 |
| 9 x 6 m, two gable ends, 30 deg | 78.878 | 78.878 | 68.310 | 68.310 |
| 9 x 6 m, flat | 68.310 | 68.310 | 68.310 | 68.310 |
| 9 x 6 m, 60 deg | 136.620 | 136.620 | 68.310 | 68.310 |
| trapezoid, 22.5 deg | 66.833 | 66.821 | 61.746 | 61.746 |
| L outline, 22.5 deg | 83.355 | 83.355 | 77.010 | 77.010 |
| L outline, pitches 20 to 45 | 90.785 | 90.786 | 77.010 | 77.010 |
| L outline drawn clockwise | 83.355 | 83.355 | 77.010 | 77.010 |
| T outline (two reflex corners) | 80.974 | 80.974 | 74.810 | 74.810 |

By hand, for the demonstration: the outline is (9000 + 2 x 450) x (6000 + 2 x 450) = 9.9 x 6.9 = 68.31 m2 and 68.31 / cos 22.5 deg = 68.31 / 0.92388 = 73.938 m2. Limit: the offset outline rule is re-derived from the app's own statement of it, not from a second source; the check is of the faces, the clipping and the area sums, not of the rule that eaves are measured square to each edge.

## Where the roof figure goes (`probe/roof-consumers.ts`, output `probe/roof-consumers.out.txt`)

The probe calls the app's own functions on the app's demonstration design and prints what each consumer shows beside the roof covering's 73.938; the ones that only run in a page are quoted from their source lines (and the 11-06 capture of the on-screen table, opened: `2026-11-08-t05-analysis-design-export-basis/runs/*/01b-materials-and-cost-roof-row.png`). "Ticked rows that list the file" is from the register's Code lists, read today.

| Place | What it prints beside the number | Basis named? | Ticked rows that list the file |
|---|---|---|---|
| Area editor (takeoff) | "Projected net area 19.50 m2 / True roof surface 21.10 m2", or "Unknown slope permits a projected footprint only. The true roof surface remains unverified." | yes | (not touched by a change) |
| Takeoff items list, markup list, evidence CSV | "Sloped roof surface at 22.5 deg pitch", "Roof surface not established: the plan area is not the quantity", item flag when plan areas and sloped surfaces are added; CSV "Area basis" and "Plan (projected) area m2" columns | yes | (journeys above pass) |
| Design quantities CSV and XLSX | "sloped roof surface at 22.5 deg pitch (this is the quantity; the plan area is smaller and is not the quantity)", plan 68.31 | yes | `designTables.ts`: none |
| Assembly breakdown roof line | "Area basis: the quantity is the sloped surface, 73.938 m2. The projected plan area is 68.310 m2 and is not the quantity." | yes | `assemblyBreakdown.ts`: T-07 |
| On-screen "Design quantities & cost" table | columns Material, Net m2, Material m3, Weight kg, Order m2, Cost, Rate source; the note above reads "Net geometry with openings deducted and wall junction overlaps removed"; the roof row shows 73.938 under Net m2 | **no** | `ArchitectWorkspace.tsx`: C-03 C-04 C-05 C-06 C-07 C-09 C-14 I-10 R-03 T-07 T-12 D-07 (12 ticked) |
| Material snapshot PDF | "73.938211 m2 net \| material unknown m3 \| unknown kg" and, under every row including the roof's, "Net solid geometry; hosted openings deducted, wall junction overlaps removed." | **no** | `sheets.ts`: I-08 D-08 D-12 (3 ticked); C-13 and Q-10 are open |
| Material register line (Sync to register) | category "Roof covering", 73.938 m2, quantityBasis "derived", calculation "Design revision 1; 73.938211 m2 net geometry. Openings deducted and wall junction overlap removed. 0% waste excluded from net register quantity." (words written for walls) | **no** | `materialBridge.ts`: T-07 T-12 (already in the 12 above) |
| Revision comparison (`computeQuantityVariance`) | row "Roof covering ... m2, baseline 73.938, target 83.391, variance 9.453 (12.8 %), status increased" for a pitch change from 22.5 to 35 degrees; no field says the plan area is unchanged | **no** | `revisionDelta.ts`: D-13 D-15 (ticked) |
| Consistency, model check, assistant export tool | compare or count the rows, print no roof basis (`consistency.ts:38,104,105`, `modelCheck.ts:65`, `assistant/exportTools.ts:85`) | not applicable | Q-07; Q-04 Q-05; none |

Two other roof pipelines exist and each states its own basis: the roofing industry worksheet (`roofGeometry.ts:6` "True pitch area: A_true = A_projected / cos(pitch)", the flashing CSV prints "True Slope Area (m2)" and "Projected Plan Area (m2)") and the quantity-surveying area preview (`qsAreaPreviewGeometry.ts:69`, status "declared-slope-preview" or "projected-footprint-slope-unknown"). They are different code paths from the architect's; they were read, not run.

A batched change that gives the four silent places the words the Design export already uses (`designRowAreaBasis` in `designQuantityBasis.ts` is ready) would expire, on today's register: `ArchitectWorkspace.tsx` 12 ticked rows (C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12, D-07), `sheets.ts` 3 (I-08, D-08, D-12), `revisionDelta.ts` 2 (D-13, D-15), and `materialBridge.ts` adds T-07 and T-12 again: 17 distinct ticked rows to re-prove together (the 11-06 package said "about fourteen" for its two files; today's list also has C-07 on `ArchitectWorkspace.tsx` and, through `revisionDelta.ts`, D-13 and D-15). Smaller steps: the register line's words alone (T-07, T-12), or the snapshot PDF's footnote alone (I-08, D-08, D-12). Nothing was built here.

## What the sentence still does not cover (read from the code, not run)

- Volumes: `designQuantities` gives a wall layer face area times its thickness and a slab its plan area times its thickness (the flat slab says so: "Slab plan area times 150 mm"); a roof covering's volume is "Unspecified" because the covering thickness is not authored ("roof cover thickness ... not invented"). The takeoff's general construction run has a `volume` quantity (length x width x depth, `domain.ts:110`); both are plan-based and say nothing of a slope.
- Elevations: a level has its floor level and a roof its offset; the elevation views draw them; no quantity is taken from an elevation.
- Ramps, sloped slabs and terrain: no model. Ground slope of a fence run is a specification field (`level, stepped, raked, mixed`); `fencingStock.ts:33` refuses stock lengths for a sloping run ("need a reviewed per-bay cutting schedule"); the run length is the plan length. SO-05 says the same.

## What I opened and what I relied on

Opened (looked at): the captures `roof-sentence/02-roof-without-pitch-sentence.png` (the sentence and "Unverified" beside a roof plane with no pitch), `basis-on-screen/03-mixed-item-flagged.png` (Roofing item "Adds 1 plan area (25.07 m2) and 1 sloped roof surface (21.10 m2). A plan area and a sloped roof surface are different measures: check that this item should add them"), `roof-basis/01-roof-line-states-both-areas.png` (the Assembly breakdown roof line with the area basis), and `design-export-basis/01b-materials-and-cost-roof-row.png` at desktop and tablet (the on-screen table with 73.938 under Net m2, and the Assembly breakdown heading "Main roof (roof) . 88.985 m2 net"). 5 of the 36 captures; the other journeys' captures were not opened one by one (their checks read the screen text and the files).
Read in the code: `geometry.ts:221-340` (`roofFaces`, `roofSurface`, `designQuantities`), `assemblyBreakdown.ts`, `designQuantityBasis.ts`, `designTables.ts`, `materialBridge.ts`, `revisionDelta.ts:636-700`, `sheets.ts:389-423`, `ArchitectWorkspace.tsx:1668-1730`, `domain.ts:110`, `fencingStock.ts:26-42`.
Relied on, not re-proved: the 11-06 package's own red runs and look-only audit; the 2026-10-27 journey's derived copy (the sweep); the register's Code lists as the source of "which ticked rows list the file" (the proof-expiry run is the authority and would be run again on any change).
Not run: the roofing industry and QS pipelines; a browser look at the material register line and at the revision comparison (their text is the app's own functions' output, printed by the probe).

## Limits

One authored design (the demonstration) and ten synthetic roofs in a probe; headless Chromium at desktop and tablet; Windows. The independent check is of the number, not of whether the roof the app draws is the roof a builder would build. Jev review is pending and nothing here claims it. No phone-width look (nothing in the UI changed).

## Owner questions (unnumbered; the chief numbers them on relay)

- **What does T-05 cover?** The acceptance sentence says "3D quantity basis". If it means roofs (the only sloped surface the app models), the row can close when the four silent places state the basis. If it means every sloped surface and volume (ramps, sloped slabs, terrain and earthworks, cut and fill), those are features nobody has built and the row stays open for the launch scope's sake. Which is it, and is terrain in the launch scope (residential, commercial, architecture, engineering, electrical)?
- **The batched change.** Shall the four silent places state the basis, in one change that expires 17 ticked rows and is then re-proved together? Or a smaller first step: the register line's words alone (2 rows) and the snapshot PDF footnote alone (3 rows), leaving the on-screen table (12 rows) and the revision comparison (2 rows) for a later batch? The register line's present words ("Openings deducted and wall junction overlap removed") were written for walls and are the least true of the four.
- **A pitch change in a revision comparison.** A roof whose pitch goes from 22.5 to 35 degrees with the same plan reads as "Roof covering 73.938 to 83.391, increased 12.8 percent". Should the comparison show both bases (plan unchanged, surface up) or is the sloped figure alone what the person wants to see?
- **One heading, two bases.** The Assembly breakdown's element heading adds the covering's sloped surface to the fascia and gutter trims' face areas (88.985 m2 net). Keep, or list the covering and the trims apart? (The register already calls it a known limit.)

## Files

- `run-chain.sh`: the order the journeys ran in. `probe/roof-area-integral.ts`, `probe/roof-consumers.ts` and their `.out.txt`.
- Six folders `2026-11-08-t05-analysis-<name>/`: the byte-identical journey, its run, its README.
- Screenshots are also filed in the library under T/T-05/2026-11-08 (labels `t05-<name>`).

Re-run, from the clone, with the dev server up on 8127: `bash proof/growth/2026-11-08-t05-analysis/run-chain.sh`; the probes need no server: `node --experimental-strip-types --no-warnings proof/growth/2026-11-08-t05-analysis/probe/roof-area-integral.ts` and `.../roof-consumers.ts`.
