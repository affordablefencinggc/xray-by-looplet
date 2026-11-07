# R-03 re-proof on the Plan camera fix (wk-r14, 2026-11-07)

Row: **R-03 Section boxes and clipping** (verified; "Clipped geometry and caps reveal intended interior sections.").

Why: the chief asked for the row to be re-proved on the new fix commit (`proof/growth/2026-11-07-fix-plan-camera`). The fix touches `src/studio/SourceModelViewer.tsx` and adds `src/studio/planCameraPose.ts`; neither is in the row's Code list, and
`node scripts/proof-expiry.mjs --register` on the fix commit still lists R-03 as expired only for the earlier batch's files (`ModelSectionControls.tsx`, `Architect3D.tsx`, already re-proved in `proof/growth/2026-11-07-reprove-R-03`). This run shows the row's own harnesses
unchanged and green on the tree that carries the Plan camera fix, so the plan-trace section path (which shares the viewer) is covered too.

Result: **PASS** with the row's own harnesses, copied unchanged, at desktop 1280x800 and tablet 834x1112:
- Cap journey `browser/r03-cap-journey.mjs`: 132 of 132 (66 per size), 34 captures, 0 browser errors (`evidence-green.json`, `browser/journey-green.log`).
- Node-level cap builder `browser/cap-geometry-check.mjs`: 8 of 8 (`geometry-green.json`, `browser/geometry-green.log`).
- Self-walk `browser/self-walk.mjs` (empty, duplicate, huge, reload): 12 of 12 (`evidence-self-walk.json`, `browser/self-walk.log`).
- The 2026-10-29 harness `browser/r03-sections-baseline.mjs`, three models at both sizes: design 10 source identities and 115 caps (`browser/baseline-design.log`), plan 12 and 26 (`browser/baseline-plan.log`), reconstruction 272 and 40 (`browser/baseline-reconstruction.log`).
  The plan baseline is the one that opens the plan-trace viewer, restores a saved section view through the Render page and reloads; it is the path the Plan camera fix touches (`restoreCamera`).

All counts equal the previous re-proof's (`proof/growth/2026-11-07-reprove-R-03`): journey 132 checks with the same ids, the same pass flags and the same detail text (0 of 132 differ), the same four observations (`shadow-of-removed-geometry` 228.0 ground luminance against 228.5 for ground that was always in the sun at desktop, 228.0 against 228.4 at tablet, 2,272 and 1,437 samples;
`legend-covers-canvas` 18.1 and 22.8 percent), the same two self-walk observations (`plane-position-beyond-1e12`, `pageErrors: []`, the field showing -1000000000). 29 of the 34 journey captures are byte-identical to the previous run's; the five that differ (`A2-controls-desktop`, `A2-section-fit-desktop`, `A3-controls-desktop`, `A1-controls-tablet`, `C0-uncut-from-west-tablet`) carry checks
whose flags and numbers are identical, and I did not investigate the byte differences.

## One failed attempt, kept

The first run of the plan baseline in the sequence (`run-order.log`, 13:37:06 to 13:38:55) FAILED: `locator.waitFor: Timeout 90000ms exceeded` waiting for `section.live-wireframe canvas` after "Restore camera in Model" (`browser/baseline-plan-attempt1-restore-timeout.log`; the log holds only the stack, so which size it died on is not recorded).
It was the first plan trace on a dev server started at 13:32 and other chats' workers were running on the machine at the time (load not measured); I did not find a cause in the code. Three further runs of the same command, alone, all passed at both sizes (`browser/baseline-plan.log` 13:55:06 to 13:55:45, `baseline-plan-attempt3.log` to 13:56:26, `baseline-plan-attempt4.log` to 13:57:01). The earlier package of this row recorded a similar one-off boot timeout of the reconstruction baseline at tablet
(`proof/growth/2026-11-05-r03-section-caps/browser/baseline-reconstruction-attempt1-tablet-boot-timeout.log`). I report it as an intermittent cold-start failure, not as proof that none can happen; if it recurs, look at the restore path first.

## What was run

- Code: branch `feature/fix-plan-camera-1107` at `4f0453729ae35839b059e3c7f99b882b815a6efe`, the fix commit `3e01764ae394fc724acb4e91879ae85a30fd92fe` plus two proof-only commits (`git diff 3e01764ae HEAD -- src public` is empty, recorded in `run-order.log`); the journey's evidence records `source.commit` `4f0453729` with `source.changes` empty.
  The journey refuses to start unless the tree is clean outside its package; the harness copies were committed first, and every log of the sequence went outside the repository and was copied in afterwards.
- Setup: my own clone, my own dev server 127.0.0.1:8121 (started at 13:32 local after the last source change; no source edit and no branch change since), headless Chromium driven by Playwright, real pointer and keyboard events, nothing installed.
- Harness (all six copied unchanged from `proof/growth/2026-11-05-r03-section-caps/browser`, `cmp` identical; SHA-256 starts): `r03-cap-journey.mjs` `4e2ab0a86261e4b0`, `journey-geometry.mjs` `60a8bb53f70224b8`, `breaks.mjs` `7685b7a32fc3198e`, `cap-geometry-check.mjs` `cb381fc3f82b0f3a`, `self-walk.mjs` `3b10079d2aa03f04`, `r03-sections-baseline.mjs` `23e7e54a9ec7d063`
  (the same hashes as the previous re-proof). The journey and the self-walk read the fixture `proof/growth/2026-11-05-r03-section-caps/fixture/r03-section-design.json` in place.
- Order and timing (`run-order.log`): journey 13:34:02 to 13:35:20, geometry check and self-walk to 13:36:16, baselines design (to 13:37:06), plan (failed once, see above), reconstruction (to 13:39:52); the R-05, R-01 and R-02 runs follow in the same log; every command exited 0 except the first plan baseline.
- No expected-red run was made here: the seven breaks of the 2026-11-05 package stand and the harness is unchanged.

## What I read

Opened as images: `runs/A4-section-fit-desktop-1280x800.png` (only the notched green slab is left, no grey shadow of the removed walls beside it), `runs/A1-section-fit-tablet-834x1112.png` (the cut room with the door, the walls cut low),
`runs/B1-cap-closeup-door-gap-crop-tablet-834x1112.png` (the door's amber members with the capped wall strips either side of the gap), `runs/C2-cap-around-aperture-crop-desktop-1280x800.png` (the wall face through the aperture, notched where the opening is).
Not opened (relied on the checks, which read the canvas pixels against the independent ray caster): the other 30 captures of the journey and the baseline captures.

## Limits

As in the row: the independent reading covers the authored Design viewer for closed solids; the plan trace and the prepared reconstruction are covered by the unchanged baseline (counts, pixel change, restore); open or non-manifold cuts are uncapped by design; a roof cannot be capped in the authored model (the Roof schema has no thickness);
the viewer will not zoom closer than 4.6 m from its target; headless Chromium at two sizes; no production, native or hardware claim; Jev review is pending and this is not an approval.

Pin: Code commit `3e01764ae394fc724acb4e91879ae85a30fd92fe`. Code: `src/studio/modelSection.ts`; `src/studio/ModelSectionControls.tsx`; `src/studio/architect/Architect3D.tsx`; `src/studio/orbitKeyboard.ts`; `src/studio/architect/lifecycleAppearance.ts`; `src/studio/architect/geometry.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: proof/growth/2026-11-07-plancam-reprove-R-03/README.md.
