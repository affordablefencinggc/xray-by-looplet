# R-13 Client presentations and approval: re-proof on current integration (w-services, 2026-10-29)

Acceptance: "Viewer comments bind to the exact presented revision."

Base: integration e36bd114, branch `feature/review3d-rows`. The feature is codex-b's Topic 3 work (`src/studio/modelPresentation.ts`,
`src/studio/ModelReviewControls.tsx`), merged in b38cd18c. No product code is changed by this package.

## What this run adds to codex-b's proof (proof/growth/2026-10-28-review-3d-review)

The earlier run showed one half of "bind": a presentation started on the authored model carries its revision, and its comment and typed
decision survive a reload on that revision. It did not show what happens when the model is at a different revision. `browser/r11-r13-review-proof.mjs`
is a copy (URL from the command line, outputs here) that, after the R-11 step has moved the authored model to another revision:

- checks that on the changed revision there is no presentation record and the panel says "not started" (`r13-changed-revision-not-presented.png`);
- puts the presented revision back (the same store action the R-11 step used to change it) and checks that the record returns, bound to that
  revision, with its viewer comment and typed decision (`r13-presented-revision-back.png`).

How the model is changed and changed back is a script step (`setDesignedBuilding`), as in codex-b's R-11 step, not a Design-workspace edit.
The R-11 and R-12 parts of the copied harness run unchanged and are not claimed here.

## Runs

Headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131, clean source tree.

- Green: `browser/r11-r13-review-proof.json` and `r11-r13-green.log`, PASS, 2 viewport runs, 18 captures, 0 browser errors. Checks include
  `presentation-revision-binding`, `presentation-comment-and-typed-decision-survive-reload`, `presentation-absent-on-changed-revision` and
  `presentation-returns-on-presented-revision`.
- Expected red: `red-break-revision-binding.diff` keys presentation records by project, drawing and scene only (not the revision) and stops
  checking the revision on read; restored afterwards. `red-break-revision-binding.log` shows the run failing at "the presentation is not shown
  on a different model revision"; `browser/r11-r13-red-revision-binding/runs/desktop-1280x800/r13-changed-revision-not-presented.png` shows
  "Client presentation . revision bound" with the record on the changed revision. The run stops at desktop (it fails at the first viewport).
- Captures read: every `r13-*` capture at both sizes and the red capture.

## Limits (unchanged)

- Records are local to the device; there are no accounts, and the workflow is not multi-user.
- A typed approval is a recorded review decision, not a signature or legal acceptance (the panel says so).
- The model revision is changed by a script step in this run, not by a Design edit.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131: PASS (`browser/r11-r13-review-proof.json`, `r11-r13-green.log`), with the ASCII harness. The r13 captures
read again: "not started" on the changed revision, and the record with its viewer comment and typed decision back on the presented revision.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS (`browser/r11-r13-review-proof.json`, `r11-r13-green.log`). The r13 captures read again: not started on the changed
revision, the record with its viewer comment and typed decision back on the presented revision.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/modelPresentation.ts`; `src/studio/ModelReviewControls.tsx`; `src/studio/modelPresentation.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-13/README.md`.

## Proposed register wording (R-13)

partial, proposed for the chief's decision on verified. "On the authored demonstration model at desktop 1280x800 and tablet 834x1112: a
presentation started from the current view binds to the model's exact revision (scene SHA-256); a viewer comment and a typed decision stay with
it through a reload; when the model is at another revision the presentation is not shown and the panel says not started; when the presented
revision is back, the record returns with its comment and decision. Red when records are not keyed to the revision. Code:
src/studio/modelPresentation.ts, src/studio/ModelReviewControls.tsx. Proof: proof/growth/2026-10-29-review3d-R-13/README.md. Limits: local
records, no accounts; a typed decision is not a signature."
