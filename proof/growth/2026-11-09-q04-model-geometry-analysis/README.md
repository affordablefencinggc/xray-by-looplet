# Q-04 Model geometry validation: "Invalid solids, overlaps and missing faces are detected and explained." Analysis, drift run, probes and a new journey (wk-r14, 2026-11-09)

PROOF AND ANALYSIS ONLY. No source, register, manifest, package.json or older harness was edited; the four temporary source breaks were restored byte for byte (blob hashes in `new-journey/breaks-run.txt`) and never committed.
Branch `feature/proof-q04-1109` in my clone `C:/repos/xray-engine-w-services`, from integration tip `1a85fd352`. Dev server 127.0.0.1:8121, headless Chromium, desktop 1280x800 and tablet 834x1112 (phone 390x844 a look only), real clicks and a real file chooser, one browser job at a time on a machine carrying 120 node processes (page loads took up to 43 s).

## 1. Short answer

- The row stays **partial**. What the app does, it does as written: the Design model check finds duplicate walls, walls overlapping along one line, rooms that are not enclosed, overlapping slabs and roofs, a room with no floor, a wall with no material, and explains a design the loader refuses, element by element. The older journey and unit suites pass unchanged on the tip (section 2).
- Two things the register does not say, found here by executed probes (section 3): (1) the check's own overlap test only compares walls that lie on ONE line within 1 mm, so walls whose solids overlap without sharing a line (100 mm off the centre line, or 2 mm off it) are not reported at all; (2) there IS a mesh-level check in the product, "Geometry integrity check / Check mesh" in the Model viewers (R-06's code), which the Q-04 row never mentions: it finds duplicate surfaces and floating faces, but not holes (missing faces), inverted normals or a separate stray part.
- "Invalid solids ... missing faces" on an imported solid model has nothing to run on, as the row says: DXF import reads lines into reference geometry (a parametric DXF restores a design only if its embedded record verifies), IFC is export only, and the Looplet site import (glTF) has no integrity check. That boundary is unchanged and not claimed otherwise.

## 2. Drift: the unchanged older harnesses on the tip (said plainly: none)

