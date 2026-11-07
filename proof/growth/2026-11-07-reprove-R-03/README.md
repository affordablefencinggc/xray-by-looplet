# R-03 re-proof on the batched 3D change tip (wk-r14, 2026-11-07)

Row: **R-03 Section boxes and clipping** (verified; "Clipped geometry and caps reveal intended interior sections.").

Why: `node scripts/proof-expiry.mjs --register` lists R-03 as expired ("changed since 509caae6: src/studio/ModelSectionControls.tsx, src/studio/architect/Architect3D.tsx"). Both changes are the intended batch of `proof/growth/2026-11-07-fix-3d-batch`:
fix (a) `Architect3D.tsx` (`material.clipShadows = true`: a section no longer leaves the shadow of the walls it removed), fix (b) `ModelSectionControls.tsx` plus the new `sectionPlaneInput.ts` (a plane position past 1e12 now says so in plain words and leaves the cut as it was).
These are the two observations the 2026-11-05 package left unfixed.

Result: **PASS** with the row's own harnesses, copied unchanged, at desktop 1280x800 and tablet 834x1112:
- Cap journey `browser/r03-cap-journey.mjs`: 132 of 132 (66 per size), 34 captures, 0 browser errors (`evidence-green.json`, `browser/journey-green.log`).
- Node-level cap builder `browser/cap-geometry-check.mjs`: 8 of 8 (`geometry-green.json`, `browser/geometry-green.log`).
- Self-walk `browser/self-walk.mjs` (empty, duplicate, huge, reload): 12 of 12 (`evidence-self-walk.json`, `browser/self-walk.log`).
- The earlier 2026-10-29 harness `browser/r03-sections-baseline.mjs`, three models at both sizes: design 10 source identities and 115 caps, plan 12 and 26, reconstruction 272 and 40 (`browser/baseline-design.log`, `-plan.log`, `-reconstruction.log`); every figure equals the last pinned run.
All counts equal the 2026-11-05 package's (66 per size, 8 of 8, 12 of 12, 10/12/272 identities, 115/26/40 caps).

## What changed in the readings

The journey's own observation `shadow-of-removed-geometry` (stage A4, plane at -0.075 m, ground the cut design leaves in the sun but the uncut design shades) now reads **228.0** at both sizes (2,272 samples at desktop, 1,437 at tablet) against 228.5 and 228.4 for ground that was always in the sun.
On the unfixed source the same observation read 209.6 (`proof/growth/2026-11-05-r03-section-caps/evidence-green.json`). So the ORIGINAL harness, unchanged, independently confirms fix (a). The other observation, `legend-covers-canvas` (18.1 percent at desktop, 22.8 percent at tablet), is unchanged and not part of the batch.
The self-walk's own observation `plane-position-beyond-1e12` (it types 10000000000000 into the Section plane position field) now records `pageErrors: []` at both sizes, the field still showing -1000000000 and the canvas keeping the last valid cut; in the 2026-11-05 package it recorded the uncaught
`Invalid model section plane` (`proof/growth/2026-11-05-r03-section-caps/evidence-self-walk.json`). So the original harnesses, unchanged, confirm both fixes. The sentence the person sees is covered by the batch's own journey (`proof/growth/2026-11-07-fix-3d-batch/browser/plane-limit-journey.mjs`, 20 of 20).

## What was run

- Code: branch `feature/fix-3d-batch-1107` at `3f564dc7c250249458f7abb65d1c26bbebeca78c`, the final fix commit `c21ad2386098b3d462e684c91dfdd114bb8023aa` plus proof-only commits (`git diff c21ad2386 3f564dc7c -- src public` is empty); the journey's evidence records `source.commit` `3f564dc7c` with `source.changes` empty.
  The journey refuses to start unless the tree is clean outside its package; it started (the first launch of this sequence did not: its logs were inside the repository. Those outputs were deleted and the sequence run again from a clean tree; these numbers are from the second run).
- Setup: my own clone, my own dev server 127.0.0.1:8121 (restarted at 09:15 local after the last source change), headless Chromium driven by Playwright, real pointer and keyboard events, nothing installed.
- Harness (all six copied unchanged from `proof/growth/2026-11-05-r03-section-caps/browser`, `cmp` identical; SHA-256 starts): `r03-cap-journey.mjs` `4e2ab0a86261e4b0`, `journey-geometry.mjs` `60a8bb53f70224b8`, `breaks.mjs` `7685b7a32fc3198e`, `cap-geometry-check.mjs` `cb381fc3f82b0f3a`, `self-walk.mjs` `3b10079d2aa03f04`, `r03-sections-baseline.mjs` `23e7e54a9ec7d063`
  (the last equals the hash the 2026-11-05 package recorded for the 2026-10-29 harness). The journey and the self-walk read the fixture `proof/growth/2026-11-05-r03-section-caps/fixture/r03-section-design.json` in place.
- Order and timing (`run-order.log`): journey 09:20:45 to 09:21:49, geometry check and self-walk to 09:22:42, baselines design, plan, reconstruction to 09:24:47; every command exited 0.
- No expected-red run was made here (the seven breaks of the 2026-11-05 package stand and the harness is unchanged); the batch's own breaks for the two changed files are in `proof/growth/2026-11-07-fix-3d-batch`.

## What I read

Opened as images: `runs/A4-section-fit-desktop-1280x800.png` (only the notched green slab is left and no grey shadow of the removed walls lies beside it; compare the 2026-11-05 capture of the same stage), `runs/A1-section-fit-tablet-834x1112.png` (the ring cut at 1.0 m with the door and the aperture gaps),
`runs/B1-cap-closeup-door-gap-crop-tablet-834x1112.png` (a light-blue cap strip either side of the door gap and the door's amber members capped), `runs/C2-cap-around-aperture-crop-desktop-1280x800.png` (the box face through the aperture: cap above and below the opening, none across it).
Not opened (relied on the checks, which read the canvas pixels against the independent ray caster): the other 30 captures of the journey and the baseline captures of the plan and reconstruction.

## Limits

As in the row: the independent reading covers the authored Design viewer for closed solids; the plan trace and the prepared reconstruction are covered by the unchanged baseline (counts, pixel change, restore); open or non-manifold cuts are uncapped by design; a roof cannot be capped in the authored model (the Roof schema has no thickness);
the viewer will not zoom closer than 4.6 m from its target; headless Chromium at two sizes; no production, native or hardware claim; Jev review is pending and this is not an approval.

Pin: Code commit `c21ad2386098b3d462e684c91dfdd114bb8023aa`. Code: `src/studio/modelSection.ts`; `src/studio/ModelSectionControls.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/geometry.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: proof/growth/2026-11-07-reprove-R-03/README.md.
