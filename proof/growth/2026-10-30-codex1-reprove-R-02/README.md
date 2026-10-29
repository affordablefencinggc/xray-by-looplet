# R-02 current-tip re-proof

## Disposition

The branch's `src/studio/architect/architect.css` change caused the proof-expiry gate to flag R-02 because that row lists the shared stylesheet as code. This re-proof ran the existing browser harness unchanged against current code commit `618394d131c77f08f407de4282e641a8ba9e4096`. No R-02 implementation code was changed in this re-proof.

## Harness and result

The copied harness is byte-for-byte identical to the newest row harness at `proof/growth/2026-10-25-r02-fly-walk/browser/r02-fly-walk.mjs` (SHA-256 `ea23e117a9446cc75906dfe2ce537e62ed85b8e303127a1d2f090cbd788c1a83`). Its copied `verify.mjs` is also unchanged (SHA-256 `57e4797eccfa00cd4c0887ff9c51c249b85f09970f9888146f4e4d0947674bcf`).

Command: `node proof/growth/2026-10-30-codex1-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8136/`

The current-tip run passed 106/106 checks across four walks: Design and Visualise at desktop 1280x800 and tablet 834x1112. It produced 38 PNG captures and reported zero browser errors. `browser/r02-fly-walk.json` records source commit `618394d131c77f08f407de4282e641a8ba9e4096` with no source changes. Checks include movement direction and look, door interactions, refusal of unsupported starts, the Level 1 floor and slab boundary, and the visible walking status.

The copied history verifier passed 11/11 checks against the original pinned proof blobs. That verifier establishes the original evidence package's integrity; the fresh browser run above is the current-tip re-proof.

## Capture review and limits

All 38 new captures were opened and read; see `capture-review.md`. The current journey uses the demonstration design in Design and an authored design in Visualise; it does not exercise the Ruffles reconstruction. Level 1 is selected through the floor picker rather than reached by stairs. Pointer lock is unavailable in headless Chromium, so view turning uses drag. The checks do not establish a verified access route, stair traversal, production behavior, native behavior or construction safety.

## Pin for the chief

Code commit `618394d131c77f08f407de4282e641a8ba9e4096`.

Code: `src/studio/FirstPersonNavigation.ts`, `src/studio/navigationMovement.ts`, `src/studio/walkCollision.ts`, `src/studio/architect/Architect3D.tsx`, `src/studio/architect/ArchitectWalkStart.tsx`, `src/studio/architect/walkLevels.ts`, `src/studio/architect/walkLevels.test.ts`, `src/studio/architect/architect.css`, `src/studio/walkStartPlacement.css`, `src/studio/SourceBuildingViewer.tsx`.

Re-proof: `proof/growth/2026-10-30-codex1-reprove-R-02/README.md`.

## Proposed register action

Keep R-02 verified and ticked. The chief can re-pin the row to code commit `618394d131c77f08f407de4282e641a8ba9e4096` and the current-tip evidence in this package.

