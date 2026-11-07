# R-02 unchanged-harness evidence on the Plan camera fix (wk-r14, 2026-11-07)

Row: **R-02 Fly and walk-through** (verified, a pricing-rows package row; the chief redoes it on the package route with R-07 and R-08, so this is evidence for that, not the row's re-proof record).

Why: `node scripts/proof-expiry.mjs --register` on the fix commit (`proof/growth/2026-11-07-fix-plan-camera`) lists R-02 as expired, for `src/studio/architect/Architect3D.tsx` changed by the earlier batch fix (the section shadow). The Plan camera fix does not touch any file in the row's code list.
This run shows the row's own harness unchanged and green on the tree that carries the fix.

Result: **PASS** with the row's harness, copied unchanged, at desktop 1280x800 and tablet 834x1112: 4 walks (the demonstration design in the Design workspace and the authored design in Visualise, at 2 sizes), 106 checks all passing, 38 captures, 0 browser errors
(`browser/r02-fly-walk.json`, `browser/run.log`, captures `runs/`). Real clicks, real held keys and real drags; the checks read the controller's own telemetry (positions, yaw, the floor walked on, what blocked the walker). Suite the row lists: `src/studio/architect/walkLevels.test.ts`, 9 of 9 (`walk-levels-suite.log`).

Compared with the previous run on the batch tip (`proof/growth/2026-11-07-reprove-R-02`, commit `3f564dc7c`): the same 106 step ids with the same pass flags (106 of 106). The step texts, which carry measured numbers, are identical in 81 of 106; the rest differ only in held-key and timing dependent numbers
(for example "moved 0.892 m" against "0.9 m" for a held D key, a box area 161,896 against 164,728 after a held W). 16 of 38 captures are byte-identical to the previous run's. I did not investigate the byte differences.

## What was run

- Code: branch `feature/fix-plan-camera-1107` at `4f0453729ae35839b059e3c7f99b882b815a6efe`, the fix commit `3e01764ae394fc724acb4e91879ae85a30fd92fe` plus two proof-only commits (`git diff 3e01764ae HEAD -- src public` is empty, recorded in `run-order.log`); the evidence records `source.commit` `4f0453729` with `source.changes` empty.
- Setup: my own clone, my own dev server 127.0.0.1:8121 (started 13:32 local after the last source change), headless Chromium driven by Playwright, real clicks, real held keys and real drags, nothing installed.
- Harness: `browser/r02-fly-walk.mjs`, copied unchanged from `proof/growth/2026-10-25-r02-fly-walk/browser` (`cmp` identical; SHA-256 starts `ea23e117a9446cc7`, the same as the previous re-proof); it imports `walk-lib.mjs` from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser`, which is unchanged.
- Command: `node proof/growth/2026-11-07-plancam-reprove-R-02/browser/r02-fly-walk.mjs http://127.0.0.1:8121/`; exit 0 (`run-order.log`: 13:50:54 to 13:54:54, 4 min); logs went outside the repository while the sequence ran and were copied in afterwards.

## What I read

Opened as images: `runs/desktop-1280x800/05-blocked-by-the-west-wall.png` (Walk-through active, "Walking on Ground, floor at 0.000 m", the controls hint and the lifecycle legend), `runs/tablet-834x1112/10-through-the-door.png` (walking on Ground, the same panel layout at tablet width),
`runs/desktop-1280x800/03-walk-start-picker.png` (the "Pick your walkthrough starting point" dialog with the floor list, the plan and its instructions). Not opened (relied on the harness checks, which read the controller's own telemetry): the other 35 captures.

## Limits

As in the row: development browser at two sizes, the demonstration design and the authored design in Visualise; headless Chromium with mouse and keyboard events, no real finger; no production, native or hardware claim; Jev review is pending and this is not an approval.
No expected-red run was made here: the harness is unchanged and the row's eight earlier reds stand.

Pin: Code commit `3e01764ae394fc724acb4e91879ae85a30fd92fe`. Code: `src/studio/FirstPersonNavigation.ts`; `src/studio/navigationMovement.ts`; `src/studio/walkCollision.ts`; `src/studio/architect/Architect3D.tsx`; `src/studio/architect/ArchitectWalkStart.tsx`; `src/studio/architect/walkLevels.ts`; `src/studio/architect/walkLevels.test.ts`; `src/studio/architect/architect.css`; `src/studio/walkStartPlacement.css`; `src/studio/SourceBuildingViewer.tsx`. Re-proof: proof/growth/2026-11-07-plancam-reprove-R-02/README.md.
