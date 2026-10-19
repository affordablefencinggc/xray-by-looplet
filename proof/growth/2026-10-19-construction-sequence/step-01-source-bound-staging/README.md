# F-15 — project-bound construction sequence

## Acceptance scope

This proof is for the bounded A–Z requirement **F-15 Project-bound construction sequence**: reveal source-traced parts, then source-derived wall framing, one individually identified part at a time; preserve completed source geometry; keep visible counts equal to unique visible identities; and leave the foundation stage unresolved when the source trace did not extract foundation components. It does not close the full foundation-up lifecycle, slab, services, roof, or other construction stages.

## Fixture and isolation

- Synthetic one-page input: `synthetic-rectangular-plan.pdf`, 1,672 bytes.
- SHA-256: `276325fe1d54a50578f24f10c65e89aea68dd4e8f45cdf4152f5a31af3b1457f`.
- Browser scenario records the same document and hash in `scenario.json` and `browser-r5/scenario.json`.
- The browser started with a clean temporary profile and asserted that no imported project document was present before loading the synthetic fixture. No customer plan, customer geometry, live assistant provider, or takeoff output was used.

## Implemented behavior

- Floor Lab now offers three project-bound steps: **Foundation & under-slab services**, **Source-traced geometry**, and **Wall framing**.
- The foundation step explicitly says the current trace has not extracted foundations or slab/services and displays zero generated foundation parts. The source drawing remains visible as context; generic concrete, footings, or services are not invented.
- Source-traced geometry reveals its five individually identified source parts one at a time.
- Wall framing keeps the five source parts visible while revealing 214 derived framing members. At completion, the viewer count is 219 total, 219 unique, comprising five source parts and 214 framing parts. Replay removes only the new framing reveal and retains the five source parts.
- The source identity and selected sheet must match across trace and framing; stale, incomplete, cross-source, and orphaned framing results without their source trace are rejected or kept waiting with no visible parts. The stage model does not feed takeoff quantities.
- Completed framing counts: 6 bottom plates, 6 top plates, 6 ribbon plates, 94 studs, 86 noggings, and 16 corner studs.

## Verification

- Focused construction-sequence tests after the fail-closed orphan-framing guard: 2 passed, 0 failed, 0 skipped (`verification-r2/focused-tests-final.log`).
- Full source suite after the guard: 2,502 passed, 0 failed, 0 skipped across seven batches (`verification-r2/source-tests-final.log`; exit code in the matching `.exit-code.txt`).
- A–Z crosswalk tests after the checklist promotion: 13 passed, 0 failed, 0 skipped (`verification-r2/crosswalk-tests-final.log`). They verify requirement counts, state totals, checked rows, and JSON/CSV/HTML alignment.
- Typecheck and development build after the guard: each exit code 0 (`verification-r2/typecheck-final.log`, `verification-r2/build-dev-final.log`).
- Changed-file ESLint: exit code 0 (`verification-r2/lint-final.log`).
- `git diff --check`: exit code 0 (`verification-r2/diff-check-final.log`).
- Isolated Fast CDP run `browser-r5`: **37/37 operations passed**, zero browser errors, zero cleanup errors, verdict `PASS`; exact scenario SHA-256 `43a5a14e6a1b28e68aef04686128bde5057395ebd7573375269c196f21115003`. The run verified empty foundation output, cumulative source tracing, one-at-a-time reveal and replay, all 214 framing pieces, 219/219 unique cumulative identities, and a 390×844 mobile view with no horizontal overflow and 44px controls.
- Live A–Z browser run `az-list-browser-r3`: **17/17 operations passed**, zero browser errors, zero cleanup errors. It confirms 376 rows, 11 checked IDs exactly matching the verified filter, F-15 checked and visible, and a 390×844 view without horizontal overflow. Current reconciliation: 11 verified, 98 partial, 234 gaps, 19 dependency-blocked, 13 not-assessed, 1 failed, and 0 in-progress. “Gap” is an open capability target; dependency-blocked and not-assessed rows are not failing app screens.
- The five captures listed below were visually inspected at 1440×900 desktop and 390×844 mobile.

## Inspected captures

| View | File | SHA-256 |
|---|---|---|
| Foundation — honest zero-part state | `browser-r5/01-foundation-honest-empty-stage.png` | `2740d870d523a5aacbac1aad1719929996b45ae6d896c47b945f182475568d36` |
| Source trace — one of five parts | `browser-r5/02-source-trace-piece-by-piece.png` | `5ad1358170f5c534bde891cbe8d7bb972f768bb8ec549c1f0440b040aa3e6153` |
| Framing — first of 214; source context retained | `browser-r5/03-wall-framing-piece-by-piece.png` | `880d90e2605f3ab505bc1883dba7f6557bd6caa6ff13544979b49f53de282b6b` |
| Framing — all members visible | `browser-r5/04-wall-framing-complete.png` | `ce74a7377694d6da9c6146ddf0f551e924dad83e92145594a624dc079a4cde7e` |
| Mobile stage rail | `browser-r5/05-mobile-construction-steps.png` | `0ab770eec12b8b68da1b587d24a981c29229c9134b7ef46b1871853dd4ffd906` |

The current completed-work list was also inspected in the live A–Z page. Its verified filter and row are captured under `az-list-browser-r3/`.

## Source files

- `src/studio/floorConstructionSequence.ts`
- `src/studio/floorConstructionSequence.test.ts`
- `src/studio/ProjectFloorLab.tsx`
- `src/studio/SourceModelViewer.tsx`
- `src/studio/projectFloorLab.css`
- `planning/professional-coverage/catalogue.mjs`
- `planning/professional-coverage/audit-crosswalk-relations.mjs`
- `planning/professional-coverage/audit-crosswalk.test.mjs`
- `PROFESSIONAL-A-Z-CHECKLIST.md` and the generated `planning/professional-coverage/` and `public/industry-coverage/` outputs.

## Limits

This proves the declared synthetic fixture and browser workflow only. The trace produced four wall runs, no openings, and five source-linked parts; the framing engine produced presentation geometry from those traced walls and saved device defaults. It does not extract footings, slab levels/recesses, reinforcing, underground services, land cut/fill, roof framing, or every member from an arbitrary project drawing. Inferred heights and members are display geometry, not structural design, installation instructions, verified quantities, or a construction-issued model. F-15 is only the bounded acceptance above; AF-28's complete reversible, animated foundation-up sequence remains an open gap.

## Review and checkpoint

Jev approved the bounded F-15 acceptance, the checklist count reconciliation, and the synthetic-only scope statements. The initial exact request and response receipt are retained in `jev-review-request-r1.json` and `jev-review-receipt-r1.json`; the final completed-list response and post-commit evidence were reviewed in `jev-review-request-r2.json` and `jev-review-receipt-r2.json`. Local checkpoint: commit `307e5a45938e82a34cfac6896c3a62e2c082ccc9` (`project-bound-construction-sequence`) on `codex/automatic-live-plan-trace-20261017`. No remote push or release is included.
