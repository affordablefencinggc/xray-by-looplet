# C-11 analysis (2026-11-08): "Driving dimension regenerates dependent geometry consistently", read clause by clause against the tip

Proof only, new folders only. No file under `src/` changed. C-11 stays **partial**; nothing here ticks it or edits the register.
Pin: integration tip `b47d0392b` (wave 110), branch `feature/proof-c11-analysis-1108`, not pushed. Run on 2026-11-08, one browser job at a time on my own dev server (port 8127, stopped by an identity-checked script afterwards).

The chief's order (wave 110): analysis first, proof only, the cited journeys run unchanged first, and every journey searched for renamed words (the U-11 CSV columns, the T-14 Choose box, the U-10 preview names, the wave 105 placedLabel names) before it is trusted; I built slices 1 to 3 of this row, so say what the sentence still lacks.

## Verdict in one screen

The sentence has three claims. They are not equally supported.

1. **"regenerates ... consistently": strongly supported.** The five cited journeys, run unchanged, pass on the tip at desktop 1280x800 and tablet 834x1112 (parameters 13 + 7 + 7 + 5, wall length 14, room outlines 22, formulas 22, relations 25 + 19 checks a size). And a probe that is new here pressed 2000 random steps of the application's own operations over one design that holds every kind of constraint at once: 1625 accepted, 375 refused; after every accepted step the saved design satisfied every constraint by an oracle written from the records and not from the solver (0 violations), survived a JSON round trip unchanged (0 differences), and settling it again moved nothing (0); a refused step left the design untouched and no step changed the previous design object; an edit of a wholly driven wall was never accepted (56 tries). The oracle is not vacuous: it flags 14 of 14 one-millimetre corruptions. Of 300 random pairs of parameter changes, 277 were accepted in both orders and ended in the same design every time; no pair was accepted in one order and refused in the other (the other 23 were refused in both).
2. **"dependent geometry": partly.** What follows a number: the walls of a rectangle room and that room's own new slab and roof, an offset wall (and an offset of an offset), a wall's length, and walls kept parallel, perpendicular, the same length or joined to another wall; doors and windows keep their offsets. What does not: room tags, drawn shapes, plan dimensions, a slab or roof that already existed, any constraint between a wall and anything but another wall (the register's own Remaining list, restated below).
3. **"Driving dimension": by a panel, not on the plan.** Numbers that drive are typed in the Parameters panel (a parameter, a formula, a wall's length). No dimension drawn on the plan is a control. The register said this at wave 58 and it is unchanged.

Three things the journeys never touched, found by the probe (details below): **(a)** a parameter value inside the parameter's own range can drive a wall past the design's coordinate limit, and the refusal the person reads is a raw error list, not a sentence (3 of the 2000 steps; `Width = 999999`); **(b)** when a base wall is edited and that shortens a wall kept the same length (or an offset wall) that carries a door, the refusal is the generic "Opening must fit within its host wall.", which names neither the door nor the wall, while the same shortening through a parameter says "Making FLen 3000 mm would put D98 outside Wall G ..." (the register promises the named sentence for the parameter route only); **(c)** a rectangle room cannot be moved, turned or scaled as a whole: its corner is fixed when the room is made, and the refusal names one of its walls and offers only "change the parameter, or remove the constraint".

## What I ran

| Journey (byte-identical copy in its own folder) | Result on the tip |
|---|---|
| `c11.mjs` (a1751420db06) from `2026-10-30-c11-parameters` | PASS: room 13, driven 7, offset 7, dxf 5 a size |
| `wall-length.mjs` (6fb209a57331) from `2026-11-04-c11-wall-length` | PASS: 14 a size |
| `room-outlines.mjs` (36e73eb5392d) from `2026-11-06-c11-room-outlines` | PASS: 22 a size |
| `formulas.mjs` (5bc1cea3a583) from `2026-11-06-c11-formulas` | PASS: 22 a size |
| `relations.mjs` (5c6864385b14) from `2026-11-06-c11-relations` | PASS: parallel 25 and chain 19 a size |

Folders `2026-11-08-c11-analysis-<name>/` (parameters, wall-length, room-outlines, formulas, relations): the copy, its run, its README. Every evidence JSON records commit `b47d0392b` and no source change, 0 browser errors. Renamed words: I searched all five for the U-11 CSV column names, the Choose box, "Dimension offset", the Transform-card sentences ("is not attached", "moves with", "Reference circle") and `placedLabel`: they read no CSV, no item table, no preview and no Transform-card name; the word "follows" in their checks is the Parameters panel's own sentence ("This slab follows the rectangle room ..."), so none was exposed to those four renames. The package's own red runs (deliberate breaks of src) were not repeated.

## The probe (`probe/solver-fuzz.ts`, output `probe/solver-fuzz.out.txt`)

The design is built with the application's own operations: the demonstration, the relations fixture's four free walls, a rectangle room (Width x Depth, with its slab and roof), a formula parameter `Gap = ceil(Width / 4, 100)`, an offset wall from a room wall by Gap and an offset of that by Off2, Wall C's length driven by CLen, Wall A the same length as Wall C, Wall B parallel to Wall A, Wall D joined to Wall C's end, Wall E perpendicular to Wall A, and a door on Wall A. Eight seeds of 250 random steps each press `setParameter` (including 0, negative, 1, 999999, 1000001 and 0.5), `setParameterFormula` (valid and invalid text), an edit of a wall end through `revise` as the inspector does (along its own line or anywhere), an edit of a wholly driven wall's end, `removeConstraint`, a door added to a random wall, and `removeEntity` of a random wall.

1. After every accepted step the oracle checks, from the stored constraint records and parameter values: a rectangle's walls, slab and roof on its four corners; an offset wall parallel to its base, as long as it, at the parameter's distance on the recorded side; a length-driven wall as long as its parameter; parallel (cross product zero, the recorded way round), perpendicular, the same length, joined (the named ends coincide); what a relation leaves free kept when the step did not touch that wall; every door inside its wall; every coordinate finite. Result: 0 violations in 1625 accepted steps.
2. A refusal must be a sentence. 372 of 375 are. The three are the raw error list in (a) below.
3. The refusals, by kind (numbers and names collapsed; the families are the operations that caused them): the person edited what a constraint fixes (the wall length CLen, the same length, perpendicular, parallel, joined, Width and Depth, Gap, Off2: 196 refusals, each a sentence naming the wall and the relation or parameter); a formula that is not one (24 "ends too soon", 17 unknown name, 17 uses itself, 9 divides by zero, 2 outside 1 to 1,000,000, 4 "Gap has no formula to take off"); a number outside the parameter's range (40); a door that would sit outside its wall through a parameter (14, each naming the door, the wall and the lengths, like the route b) sentence below); two generic model sentences: "Hosted openings overlap." (33, a door added over another) and "Opening must fit within its host wall." (16, a wall end edited so that a door no longer fits).
4. **(a) The raw error list.** `setParameter(Width, 999999)` with the room's corner at x = 40000: the room's far wall would end at x = 1,039,999, past the design's 1,000,000 mm coordinate limit, and the refusal is the schema's JSON error list (`too_big at walls.7.b.0 (maximum 1000000); ...; and 8 more`). `ParametersSection.tsx:76-83` prints `failure.message` verbatim in the alert row, so a person reads that list. Reproduced three times (Width once, CLen twice). A parameter's own range is 1 to 1,000,000 mm; the coordinate limit is the same number, so any room not at the origin can be driven past it.
5. **(b) Door refusals by route** (section 3 of the output): Wall G kept the same length as Wall F (4000 mm), door D98 on G spanning 3050 to 3950 mm. Wall F's end edited in the inspector to make F 3000 long: "Opening must fit within its host wall." (names neither). The same shortening by a parameter (FLen = 3000): "Making FLen 3000 mm would put D98 outside Wall G: it needs the wall from 3050 mm to 3950 mm and the wall would be 3000 mm long. Move or narrow D98 first." (names both). An offset wall from Wall F with a door, Wall F edited: the generic sentence again. These generic sentences are the model-level ones that ROAD question 70 (refusal naming) is about; this is the case where the person least expects the consequence, because the wall that is refused is not the wall they edited.
6. **Order** (section 2): see the verdict.
7. **(c) Groups** (section 4): the whole room (four walls, slab, roof) moved 1000 east, turned 90 degrees and scaled x2: each REFUSED on apply: "Wall 10 is driven by the parameters Width and Depth: its ends cannot be changed directly. Change the parameter, or remove the constraint to edit the wall freely." The offset walls alone moved: refused (as designed). Walls A to E together (relations, a length-driven wall, a join) moved 2000 east and 1000 south: accepted, every constraint holds; turned 45 degrees about (20000, 0): accepted, every constraint holds; scaled x2: refused naming Wall C and CLen (a scale would change a driven length); Wall B, A or C alone moved: accepted. So rigid moves and turns of a group that contains its own bases work; a rectangle room cannot be relocated.
8. **The oracle's control** (section 5): 14 of 14 one-millimetre corruptions of the saved design (every driven wall, the slab, the roof, a parameter) were reported, so a green run means something. A joined wall's free end is deliberately not checked, and the control corrupts the joined end instead.

What the probe does not do: it enters the app at the functions the workspace calls (`setParameter`, `revise`, `removeEntity`, `transformSelection`), not through the React panels; it does not press Undo or Redo (the journeys do, for several operations); it has one level, one design, no copy, mirror, trim, extend, array or level copy of a constrained wall, and no CAD edit of a re-imported DXF. The oracle states the geometry the register and the code comments describe (the left side of a wall is `(dy, -dx)` over its length, as the relations fixture says); it does not check those definitions.

## What the sentence still lacks

From the register's own Remaining lists (read today), grouped, and with what this analysis adds:

- **What can be driven.** Room tags, drawn shapes and plan dimensions; a slab or roof the person already drew (only new ones are made and bound; delete and re-add); only the outline of a room's slab or roof (eaves, pitch, thickness stay the object's); one slab and one roof per room; rooms only, and only rectangles; an offset or length-driven wall carries no slab.
- **Which relations exist.** One constraint per wall of any kind; the way round fixed when the relation is made; joined means end to end (no T junction or midpoint); relations between two walls of one level only (not a slab edge, grid line, tag, shape or dimension); no angle other than 0 and 90 degrees (it needs a unit on a parameter); a copy of a related wall is a plain wall; trim and extend were not run on a related wall.
- **The parameter language.** Millimetres only (no 4.2m or 14ft); a formula reads parameters only (no wall length or level height); six functions, no conditions, powers or trigonometry; nothing is rounded for the person (Width / 3 gives 1333.333...).
- **Where the numbers are typed.** In a panel; a dimension on the plan cannot be made driving.
- **Proof limits.** One synthetic design, one level, two sizes of headless Chromium on a development server; Undo of Make relation was not pressed in the browser (its name was read); the phone width was looked at only for relations.
- **Added here:** (a) the raw error list for a parameter that drives past the coordinate limit; (b) the generic door sentence when a base wall edit shortens a driven wall that carries a door; (c) no way to relocate a rectangle room as a whole.

Not demonstrated and not claimed: that a person could not do the work in the old way (the register's "before 2026-10-30 no solver existed" stands).

## What I opened and what I relied on

Opened (looked at): `room-outlines/04-move-refused.png` at desktop (the Move preview for the slab: "Slab 2 is driven by the parameters Width and Depth: its outline cannot be changed directly. Change the parameter, or release the slab from the room to edit it freely.", Move greyed), `relations/03-parallel-refused.png` at tablet ("Wall B is kept parallel to Wall A: its direction cannot be changed directly. Turn Wall A, or remove the relation to edit Wall B freely.", "Undid: edit 2 walls", the inspector with Select Wall A and Remove constraint), `formulas/03-circle-refused.png` at tablet (the circle sentence in the row, "What you typed is still in the box", the typed text in the box). 3 of the 44 captures; the others were not opened one by one (their checks read the saved design).
Read in the code: `parameterSchema.ts:94-288` (`drivenWalls`, `validateParameters`, `settleConstraints`), `parameters.ts` (every operation), `model.ts:611-660` (`revise`, `removeEntity`), `transforms.ts` (`transformSelection`), `ParametersSection.tsx:61-90`.
Relied on, not re-proved: the package READMEs' own deliberate-break runs (they edit src); the register text as the list of what was promised.
Not looked at in the browser: findings (a), (b), (c) are probe output and code reads; I have not pressed them in the page.

## Limits

One design and ten thousand steps would not prove the solver; 2000 steps found nothing wrong with consistency and three things wrong with sentences, which is what the probe is good for. Windows, Node 24, headless Chromium. Jev review is pending and nothing here claims it. No phone-width look (nothing in the UI changed).

## Owner questions (unnumbered; the chief numbers them on relay)

- **Where a room is.** A rectangle room's corner is fixed when the room is made and a whole-room Move, Turn or Scale is refused. Should the corner be part of the room (two parameters, or a Move that carries the room: all four walls, the slab and the roof together shift the origin), or is "remove the constraint, move the walls, make the room again" acceptable?
- **The sentence when a base wall edit shortens a driven wall that has a door.** Today it is the generic "Opening must fit within its host wall." It should name the door, the wall that would be too short, and the relation that shortens it ("Making Wall F 3000 mm long would make Wall G, which is kept the same length, 3000 mm and put D98 outside it"). Is that the answer to ROAD question 70 for this case, and is the display-layer option (probe each changed object) the one to take?
- (not a question for Daniel: a **fix candidate** for the chief's GO) the raw error list: `setParameter` and `addWallLength` could refuse a value whose driven walls leave the coordinate limit in a sentence naming the parameter and the limit. It touches `parameters.ts`, which only C-11 (open) lists; test first; nothing expires.

Already on the ROAD list and unchanged by this analysis: several relations on one wall, the way round, T junctions, angle parameters and units, a quick two-wall path from the plan, formulas that read wall lengths and level heights, units in formulas, rounding, a room's centre lines against outer faces, binding an existing slab or roof.

## Files

- `run-chain.sh`: the order the journeys ran in. `probe/solver-fuzz.ts` and `probe/solver-fuzz.out.txt`.
- Five folders `2026-11-08-c11-analysis-<name>/`: the byte-identical journey, its run, its README.
- Screenshots are also filed in the library under C/C-11/2026-11-08 (labels `c11-<name>`).

Re-run, from the clone: with the dev server up on 8127, `bash proof/growth/2026-11-08-c11-analysis/run-chain.sh`; the probe needs no server: `node --experimental-strip-types --no-warnings proof/growth/2026-11-08-c11-analysis/probe/solver-fuzz.ts`.
