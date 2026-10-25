# Ledger: Topic 2 N-01 register-edge follow-up

Approved: yes, the user requested continued Topic 2 work and instructed the agent to follow the live queue without stopping for questions.
Baseline code commit: 53f10c61eda7ed338c01b1c332756dc4576b0aa2.
Current branch: feature/electrical-n01-register-edges.
Graph / boundary: Electrical circuit registry edits, supplied local record references, SVG node rendering, and refusal status. No source drawing extraction, standard lookup, circuit design, or compliance claim.

## Epic goal

Address the current N-01 register-edge findings while keeping N-01 partial and unchecked. Preserve linked values when a rename is refused; let a blank registry row adopt a schedule-only id; permit only same-board recovery for a saved duplicate; make refusals visible; keep SVG labels inside their nodes; and name the visible voltage-run index.

## Scope guardrails

- Work only in the Codex clone on a feature branch; do not alter the shared working tree.
- Stage explicit paths and preserve pre-existing untracked artifacts.
- Keep imported CSV mentions as supplied source facts; exclude them from local rename propagation.
- Do not tick N-01 or increase the verified count. Keep the limits about source drawings, standards, qualified review, and construction suitability explicit.

## SC-01 - Fresh review [done]

Machine: source and register inspected at baseline `53f10c61eda7ed338c01b1c332756dc4576b0aa2`.
Human: reviewed the walk-33 findings and compared the actual rename, result-message, voltage-run, and SVG behavior.
Files: `review/REVIEW-adoption.md`.
Commit: `f9968a2b47230fca912dcbfe7aecd86cccc6d620`.

## SC-02 - H0 implementation and tests [done]

Machine: the red-first focused suite records 57 tests, 51 passing and six expected failures on the baseline; the corrected focused suite passes 57/57. TypeScript passes.
Human: blank-row adoption preserves existing references; same-board recovery edits only the selected registry row; case-only recasing updates owned ids; refusal feedback remains visible; sparse Run labels and SVG label measurements are covered.
Files: the four electrical implementation files, their focused test files, and `h0/red-focused-tests-attempt1.log`.
Commit: `cb3171a027fd14260e1c43fa8c584c75ff5821b1`.

## SC-03 - H1 proof [done]

Machine: the baseline `--expect-red` run and corrected run each pass 14 checks at desktop 1280x800 and tablet 834x1112. Both report zero browser errors and zero failed app resources. Eight screenshot captures were inspected.
Human: red shows schedule-only adoption refused; green shows adoption, saved-duplicate recovery, visible refusal status, bounded SVG labels, and accurate sparse Run numbering.
Files: `h3/n01-register-adoption.mjs`, `h3/N-01-red.json`, `h3/N-01-green.json`, `h3/runs-red/`, `h3/runs-green/`, and `steps/N-01.md`.
Commit: `0ceb2ed31172dbe976882236bbea19ece0d05c1f`.

## SC-04 - H2 pin and delivery [in progress]

Machine: TypeScript, all 12 source-test batches, the required planning suite (34/34), production build, proof expiry, countdown, and the commit-pinned verifier pass on the merged tip. The delivery note, branch publication, board release, and outbox receipt remain pending.
Human: inspected the code diff and all eight final captures. N-01 remains partial and unchecked; verified count remains 56 of 375.
Files: `verify.mjs`, `h2/verification.log`, and `codex-work/deliveries/feature-electrical-n01-register-edges.md`.
Commit: pending.