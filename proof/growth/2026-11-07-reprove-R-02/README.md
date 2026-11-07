# R-02 re-proof on the batched 3D change tip (wk-r14, 2026-11-07)

Row: **R-02 Walk and fly navigation** (verified; "Movement direction, collision and floor levels match visible controls.").

Why: `node scripts/proof-expiry.mjs --register` lists R-02 as expired ("changed since c4e1208f: src/studio/architect/Architect3D.tsx"). The change is intended: batched fix (a) of `proof/growth/2026-11-07-fix-3d-batch`
(commit `74a91d746`, one line: `material.clipShadows = true` in the section clipping statement). It touches no walking code. No other file the row lists changed.

Result: **PASS** at desktop 1280x800 and tablet 834x1112: 4 walks, 106 of 106 checks (44 and 9 per size), 38 captures, 0 browser errors, 0 failed checks: the same counts as the last pinned run (`proof/growth/2026-11-01-i05-wave51-reprove-R-02`).

## What was run

- Code: branch `feature/fix-3d-batch-1107` at `3f564dc7c250249458f7abb65d1c26bbebeca78c`, which is the final fix commit `c21ad2386098b3d462e684c91dfdd114bb8023aa` plus proof-only commits (`git diff c21ad2386 3f564dc7c -- src public` is empty); the evidence records `source.commit` `3f564dc7c` with `source.changes` empty.
- Setup: my own clone `C:/repos/xray-engine-w-services`, my own dev server 127.0.0.1:8121 (restarted at 09:15 local after the last source change), headless Chromium driven by Playwright, real clicks, real held keys and real drags, nothing installed.
- Harness: `browser/r02-fly-walk.mjs`, copied unchanged from `proof/growth/2026-10-25-r02-fly-walk/browser` (`cmp` identical; SHA-256 starts `ea23e117a9446cc7`); it imports `walk-lib.mjs` from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser`, which is unchanged.
  The sequence of re-proof runs was launched twice: the first launch was stopped at once (its logs were inside the repository, which the R-03 journey of the same sequence refuses) and its outputs deleted; these numbers are from the second, clean run.
- Command: `node proof/growth/2026-11-07-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8121/`; exit 0 (`run-order.log`: 09:32:28 to 09:36:26, 3 min 58 s); log `browser/run.log`; evidence `browser/r02-fly-walk.json`; captures `runs/`.
- Suite the row lists: `src/studio/architect/walkLevels.test.ts`, 9 of 9 (`walk-levels-suite.log`).

## What I read

Opened as images: `runs/desktop-1280x800/05-blocked-by-the-west-wall.png` (Walk-through active, "Walking on Ground, floor at 0.000 m", the controls hint and the lifecycle legend), `runs/tablet-834x1112/10-through-the-door.png` (walking on Ground, the same panel layout at tablet width),
`runs/desktop-1280x800/03-walk-start-picker.png` (the "Pick your walkthrough starting point" dialog with the floor list, the plan and its instructions). Not opened (relied on the harness checks, which read the controller's own telemetry): the other 35 captures.

## Limits

As in the row: development browser at two sizes, the demonstration design and the authored design in Visualise; headless Chromium with mouse and keyboard events, no real finger; no production, native or hardware claim; Jev review is pending and this is not an approval.
No expected-red run was made here: the harness is unchanged and the row's eight earlier reds stand.

Pin: Code commit `c21ad2386098b3d462e684c91dfdd114bb8023aa`. Code: `src/studio/FirstPersonNavigation.ts`; `src/studio/navigationMovement.ts`; `src/studio/walkCollision.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/ArchitectWalkStart.tsx`; `src/studio/architect/walkLevels.ts`; `src/studio/architect/walkLevels.test.ts`; `src/studio/architect/architect.css`; `src/studio/walkStartPlacement.css`; `src/studio/SourceBuildingViewer.tsx`. Re-proof: proof/growth/2026-11-07-reprove-R-02/README.md.
