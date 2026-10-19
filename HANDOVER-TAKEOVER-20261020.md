# X-Ray takeover handover — 2026-10-20

## Current takeover state — 2026-10-20 (supersedes stale counts below)

The exact checkout and branch remain `C:\repos\xray-engine` and `codex/automatic-live-plan-trace-20261017`. The latest application/report checkpoint is `ea04012397cf52a362e1227fd69fe593d1f29ab2` (`checkpoint: audit-crosswalk-acceptance-coverage`). It is local and has not been pushed.

The current generated A–Z report has **375 requirements and 68 industry profiles**. Its status totals are 10 verified, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, and 13 not-assessed (0 in-progress). `XRAY.EXT.001` (legacy alias F-15) is a separately tracked extension and is excluded from those A–Z totals. Older entries below that say 376 A–Z rows / 11 verified including F-15 are historical and superseded for the current report; reconcile those records while preserving the extension's separate identity. SC-01o did not change any A–Z row status or checkbox.

SC-01o strengthened ten uncovered audit acceptance statements and made the generated report denominator data-driven. It did not implement those product capabilities. The crosswalk still records 61 uncovered acceptance gaps and 29 actionable findings without a direct A–Z link. Current proof and inspected desktop/tablet captures: `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/SC-01o.md` and `steps/browser-final/`.

Verification: focused generator/report tests **19/19**; isolated browser journey **36/36**, zero browser errors; desktop default/search/profile/status/reset, category navigation, expanded crosswalk and AF-28 cumulative piece wording; tablet no-overflow and touch-target checks. The isolated preview's stderr contains three aborted-request HTTP 500 / `ECONNRESET` traces with unestablished cause. No production/native build or deployment was run. The user's existing preview at port 8080 was left up; the browser run used and stopped its own isolated preview.

