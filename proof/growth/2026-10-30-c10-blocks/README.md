# C-10 blocks (w-editor): define from a selection, insert with attributes, redefine, explode, DXF blocks

Run date: 2026-10-30 (local).
Code commit: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip `ec38ebd80` (wave 34). The browser runs recorded a clean source tree and 0 browser errors. Nothing under engine/python changed. Nothing was installed.
Register row: C-10 "Definition update changes intended instances without broken attributes" (gap).
Result: PASS. Browser journey 86 checks at desktop 1280x800 and tablet 834x1112; 16 deliberate breaks at both sizes, every one caught. Unit and integration suites 35 tests; 54 deliberate breaks, every one caught.

## What was built

A design may hold block definitions (a name, drawn shapes measured from a base point, up to ten attributes with a default each) and block instances (a place on a level, a turn in degrees, one scale, and a value of its own for any attribute). Both are optional fields of the design with one rule each, like `sheetReferences` (`src/studio/architect/blockSchema.ts`, `model.ts`).

- Make a block: in the right-hand inspector, with drawn shapes selected (reference lines, circles, arcs, polylines, splines), "Make a block of N shapes": name, base point (starts at the shapes' centre), attributes typed as `NO=1, REV`, "Keep the original shapes". By default the shapes become one instance at the base point. Walls, openings, slabs, room tags and the like are refused with a sentence naming them; so are a repeated or blank name, a bad or repeated tag, and shapes on two levels.
- Insert: "Insert at X mm / Y mm / Turn degrees / Scale", then "Insert" beside the block. The new instance is selected.
- Attributes: a selected instance's inspector offers one field per attribute, showing the block's default until the instance is given a value of its own; the plan draws each value as text under the instance.
- Redefine: select other shapes, type the attributes (blank keeps the block's own), "Redefine from selection": every instance follows, keeps its own value for every tag that remains and shows a new tag's default. The instances are selected afterwards. Undo names the step "change block definitions".
- Explode: "Explode block" turns the instance into its drawn shapes at its place, turn and scale (new identities, same level and layer); the inspector says the attribute values were not kept.
- Delete a block: refused while any instance uses it ("2 instances use the block Tick: explode or delete them first.").
- An instance is a drawn, selectable, movable, turnable, scalable, copyable, layered object like a polyline: Design objects list, window and click selection, Move/Rotate/Scale/Copy, Delete, hidden and locked layers, the plan's extent, Undo and Redo wording ("add block", "edit block", "remove block", "change block definitions").
- Issues: an issue freezes the definitions and instances (stored only when the design has any); a re-created earlier issue draws the blocks it was issued with; the revision delta lists block instances and definitions added, removed and changed in a sentence each; the issued-versus-model check counts them.
- DXF out: each definition is a BLOCK (shapes on layer 0 in block space with y mirrored as every other entity, an ATTDEF per attribute), each instance an INSERT with its place, one scale, its turn in the file's opposite sense and an ATTRIB per attribute value; block names are made safe for CAD and kept apart without regard to case. The BLOCKS section is covered by the embedded design's hash, so a block edited in CAD is not mistaken for X-Ray's own design.
- DXF in: an unchanged file restores the design with its blocks exactly. A changed file (or another program's) is read with its BLOCKs and INSERTs as definitions and instances, with the ATTRIB values (read by a reader of our own, because the DXF parser drops them). Left out and named: an INSERT with different scales in x and y, a mirrored one, one of a block the file does not define, a block inside a block, a bulged polyline or a non-shape entity inside a block.
- Conversion reports: IFC says block instances are not carried; DXF says they are kept as BLOCK and INSERT; DWG says whether the translator keeps them has not been checked.

## Limits (what C-10 does not do)

- No nested blocks; a block holds drafted shapes only (lines, circles, arcs, polylines, splines), not walls, openings, text or dimensions.
- One scale per instance (no mirrored or unevenly scaled instance); an INSERT like that in a file is named and left out.
- Insertion is by typed place, turn and scale; there is no click-to-place on the plan and no block library shared between designs.
- An attribute is a plain text value drawn under the instance (fixed text height and spacing); no attribute prompts, visibility flags or formatting. The ATTDEF text sits below the block's base point.
- The DXF blocks were read by ezdxf, not by a CAD application; whether the desktop DWG translator keeps them as blocks was not checked.
- An exploded instance loses its attribute values (said in the inspector).
- Headless development-browser proof on synthetic geometry; no production, native or hardware claim. Jev review is pending and nothing here claims approval.

## Evidence

All commands from the clone, against its own vite dev server on port 8127, headless Chromium.

1. Unit and integration suites (new, to be registered in `scripts/src-test-files.json`): `src/studio/architect/blocks.test.ts` (11 tests), `blocksIntegration.test.ts` (10), `blocksIssues.test.ts` (6), `dxfBlocks.test.ts` (8) = 35 tests, with the existing ones around them green. Gates in `tests/run-log.txt` and `tests/gates/`: architect suites 715 pass 0 fail; `node scripts/run-src-tests.mjs` with the four suites added to the manifest for the run (put back from HEAD afterwards): 14 batches, 5758 tests, 5757 pass, 0 fail, 1 skipped (the existing "real Python bridge" test); `tsc --noEmit` exit 0, no output; `npm run build` exit 0 (`.vercel` removed); planning suites 34 pass; `scripts/proof-expiry.mjs --register` exit 0.
2. Red first against the previous code (`tests/prior-code-check.mjs ec38ebd80`, 16 changed source files put back as at the base, the new files and tests kept): 34 of the 35 tests red; the one green is the guard that a design with no blocks compares as having none. Restored: 35 pass, 0 fail.
3. Deliberate breaks (`tests/red-mutations.mjs`): 54 breaks across the geometry, the rules between records, the operations, the places an instance must be known, issues, the delta and the DXF writer and reader; all 54 turn a test red (35 tests green before and after). A first run caught 42 of 54; the 12 survivors showed untested rules (a tag used twice, shapes on two levels, scale range, a level not the design's, an attribute not defined, an exploded instance's layer, the hidden-layer snap view, the definitions part of the issued-versus-model check, an INSERT named as skipped, the preview count, a redefinition leaving its shapes in the drawing); tests were added for each and the second run caught all 54.
4. Browser journey `browser/c10.mjs` (`c10.json`, `c10.out.txt`): four scenarios (make, redefine, explode, dxf) at both sizes with real pointer and keyboard events, 43 checks per size, 86 in all, 0 browser errors, tree clean at the code commit. Red: `c10.red.json`, `c10.red.out.txt`: 16 breaks x 2 sizes = 32 runs, 360 checks; every break fails at least one check at both sizes. The DXF the journey exports is kept in `runs/<size>/architect-design-blocks.dxf` and read by ezdxf 1.4.4 (`tests/read_dxf_blocks.py`, run with `python -I`): 0 audit errors, the BLOCK Tick with its ATTDEF, two INSERTs with their ATTRIB values, and the turned INSERT's shapes as ezdxf itself places them equal the shapes the design draws (rule written out in the journey, y mirrored).
5. Captures in `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (7 per size: 00 make-block form, 01 block made, 02 two instances, 03 redefined, 04 before explode, 05 after explode, 06 block read from a file). I opened and read desktop 00, 01, 02, 03, 04, 05 and 06 and tablet 00, 06 (and, in the run before the final inspector order and notice fixes, tablet 01, 03 and 05).

## What the first captures changed

Looking at the first captures found three real problems, fixed before the evidence above was taken: the Make a block form sat above a selected line's own fields and pushed Start/End X and Y down (the form and the block list now come after the object's own fields and the Delete button; a selected instance's attributes and Explode stay with its own controls); after Redefine the inspector still named the two shapes that had been used up ("2 objects selected", empty selection line), so the instances are now selected; and Undo called a redefinition "remove line and circle", now "change block definitions". One more: Explode's sentence about the values vanished with the instance (found by the journey's own check), so it is kept one step.

## Rows this branch newly expires, and their re-proofs

`tests/newly-expired.txt` (`newly-expired.mjs ec38ebd80`): C-05 and C-06 (model.ts, exchange.ts, drawing.ts, drawingLayers.ts, selection.ts), D-07 (ArchitectInspector.tsx), D-13 (issueHistory.ts), D-15 (annotationDelta.ts, revisionDelta.ts). Each was re-run once with its harness unchanged at the code commit above: `proof/growth/2026-10-30-c10-reprove-C-05`, `-C-06`, `-D-07`, `-D-13`, `-D-15` (README with pin line in each). All pass at both sizes; each evidence JSON equals the previous run's with the volatile parts dropped.

## Proposed register wording

C-10 verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`, with the limits above: a design holds block definitions and instances; a block is made from selected drawn shapes with a base point and attributes, inserted with a place, turn and scale, redefined with every instance following and keeping its own attribute values for the tags that remain, exploded into drawn shapes, and deleted only when unused; an issue freezes blocks and the revision delta and issued-versus-model check see them; the DXF writes and reads BLOCK, ATTDEF, INSERT and ATTRIB (read back by ezdxf), an unchanged file restores exactly and a changed block is read as geometry.

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Proof: `proof/growth/2026-10-30-c10-blocks/README.md`.
