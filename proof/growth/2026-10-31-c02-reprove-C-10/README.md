# C-10 re-proof (w-editor): blocks, after the C-02 spline import

Run date: 2026-10-31 (local).
Code under test: `819fa38f05412c763673ccceac342899c08be60d` on `feature/editor-c01-c02-followups` (clone C:/repos/xray-engine-w-editor), branched from the integration tip 2853862b4 (wave 40). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (86 checks over both sizes, including the DXF read back by ezdxf, 0 failed).

## Why this re-run

The C-02 spline import changed `src/studio/architect/exchange.ts`, which C-10 lists: a SPLINE in a changed or foreign DXF in X-Ray's own form is now read as a spline object instead of pieces, counts in the far-origin move, and a file of splines only is no longer refused. The row's proof expired; this is the one re-run of it, with the harness unchanged. Its DXF write and read go through exchange.ts; the harness imports no SPLINE, so blocks are shown to come back as before.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-30-c11-reprove-C-10/` (git show HEAD:<path>, each compared with cmp: equal). `browser/c10.mjs` (SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`); `tests/read_dxf_blocks.py` (SHA-256 `388b9f4e93635e39bf4c0145f0d44be1fa7a47f6ddb8c5ca1e6002ce6b305e9e`). Four scenarios (make, redefine, explode, dxf); the dxf scenario reads the exported file with ezdxf (python -I tests/read_dxf_blocks.py): 0 audit errors, the block's ATTDEF, the INSERTs with their ATTRIB values, and the turned INSERT's shapes as ezdxf places them equal the shapes the design draws.

Commands (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each run): `node proof/growth/2026-10-31-c02-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/`. Console output in `browser/` (exit 0, a PASS line each).

## Comparison with the last run

Each evidence JSON equals the previous run's (`proof/growth/2026-10-30-c11-reprove-C-10/browser/`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference. Captures: 5 of 14 captures are byte for byte equal to the previous run's; the others differ by at most 600 pixels each, measured pixel by pixel (scattered anti-aliasing and the inspector's random stable-id line). I opened desktop 06-block-read-from-file (the file's blocks read back: the plan with the Tick instances drawn and Design settings in the inspector, as before).

## Proposed register wording

C-10 remains verified on code commit `819fa38f05412c763673ccceac342899c08be60d`. Blocks behave as before; a changed drawing also reads an X-Ray-form spline as a spline (C-02), which this row does not touch.

Pin: Code commit `819fa38f05412c763673ccceac342899c08be60d`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-10-31-c02-reprove-C-10/README.md`. New behaviour: `proof/growth/2026-10-31-c02-spline-import/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
