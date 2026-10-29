# R-02 re-proof at the R lane merge of wave 12 (2026-10-29, w-services)

Row: **R-02 Walk and fly navigation** (verified).

Why: `src/studio/SourceBuildingViewer.tsx`, which this row lists, changed after its last pin `3cdee0ab`: R-07 (`6d2345244`) and the
designed-model PNG footer (`1d8b7ab31`). `node scripts/proof-expiry.mjs` reported R-02 expired. No other file the row lists changed.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 4 walks, 106 checks, 38 captures, 0 browser errors.

## What was run

- Code commit `1d8b7ab31`, the same tree, server and browser as the R-01 re-proof
  (proof/growth/2026-10-29-review3d-reprove-R-01/README.md). Clean source tree.
- Harness: `browser/r02-fly-walk.mjs`, copied unchanged from proof/growth/2026-10-25-r02-fly-walk/browser (it loads walk-lib from the R-01
  package of 2026-10-25).
- Command: `node proof/growth/2026-10-29-review3d-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8131/`; exit 0; log
  `browser/run.log`; evidence `browser/r02-fly-walk.json`.
- Suites: FirstPersonNavigation, walkCollision, WalkDoors, walkStartHeading, walkStartPlacement and walkLevels tests, 58 of 58
  (`tests/navigation-suite.log`).

## Results

At both sizes: the demonstration design in the Design workspace, 44 of 44 checks (Fly started by its button, W toward the model and S back,
A and D opposite, Space up, drag turns and turns back; Walk-through picker names the Ground floor and the 1.65 m eye height, W walks forward
until the west wall blocks it without creeping, a start outside the slab and one inside a wall are refused in words, the window wall and the
closed door block, E opens the door and the walk goes through it, Level 1 is offered only once its slab exists and is walked with All levels
in 3D); and the Authored design in Visualise, 9 of 9 (fly, picker, walk, blocked).

## Captures

38 in `runs/`; opened: desktop 03 (picker with Ground, elevation 0.00 m), 05 (walking on Ground, blocked), 06 (start refused: "This walking
start has no clear, supported landing. Choose another start."), 09 (door open, Close door E), 12 (picker offers Level 1 only, with the note
that Ground is not in the 3D view), authored-in-visualise 04 (walking); tablet 04 (walking started), 08 (closed door, Open door E) and 14
(Level 1 slab selected with All levels in 3D; the canvas is below the fold in this capture, as in the original package).

## Proposed register text (append to the row)

Code commit `1d8b7ab31`. Code: `src/studio/FirstPersonNavigation.ts`; `src/studio/navigationMovement.ts`; `src/studio/walkCollision.ts`;
`src/studio/architect/Architect3D.tsx`; `src/studio/architect/ArchitectWalkStart.tsx`; `src/studio/architect/walkLevels.ts`;
`src/studio/architect/walkLevels.test.ts`; `src/studio/architect/architect.css`; `src/studio/walkStartPlacement.css`;
`src/studio/SourceBuildingViewer.tsx`. Re-proof: `proof/growth/2026-10-29-review3d-reprove-R-02/README.md`.

## Limits

As in the row (the Ruffles reconstruction is not walked: it has no supported floor elevations). Headless browser on a development server. No
production, native, hardware or customer-data claim. Jev review pending; not an approval.
