# X-Ray A–Z takeover handover — 2026-10-20

## Live refresh — 2026-10-20 11:53 Australia/Brisbane

This refresh supersedes the older base HEAD, ahead count, and pending-work snapshot below. Use the exact checkout and branch here:

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'
git switch 'codex/automatic-live-plan-trace-20261017'
git log -1 --oneline
git status --short --branch
```

- Application checkpoint: `790807590bae6678e295460cb0624ec11bf36e9e`, `checkpoint: rbl-survey-evidence-intake-20261020`. Proof and handover checkpoint: `e6a31f22a476f6f73cb8b7da772cd111e7f40b9e`, `checkpoint: rbl-survey-postcommit-proof-20261020`. Both are local and have not been pushed. This refresh adds a separate tree-status checkpoint; run `git log -1 --oneline` after switching to read the exact latest tip and `git status --short --branch` for live ahead/behind counts.
- The refreshed branch/tree inventory is in `HANDOVER-XRAY-BRANCH-TREE-MAP-20261020.md`. Current registered worktrees are the canonical checkout and the preserved Claude scene-render worktree. The proof clone is at `C:\repos\xray-engine-proof-archive-20261020`, branch `codex/automatic-live-plan-trace-20261017`, HEAD `e3bab28d`; it currently has 21 modified tracked Markdown files and 0 untracked files. It is preserved, but no longer clean. Do not delete or stage those edits. Do not delete the Claude or standalone ledger trees; they contain unique history or dirty work.
- The user's existing Vite app on port 8080 is served by this checkout (PID 58748) and was left running. The isolated post-commit browser preview on port 8083 was stopped after evidence capture.
- The survey intake implementation `RBL.TOP.002` is committed and post-commit browser-verified. It only records project/source-bound survey metadata and keeps the result unreviewed/on hold. It does **not** complete survey validation, cadastral boundary interpretation, terrain/ground model, earthworks/cut-fill, setout, or foundation design. Its A–Z status remains open and `aZCheckAllowed` remains false.
- Post-commit browser evidence: `proof/growth/2026-10-20-residential-survey-boundary-evidence/interactive-postcommit-r1/browser-results.json` (50/50 operations, zero browser errors) plus four synthetic-only desktop/tablet screenshots. Full slice notes: `proof/growth/2026-10-20-residential-survey-boundary-evidence/steps/RBL.TOP.002.md`.
- The A–Z index contains 375 requirements and 68 industry profiles. Current row states in the rendered index are 10 verified, 98 partial, 234 gap, 19 dependency-blocked, 13 not-assessed, and 1 failed (375 total). “375 of 375 requirements shown” means all rows are displayed; it does not mean those requirements are completed. The broader audit-to-A–Z goal remains open.
- Three unrelated tracked files remain modified (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and 2,791 untracked paths remain, mostly accumulated proof/research artifacts. They were not included in the survey commit; the post-commit run and handover are scoped exceptions. Recheck exact counts before staging and do not run `git add -A`, `git clean`, or a broad reset.
- Next work: continue the residential building workflow in construction order. Close the survey/site evidence gaps before deriving boundary/level geometry; then implement ground model and earthworks/cut-fill, excavation/setout, underground services when applicable, foundations/slab, and proceed vertically. Keep each topic source-bound, browser-check every control, commit its proof slice, and only then update its A–Z status.

The older snapshot below is retained as historical context; where it conflicts with this live refresh, follow this section.

## Exact checkout

- Repository: `C:\repos\xray-engine`
- Branch: `codex/automatic-live-plan-trace-20261017`
- Base HEAD at this handover refresh: `74fd978c22dc1af6f8083afb9f2b3df000209ad1` (`checkpoint: takeover-handover-review-20261020`)
- Upstream: `github/codex/automatic-live-plan-trace-20261017`; the local branch was 69 commits ahead and 0 behind at the refresh. No push was requested or performed.
- This document is a handover refresh only. It does not change product code or any A–Z assessment state.

In PowerShell, enter the exact working copy and verify the branch:

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'
git switch 'codex/automatic-live-plan-trace-20261017'
git status --short --branch --untracked-files=no
git log -1 --oneline
```

The checkout is already on this branch. `git status` will show pre-existing shared-worktree changes listed below; preserve them and do not stage them as part of this handover.

## Goal and product boundaries

Complete the 375-row Professional A–Z and audit crosswalk; then implement and browser-verify scoped findings in committed slices. The active industry goal is **Residential Building Code**, from decks through low-rise buildings. The user asked to work in construction order, beginning with site/boundary and setout, excavation and underground services, foundation/slab, then building upward. Project documents, industry selection, users and settings must remain isolated from one another.

Do not mark an A–Z requirement complete until its exact acceptance is proven in the relevant interface and that work is committed. Registry entries, crosswalk matches, code presence and synthetic evidence are not proof of implementation, engineering approval, or code compliance.

## Current A–Z and crosswalk state

- Catalogue: **375 requirements**, **28 categories**, **68 industry profiles**.
- Assessment states: **10 verified/checked**, **98 partial**, **234 gap**, **19 dependency-blocked**, **1 failed**, **13 not-assessed**, **0 in-progress**.
- Audit crosswalk: **53 actionable findings plus 5 strengths**, **109 positional references**, **96 direct links**, **328 related links**, **61 uncovered acceptance gaps**, and **29 actionable findings without a direct A–Z link**.
- `XRAY.EXT.001` is a separate extension and is not part of the 375-row denominator.
- Residential Building is profile `IND-39`; its 26-stage registry is a planning sequence, not evidence that those capabilities are implemented.