The worktree still contains unrelated uncommitted work. Immediately before this handover update, `git status` showed three modified tracked files (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and 512 untracked status entries. Those were not included in the crosswalk checkpoint; recheck `git status --short` before staging anything. Do not stage all or clean/reset the workspace. The exact proof/handover checkpoint below contains only the listed audit proof and handover paths.

## Exact checkout

Repository: C:\repos\xray-engine
Branch: codex/automatic-live-plan-trace-20261017
Application-code baseline commit: 2f9580f019a5984fa3e0c1bc562be7258aaacf39
Application-code checkpoint: checkpoint: project-inventory-isolation

In PowerShell, enter this exact working copy and branch:

    Set-Location 'C:\repos\xray-engine'
    git switch codex/automatic-live-plan-trace-20261017
    git status --short

The commits are local; this turn did not push them. Do not run a broad reset/clean or stage everything. The checkout is not clean: 3 tracked files are modified (LEDGER.json, LEDGER.md, proof/master-plan.json), and 2,665 untracked entries remain (2,662 under proof/, plus the root path `0`, `eng.traineddata`, and the nested `xray-engine/` directory). Those files were excluded from the checkpoints and need to be reviewed by their owner before they are staged or removed.

## What this checkpoint changed

Commit 2f9580f019a5984fa3e0c1bc562be7258aaacf39 records the project/inventory isolation slice and its proof.

- Removed the fixed example component inventory from app initialization; the replacement inventory factory lives in a test-only fixture.
- A new project starts with an empty inventory bound to that project's ID and no selected component.
- Inventory load, save, live store mutation, autosave, and portable backup validation reject a foreign project ID while preserving the previous bytes and blocking unsafe autosave.
- The former demo reset is now a confirmed action to replace the active project's inventory with an empty, project-bound inventory.
- The bolt-count source trial saves/switches into its own project before importing the bundled public reference drawing; browser proof checks switching back and forth without cross-project documents or inventory.
- The Components right rail waits for project hydration and shows a neutral restore state if inventory identity is not valid.

Proof note and verification artifacts:
proof/growth/2026-10-20-project-inventory-isolation/SC-03l/SC-03l-project-inventory-isolation.md

Verification recorded there: typecheck pass; source suite 2,530/2,530 (0 failed, 0 skipped); 73 focused project/inventory/backup tests pass; four review-fix proof cases pass; production build pass; dev UI 22/22, isolated cross-project trial 15/15, built UI 22/22, all with zero browser errors. Desktop and mobile captures were inspected. The user preview on port 8080 remained up.

## A–Z status and what is still open

The A–Z index is not fully mapped or complete. The last audit found 375 requirements, 28 categories and 68 industry profiles. Crosswalk totals: 53 actionable findings and 5 strengths over 109 positional references (96 direct links, 328 related links), 61 uncovered acceptance gaps, and 29 actionable findings without a direct A–Z link.

The current checklist's reviewed status register is 10 verified, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed, and 0 in-progress. The 10 verified rows are the only checked A–Z items. State coverage is 108/375 (10 verified + 98 partial). XRAY.EXT.001 remains separate. Mapping links describe scope; they are not proof that a capability works. No A–Z checkbox or assessment was changed in the latest checkpoint.

Count verification at handover: the live route returned HTTP 200, and the focused crosswalk test file passed 13/13 checks, including checklist count/state consistency and ID alignment across JSON, CSV and HTML. The source generator derives its shown result denominator from the current requirement list. An interactive browser check of the rendered count and its filters was not completed in this handover, so that UI acceptance remains open; do not claim a displayed-count fix from the source checks alone. Details: `proof/growth/2026-10-20-handover-status-refresh/verification.md`.

Start from these records:
- proof/growth/2026-10-18-audit-to-az/LEDGER.md
- proof/growth/2026-10-19-az-parallel-resourcing/foundation-next-wave/AUDIT.md
- proof/growth/2026-10-19-az-parallel-resourcing/acceptance-reassessment/REPORT.md
- planning/professional-coverage/audit-crosswalk-relations.mjs
- public/industry-coverage/catalogue.json and public/industry-coverage/index.html

The requested industry is Residential Building Code, from decks through low-rise buildings, not a portal-frame shed profile. Work in construction order and keep evidence IDs so a letter/number search locates each stage, setting, tool and issue.

The next staged construction sequence in the crosswalk is:
1. AF-41 — property boundary, survey/elevation review and setout.
2. AF-42 — site preparation, excavation and earthworks.
3. AF-43 — below-ground services.
4. AF-44 — footings, slab preparation/recesses, reinforcement and concrete.
5. AF-45 — ground structure and framing.
6. AF-46 — roof and weatherproofing.
7. AF-47 — external envelope.
8. AF-48 — above-ground services.
9. AF-49 — internal linings and finishes.

F-15 is verified only for its narrow acceptance: source-traced parts and derived wall-framing parts remain individually identified and cumulative, while the foundation stage correctly has zero generated parts when foundation evidence is absent. It does not implement foundation geometry or the site-to-slab sequence. Current Floor Lab traces PDF walls/openings and derives framing; it has no active foundation/slab or underground-services generator. Survey DXF quantities are not joined to a renderable site/building coordinate model. Do not claim those stages or engineered quantities are implemented.

For each next topic, set the acceptance and evidence IDs first, use the actual active project's sources, prove the complete user flow in browser at desktop and mobile sizes, visually inspect screenshots, then commit the topic. Update an A–Z row only when its exact acceptance is proven and that change is committed. Keep project, industry, user and settings records isolated.

## Evidence limits

The checks above prove only the scoped component-inventory and source-trial isolation behavior. They do not complete the broader A–Z, implement AF-41–AF-49, prove every workflow, or certify engineering/code compliance. No customer drawing was used in the isolation browser journey. No remote push or deployment was performed.

Jev review receipt for this handover: `proof/growth/2026-10-20-project-inventory-isolation/SC-03l/jev-review-takeover-handover-20261020.json`.
