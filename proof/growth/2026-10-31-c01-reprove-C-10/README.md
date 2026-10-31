# C-10 re-proof (w-editor): blocks, after the C-01 polyline mark

Run date: 2026-10-31 (local).
Code under test: `851011648d73c5cbccfd645a1253918720a965af` on `feature/editor-c01-polyline-mark` (clone C:/repos/xray-engine-w-editor), branched from the spline wave and merged with the integration tip a027921f6 (wave 41). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (86 checks over both sizes, including the DXF read back by ezdxf, 0 failed).

## Why this re-run

The C-01 polyline mark changed `src/studio/architect/exchange.ts`, which C-10 lists: the LWPOLYLINEs X-Ray writes for its own polylines carry a mark (and the file an APPID table entry), a changed or foreign drawing reads back as polylines only the marked ones (every other LWPOLYLINE is still read as lines), and a polyline counts in the far-origin move and the no-geometry guard. The row's proof expired; this is the one re-run of it, with the harness unchanged. Its DXF write and read go through exchange.ts; the harness has no polyline of its own to mark, so blocks are shown to come back as before.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c02-reprove-C-10/` (git show HEAD:<path>, each compared with cmp: equal). `browser/c10.mjs` (SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`); `tests/read_dxf_blocks.py` (SHA-256 `388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e`). Four scenarios (make, redefine, explode, dxf); the dxf scenario reads the exported file with ezdxf (python -I tests/read_dxf_blocks.py): 0 audit errors, the block's ATTDEF, the INSERTs with their ATTRIB values, and the turned INSERT's shapes as ezdxf places them equal the shapes the design draws.

Commands (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each run): `node proof/growth/2026-10-31-c01-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/`. Console output in `browser/` (exit 0, a PASS line each).

## Comparison with the last run

Each evidence JSON equals the previous run's (`proof/growth/2026-10-31-c02-reprove-C-10/browser/`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference. Captures: 4 of 14 captures are byte for byte equal to the previous run's (the spline wave's); the others differ by at most 600 pixels each, measured pixel by pixel (scattered anti-aliasing and the inspector's random stable-id line). I opened tablet 01-block-made (the block Tick selected with its NO field, Explode block and the Blocks in this design list, as before).

## Proposed register wording

C-10 remains verified on code commit `851011648d73c5cbccfd645a1253918720a965af`. Blocks behave as before; a changed drawing also reads X-Ray's marked polylines back as polylines (C-01), which this row does not touch.

Pin: Code commit `851011648d73c5cbccfd645a1253918720a965af`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-10-31-c01-reprove-C-10/README.md`. New behaviour: `proof/growth/2026-10-31-c01-polyline-mark/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
