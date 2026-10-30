# C-10 re-proof (w-editor): blocks, after the C-11 parameters work

Run date: 2026-10-30 (local).
Code under test: `0bec18396dff4ef2fe70ddece53cc2f4960608ec` on `feature/editor-parameters` (clone C:/repos/xray-engine-w-editor), merged with the integration tip fc71102a1 (wave 37). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (c10.mjs: 86 checks over both sizes, 0 failed, including the DXF read back by ezdxf).

## Why this re-run

C-11 changed `src/studio/architect/model.ts`, which C-10 lists: a design may now hold parameters and constraints (two optional fields beside the block fields, their revisions kept like the blocks'), and `revise` settles a constrained wall first. The row's proof expired; this is the one re-run of it, with the harness unchanged. The harness never makes a parameter; it shows blocks are made, inserted, redefined, exploded and written to and read from DXF as before.

## Harness and evidence

Copied unchanged from the chief's wave 36 re-run, `proof/growth/2026-10-30-wave36-reprove-C-10/browser/c10.mjs` (SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`) and `tests/read_dxf_blocks.py` (`388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e`), with `git show HEAD:<path>`, each compared with cmp: equal. Four scenarios (make, redefine, explode, dxf); the dxf scenario reads the exported file with ezdxf (`python -I tests/read_dxf_blocks.py`): 0 audit errors, the block's ATTDEF, the INSERTs with their ATTRIB values, and the turned INSERT's shapes as ezdxf places them equal the shapes the design draws.

Command: `node proof/growth/2026-10-30-c11-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied afterwards). Console output: `browser/c10.out.txt` (exit 0, "PASS: all checks held"). The exported DXF per size is in `runs/`.

## Comparison with the last run

The evidence JSON equals the wave 36 run's (`2026-10-30-wave36-reprove-C-10/browser/c10.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference.

Captures: none is byte for byte equal to the wave 36 run's, which was taken in another clone on another port. Measured pixel by pixel and opened side by side (desktop 00-make-block-form, tablet 01-block-made): the inspector holds the new closed "Parameters . 0 parameters . 0 constraints" row between the blocks part and Design objects, so the inspector is taller and the page scrolls about 40 to 47 px differently, which moves the plan and the 3D view; the Make a block form (Tick, base point 500 / -1200, NO=1), the selected Block Tick with its NO field, Explode block and the Blocks in this design list read the same; the stable ids differ (random per run). Desktop 05-after-explode differs by 2 pixels and tablet 05 by 16.

## Proposed register wording

C-10 remains verified on code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Blocks behave as before; a design also may hold parameters and constraints (C-11), which this row does not touch.

Pin: Code commit `0bec18396dff4ef2fe70ddece53cc2f4960608ec`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-10-30-c11-reprove-C-10/README.md`. New behaviour: `proof/growth/2026-10-30-c11-parameters/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry; ezdxf is an independent reader, not a CAD application. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
