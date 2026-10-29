# R-03 Section boxes and clipping: re-run on current integration (w-services, 2026-10-29)

Acceptance: "Clipped geometry and caps reveal intended interior sections."

Base: integration e36bd114, branch `feature/review3d-rows`; no product source change on the branch at the time of the runs (source identical to
e36bd114). The feature is codex-b's Topic 3 work (`src/studio/modelSection.ts`, `src/studio/ModelSectionControls.tsx` and the three viewers),
merged in b38cd18c. The harness `browser/r03-sections.mjs` is codex-b's (proof/growth/2026-10-28-r03-sections), unchanged; outputs go here.

## Runs

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131.
`node browser/r03-sections.mjs http://127.0.0.1:8131/ --model=plan|reconstruction|design`, and `--expect-red` for the plan.

- plan trace (synthetic printed-scale plan): 12 source identities, numeric and pointer section edits, keyboard range operation, 26 cap
  surfaces, section restored after saved-view navigation and reload. PASS at both sizes (`browser/green-plan.log`).
- prepared reconstruction (Ruffles): 272 identities, 40 caps, restored after navigation and reload. PASS at both sizes.
- authored design (demonstration): 10 identities, 115 caps, restored after viewer remount and reload. PASS at both sizes.
- expected red (plan, section controls hidden): fails as expected at both sizes (`browser/red-plan.log`, `runs-red/`).

Captures read: all 24 under `runs/` and the 2 under `runs-red/`.

## What the captures do and do not show

The harness counts cap surfaces, checks that the clipped model's pixels change and that the object list is unchanged, and that the cut comes
back. In the captures the cut model is visibly shorter on the cut side (the plan's walls and roof stop at the plane), but at the default
camera distance the cap faces are not visually distinct from the wall tops, so "caps reveal intended interior sections" is shown by count and
pixels more than by eye. No close-up of a cap is taken.

## Limits (unchanged)

- Open or non-manifold cuts are left uncapped (the panel says so).
- The authored viewer saves its section per project revision, not in the shared camera snapshot.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131: plan, reconstruction and design all PASS at both sizes (`browser/green-*.log`: 12, 272 and 10 source
identities; 26, 40 and 115 caps; restored after navigation or remount and reload). The 24 captures in `runs/` came out byte-identical to
the committed ones and were read again.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. plan, reconstruction and design all PASS at both sizes (`browser/green-*.log`: 12, 272 and 10 source identities; 26, 40 and 115
caps; restored after navigation or remount and reload). The design captures changed with wave 12's Design workspace (its 3D view now sits under
the plan); all were read again.

## Proposed register wording (R-03)

partial. "Section box (six faces) and an independent clipping plane, set by number, range handle and keyboard, on the automatic plan trace,
the prepared reconstruction and the authored design, at desktop 1280x800 and tablet 834x1112; closed meshes get cap surfaces (26, 40 and
115 on the three models); the object list is unchanged by a cut; the cut is restored after navigation, remount and reload. Re-run at
1d8b7ab31: proof/growth/2026-10-29-review3d-R-03/README.md. Remaining: open or non-manifold cuts are uncapped; caps are shown by
count and pixel change, not yet by a close-up capture."
