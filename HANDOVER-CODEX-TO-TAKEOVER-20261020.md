# X-Ray takeover handover — 2026-10-20 (refreshed)

## Exact checkout

```powershell
Set-Location 'C:\repos\xray-engine'
git switch codex/automatic-live-plan-trace-20261017
git status --short
```

This is the correct checkout and branch. The local feature-branch commits have not been pushed. Run `git rev-parse HEAD` and `git status -sb` for the current commit and remote divergence. Do not continue in the nested `C:\repos\xray-engine\xray-engine` directory; that is a separate duplicate Git checkout.

## Takeover objective and next work

The active objective is to complete the residential-building workflow in construction order: site review and setout; excavation, levels and earthworks; below-ground services when applicable; foundations and the concrete slab; then framing, enclosure, fitout and closeout. Map each stage, app setting and tool to searchable industry-specific A–Z IDs, and keep every project, user, industry, plan and derived model isolated. Each completed topic needs its own browser-verified evidence and a commit before any requirement is marked complete.

The supplied app audit is mapped to 58 themes / 109 anchored references. Mapping is not acceptance: 61 specific acceptance gaps remain, and no row should be checked off based only on the crosswalk. The current A–Z catalogue has 375 requirements, 28 categories and 68 profiles; the supplied October 18 catalogue snapshot is older in progress states.

The highest-priority continuation is the privacy/source-isolation review. A read-only scan found tracked static assets under `public/models/` and fixed sample-model references in `src/studio/sourceBuilding.ts` and `src/studio/SourceBuildingViewer.tsx`. Do not open or render source PDFs or images. Remove any customer-derived material from active app and future-work surfaces, replace test dependence with synthetic fixtures, and ensure an empty/new project cannot show another project’s model. A separate collection under `public/sources/` and its references have not had their provenance established; do not label it customer-private or retain it as safe until reviewed. Do not rewrite Git history or force-push.

After that, close the AF-02 project/source identity acceptance gap, then verify AF-01 per-sheet calibration. Preserve the 375-requirement scope unless the user explicitly changes it. Reuse the running preview; do not stop it. Every new topic should be implemented, browser-checked on laptop/desktop (no phone-specific testing), have a dedicated proof Markdown record, be committed with reviewed paths, and only then update the A–Z status.

## Relevant preceding code commits

- `25c2de13a80206b3805a8ab762a1b11310b12286` — `fast-cdp-async-assertions`. Awaits async browser assertion predicates and adds unit coverage.
- `311eee02dd36a804091b6a95cfcc6121ced03145` — `project-photo-and-workflow-isolation-wip`. Scopes photo binaries and backup/restore reads to project identity, adds guarded legacy-photo migration, and persists the chosen industry/workflow per project.
- `0bc315c54b58ddd9b89061f7a460360bf27c4b03` — `az-profile-extension-reconciliation-wip`. Restores the A–Z scope to 375 requirements and 68 profiles; maps Residential Building to IND-39 with IND-69/BGC aliases; keeps Metal Fabrication as IND-42; records XRAY.EXT.001 separately with F-15 as a legacy alias; regenerates the index and workflow registry.

The two `wip` commits are deliberately **open**, not accepted finish-line claims. No new A–Z requirement was checked off. SC-R06 remains unchecked pending fresh browser evidence.

This handover was refreshed in the local commits `075e94c2` (`checkpoint: takeover-handover-refresh`) and `1571c6fd` (`checkpoint: takeover-status-counts`), then corrected in the latest `checkpoint: takeover-summary-correction` commit. Use `git rev-parse HEAD` to read that commit's full ID.

## Verification already run

- Project/workflow isolation: focused Node tests **79 passed, 0 failed** across backup restore preflight, domain, photo evidence, project backup, project registry and discipline persistence.
- TypeScript: `npx tsc --noEmit` exited **0**.
- Fast CDP: `node --test scripts/fast-cdp.test.mjs` — **19 passed, 0 failed**.
- A–Z/workflow: four focused suites — **36 passed, 0 failed**.
- `git diff --check` and `git show --check` for the three code commits passed.

No fresh browser run or full build was performed for the latest A–Z page or the project/photo isolation changes. Do not claim either slice is fully browser-accepted. The tests above are not a substitute for that missing evidence.

## Still open

1. Browser-verify the A–Z search/filter/profile scope, exact crosswalk links, and the separate XRAY.EXT.001 presentation. Use synthetic data, capture proof, check the console, and leave every A–Z requirement unchecked until its own acceptance evidence is complete and committed.
2. Browser-verify project isolation with two synthetic projects, including colliding photo IDs, industry/workflow selection save/switch/reopen, duplicate, backup review/import/restore, and legacy-photo migration. Confirm backup review is read-only. Capture the required screenshots and storage proof before promoting the WIP commit.
3. Review existing uncommitted `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json` for provenance and reconcile them deliberately. They were not included in the commits above.
4. Review all unpushed history for customer or private material before pushing. The branch is ahead of its GitHub tracking ref; no push was made.

## Working-tree and preview cautions

At refresh, three tracked files remain modified: `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json`. They belong to a separate recovery-ledger scope and were not included in this handover commit. There are 2,515 expanded untracked entries: 2,512 under `proof/`, plus `0`, `eng.traineddata`, and the nested checkout `xray-engine/`. The proof tree includes screenshots, CDP traces, logs, archives and other artifacts that have not been privacy-screened for bulk staging. Preserve them; do not use `git add .` or `git add -A`. Stage only reviewed paths.

`git diff --check` passed for the remaining tracked changes at refresh time. That does not verify their meaning or provenance. No files from the remaining dirty set are included in the handover commit.

The existing X-Ray preview on port 8080 is listening under node PID 58748. Leave it running; do not kill the process to start another server.
