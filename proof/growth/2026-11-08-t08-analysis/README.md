# T-08 analysis: Duplicate detection and exclusions

Row T-08 (register line 442): **"Overlapping takeoffs are reviewable before totaling."** State: partial. This is analysis and proof only: no file under `src/` was changed. The chief asked for it on 2026-11-08 (wave 105 and 106), in the same shape as the C-08, C-12 and C-13 analyses: run the cited journeys unchanged first and say what drifted, probes on the real code, a clause-by-clause verdict, owner questions unnumbered. wk-t05 analysed this row on 2026-11-06 (wave 84, lines only); this builds on it and does not repeat it.

Run on 2026-11-08, about 08:25 to 08:35 Brisbane, headless Chromium on my own dev server (port 8127, stopped afterwards). The two ORIGINAL runs were on the wave 105 tip 213239c91; the DERIVED runs and the probes on the wave 106 tip e808f50e0. The two trees differ in no file under `src/`.

## 1. Verdict

1. **Both cited journeys FAIL on the tip, unchanged. That is drift, and the app is not at fault.** `t08-exact-overlap.mjs` stops at "the summary counts only the two areas that are not held" with `csv NaN expected 100.822`; `t08-fixes.mjs` stops at its first CSV check. Since commit e00609835 (2026-10-29, U-11, "CSV quantity headers name their unit") the exported summary's `Quantity` column is called `Quantity (m or m2 or ea per Unit)`; both journeys read it by its old name. The values in the CSV are right (100.822 m2 counted, 4 held, 89.124 held quantity, 0 excluded). Derived copies that change only those lines (1 line, and 3) **pass at both sizes** (20 checks; carried 11, budget 6, clipfail 5). The register's proof lines for T-08 name journeys that no longer pass as written.
2. **wk-t05's probe, re-run unchanged, prints the same seven lines byte for byte**: a run traced twice exactly or 1e-9 off is held; 5 mm, 5 cm and a 0.2 tilt are not, and the total doubles to 40 m.
3. **Sentence by kind of takeoff** (measured, section 4): areas are held when they share at least half of the smaller one, which survives a hand-trace offset up to half the room, a reversed outline, an extra corner, a 45 degree turn and a smaller room inside a larger one; count markers are held under 5 page units (1.76 mm on paper), which is 0.18 m on a 1:100 plan but 1.76 m at 1:1000; lines are held only when exactly collinear, so the common double trace is not caught. Nothing is compared across items, sheets, views or documents.
4. **"Before totaling" is carried through**: a held measurement is withheld from the item total ("Withheld", "Partial - overlap review required"), from the pricing offers (the chief's 2026-10-30 decision, implemented in `pricing/takeoffQuantities.ts:45` and `:90`: wk-t05 listed it as still open), and is counted as not counted in the project takeoff record, the revision evidence and the CSV columns. A decision is bound to both outlines: move one corner of an excluded slab and the pair is held again.
5. **Stays partial.** Short: near-collinear and near-parallel lines (the executed gap, needs a tolerance decision and a hook in `takeoffItems.ts`, six ticked rows), the scale dependence of the marker distance, cross-view reconciliation, repeated schedule rows (no entity exists), and comparisons across items. Source fixes need the chief's GO: files, rows and the first test are in section 5.

## 2. The cited journeys and the probe, run unchanged

| # | Journey | Original package | SHA-256 | What it asserts | Result on the tip, unchanged | Derived copy (1 and 3 lines) |
|---|---|---|---|---|---|---|
| 1 | `t08-exact-overlap.mjs` | `2026-10-27-t08-exact-area-overlap` | a8574a99f2d4 | six areas drawn with real pointer events (scale bar, every corner, every deduction corner), assigned to one item; the Overlaps to review list shows exactly the pairs whose true shared area is at least half of the smaller, the expectation computed from the stored corners by plain rectangle arithmetic; the summary CSV; a reload | **FAIL** at desktop on `csv NaN expected 100.822` (the checks before it held; tablet not reached, the journey stops at its first failing check) | PASS 20/20 at both sizes |
| 2 | `t08-fixes.mjs` | `2026-10-28-t08-fixes` | 6b24a23f5dd2 | carried: a saved Exclude on a pair that now shares 48.8 % keeps applying and is listed with the share, Reopen removes it; budget: four 498-corner outlines are held without being clipped, and the screen says why; clipfail: thin triangles whose clip throws are held as pairs and the screen renders | **FAIL** at desktop on its first CSV check ("both areas are in the item total (the screen's summary CSV)"; the row it printed reads Quantity 50.132, held 0, excluded 0: the numbers are right) | PASS at both sizes: carried 11/11, budget 6/6, clipfail 5/5 |
| 3 | `analysis/t08-probe.ts` of wk-t05 | `2026-11-06-t05-t08-basis` | 9659dad41022 | the seven duplicate-line patterns of its table | **identical output**, byte for byte | not needed |

The two ORIGINAL runs are kept as they ran, with the screenshot each took when it failed: `proof/growth/2026-11-08-t08-analysis-exact/` and `-fixes/`. The DERIVED copies are `-exact-derived/` and `-fixes-derived/`: each is the original with only the lines that read the CSV changed, a marker comment at its top, and the exact `diff -u` in `browser/diffs/`. They are derived copies, not the originals, and the originals' own folders are untouched. Neither journey's red run (deliberate breaks of src) was repeated.

**Other harnesses whose text reads a `Quantity` column by name** (I searched their text and did not run them, so I do not know that they fail): `2026-10-22-t08-area-duplicates` and `2026-10-22-t08-marker-duplicates` (the older T-08 packages), `2026-10-27-t05-area-basis-csv` (the partial T-05), `2026-10-22-e05-unit-pack-normalization`, and the original t03, t04 and t11 journeys. The ticked rows' journeys were re-proved with the new header on 2026-10-29 (`2026-10-29-ux-units-*`); a partial row's journeys are not re-run by `proof-expiry`, which judges ticked rows only.

## 3. The sentence, clause by clause

| Clause | Evidence | Verdict |
|---|---|---|
| **"Overlapping takeoffs"**: areas | exact clip, held at a share of at least 0.5 of the smaller (`takeoffOverlapReview.ts:14`); probe 4a | detected well, and further than "exact": offsets up to half the room, reversed outline, extra corner, 45 degree turn, one inside another |
| markers (counts) | held under 5 page units (`takeoffOverlapReview.ts:6`); the Marker tool already refuses a click under 0.5 units; probe 4b | detected, but the distance is on paper, not on the ground |
| lines (runs, sketches) | exactly collinear within 1e-7 (`polylinesSharePositiveCollinearLength`); wk-t05's probe | **not met for near overlaps**: 5 mm, 5 cm and a 0.2 tilt are not held, the total doubles |
| across items, sheets, documents, views | scope is one item on one sheet by design (a floor and a ceiling of the same room are not held, probe 4a); cross-view needs a link that the model does not have | not detected, by design or missing |
| repeated schedule rows | no takeoff entity for a schedule row; OCR is excluded (owner decision 28 Oct) | cannot be detected |
| **"are reviewable"** | the Takeoff screen lists each pair with its reason, "Open source region" for each side and Both are distinct / Exclude one as duplicate / Reopen (captures); a scan over its limits or a clip that fails holds the group with the reason on screen; decisions are saved with both outlines' fingerprints; CSV and XLSX carry held and excluded counts and quantities and the evidence rows say why | met |
| **"before totaling"** | probe 4c: a held pair is withheld from the item total and not offered for pricing; exclude, include both and reopen change the totals as they say; `projectTakeoff.ts:48` (`notCounted`), `revisionTakeoffEvidence.ts:204 and :211`, `takeoffBulkCounted.ts:28`, `takeoffAreaBasis.ts:29` | met wherever I looked; the 3D and industry schedules (plumbing, structural, roofing) total their own entities and have no overlap review (other rows) |
| a saved decision | bound to both outlines (probe 4d); a pair that now shares under half keeps a decision made earlier and is listed with the share (journey 2, capture `01-carried-decision-listed.png`) | met |

## 4. What the code does (measured)

Node only, on the app's own store, totals and pricing offers (`probe/overlap-kinds.ts`, output `overlap-kinds.out.txt`).

### 4a. Areas traced twice (each 100 x 100 source units = 100 m2; one unit is 0.1 m)

| Second trace | Share of the smaller | Held? | Item total shown |
|---|---|---|---|
| the same room, 0.05 m, 0.1 m, 0.5 m, 1 m, 3 m to the side | 0.995, 0.99, 0.95, 0.90, 0.70 | yes | 0 m2 (200 m2 withheld) |
| 4.9 m to the side | 0.51 | yes | 0 |
| 5.0 m to the side | 0.50 | yes | 0 |
| 5.1 m, 6 m to the side | 0.49, 0.40 | **no** | 200 m2 |
| a smaller room (80 x 80) inside the first | 1.00 | yes | 0 |
| the same outline drawn in the opposite direction | 1.00 | yes | 0 |
| the same outline with an extra corner in an edge | 1.00 | yes | 0 |
| the same square turned 45 degrees about its centre | 0.83 | yes | 0 |
| two neighbouring rooms sharing a wall | 0 | no | 200 m2 |
| the same outline in two items (a floor and a ceiling) | 1.00 | no (by design) | 100 m2 each |

### 4b. Count markers

Second marker at 0.3 units: not placed (the tool refuses). At 0.5, 1, 4.9 and 5 units: held (counted 0, both withheld). At 5.1, 10 and 100 units: not held, counted 2. The held distance of 5 page units is 1.76 mm on paper, which on the ground is 0.09 m at 1:50, 0.18 m at 1:100, 0.35 m at 1:200, 0.88 m at 1:500, **1.76 m at 1:1000 and 3.53 m at 1:2000**: objects 2.4 m apart (posts) are held as possible duplicates from about 1:1361 up, however carefully they were placed.

### 4c. Before totaling, through the decisions (a held pair and one distinct measurement)

| State | Areas: counted / held / excluded | Offered for pricing | Markers: counted / held / excluded | Offered for pricing |
|---|---|---|---|---|
| pair held, nothing decided | 100 / 2 (200) / 0 | **no** | 1 / 2 / 0 | **no** |
| exclude left, or exclude right | 200 / 0 / 1 (100) | 200 m2 | 2 / 0 / 1 | 2 each |
| both are distinct (include both) | 300 / 0 / 0 | 300 m2 | 3 / 0 / 0 | 3 each |
| reopened | 100 / 2 / 0 | no | 1 / 2 / 0 | no |

### 4d. A saved decision is bound to both outlines

With one of two identical slabs excluded, moving one corner of the excluded slab by 1 unit leaves 0 counted, both slabs held (200.5 m2), the decision gone and no carried share: the pair is held again.

## 5. What is short, and what kind of work it is

| Item | Kind | Files, and the ticked rows that list them | The first test I would write |
|---|---|---|---|
| **Near-collinear and near-parallel lines held** | build, not small; needs the owner's tolerance (wk-t05 proposed 0.10 m from the locked calibration, held at half the shorter run, with the same decisions) | a new module plus one hook in `takeoffItems.ts` (T-03, T-06, T-09, T-11, T-13, T-15) | a new suite: a 20 m run traced twice 5 mm, 5 cm and tilted 0.2 unit apart is held as a pair (red today: 40.000 m); two runs 2 m apart are not; exactly-collinear behaviour unchanged |
| **Marker distance as a ground distance** (or per scale) | build, small; needs the owner's number | `takeoffOverlapReview.ts` (T-09) and the comparison in `takeoffItems.ts` (the six rows) | markers 2.4 m apart on the ground on a 1:2000 plan (3.4 points apart) are not held (red today: held); markers 0.15 m apart on a 1:100 plan (4.2 points) are still held |
| Cross-view reconciliation, repeated schedule rows, across items | build, large, or impossible without OCR | the model | not estimated |
| Hide the partial figure of a held item | build, small; a design choice | `TakeoffItemsView.tsx` (T-03, T-06, T-10, T-11, T-13, T-15) | the item row shows no quantity while a hold stands |
| Point the register's T-08 proof lines at the passing journeys | register only | the chief's | none |
| A browser journey that traces a run twice 2 to 3 px apart (snap off) and shows the double count in the Takeoff total, at both sizes | proof only (red by design: it records the gap in the product) | new harness files | section 6 |

The expiry lists are the register's code lists counted by grep, before the real check. I did not build or edit anything for this.

## 6. Scenarios I would add (all proof only)

| # | Scenario | State |
|---|---|---|
| P1 | The area, marker and decision facts of section 4 as a fact table | done as a node probe |
| P2 | The double trace of a run in a browser at both sizes (snap off, real presses 2 to 3 px apart), reading the Takeoff total: the gap in the product, not in the store | not done |
| P3 | The marker distance at a 1:1000 plan in a browser | not done |
| P4 | The old-name CSV read in the other harnesses (section 2) found and updated, as derived copies, for the partial rows' journeys | not done |

## 7. Observations (not blockers)

- **A held item still shows a figure.** On the tablet capture of the review list the Slabs row says "54.76 m2" with "Partial - overlap review required" and "Withheld" under With waste: the figure is the sum of what is not held. A person who reads only the number would take it for the total.
- **Review order changes between runs.** The pairs are ordered by a hash of their ids, so the same two slabs are listed in a different order each run (the failing run lists Slab 3 and 4 first, the derived run Slab 1 and 2): harmless, but nothing in the journeys may depend on the order.
- **The pricing question is answered.** wk-t05 wrote that whether a held item may be priced was still the chief's call; it was decided on 2026-10-30 and is in `pricing/takeoffQuantities.ts`. A line already priced from a held item reads as missing and names the hold.
- **The cost bounds** (60 areas, 500 corners, 150000 edge visits; 300 lines, 2000 segments, 1000000 visits) are conservative: a group past them is held, not measured.
- **Dimensions in the DXF** (the C-12 and C-13 finding about the export report) are not part of this row.

## 8. Owner questions (the chief numbers them)

- What distance counts as "the same line traced twice" (wk-t05 proposed 0.10 m), and may a near-collinear detector be built given that its hook expires six ticked rows for one batched re-proof?
- Is the marker held distance right as 5 page units (1.76 mm on paper), or should it be a distance on the ground, so that posts 2.4 m apart are not held at 1:1000 and 1:2000?
- Should the Quantity cell of an item with a hold show the partial figure, or nothing, until the review is done?
- Is the half-share rule right for areas? It holds a room drawn inside a larger one, and a square turned 45 degrees; a floor and a ceiling of the same room in two items are not held on purpose.
- Are cross-view reconciliation and repeated schedule rows meant to be inside this row?

## 9. What I opened and what I relied on

- Ran: the two journeys unchanged (one browser job on 213239c91), the two derived copies (one browser job on e808f50e0), wk-t05's probe unchanged, my probe. Read: `takeoffItems.ts` (the three detectors, `computeTakeoffTotals`, the CSV writers' headers), `takeoffAreaOverlap.ts`, `takeoffOverlapReview.ts`, `pricing/takeoffQuantities.ts`, the consumers named in section 3, `store.ts` (marker and area commits), the T-08 register row, the two journey packages' READMEs (heads) and wk-t05's analysis.
- Opened: **6 of the 14 captures**: the failing exact-overlap run's `failure.png` (desktop), the derived `02-areas-held-for-review.png` at desktop and tablet, the derived fixes journey's `01-carried-decision-listed.png` (desktop) and `02-budget-held.png` (tablet), and the failing fixes run's `failure-carried.png`. The other 8 are the same journeys' other steps at the other size; I rely on the harness checks, which held.
- Not done: the break (red) runs; the other harnesses with the old-name read; the journeys on any other tree.

## 10. Files

`probe/t08-probe.ts` (the byte-identical copy of wk-t05's) and `t08-probe.out.txt`, `probe/overlap-kinds.ts` and `overlap-kinds.out.txt`, `run-chain.sh` and `run-chain-derived.sh`, and the four journey folders `proof/growth/2026-11-08-t08-analysis-{exact,fixes,exact-derived,fixes-derived}/` (each with its own short README). Everything I wrote is ASCII.