Copied unchanged into `browser/` (`cmp` identical): `model-check.mjs` (the 2026-10-27 journey of `proof/growth/2026-10-27-quality-model-check`) and `r06-caroline-gables.mjs` (R-06's mesh journey). `drift/`:
- Unit suites `src/studio/architect/modelCheck.test.ts` and `src/studio/modelIntegrity.test.ts`: **32 of 32** (`drift/unit.log`).
- `model-check.mjs`: **PASS, 2 runs, 24 checks, 6 captures** (12 per size), as in the original package (no sound design reports problems, the damaged design lists five, the repair is quiet again, a refused design is explained and its bytes untouched).
- `r06-caroline-gables.mjs`: **PASS** at both sizes (the Check mesh scan of the bundled Caroline model).
Neither harness touches the parts list or any control that moved since; no drift to repair.

## 3. What the check sees and misses: two probes (node over the app's own code, plain arithmetic written in the probe)

`tests/probe-what-the-check-sees.mjs` (output `tests/probe-what-the-check-sees.json`): a sound room (four 200 mm walls, one slab, one room tag) with one fault at a time, through the app's own loader and `checkModel`:

| Fault | Loader | Design check |
|---|---|---|
| a wall drawn twice | accepts | duplicate-wall |
| a second wall along the south wall for 3000 mm | accepts | overlapping-walls |
| a wall parallel to the south wall, 100 mm off its centre line (the two 200 mm solids share a 100 mm strip over 6000 mm = 0.6 m2 in plan) | accepts | **nothing reported** |
| a wall along the south wall but 2 mm off its line (the solids overlap by 198 of 200 mm over 3000 mm) | accepts | **nothing reported** |
| two doors whose openings overlap; the same door twice | refuses ("Hosted openings overlap.") | not reached; the refusal is explained (`openings-overlap`) |
| a door whose opening runs past the end of its wall | refuses | not reached; explained (`opening-outside-wall`) |
| a wall with both ends at one point | refuses ("at least 1 mm long") | not reached; explained (`wall-too-short`) |
| the west wall stopping 250 mm short | accepts | room-not-enclosed |
| the room tag inside a wall | accepts | room-tag-in-wall |
| a second slab overlapping the first by 8 m2 | accepts | overlapping-slabs |
| an ordinary partition | accepts | (nothing: correct) |

The cause of the two misses is in `modelCheck.ts` lines 79 to 88: two walls are compared only if all four ends sit on the first wall's line within `TOL` = 1 mm; a wall's thickness is not used for overlap, only for rooms.

`tests/probe-mesh-check.mjs` (output `tests/probe-mesh-check.json`): the Model viewer's `analyzeModelIntegrity` on a unit box (12 triangles) and variants:

| Fault | What is true | Mesh check |
|---|---|---|
| closed box | 0 edges used by one triangle | nothing (correct) |
| top face (2 triangles) removed | 4 open edges: a hole | **nothing** |
| top face wound the wrong way | closed, one side faces inwards | **nothing** |
| top face present twice | a doubled surface | duplicate-surface (2) |
| the same box twice as two parts | two solids in one place | duplicate-surface (6 and more) |
| a small stray triangle as a part of its own | a detached face | **nothing** |
| a small stray triangle inside the box's own mesh | a detached face | floating-face |
| a zero-area triangle | a degenerate face | nothing; counted as "skipped" (1) |

So the mesh check covers coincident and doubled surfaces and detached faces inside one part. It does not cover missing faces (open edges), inverted normals or non-manifold edges.

## 4. The new journey: faults put in through the real Restore control, a reload, then the check

`browser-new/q04-design-faults-journey.mjs`, fixtures built by `browser/make-fixtures.mjs` with the app's own loader (`fixture/`: a sound room, a damaged room with one fault of each of four kinds, and a design with the two overlaps the check cannot see) and the arithmetic of what each number must be in `fixture/expected.json` and in the harness itself.
Per size: S1 a sound design restored (a drawing is open first) reports "No problems found in 4 walls and 1 rooms"; S2 the damaged design is restored with a real file chooser and the Confirm button; S3 a RELOAD, then Checks > Review issues: "4 problems found in 6 walls and 1 rooms", the four kinds, each naming its elements and quoting numbers that equal the arithmetic written in the harness (duplicate: 21.60 m2 listed, 10.80 m2 drawn; overlap: 2500 mm, 22.95 and 16.20 m2; open corner: 250 mm gap, 150 mm clear of the face; slabs: 8.00 m2 overlap, 24.00 and 16.00 listed, 32.00 covered) and an instruction each ("Delete one", "Shorten one so they only meet at their ends", "Join them", "Trim one so they only meet at an edge"); S4 the Model viewer's Check mesh on the same design (observation); S5 the repair is restored, a reload, and the panel is quiet; S6 the design with the two overlaps the check cannot see (observation, with the arithmetic).
The panel also states its limit on screen, as part of the result: "This checks wall, room, slab and roof geometry in the saved design only; it does not check imported models, solids or building-code compliance."
- **Green: 14 of 14 checks per size** (desktop and tablet), 0 browser errors; phone look: 14 checks and 2 observations recorded as observations, 0 notes (`new-journey/`). The desktop green run recorded the commit `328684233` and the tablet one `8f841f84c` (I committed the predictions between them; no source file differed).
- **Observation S4** (the Model viewer's Check mesh on the faulty design, 372 faces): 2 findings, both duplicate-surface between "North extra - Brickwork" and "Window W1 frame" (the extra wall's face coincides with the window frame's face). It does NOT report the duplicated east wall: the 3D build leaves out a wall whose place is already occupied (the design quantities count 0.00 m2 for "East wall copy"), so the doubled wall is not in the mesh at all. The two checks therefore see different things: the design check names the duplicate; the mesh check sees a coincidence with a window frame that the design check does not mention.
- **Observation S6**: the design with a wall 100 mm off the south wall's line and one 2 mm off the east wall's line: the arithmetic puts 0.60 m2 and 0.59 m2 of wall solid in two places at once; the panel says "No problems found in 6 walls and 1 rooms".
- **Expected red**: four one-line breaks in `modelCheck.ts`, predictions written and committed BEFORE any red run (`browser-new/predictions-q04-design-faults.md`, commit `8f841f84c`), each run at both sizes and restored byte for byte: duplicate test off (5 red), slab overlap off (3 red), the "clear of its face" figure wrong (1 red), the listed face area counting one wall (2 red). **Every one exactly as predicted at both sizes** (`new-journey/compare-predictions.out.txt`: predicted but green: none; red but not predicted: none).

## 5. What I opened and what I relied on

Opened (images): `new-journey/runs/green/desktop-1280x800-S3-faults-listed-after-reload.png` (the panel after the reload: the count line and the four findings in words with their numbers, and the limit sentence), `tablet-834x1112-S4-mesh-check-on-the-faulty-design.png` (the Geometry integrity check with its two duplicate-surface findings and "Checked 372 faces"), `tablet-834x1112-S6-offset-overlaps-not-reported.png` (the panel for the offset-overlap design: "No problems found in 6 walls and 1 rooms").
Not opened: the other captures of the green run, the break runs' captures, the drift captures. They rest on the checks, which read the panel's text and the stored design, and on the arithmetic.
Captures are filed in the screenshot library under Q/Q-04/2026-11-09 (label `q04-design-faults`).

## 6. Source changes that would help (NOT built; each needs the chief's GO)

1. **Report walls whose solids overlap, not only walls on one line.** A new pure module `src/studio/architect/wallFootprintOverlap.ts` (the shared strip of two walls' footprints, from the app's own `polygonIntersection` of the wall footprints, with a minimum area) and ONE hook-in in `modelCheck.ts` (a new finding code, say `overlapping-wall-solids`, with the shared area and length, silent where a demolished wall and its replacement share a line and where walls meet at a junction). Test first: red on the offset fixtures of this package (0.60 and 0.59 m2 shared, no finding today), green after, red again with the module broken. Rows that list `modelCheck.ts`: Q-04 and Q-05, both partial, neither ticked, so no verified row expires (`tests/code-list-rows.out.txt`).
2. **Mesh check for open edges and inverted normals** (the "missing faces" class): a new pure module (`meshOpenEdges.ts`: edges used by one triangle, and faces wound against their neighbours) and a hook-in in `ModelIntegrityControls.tsx`. That file is in R-06's register Code list (ticked), so it expires R-06 by its register text and needs R-06's journey re-run in the same wave. Product choice first (owner question 3 below): the curated models contain open surfaces (a roof plane is one face), so a naive open-edge rule would flood them.
Not proposed: a solid-geometry (B-rep) validator for imported models; the app has no solid import to validate.

## 7. Owner questions (unnumbered, for the chief to number)

1. Is "invalid solids ... missing faces" the authored design plus the Model viewers' meshes only (today's reading), or must the app validate imported 3D models too (the glTF site import has no check, DXF/IFC give it nothing to run on)?
2. Should two walls that overlap as solids without lying on one line be reported (default proposed: yes, with the shared area)?
3. Which mesh faults must the Model viewer's check name: holes (open edges), inverted normals, non-manifold edges, a separate stray part? Curated roofs are single open surfaces, so each needs a rule for what counts as invalid.
4. Should the design check and the mesh check be one list, since they found different things in the same design (section 4, S4)?

## 8. Limits

Development server, headless Chromium, desktop and tablet (phone look only), synthetic designs; no production, native or hardware claim; Jev review is pending and this is not an approval. The journey proves that the findings the check makes are the right ones with the right numbers, after a reload, and that the repair silences them; it does not prove the check finds every overlap (section 3 shows it does not). "Enclosed" still means a tag inside a closed space of the wall footprints.
The pin is the newest commit that changed any file the row lists: `8649b7593` changed `Studio.tsx` (failure text routing, Z-08); the check, its test and its panel last changed at `e835f93e0` (Q-05). Expiry on the committed tip is in `expiry/` and in the delivery message.

Pin: Code commit `8649b75933fc5be60f3622c17165540404c6fa94`. Code: `src/studio/architect/modelCheck.ts`; `src/studio/architect/modelCheck.test.ts`; `src/studio/ModelCheckPanel.tsx`; `src/studio/Studio.tsx`. Re-proof: proof/growth/2026-11-09-q04-model-geometry-analysis/README.md.
