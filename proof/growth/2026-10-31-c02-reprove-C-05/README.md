# C-05 re-proof (w-editor): coordinate systems, after the C-02 spline import

Run date: 2026-10-31 (local).
Code under test: `819fa38f05412c763673ccceac342899c08be60d` on `feature/editor-c01-c02-followups` (clone C:/repos/xray-engine-w-editor), branched from the integration tip 2853862b4 (wave 40). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (92 checks over both sizes, 0 failed).

## Why this re-run

The C-02 spline import changed `src/studio/architect/exchange.ts`, which C-05 lists: a SPLINE in a changed or foreign DXF in X-Ray's own form is now read as a spline object instead of pieces, counts in the far-origin move, and a file of splines only is no longer refused. The row's proof expired; this is the one re-run of it, with the harness unchanged. Its far-origin import goes through the code this change touched (the rebase now also moves splines); the harness imports no SPLINE, so it shows the lines, circles and arcs move exactly as before.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-30-c11-reprove-C-05/` (git show HEAD:<path>, each compared with cmp: equal). `browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`). Three scenarios (readout, export, import): a project origin and a local origin Grid A are set and the cursor on four wall corners reads the same point in the design, the world and Grid A, each checked against arithmetic done in the harness; the DXF is written in world coordinates with Grid A as a UCS and the unchanged file restores the design; a changed file far from the origin is brought back with the project origin set, every object at its world position to a micrometre.

Commands (this clone's own vite dev server on port 8127, headless Chromium, tracked source tree clean, TEMP inside the clone and emptied after each run): `node proof/growth/2026-10-31-c02-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/`. Console output in `browser/` (exit 0, a PASS line each).

## Comparison with the last run

Each evidence JSON equals the previous run's (`proof/growth/2026-10-30-c11-reprove-C-05/browser/`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped: no difference. Captures: all 10 captures are byte for byte equal to the previous run's; the others differ by at most 600 pixels each, measured pixel by pixel (scattered anti-aliasing and the inspector's random stable-id line). None differs, so none needed a fresh look; the previous run's captures were opened at its delivery.

## Proposed register wording

C-05 remains verified on code commit `819fa38f05412c763673ccceac342899c08be60d`. Coordinate systems behave as before; a changed drawing also reads an X-Ray-form spline as a spline (C-02), which this row does not touch.

Pin: Code commit `819fa38f05412c763673ccceac342899c08be60d`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-31-c02-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-31-c02-spline-import/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
