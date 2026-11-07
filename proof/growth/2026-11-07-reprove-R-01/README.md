# R-01 re-proof on the batched 3D change tip (wk-r14, 2026-11-07)

Row: **R-01 Orbit, pan, zoom and fit** (verified; "Model remains reachable at different scales and aspect ratios.").

Why: `node scripts/proof-expiry.mjs --register` lists R-01 as expired ("changed since c4e1208f: src/studio/architect/Architect3D.tsx"). The change is intended: batched fix (a) of `proof/growth/2026-11-07-fix-3d-batch`
(commit `74a91d746`, one line: `material.clipShadows = true` where the section planes are given to the solids' materials, so a section no longer leaves the shadow of what it removed). No other file the row lists changed.

Result: **PASS** at desktop 1280x800 and tablet 834x1112: 8 walks, 138 checks (69 per size), 48 captures, 0 browser errors, 0 failed checks. The same step ids and counts as the last pinned run, and the same Tab press counts to reach each canvas
(34, 65, 36, 61 at desktop for the plan trace, the design workspace, the authored design and the Ruffles reconstruction; 34, 64, 36, 61 at tablet).

## What was run

- Code: branch `feature/fix-3d-batch-1107` at `3f564dc7c250249458f7abb65d1c26bbebeca78c`. That is the final fix commit `c21ad2386098b3d462e684c91dfdd114bb8023aa` plus proof-only commits: `git diff c21ad2386 3f564dc7c -- src public` is empty,
  and the evidence records `source.commit` `3f564dc7c` with `source.changes` empty, so every file the row names is byte for byte the fix tip's.
- Setup: my own clone `C:/repos/xray-engine-w-services`, my own dev server 127.0.0.1:8121 (restarted at 09:15 local after the last source change; no source edit and no branch change since), headless Chromium driven by Playwright, real pointer and keyboard events, nothing installed.
- Harness: `browser/r01-orbit-pan-zoom-fit.mjs` and `browser/walk-lib.mjs`, copied unchanged from `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser` (`cmp` identical for both; SHA-256 starts `c994a9152e82d258` and `6a8efe66fd233212`).
  A first launch of the sequence was stopped at once because its logs were being written inside the repository (which the R-03 journey of the same sequence refuses); its outputs were deleted and the whole sequence was run again from a clean tree. The numbers here are from that second, clean run.
- Command: `node proof/growth/2026-11-07-reprove-R-01/browser/r01-orbit-pan-zoom-fit.mjs http://127.0.0.1:8121/`; exit 0 (`run-order.log`: 09:24:47 to 09:32:28, 7 min 41 s); log `browser/run.log`; evidence `browser/r01-orbit-pan-zoom-fit.json`; captures `runs/`.
- Suite the row lists: `src/studio/orbitKeyboard.test.ts`, 8 of 8 (`orbit-keyboard-suite.log`).

## Results

The four models of the row at both sizes: the traced synthetic printed-scale plan, the demonstration design in the Design workspace, the same design as the Authored design in Visualise, and the bundled Ruffles sample reconstruction. Every walk passes all its checks
(opens with the whole model in view; orbit, pan and wheel zoom move it; Fit brings it back after a large pan, a far zoom out and a far zoom in, and after the window changed shape; the canvas is reached with Tab; arrows pan, Shift+arrows orbit, + and - zoom; Home brings it back).
Per walk: plan-trace 18, design-workspace 17, authored-in-visualise 17, ruffles-reconstruction 17 checks at each size.

## What I read

Opened as images: `runs/desktop-1280x800/design-workspace-04-after-fit.png` (the design's roof and walls whole in the canvas after Fit, key buttons and legend in place), `runs/tablet-834x1112/design-workspace-03-model-panned-away.png` (the canvas empty after the keyboard pan, the key hint line shown),
`runs/desktop-1280x800/ruffles-reconstruction-04-after-fit.png` (the Ruffles reconstruction whole in the canvas), `runs/tablet-834x1112/plan-trace-04-after-fit.png` (the traced plan's wireframe whole in the canvas).
Not opened (relied on the harness checks): the other 44 captures.

## Limits

As in the row: development browser at two sizes, one synthetic design, one synthetic plan and the bundled Ruffles sample; no production, native or hardware claim; Jev review is pending and this is not an approval. No expected-red run was made here: this re-proof changes no harness, and the row's earlier reds stand.

Pin: Code commit `c21ad2386098b3d462e684c91dfdd114bb8023aa`. Code: `src/studio/SourceModelViewer.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/orbitKeyboard.test.ts`. Re-proof: proof/growth/2026-11-07-reprove-R-01/README.md.