The entire index is present, but the audit-to-A–Z mapping is not fully closed: 61 acceptance gaps remain and 29 actionable findings have no direct A–Z link. Keep those counts visible; do not present the A–Z as fully verified.

## Read-only crosswalk reviews and recommended next work

Three parallel read-only reviews covered AF-01 through AF-58. They changed no files or statuses. Apply the strict relation rule in `planning/professional-coverage/audit-crosswalk-relations.mjs`: **direct** means the full acceptance materially covers the finding; **related** means adjacent scope only.

Key corrections/cautions from the reviews:

- `AF-04 → T-15` should be related, not direct. T-15 is classification of measured items; it does not reconcile missing, fragmented or unclassified geometry across drawing views. Keep cross-view reconciliation uncovered until an acceptance criterion covers it.
- `AF-11 → K-05/T-15` are related under the combined finding. `T-06` is the closest row for reclassification, but its current acceptance does not require accurate component identity and separate trade/work-package classification or prohibit misleading labels.
- `AF-30 → E-03` should remain related. E-03 covers price-book versioning, only one clause of AF-30; tax and general allowance line items remain uncovered.
- `AF-35 → Q-05/Q-06/Q-07` should be related. Those rows cover specific checks, not a general active-project review that reports missing evidence, source conflicts and unresolved decisions.
- `AF-36` has direct `Q-05/Q-09`, but the user-managed local rules library with jurisdiction, edition and effective-date versioning remains uncovered. No safe direct promotion was identified.
- For `AF-38`, the existing `X-10/X-12` links cover permission/rejection only; active project and source identity binding remains uncovered.
- For AF-41–50 and AF-52–58, individual survey, services, geometry, evidence, fitout and handover requirements do not by themselves prove the full staged construction sequence, per-piece counts, stage persistence or assistant non-obstruction. Keep the specific uncovered clauses until exact acceptance and behavior exist.
- Possible omitted related links `AF-02 → B-04` and `AF-08 → D-01` still need local verification before changing the relations file.

Residential Building next-slice candidate: review whether the existing `F-06` authorized-hold acceptance should explicitly require current, source/revision-bound service information and responsible-party review before the excavation stage (`RBL.STG.008` before `RBL.STG.009`). Any wording must say the app records evidence and the external authorized decision; it must not infer or certify service locations or authorize excavation. `F-06` remains a gap. Existing bounded `RBL.TOP.004` synthetic browser evidence is only a service-evidence form and hold-only journey; it does not prove authorized release, route/installation sequencing, or an A–Z status change.

## Committed evidence to resume from

- Latest pre-refresh A–Z documentation checkpoint: `c15c1921450f787fc89472ec99420f495c982c60` (`checkpoint: az-snapshot-reconciliation`). It corrected stale historical counts without changing an A–Z state or checkbox.
- Latest recorded application-code checkpoint: `2f9580f019a5984fa3e0c1bc562be7258aaacf39` (`checkpoint: project-inventory-isolation`).
- Crosswalk checkpoint: `ea040123` (`checkpoint: audit-crosswalk-acceptance-coverage`), followed by `683f2450` (`checkpoint: audit-crosswalk-proof-handover`).
- Snapshot reconciliation proof: `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/SC-01p.md`, `snapshot-reconciliation-tests.log`, `snapshot-reconciliation-browser-summary.json`, and `snapshot-reconciliation-browser-r1/screenshots/`.
- The committed focused crosswalk suite reported 14/14 passing. The isolated report browser run reported 21/21 interactions at 1280×800 and 1024×768, with zero browser/cleanup errors. It checked the 375-row count, `A-01` search, `IND-39` filter, verified filter, reset and tablet overflow. Its report said `sourceTreeClean: false`; treat it only as report-interaction proof, not proof of product capability or clean-source binding. Screenshots were inspected.
- No tests were run for this handover refresh. No product-code change, full end-to-end A–Z mapping, clean-tree browser binding, production/native build, deployment, engineering approval or code-compliance determination is claimed.

Resume with these source-of-truth files:

- `proof/growth/2026-10-18-audit-to-az/LEDGER.md`
- `proof/growth/2026-10-19-az-parallel-resourcing/foundation-next-wave/AUDIT.md`
- `proof/growth/2026-10-19-az-parallel-resourcing/acceptance-reassessment/REPORT.md`
- `planning/professional-coverage/audit-crosswalk.mjs`
- `planning/professional-coverage/audit-crosswalk-relations.mjs`
- `planning/professional-coverage/catalogue.mjs`
- `public/industry-coverage/catalogue.json`
- `public/industry-coverage/index.html`

## Shared worktree boundaries

At the handover refresh base, the index was clean, with **3 other modified tracked files** and **2,748 untracked paths**:

- Modified tracked: `LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`. Their current diffs concern a recovery-ledger status/evidence correction and document digests; they are not A–Z changes and were not included in this handover commit.
- Untracked: **2,745 paths under `proof/`**, plus root entries `0`, `eng.traineddata`, and nested `xray-engine/`.

These shared files were not reviewed for ownership or privacy. Do not stage, discard, move or delete them in bulk. In particular, inspect provenance and privacy before opening or staging any unknown proof artifact. Stage explicit paths only.

## Privacy

Do not include or surface private customer documents, screenshots or extracted text in the app, fixtures, sample imagery or future-work displays. The supplied customer files in the user Documents folder were not opened or changed for this handover.

Jev review receipts for the handover refresh are stored at:

- `C:\Users\danie\.codex\reviews\xray-takeover-handover-refresh-20261020-precommit-r3.receipt.json`
- `C:\Users\danie\.codex\reviews\xray-takeover-handover-refresh-20261020-postcommit-r3.receipt.json`
