# The roof goes with its walls (a C-08 finding), and C-07's sentence checked on the richer design

Rows C-08 (stays partial) and C-07 (a tick is proposed, the chief decides). The chief's order of 2026-11-06: do not change the selection (selectInRect, architect.test.ts and ArchitectWorkspace.tsx are listed by many ticked rows); build the roof rule where the roof is left behind, in the Transform stage, as a new module; re-run the C-08 journey on that build; and say whether C-07's whole sentence is already demonstrated. Synthetic fixtures only. Jev review is pending and nothing here claims approval.

## The finding

The C-08 richer-design journey showed it (`proof/growth/2026-11-04-c08-richer-design/runs/desktop-1280x800/03-rotated.png`): the plan does not draw a roof, so a rectangle can never take one. A window round a building took its walls, and a move, a turn or a scale left the roof where it was: the walls went out from under it. Nothing in a window selection or in the inspector said so.

## What changed (code commit `5e519492b`, on integration `ed1a88e47`, wave 72)

- New `src/studio/architect/transformCarriedRoofs.ts`. The rule: a wall **stands under** a roof when it is on the roof's level and its midpoint is inside the roof's outline or within the wall's own thickness (and a millimetre) of it. A roof is **carried** when the selection holds **every** wall that stands under it and at least one. A roof with no wall under it is carried by nothing (it stays list-only). A roof the person selected by id goes once. A roof on a hidden layer or on a locked layer is not carried and is returned in `stays` with the name of its layer.
- `transforms.ts`, `sort()`: the carried roofs join what goes, so **move, rotate, scale and copy** all carry them (six lines, one import). A note says each one goes ("Main roof stands over the selected walls, so it moves with them" / "... is copied with them") or stays and why ("... but is on the locked layer "Roofs", so it stays where it is"). The preview lists the roof because it is built from the difference between the design and the draft; Undo restores it because the whole thing is one draft. The selection, `selection.ts`, `ArchitectWorkspace.tsx` and `architect.test.ts` are not touched.
- `richDesign.fixture.ts`: `RICH_ROOF` and three variants (a second building under one widened roof, a roof over nothing, the roof on a hidden or a locked layer).
- Suites to register: `src/studio/architect/transformCarriedRoofs.test.ts` (12 tests) and `src/studio/architect/selectionBatchRich.test.ts` (7 tests).

## The judgement calls, said so that they can be overruled

- **One roof over several buildings** goes only when the selection holds every wall of all of them: moving one wing leaves the roof for the other. The alternative (carry the roof whenever any wall under it goes) would drag a roof off a building that stayed. This is a rule I chose; whether moving one of two buildings under one roof should offer the roof is an owner decision I did not guess.
- **A copy copies the roof** (a new id, the next free name, starts as new work, 12000 mm on): a copied building with no roof would be the same defect again.
- **Scale** moves the roof's corners like the walls'; its eaves, offset and pitches are unchanged, as for a roof selected by id.
- **Hidden and locked roofs stay, with a note**, rather than refusing the whole transform: the person can see why the roof did not come, and the walls still move.
- **Delete is not changed, and is an owner decision.** A window-selected delete of a building leaves its roof in the design (probed: 25 objects selected, 5 walls removed, 1 roof left, not listed). Carrying it would also delete the roof of a person who deletes the walls to redraw them. Not guessed.

## Evidence

