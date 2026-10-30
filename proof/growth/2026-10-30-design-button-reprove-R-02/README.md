# R-02 re-run on the button branch merged with wave 26 (2026-10-30, w-field)

Row: **R-02 Walk and fly navigation** (verified).

Why: the button branch (`feature/review3d-design-button-components`) changes `src/studio/SourceBuildingViewer.tsx`, which this row lists. The
row also lists `src/studio/architect/architect.css`, which wave 26 (integration `9253473d`) changed after the branch's base `b614b730`, so this
run is on the branch merged with `9253473d`: the tree the merge will produce for this row's files.

Result: **PASS** at desktop 1280x800 and tablet 834x1112: 4 walks, 106 checks, 38 captures, 0 browser errors, the same check ids as w-services'
re-run (`proof/growth/2026-10-29-review3d-reprove-R-02`). Navigation suites (FirstPersonNavigation, walkCollision, WalkDoors,
walkStartHeading, walkStartPlacement, walkLevels): 58 of 58 (`tests/navigation-suite.log`).

## What was run

- Code commit `f69c242b`: the button branch (`fc6f8bd1`) with integration `9253473d` merged in (`git merge --no-ff`, no conflicts). Clone
  `C:\repos\xray-engine-w-reprove`; clean source tree (the evidence records `changes` empty); nothing installed; own vite dev server
  127.0.0.1:8137, restarted after the merge and warmed; headless Chromium; real pointer and keyboard input.
- Harness: `browser/r02-fly-walk.mjs`, copied unchanged from `proof/growth/2026-10-25-r02-fly-walk/browser` (the harness of the row's pin, also
  used by `proof/growth/2026-10-30-codex1-reprove-R-02`; it imports walk-lib from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser`).
- Command: `node proof/growth/2026-10-30-design-button-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8137/`; exit 0; log
  `browser/run.log`; evidence `browser/r02-fly-walk.json`.

## Captures

Opened: desktop 13 (walking on Level 1, floor at 3.000 m, the slab edge) and tablet authored-in-visualise 04 (walking in the Authored design in
Visualise, blocked by a wall).

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the button branch merged with wave 26 (w-field; SourceBuildingViewer.tsx changed): PASS in headless Chromium at
desktop 1280x800 and tablet 834x1112, 4 walks, 106 checks, 0 browser errors; navigation suites 58/58. Code commit `f69c242b`. Code:
`src/studio/FirstPersonNavigation.ts`; `src/studio/navigationMovement.ts`; `src/studio/walkCollision.ts`; `src/studio/architect/Architect3D.tsx`;
`src/studio/architect/ArchitectWalkStart.tsx`; `src/studio/architect/walkLevels.ts`; `src/studio/architect/walkLevels.test.ts`;
`src/studio/architect/architect.css`; `src/studio/walkStartPlacement.css`; `src/studio/SourceBuildingViewer.tsx`. Re-proof:
`proof/growth/2026-10-30-design-button-reprove-R-02/README.md`.

## Limits

As in the row. Headless Chromium on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an
approval.
