# X-Ray takeover handover — 2026-10-20 (refreshed)

## Exact checkout

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'
git switch codex/automatic-live-plan-trace-20261017
git status --short --branch
git rev-parse HEAD
```

This is the correct checkout and branch. The local feature-branch commits have not been pushed. Run `git rev-parse HEAD` and `git status -sb` for the current commit and remote divergence. Do not continue in the nested `C:\repos\xray-engine\xray-engine` directory; that is a separate duplicate Git checkout.

## Current takeover snapshot — 2026-10-20

At the start of this update, the application source had no uncommitted changes. Prior implementation checkpoints were committed at `5259caa2e5599f44dd80815fe10c4551218df926`, with 59 commits ahead of `github/codex/automatic-live-plan-trace-20261017` and none behind. This checkpoint adds the handover and a privacy-screened A–Z browser proof package only; the branch remains unpushed. Recent residential-building workflow commits are `cc06d0df` (RBL-TOP-004 workflow registry and topic proof tooling), `7fdf259a` (SWMS citation clarification), and `d011b4cf` (code citation link). Read their full messages with `git log --oneline -15` after checkout.

The shared worktree also contains an unrelated, unfinished recovery-ledger diff in exactly three tracked files: `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json`. More than 2,500 files are untracked, mainly iterative proof artifacts; the remainder includes `0`, `eng.traineddata`, and a nested `xray-engine/` checkout. These were not swept into feature commits because the proof set has not been privacy-screened and the recovery-ledger diff is a separate scope. Preserve them while taking over; do not run `git add .` or `git add -A`.

Fresh A–Z desktop browser verification completed on 2026-10-20 in an isolated preview created from this same checkout: Fast CDP **29/29 operations passed, 0 browser errors**. It rendered all **375/375** requirements and all **68** profile options/records; roof search, profile selection, category/state filtering, reset, and A/R/Z navigation were exercised. The committed proof note, four inspected screenshots, and replay scenario are in `proof/growth/2026-10-20-audit-to-az/`. This verified the index UI interactions only; it did not accept the audit gaps or change any A–Z status. The runner used a temporary 8091 preview because its guarded mode will not attach to the existing wildcard-bound 8080 preview; it stopped its own preview and left the user preview alone.

For a one-line PowerShell checkout from another directory, use:

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'; git switch codex/automatic-live-plan-trace-20261017
```

After switching, use `git rev-parse HEAD` and `git status --short --branch` to see the exact current handover commit and the preserved dirty set. The existing preview on port 8080 belongs to this checkout and was confirmed listening during this refresh; leave it running.

## Takeover objective and next work

The active objective is to complete the residential-building workflow in construction order: site review and setout; excavation, levels and earthworks; below-ground services when applicable; foundations and the concrete slab; then framing, enclosure, fitout and closeout. Map each stage, app setting and tool to searchable industry-specific A–Z IDs, and keep every project, user, industry, plan and derived model isolated. Each completed topic needs its own browser-verified evidence and a commit before any requirement is marked complete.

The supplied app audit is mapped to 58 records / 109 anchored references: 53 actionable findings and 5 strengths. The current crosswalk has 96 direct A–Z links, 328 related links, 3 extension links (1 direct, 2 related), and **61 uncovered acceptance points**. **29 actionable findings have no direct A–Z requirement link**: AF-02, AF-03, AF-05, AF-07, AF-08, AF-09, AF-10, AF-13, AF-15, AF-16, AF-18, AF-20, AF-24, AF-26, AF-27, AF-28, AF-29, AF-32, AF-33, AF-37, AF-40, AF-41, AF-42, AF-43, AF-45, AF-46, AF-47, AF-48 and AF-49. Mapping is not acceptance: no row should be checked off based only on the crosswalk. The current A–Z catalogue has 375 requirements, 28 categories and 68 profiles. The supplied October 18 catalogue snapshot has the same catalogue size but older audit mapping: 53 records / 104 references, omitting AF-54–AF-58.

