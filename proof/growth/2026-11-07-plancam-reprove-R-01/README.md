# R-01 unchanged-harness evidence on the Plan camera fix (wk-r14, 2026-11-07)

Row: **R-01 Orbit, pan, zoom and fit** (verified, a pricing-rows package row; the chief redoes it on the package route with R-07 and R-08, so this is evidence for that, not the row's re-proof record).

Why: `node scripts/proof-expiry.mjs --register` on the fix commit (`proof/growth/2026-11-07-fix-plan-camera`) lists R-01 as expired; its rows.mjs code list names `src/studio/SourceModelViewer.tsx`, which the fix changes (nine lines: the Plan pose and the restore), and `src/studio/architect/Architect3D.tsx` (changed earlier by the batch fix).

Result: **PASS** with the row's harness, copied unchanged, at desktop 1280x800 and tablet 834x1112: 8 walks (4 models at 2 sizes), 138 checks all passing, 48 captures, 0 browser errors (`browser/r01-orbit-pan-zoom-fit.json`, `browser/run.log`, captures `runs/`).
The four models: the traced synthetic printed-scale plan, the demonstration design in the Design workspace, the same design as the Authored design in Visualise, and the bundled Ruffles sample reconstruction. Every walk passes all its checks (opens with the whole model in view; orbit, pan and wheel zoom move it; Fit brings it back after a large pan, a far zoom out and a far zoom in, and after the window changed shape;
the canvas is reached with Tab; arrows pan, Shift+arrows orbit, + and - zoom; Home brings it back). Per walk: plan-trace 18, design-workspace 17, authored-in-visualise 17, ruffles-reconstruction 17 checks at each size.
Suite the row lists: `src/studio/orbitKeyboard.test.ts`, 8 of 8 (`orbit-keyboard-suite.log`).

Compared with the previous run on the batch tip (`proof/growth/2026-11-07-reprove-R-01`, commit `3f564dc7c`): the same 138 step ids with the same pass flags (138 of 138). The step texts, which carry measured numbers, are identical in 107 of 138; the rest differ only in drag and timing dependent numbers (for example a model's box edge 1 pixel apart,
an image hash after a drag, a wheel-zoom box area 131,769 against 131,406). 20 of 48 captures are byte-identical to the previous run's. I did not investigate the byte differences.
This harness does not press the Plan pill (it walks the default view); the Plan view's own behaviour is proved by the fix's journey (`proof/growth/2026-11-07-fix-plan-camera`), not here.

## What was run

- Code: branch `feature/fix-plan-camera-1107` at `4f0453729ae35839b059e3c7f99b882b815a6efe`, the fix commit `3e01764ae394fc724acb4e91879ae85a30fd92fe` plus two proof-only commits (`git diff 3e01764ae HEAD -- src public` is empty, recorded in `run-order.log`); the evidence records `source.commit` `4f0453729` with `source.changes` empty.
- Setup: my own clone, my own dev server 127.0.0.1:8121 (started 13:32 local after the last source change), headless Chromium driven by Playwright, real pointer and keyboard events, nothing installed.
- Harness: `browser/r01-orbit-pan-zoom-fit.mjs` and `browser/walk-lib.mjs`, copied unchanged from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser` (`cmp` identical; SHA-256 starts `c994a9152e82d258` and `6a8efe66fd233212`, the same as the previous re-proof). `walk-lib.mjs` contains non-ASCII text from the original and was left byte for byte as it is.
- Command: `node proof/growth/2026-11-07-plancam-reprove-R-01/browser/r01-orbit-pan-zoom-fit.mjs http://127.0.0.1:8121/`; exit 0 (`run-order.log`: 13:43:15 to 13:50:54, 7 min 39 s); logs went outside the repository while the sequence ran and were copied in afterwards.

## What I read

Opened as images: `runs/desktop-1280x800/design-workspace-04-after-fit.png` (the design's roof and walls whole in the canvas after Fit, key buttons and legend in place), `runs/tablet-834x1112/design-workspace-03-model-panned-away.png` (the canvas empty after the keyboard pan, the key hint line shown),
`runs/desktop-1280x800/ruffles-reconstruction-04-after-fit.png` (the Ruffles reconstruction whole in the canvas), `runs/tablet-834x1112/plan-trace-04-after-fit.png` (the traced plan's wireframe whole in the canvas). Not opened (relied on the harness checks): the other 44 captures.

## Limits

As in the row: development browser at two sizes, one synthetic design, one synthetic plan and the bundled Ruffles sample; no production, native or hardware claim; Jev review is pending and this is not an approval. No expected-red run was made here: the harness is unchanged and the row's earlier reds stand.

Pin: Code commit `3e01764ae394fc724acb4e91879ae85a30fd92fe`. Code: `src/studio/SourceModelViewer.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/orbitKeyboard.test.ts`. Re-proof: proof/growth/2026-11-07-plancam-reprove-R-01/README.md.
