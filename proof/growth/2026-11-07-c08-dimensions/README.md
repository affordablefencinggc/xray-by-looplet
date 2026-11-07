# C-08 S1 to S4 as ONE derived scenario: what a dimension draws, free dimensions selected alone, the copy of free dimensions, and what a transform leaves alone

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/proof-c08-dimensions-1107, clone C:\repos\xray-engine-w-editor, from my C-08 analysis tip `06768c93b` (which merges integration `e44a114b6`). **Proof only: no source file was touched, nothing expires, only new files.** Headless Chromium on this clone's own dev server (port 8127, started for these runs and stopped after them; one browser job at a time, as Daniel's load rule asks), desktop 1280x800 and tablet 834x1112, real clicks and typing.
The chief's go (after the C-08 analysis): build S1 to S4 of `proof/growth/2026-11-07-c08-analysis/README.md` as ONE derived scenario on top of the whole richer journey, proof only, new files only, exact diff kept and said loudly. Nothing here ticks a row or edits the register. Jev review is pending. Synthetic designs only; no production, native or hardware claim.

## 1. What this is, said loudly: a DERIVED file, with the original scenario byte for byte inside it

`browser/c08-dimensions.mjs` is `proof/growth/2026-11-06-c07-roof-carried/browser/c08-roof-carried.mjs` (SHA-256 `d35c8eaee35b05f784c25b964c58887c174808ceeee59197756d435f6ada2762`) with:
- the scenario `richer` and its 32 checks **byte for byte as they were** (compared after the change with `cmp`: identical, 113 lines);
- ONE new scenario `dimensions` (190 lines, 40 checks per size, S1 to S4 below), run in a browser context of its own after `richer`;
- the runner changed to take a table of scenarios (`--scenario=richer|dimensions`, default both), the break table changed (the three roof breaks of the original now name their scenario `richer`; six new breaks name `dimensions`), the output names changed (`c08-dimensions.json`), two more source files recorded in the evidence (`dimensionAnchors.ts`, `drawing.ts`), and `toClient` added to the import from the shared editor library.
`browser/diffs/c08-dimensions.mjs.diff` is the exact `diff -u` against the original (230 lines added, 22 removed: the removed ones are only the header's usage lines, the import line, the output name, the evidence list, the break table, the schema name and the run loop). The unchanged original passes on the tip (`proof/growth/2026-11-07-c08-analysis/`, 32 of 32 per size).

## 2. The scenario `dimensions` (the checks are numbered by the analysis's short list)

On the rich design (`richDesign.fixture.ts`): Wall 1 with a hosted dimension on each of the first four walls (offset -650), a free dimension ATTACHED to the two ends of Wall 1 (offset 650, anchors `aRef` and `bRef` on the wall's ends `a` and `b`) and a free dimension of FIXED numbers (offset 400, no anchors). The reading a dimension draws is the rounded length between its two ends (`drawing.ts`), read here from the page (`text[data-entity-id]`), and the expected value is worked out in the file from the stored corners.
- **S1, the drawn reading.** Before anything: the plan prints 9000, 6000, 9000, 6000 for the hosted dimensions, 9000 for the attached and 3000 for the fixed free dimension, each equal to arithmetic from the stored corners. Then the whole selection (a window drag round the building) is moved, turned and scaled with typed values; after each the plan prints (a) what the NEW stored corners measure, (b) what the corners stored BEFORE give: unchanged for a move and a turn, doubled for a scale of 2 (18000, 12000, 18000, 12000, 18000, 6000), and (c) the attached dimension's two points are exactly the two ends of Wall 1; after one Undo the design is back (byte for byte apart from the revision counters) and the plan prints the readings it printed at the start.
- **S4, what a transform leaves alone on a free dimension**, in the same three runs: the attached dimension keeps its offset (650) and its two anchors (same wall, same ends), the fixed one keeps its offset (400) and still has no anchors, and the four hosted dimensions are records equal to what they were.
- **S2, selection combinations.** (a) Wall 1 picked alone from the Design objects list and moved by 0,500: the card lists Wall 1 and the attached free dimension that follows it as changed, and nothing else, without a sentence about a dimension staying behind; Apply puts Wall 1 exactly 500 lower and the dimension's two points on the wall's two new ends, anchors and offset unchanged, readings unchanged (9000), everything else equal to what it was; one Undo. (b) The attached dimension picked alone: the card says "Free dimension follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it." and "Nothing selected can be changed on its own. Select the wall that carries it as well.", lists nothing, the Move button is off, nothing is saved. (c) The fixed free dimension picked alone moves alone: the card lists it only; Apply moves both points exactly 500, offset 400 and no anchors, reads 3000, the attached dimension and the walls are equal to what they were; one Undo.
- **S3, the copy.** (a) A row of one copy 12000 mm on of the whole selection: two free dimensions and four hosted dimensions are added with new ids; the copy of the attached dimension follows the COPY of Wall 1 (its anchors name the new wall, the same two ends, its points are the new wall's ends, offset 650) and the original still follows the original wall, exactly as it was; the copy of the fixed one has fixed points 12000 on, offset 400, no anchors; every copied hosted dimension is stored against a copied wall (offset -650); the plan prints 9000 and 3000 for the two free copies and the copied walls' lengths for the four hosted copies; one Undo. (b) Only the two free dimensions selected (Select all free dimensions) and the same copy: the card lists the two copies and says "Free dimension was copied as fixed points, because the element it follows was not copied."; Apply gives the attached copy fixed points and no anchors, no wall is copied, the original attached dimension still follows Wall 1 and is equal to what it was, the plan prints 9000 and 3000 for the copies; one Undo.

## 3. Result: PASS at both sizes

`node browser/c08-dimensions.mjs http://127.0.0.1:8127/` (both scenarios, both sizes), 0 browser errors, evidence commit `06768c93b` with `git status -- src` empty (no source file differs between it and the tip I deliver; the merge of integration brought none of the files this scenario reads): `browser/c08-dimensions.out.txt`, `browser/c08-dimensions.json`.

| Scenario | desktop 1280x800 | tablet 834x1112 |
|---|---|---|
| `richer`, the whole richer-design journey, byte for byte as it was | **32 of 32** | **32 of 32** |
| `dimensions`, the new scenario | **40 of 40** | **40 of 40** |

The 40 checks of the new scenario are the same at both sizes (name, outcome and recorded detail equal once the generated ids are taken out; compared by script). What the evidence records (identical at both sizes):

| S1: what the plan prints (hosted dimensions on Walls 1 to 4, the attached free dimension, the free dimension of fixed numbers) | readings |
|---|---|
| before anything | 9000, 6000, 9000, 6000, 9000, 3000 |
| after a move by 1000,500 | 9000, 6000, 9000, 6000, 9000, 3000 (unchanged) |
| after a turn of 90 degrees about (4500, 3000) | 9000, 6000, 9000, 6000, 9000, 3000 (unchanged) |
| after a scale of 2 about (4500, 3000) | 18000, 12000, 18000, 12000, 18000, 6000 (doubled) |
| after one Undo of each of the three | back to 9000, 6000, 9000, 6000, 9000, 3000 |

- The attached dimension's two points after the move are `[1000,500]` and `[10000,500]`, which are Wall 1's ends; after the turn `[7500,-1500]` and `[7500,7500]`; after the scale `[-4500,-3000]` and `[13500,-3000]`. Its anchors stay `{ id: Wall 1, end: a }` and `{ id: Wall 1, end: b }`, its offset 650; the fixed one keeps offset 400 and has no anchors (S4).
- S2 (a): the card for Wall 1 alone lists `Wall 1  a 0, 0 -> 0, 500, b 9000, 0 -> 9000, 500` and `Free dimension from 0, 0 to 9000, 0  a 0, 0 -> 0, 500, b 9000, 0 -> 9000, 500` (two items) and the note "The areas of the closed rooms on Ground change."; nothing about a dimension staying behind. (b): the card for the attached dimension alone reads "Nothing would change." and the two sentences quoted above, with Move off. (c): the card for the fixed one alone lists `Free dimension from 500, -2300 to 3500, -2300  a 500, -2300 -> 500, -1800, b 3500, -2300 -> 3500, -1800`.
- S3 (a): the copy of the attached dimension has points `[0,12000]` and `[9000,12000]`, anchored to the new wall's ends `a` and `b`; the copy of the fixed one `[500,9700]` and `[3500,9700]` with no anchors. (b): both copies as fixed points (`[0,12000]` to `[9000,12000]` with no anchors for the first), five walls before and after.

## 4. Red: six deliberate breaks, all caught at both sizes

Each break is one wrong rule written into the source (`transforms.ts` or `dimensionAnchors.ts`), the new scenario is run at both sizes against it (`--expect-red --scenario=dimensions`), and the file is put back byte for byte afterwards (`git status -- src` was empty after the runs). Each run must fail at least one named check. **All six were caught at both sizes: 12 of 12 runs went red, every run completed its 40 checks** (`browser/c08-dimensions.red.out.txt`, `browser/c08-dimensions.red.json`; `runs-red/` holds the captures of the LAST break that reached each step, because each break writes the same file names; I did not open them).

| # | The break | held of 40 (desktop, tablet) | The checks that failed (identical at both sizes) |
|---|---|---|---|
| 1 | a transform moves only the first point of a free dimension, so its reading changes (`transforms.ts`) | 36, 36 | S1 "the reading it had before" for the move, the turn and the scale (the free dimension of fixed numbers reads wrong); S2 (c) Apply of the fixed dimension alone |
| 2 | a scale also scales the offset of a free dimension (`transforms.ts`) | 39, 39 | S4 in the scale run |
| 3 | the copy of an attached free dimension keeps following the ORIGINAL wall (`transforms.ts`) | 39, 39 | S3 (a) "the copy follows the COPY of Wall 1" |
| 4 | a copy whose wall was not copied keeps its anchors to the original wall instead of becoming fixed points (`transforms.ts`) | 38, 38 | S3 (b) Apply, and S3 (b) "the plan prints 9000 for the copy that has become fixed points" |
| 5 | a free dimension selected without the wall it follows is no longer refused (`transforms.ts`) | 39, 39 | S2 (b) the refusal of the attached dimension alone |
| 6 | a free dimension no longer follows the wall it is anchored to (`dimensionAnchors.ts`) | 38, 38 | S2 (a) the card for Wall 1 alone, and S2 (a) Apply |

A first red run (`browser/c08-dimensions.red.first-run.out.txt` and `.json`) caught all six too, but break 4 ended with an exception after its first named failure ("Cannot read properties of undefined", 39 checks): a later check dereferenced a copy that the break had made impossible to find. I made those spots null-safe (a missing copy is a failed check now, not a crash; three small edits in the file) and repeated the green runs and all the red runs on the final file; every number in this README is from the final runs. The three roof breaks of the original (`richer`) were not run: they belong to the unchanged scenario and its own proof (`proof/growth/2026-11-06-c07-roof-carried/`).

## 5. Observations (not blockers; proof only, so nothing was changed)

- **The notes of a refused or fixed-points card name a free dimension by its kind only.** "Free dimension follows Wall 1, which is not selected ..." and "Free dimension was copied as fixed points ..." use `entityLabel` in `transforms.ts` (`sort` and the copy of a free dimension), while the rows of the same card are named by where each object is (the U-10 naming fix: "Free dimension from 0, 12000 to 9000, 12000 added"). With two free dimensions in a design the sentence does not say which one it means; the card above it does. A fix would be one call of `placedLabel` (from `affectedNames.ts`) in two places of `transforms.ts`, a file that C-08 and PH-01 list (both partial; no ticked row), and it would change the two sentences these checks assert. Not made: this delivery is proof only. The chief decides.
- "Select the wall that carries it as well." is the generic refusal: it is the same sentence for a door selected without its wall and for a free dimension, and for a free dimension it also suggests stopping the following (the note above it says so).
- The close-up capture is a zoom of the plan (a right-drag pan and the wheel), so it shows two readings and not the whole building; the whole building at this scale is in the other C-08 captures.

## 6. Limits (what this does not show)

- S5 (a design with several levels and several issues) is not here: it needs a NEW fixture file, which the chief allowed and which I have not built.
- The drawn reading is read from the SVG text the plan prints, not by looking at pixels; the one capture of it was opened.
- The turn is one exact quarter turn about (4500, 3000); the scale is 2 about the same point; the move is (1000, 500): not every angle or factor.
- Only wall-end anchors are exercised (the attached dimension follows the two ends of Wall 1); an anchor on a circle's or a curve's centre or end is not run here (unit level only, `transforms.test.ts`).
- Headless development browser at two sizes on a synthetic design; no touch run; no production, native or hardware claim. Jev review is pending and nothing here claims approval.

## 7. Owner questions

None. (Observation 1 is for the chief: a one-call change in `transforms.ts` if wanted.)

## What I opened

Desktop: `05-scale-readings-closeup.png` (the plan zoomed on Wall 1 after the scale: two readings of 18000, one on each side of the wall, the hosted dimension and the attached free dimension), `07-free-dimension-alone-refused.png` (the card: "Nothing would change.", the note that it follows Wall 1, the red sentence, Move greyed, Cancel), `08-copy-preview.png` (the copy card of the whole selection: 25 items, Walls 6 to 10, D03, W02, D04, the slab, then the notes about the section line, the roof, "Copies start unassigned" and the rooms) and `09-free-dimensions-only-copy.png` (two copies, the note about fixed points). Tablet: `05-scale-readings-closeup.png` (the same two 18000 readings), `06-wall-alone-with-its-dimension.png` (the card for Wall 1 alone: two items, Wall 1 and the free dimension, each with its two points before and after, and the closed-rooms note) and `09-free-dimensions-only-copy.png`.
Not opened: desktop `06`, tablet `07` and `08`, the four captures (`01` to `04`) of the unchanged `richer` scenario at either size, and every red capture. The checks are numeric reads of the saved design and of the plan's text, recorded in the evidence JSON; a capture adds the look of the card, not the claim.

## What I ran, read and relied on

Ran: `c08-dimensions.mjs` both scenarios at both sizes (a first green run of 40 of 40 per size before the null-safety change, a second on the final file), then the six breaks of the new scenario at both sizes (twice: before and after the change).
Read: `transforms.ts` (`sort`, `transformSelection`, `copyOnce` and the copy of free dimensions), `dimensionAnchors.ts` (`followAnchors`), `drawing.ts` (what text a hosted and a free dimension print), `richDesign.fixture.ts` (the two free dimensions), `TransformPanel.tsx`, `ArchitectInspector.tsx` (where the panel is mounted), the C-08 analysis and its journeys.
Relied on: the app and the shared editor library as they are on the tip.
