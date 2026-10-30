# C-06 Isolate and Show all layers: the browser journey the row was missing

Row: C-06 Layers and visibility - "Hidden, locked and isolated layers retain correct entity membership." The chief's reason for leaving it partial: the browser journey of the first delivery never pressed Isolate or Show all layers; only unit tests covered them.
Run date: 2026-10-30 (local). Code under test: `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561` on `feature/editor-isolate-snapshots` (clone C:/repos/xray-engine-w-editor), based on the integration tip 7ffa125d3 (wave 28). No source file differed from that tip when the journey ran, and the red run puts back the one file it breaks (the tracked tree was clean after it).
Result: PASS at desktop 1280x800 and tablet 834x1112, 54 journey checks in all (13 and 14 at each size), 0 browser errors; the red run fails both scenarios against their deliberate breaks at both sizes (0 browser errors).

## What the journey does

Headless Chrome, real pointer events and real typing, each scenario in its own browser context from the loaded demonstration design. Both scenarios start the same way: Wall 1 and Wall 2 are picked with real clicks and moved to a new layer Existing with the panel's Move selection (5 objects: the two walls, the window W01 and the two dimensions their walls host), the two room tags are moved to a new layer Rooms, Rooms is locked, and General is the layer drawn on.

- isolate: Isolate is pressed on Existing. Existing is the only layer shown (General and Rooms are hidden); the plan draws all 5 objects of Existing and no other saved object; a click on Wall 1 picks it; a click on the bottom wall and one in the studio pick nothing; a window drag round the whole plan takes "2 walls, 1 opening, 2 dimensions" and nothing of General or Rooms; every saved object record, its layer id included, is byte for byte what it was (the objects are compared as sorted-key JSON text before and after, and the revision rises by one); the layer ids and names are the same; Rooms is still locked and the other two are not; the panel shows Isolate pressed on Existing and Hidden on the other two.
- showall: after that, Show all layers is pressed. Every layer is shown; Rooms is still locked and Existing and General are not; every object record and layer id is what it was before the isolate; the plan draws the same 20 marks it drew before; the panel shows no layer Hidden, Rooms still Locked, and Show all layers disabled; a click on the bottom wall picks a wall again and a window drag takes all 5 walls. Then the pressed Isolate button on its own is pressed again and does the same (every layer shown, Rooms still locked, every object as it was, and the panel says "Every layer is shown.").

## Evidence

Result files: `browser/isolate.json` (green, 54 checks) and `browser/isolate.red.json` (red), console output `browser/isolate.out.txt` and `browser/isolate.red.out.txt`; the helpers are the first delivery's `../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs`.

| Scenario | Checks at each size | Red run: the break it is run against |
|---|---|---|
| isolate | 13 and 13 | Isolate leaves the default layer General shown: 6 of 13 (desktop), 6 of 13 (tablet) checks failed |
| showall | 14 and 14 | Show all layers also unlocks every layer: 3 of 14 (desktop), 3 of 14 (tablet) checks failed |

The breaks (`src/studio/architect/drawingLayers.ts`, each text matching exactly once, put back afterwards): Isolate keeps the default layer General shown; Show all layers also sets every layer unlocked.

## Captures

8 captures in `runs/desktop-1280x800/` and `runs/tablet-834x1112/`; every one was opened and read at both sizes:
- 01-isolated-plan: only the top wall with the window W01 and its 9000 dimension and the right wall with its 6000 dimension are drawn; the rest of the plan (the other walls, the room names, the grid, the section line) is gone; the right-hand Select all of a kind lists walls (2), openings (1) and dimensions (2) only. The 3D view is unchanged (it ignores layers, as the first delivery's limits say).
- 02-isolated-panel: the Layers panel with Isolate pressed on Existing (5 objects, 5 selected), General (13 objects) and Rooms (2 objects) Hidden with Hide pressed, Rooms Locked with Lock pressed, the warning that new objects would go onto the hidden layer General, the message "Only layer "Existing" is shown." and the status bar "Selected: 2 walls, 1 opening, 2 dimensions".
- 03-shown-again-plan: the whole plan is back (every wall, both room names, the grid, the section line and the dimensions) and Select all of a kind lists walls (5), openings (3), slabs (1), roofs (1), grid lines (4), room tags (2), dimensions (4) and section lines (1).
- 04-shown-again-panel: the panel after Show all layers: no layer Hidden, Rooms Locked with Lock pressed, Show all layers disabled, the message "Every layer is shown.", and the status bar "Selected: 5 walls, 3 openings, 1 slab, 4 grid lines, 2 room tags, 4 dimensions, 1 section line" after the window drag.

## Proposed register wording (adds to the first delivery's C-06 text)

C-06 Layers and visibility - State: verified. Isolate and Show all layers are proved in the browser as well as in unit tests: after Isolate on a layer only that layer's objects are drawn and picked (a click elsewhere picks nothing, a window drag round the plan takes only its objects) and every saved object record and layer id is byte for byte unchanged; after Show all layers every layer is back, every mark is drawn and picked again and the locks are as they were; the pressed Isolate button does the same. Proved by a headless Chrome journey at desktop 1280x800 and tablet 834x1112 with real pointer events (54 checks, red run against two deliberate breaks, every capture opened). Code commit `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Proof: `proof/growth/2026-10-30-c06-isolate-show-all/README.md` and `proof/growth/2026-10-30-c06-drawing-layers/README.md`.

## Limits

This is a headless development-browser proof on the loaded demonstration design (synthetic). It makes no production, native or hardware claim. Jev review is pending and nothing here claims approval. The limits of the first delivery stand (the 3D view, the takeoff, quantities and schedules ignore layers; DWG and IFC are not carried). Not run here: the gates (no source file changed in this step; the branch's gates are with the delivery).
