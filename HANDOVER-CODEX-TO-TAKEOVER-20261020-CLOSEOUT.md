# X-Ray takeover handover — 2026-10-20 closeout

## Exact checkout

Repository: `C:\repos\xray-engine`

Branch: `codex/automatic-live-plan-trace-20261017`

Run this in PowerShell from any folder:

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'; git switch codex/automatic-live-plan-trace-20261017; git status --short --branch; git rev-parse HEAD
```

This document is prepared as the handover checkpoint on this branch. After it is committed, `git rev-parse HEAD` prints the full closeout commit ID. The branch is local and has not been pushed.

## What is committed

All tracked application source changes and completed feature slices in this checkout are committed in the branch history. The most recent pre-handover checkpoint was `ae85b34ef05e953d233e27153acde0f507bfa99e` (`checkpoint: az-live-browser-handover`). This closeout adds this handover document only; it does not change application code, change A–Z statuses, or claim any new requirement is accepted.

At the pre-handover check, the branch was 60 commits ahead and 0 behind its upstream. With this handover checkpoint, expect 61 ahead and 0 behind if the upstream has not moved. Confirm the live counts with:

```powershell
git rev-list --left-right --count '@{u}...HEAD'
```

## Verified A–Z state

The catalogue contains 375 requirements, 28 categories, and 68 industry profiles. On 2026-10-20, the A–Z index was checked in a browser: 29/29 Fast CDP operations passed with 0 browser errors. The run checked rendering of all 375 rows and 68 profiles and exercised search, profile selection, category and state filters, reset, and A/R/Z letter navigation. Screenshots and the replay scenario are committed under `proof/growth/2026-10-20-audit-to-az/`.

That run verifies the index interactions only. It does not accept the mapped product requirements. No A–Z requirement was checked off in that run or this handover.

The audit crosswalk currently has 58 audit records (53 actionable findings and 5 strengths), 109 anchored references, 96 direct A–Z links, 328 related links, 3 extension links, and 61 uncovered acceptance points. Twenty-nine actionable findings still lack a direct requirement link. Mapping is not evidence that a behavior works.

## Where to continue

The active work is the residential-building workflow in construction order: site/setout; excavation, levels and earthworks; below-ground services when applicable; foundations and concrete slab; then framing, enclosure, fitout and closeout. Keep IDs industry-specific, searchable, and ordered. Every completed topic needs implementation, browser evidence, a dedicated proof record, and a commit before its A–Z status changes.

The first code gap is AF-02 project isolation for component inventory. Current review found that save/load and backup validation do not reject an inventory envelope whose `projectId` differs from the active job. New or uninitialized projects can also receive shared demonstration inventory. Add mismatch rejection and empty project-scoped defaults, then verify synthetic projects A and B in the browser. The same identity boundary must also be checked for model-viewer and assistant model reads before calling project isolation complete.

A read-only scan found reconstruction assets and source documents whose provenance remains unconfirmed. Do not open or render those assets to infer provenance; replace source-dependent tests with synthetic fixtures and classify references first. The previous detailed handover in `HANDOVER-CODEX-TO-TAKEOVER-20261020.md` has the file inventory and additional test history.

## Preserved working-tree items

At handover, the application source files are clean. Three tracked recovery-ledger files remain modified: `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json`. There are 2,524 untracked items: 2,521 under `proof/`, plus root items `0`, `eng.traineddata`, and the nested `xray-engine/` checkout. These were not included because they are separate or not yet privacy/provenance screened. Preserve them; do not stage them wholesale or delete them. The nested directory is a separate checkout, not the repo to continue in.

The existing local app preview on port 8080 was left running (listener PID 58748 at the handover check). Do not stop it to create another server.

## Working rules for continuation

- Stage only reviewed, explicit paths; never use `git add .` or `git add -A`.
- Keep customer documents and unverified source assets out of new proof, screenshots, reports, and future-work lists.
- Use synthetic fixtures for cross-project and cross-source isolation tests.
- Do not push, rewrite history, or mark an A–Z item complete without its own committed evidence.
- Run the relevant tests and browser interactions for each topic; the prior A–Z browser run is not a substitute for feature-level acceptance.