- `transformCarriedRoofs.test.ts`, 12 tests, written first with the roof NOT added by id (every window is a real `selectInRect`): move, rotate and scale each put every roof corner where arithmetic written out in the test from the stored corners puts it, keep the walls as before and nothing else of the roof changed, name the roof in the notes and list it in the preview, and leave the design that was transformed untouched; a roof also selected by id goes once; one roof over two buildings (the first building, the second, both); the four outer walls without the partition leave the roof; a roof over nothing stays while the roof over the walls goes; a roof drawn 100 mm inside the wall centrelines is still carried and, with one outer wall left out, still stays; hidden and locked; a row copy; `wallsUnderRoof` and `carriedRoofs` directly (another level, an unknown roof, two corners, a far roof). Red on the code before the change: 9 of the 10 behaviour tests failed (the tenth, "part of the walls leaves the roof", is a guard that passes before and after). 10 of 10 deliberate breaks of the new code caught (any wall instead of every wall; a roof over nothing carried; a wall on the outline not under it; the thickness tolerance shrunk to a millimetre; a hidden roof carried; a locked roof carried; walls of another level carry a roof; carried but not added; a copy that does not copy the roof; roofs never carried). The first run of the breaks missed the thickness tolerance, which the inset test could not see (the partition alone carried the roof); the three-outer-walls assertion was added and the break is now caught.
- `browser/c08-roof-carried.mjs`: the C-08 richer-design journey kept whole (its 25 checks, unchanged) with seven roof checks added, headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer events. The window drag does not take the roof (the status bar says so); for move, rotate and scale the preview lists the roof and says it goes with the walls, the apply puts the roof where arithmetic from its stored corners puts it with nothing else of it changed, and the one Undo puts the whole saved design back byte for byte (apart from the revision counters); a row copy adds one roof, "Main roof 2", 12000 mm on, and leaves the original as it was. Green at `5e519492b`: `browser/c08-roof-carried.json` and `browser/c08-roof-carried.out.txt`, **32 of 32 checks at each size**, no browser errors, 8 captures in `runs/`.
- Expected red, `browser/c08-roof-carried.red.json` and `browser/c08-roof-carried.red.out.txt`: three breaks at both sizes, each caught: roofs never carried (25 of 32 checks held), a roof said to be carried but not added to what goes (28 of 32), a copy that does not copy the roof (31 of 32).
- C-07 on the richer design, `selectionBatchRich.test.ts` (7 tests, unit level): see the next section. 4 of 4 deliberate breaks caught (a hidden layer drawn so a window takes it; a locked object's change never a violation; a batch edit that sets the field on every object of the kind; a deleted wall that leaves the openings it hosts). The first run of these breaks missed two, because the fixture's single building gave the edit nothing to leave alone and the delete test selected the openings itself; a second building outside the window and a delete of the walls alone were added and all four are caught.
- Gates on this tree with the two new suites registered temporarily (the manifest is not in the commits): `node scripts/run-src-tests.mjs` 15 batches, 6,008 tests, 6,007 passed, 0 failed, 1 skipped; `npx tsc --noEmit` clean (no output); `npm run build` exit 0. `node scripts/proof-expiry.mjs --register`: nothing is newly expired by this work (the files changed are listed only by the partial C-08 row).
- Captures are also filed in the library `C:/Users/danie/Pictures/xray/xray/C/C-08/2026-11-06/` (5 green, 2 red; the others are duplicates of earlier ones).

## C-07: is the whole sentence already demonstrated?

The sentence: "Window/crossing selection and batch edits affect intended objects only." Yes, with the not-in-the-sentence items stated as limits. What shows each part:

| Part of the sentence | Where it is shown |
|---|---|
| A window takes what the plan draws wholly inside the rectangle, a crossing what any part of whose drawing touches it | `proof/growth/2026-10-29-selection-batch/` (the browser journey at both sizes, 18 + 18 + 8 + 3 checks each, red on the previous workspace in 8 of 8 runs, 17 of 17 deliberate breaks) and the pinned `selectInRect` assertions in `architect.test.ts`; on the richer design the C-08 journey's window drag takes exactly the 5 walls, 3 openings, slab, 2 polylines, spline, 2 blocks, 2 room tags, 4 dimensions, 2 free dimensions and 2 notes, and `selectionBatchRich.test.ts` pins the same set |
| What is on a hidden layer is not taken by a window, a crossing or Select all | `drawingLayers.test.ts`; and now with a hidden polyline moved inside the window on the richer design (`selectionBatchRich.test.ts`) |
| A locked object can be selected but nothing changes it | `drawingLayers.test.ts`; the C-08 journey's locked check; and now a batch delete that holds a locked polyline is refused naming the layer, with no partial delete |
| A batch edit changes the selected objects and nothing else, and says what it will change first | the 10-29 journey (the preview card "Nothing has changed yet", one Undo); and now, with a second building outside the window, a wall-height edit lists the first building's five walls only and the applied design differs from the old one only by those heights |
| A batch delete lists what depends on the selection | the 10-29 journey; and now a delete of the five walls alone lists the three openings and four dimensions they host and the free dimension attached to them, which nobody selected |

On that evidence I propose C-07 for a tick. The items that are not in the sentence stay as stated limits: roofs are not drawn on the plan, so no rectangle takes one (a roof now goes with the walls in move, rotate, scale and copy; a delete does not carry it); a selection is of one level at a time; the takeoff side and the 3D highlight of a multiple selection are not done; only the fields in `BATCH_FIELDS` can be set for several objects at once. The browser proof of selection itself stays the 10-29 one on the labelled demonstration plus the C-08 window drag on the richer design; the richer-design batch edit and delete are unit level.

## What I ran

`node --experimental-strip-types --test` on the two new suites; the break runners in `node_modules/.cache` (`mutate-roofs.mjs`, `mutate-c07rich.mjs`), outside the repository; `node proof/growth/2026-11-06-c07-roof-carried/browser/c08-roof-carried.mjs http://127.0.0.1:8127/` green and with `--expect-red`, from `C:\repos\xray-engine-w-editor`, with `walk-lib.mjs` and `editor-lib.mjs` unchanged; the three gates.

## What I read

Captures I opened and read: `runs/desktop-1280x800/03-rotated.png` (the building turned 90 degrees with its roof sitting on it, where the C-08 capture showed the roof left behind) and `runs/tablet-834x1112/02-rotate-preview.png` ("18 items will change", up from 17, with "Main roof stands over the selected walls, so it moves with them" under the list). Not opened: the other 6 green captures and the red ones; their numbers are in the result files.

## What I relied on

The arithmetic written out in the tests from the stored corners (not from `transforms.ts`) as the independent reference; `selectInRect` as it is, for what a window takes; the saved design in localStorage as the thing read back; `previewDraft` for what the preview lists.

## Limits

- The selection is untouched, so the roof is not highlighted on the plan and the status bar's count does not mention it; the person learns that the roof will go from the note in the preview and from the 3D view.
- A roof drawn more than a wall's thickness inside the wall centrelines does not claim those walls, so it is not carried by them (outside is fine: the midpoint is then inside the outline).
- Delete is not changed (above).
- The journey ran one design with one roof; two buildings under one roof, a hidden roof, a locked roof and a copy to another level are unit level or not run in the browser.
- The assistant's tools reach the same `transforms.ts` and so carry roofs too; not run through the assistant.

## Self-walk

The journey is the walk: window, preview with the roof in it, apply, read back, Undo, copy, Undo, at both sizes with real clicks. Not walked: a roof on a hidden or locked layer in the browser, two buildings in the browser, a window that holds only part of the walls under a roof in the browser (unit level only), and a design with two levels.

## Proposed wording (the register is not edited here)

- C-08 (stays partial): replace "a window selection does not take a roof, so a moved building leaves its roof behind" with "a roof goes with the walls it stands over when move, rotate, scale or copy applies to a selection that holds every wall under it (one roof over several buildings only when all are selected; not a roof on a hidden or locked layer, which stays and is named; Delete does not carry it)".
- C-07: "Window/crossing selection and batch edits affect intended objects only" proposed for a tick on the evidence above, with the limits stated: roofs are not drawn on the plan (a roof now goes with its walls in move, rotate, scale and copy, not in delete); one level at a time; the takeoff side and the 3D highlight of a multiple selection are not done; only the fields in BATCH_FIELDS are editable together.

Pin: Code commit `5e519492b85765616afac5cfe9cd9164826da15d`. Code: `src/studio/architect/transformCarriedRoofs.ts`; `src/studio/architect/transforms.ts`; `src/studio/architect/richDesign.fixture.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/batchEdit.ts`. Re-proof: proof/growth/2026-11-06-c07-roof-carried/README.md.