The highest-priority continuation is privacy/source isolation. A read-only inventory found 42 tracked static files under `public/models/` (about 54.1 MB), including model, drawing and preview assets; their contents were not opened. Static model choices and reads are exposed through `src/studio/sourceBuilding.ts`, `src/studio/SourceBuildingViewer.tsx`, `src/studio/assistant/workbenchStructure.ts`, and `src/studio/assistant/appTools.ts`, with related catalogue lookups in `CanvasContextMenu.tsx`, `SourceComponents.tsx`, `CapabilitiesChecklist.tsx`, and `sourceSheetTitles.ts`. The store also has a named sample default. Remove customer-derived material from app and future-work surfaces only after replacing source-dependent tests with synthetic fixtures and checking all references. An additional 15 tracked files under `public/sources/` (about 193.8 MB) have unconfirmed provenance; keep their status unresolved until classified. Do not open or render source PDFs or images. Preserve the active-project checks in `src/studio/floorLabSource.ts`. Do not rewrite Git history or force-push.

A read-only AF-02 review found a confirmed component-inventory identity gap: `saveComponentInventory` and `loadComponentInventory` do not enforce the embedded `projectId` against the storage key, and `projectBackup.ts` does not reject an inventory whose project ID differs from the backup job. The store can also show and save a shared 60-part hospital sample for a project without its own inventory. Add mismatched-ID rejection tests in `src/studio/construction/inventoryPersistence.test.ts` and `src/studio/projectBackup.test.ts`, use a truly empty project-scoped inventory by default, and browser-check switching between two synthetic projects. The global reconstruction catalogue can likewise be selected/read without binding it to the active project and source revision. The old model assets were not opened, so their provenance still needs review before any removal decision.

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

Fresh read-only verification on 2026-10-20:

- `node --test planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/assessment.test.mjs` — **22 passed, 0 failed**.
- `node planning/professional-coverage/verify-audit-reference-lock.mjs --audit 'C:\Users\danie\Documents\X-Ray by Looplet — Full App Audit.md'` — **pass, 109 checked, 0 mismatches**.
- Parsing the current generated catalogue and running `validateAuditCrosswalk` against its requirement IDs confirmed **375 requirements / 28 categories / 68 profiles** and the 58 / 109 / 61 crosswalk counts above. No 375/68 count mismatch was found. These checks validate the mapping and catalogue counts; they do not verify that the mapped app behaviors are implemented or accepted in the browser.

No fresh browser run or full build was performed for the latest A–Z page or the project/photo isolation changes. Do not claim either slice is fully browser-accepted. The tests above are not a substitute for that missing evidence.

## Still open

1. Browser-verify the A–Z search/filter/profile scope, exact crosswalk links, and the separate XRAY.EXT.001 presentation. Use synthetic data, capture proof, check the console, and leave every A–Z requirement unchecked until its own acceptance evidence is complete and committed.
2. Fix and browser-verify AF-02 identity enforcement for component inventory save/load/backup/restore and remove the shared sample inventory fallback. Test two synthetic projects, including a valid inventory under the wrong project ID. Then verify model viewer and assistant model reads cannot expose a model from another project/source revision. Capture screenshots and deterministic storage proof before promoting either WIP commit.
3. Browser-verify project isolation with two synthetic projects, including colliding photo IDs, industry/workflow selection save/switch/reopen, duplicate, backup review/import/restore, and legacy-photo migration. Confirm backup review is read-only. Capture the required screenshots and storage proof before promoting the WIP commit.
4. Review existing uncommitted `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json` for provenance and reconcile them deliberately. They were not included in the commits above.
5. Review all unpushed history for customer or private material before pushing. The branch is ahead of its GitHub tracking ref; no push was made.

## Working-tree and preview cautions

At refresh, three tracked files remain modified: `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json`. They belong to a separate recovery-ledger scope and were not included in this handover commit. There are 2,515 expanded untracked entries: 2,512 under `proof/`, plus `0`, `eng.traineddata`, and the nested checkout `xray-engine/`. The proof tree includes screenshots, CDP traces, logs, archives and other artifacts that have not been privacy-screened for bulk staging. Preserve them; do not use `git add .` or `git add -A`. Stage only reviewed paths.

`git diff --check` passed for the remaining tracked changes at refresh time. That does not verify their meaning or provenance. No files from the remaining dirty set are included in the handover commit.

The existing X-Ray preview on port 8080 is listening under node PID 58748. Leave it running; do not kill the process to start another server.
