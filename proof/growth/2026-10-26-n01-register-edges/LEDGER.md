# Ledger: Topic 2 N-01 register and diagram edge follow-up

Approved: yes, user requested continued Topic 2 work and instructed the agent to follow the live queue without stopping for questions.
Baseline commit: fe76d7cfc22e8141fd3e75c485dce94f6ec1d857
Baseline branch: feature/electrical-n01-register-edges
Graph / Boundary: Electrical circuit registry edits, supplied local record references, SVG node rendering, and error copy. No source drawing extraction, standard lookup, circuit design, or compliance claim.

## Epic Goal

Close the current N-01 follow-up findings while keeping N-01 partial and unchecked. Preserve all linked values when a duplicate or invalid circuit rename is refused, make the refusal visible at the edited field, keep SVG label text within each node, and point validation at the displayed Run number.

## Scope Guardrails

- Work only on the feature branch in the codex clone; do not alter the shared working tree.
- Stage explicit paths and preserve all pre-existing untracked proof artifacts.
- Keep imported CSV mentions as supplied source facts; exclude them from local rename propagation and collision refusal.
- Do not tick N-01 or increase the verified count. Keep non-claims about source drawings, standards, qualified review, and construction suitability.

## SC-01 - Review current N-01 gaps [done]
DONE (machine): Baseline source test suite passes; current branch and row scope recorded.
DONE (human): Read the register row and reviewed current rename, result-message, validation, and SVG rendering behavior.
Files: review/REVIEW.md, review/baseline-src-tests.log
Depends on: none
Notes: `node scripts/run-src-tests.mjs` - 203 passed, 0 failed. N-01 remains partial and unchecked.
Commit: pending

## SC-02 - Guard record ids and expose refusals [done]
DONE (machine): Red-first tests fail on baseline and pass after changes; typecheck and source suite pass.
DONE (human): At desktop 1280x800 and tablet 834x1112, duplicate, empty, new-row, case-only, Tab, click, blur, and Enter paths retain original records and show the inline alert in view.
Files: electricalCircuitRename.ts, ElectricalDraftPanel.tsx, electricalForm.test.ts
Depends on: SC-01
Notes: Baseline red focused tests: 54 total, 4 expected failures. Green focused tests: 54/54. Full source suite: 4156 passed, 1 skipped, 0 failed of 4157; TypeScript check clean. H1 browser checks: 10/10 at desktop 1280x800 and 10/10 at tablet 834x1112 in both the red baseline and green H0 run. Zero browser errors and HTTP failures. See h1/N-01-red.json and h1/N-01-green.json.
Commit: -

## SC-03 - Bound SVG text and align run labels [done]
DONE (machine): Tests prove label and detail clip bounds do not exceed node bounds; second-run validation names `Run 2`.
DONE (human): Browser captures show long labels contained and the complete label available by SVG title.
Files: singleLineDiagram.ts, singleLineDiagram.test.ts, electricalForm.ts, electricalForm.test.ts
Depends on: SC-01
Notes: Baseline red focused tests: 54 total, 4 expected failures. Green focused tests: 54/54. Full source suite: 4156 passed, 1 skipped, 0 failed of 4157; TypeScript check clean. H1 browser checks: 10/10 at desktop 1280x800 and 10/10 at tablet 834x1112 in both the red baseline and green H0 run. Zero browser errors and HTTP failures. See h1/N-01-red.json and h1/N-01-green.json.
Commit: -

## SC-04 - H1 proof and honest N-01 row update [in-progress]
DONE (machine): Playwright green run and baseline `--expect-red` run, source test suite, typecheck, required planning gates, and proof-expiry check pass.
DONE (human): Inspect every desktop 1280x800 and tablet 834x1112 screenshot; no browser errors or horizontal overflow.
Files: proof/growth/2026-10-26-n01-register-edges, PROFESSIONAL-A-Z-CHECKLIST.md, public/industry-coverage/*, planning/professional-coverage/validation.json, planning/professional-coverage/audit-crosswalk.test.mjs, walkthrough.md
Depends on: SC-02, SC-03
Notes: Keep N-01 partial and unchecked.
Commit: -

## SC-05 - H2 pin and delivery [pending]
DONE (machine): Commit-pinned verifier passes against H0/H1, all required gates pass, delivery note is recorded, branch is pushed, board claim is released, and outbox has a DELIVERED line.
DONE (human): Review the code diff and inspected proof captures; state remaining limitations explicitly.
Files: proof/growth/2026-10-26-n01-register-edges/verify.mjs, proof/growth/2026-10-26-n01-register-edges/verification.log, codex-work/deliveries/feature-electrical-n01-register-edges.md
Depends on: SC-04
Notes: No merge to the shared working tree unless the inbox says MERGE-ALLOWED.
Commit: -