# X-Ray takeover handover — 2026-10-20

## Exact checkout

```powershell
Set-Location 'C:\repos\xray-engine'
git switch codex/automatic-live-plan-trace-20261017
git status --short
```

This is the correct checkout and branch. Do not continue in the nested `C:\repos\xray-engine\xray-engine` directory; that is a separate duplicate Git checkout.

The branch was at `0bc315c54b58ddd9b89061f7a460360bf27c4b03` when this handover was written. It was 54 commits ahead of `github/codex/automatic-live-plan-trace-20261017`; these local commits have not been pushed.

## Commits made in this handover

- `25c2de13a80206b3805a8ab762a1b11310b12286` — `fast-cdp-async-assertions`. Awaits async browser assertion predicates and adds unit coverage.
- `311eee02dd36a804091b6a95cfcc6121ced03145` — `project-photo-and-workflow-isolation-wip`. Scopes photo binaries and backup/restore reads to project identity, adds guarded legacy-photo migration, and persists the chosen industry/workflow per project.
- `0bc315c54b58ddd9b89061f7a460360bf27c4b03` — `az-profile-extension-reconciliation-wip`. Restores the A–Z scope to 375 requirements and 68 profiles; maps Residential Building to IND-39 with IND-69/BGC aliases; keeps Metal Fabrication as IND-42; records XRAY.EXT.001 separately with F-15 as a legacy alias; regenerates the index and workflow registry.

The two `wip` commits are deliberately **open**, not accepted finish-line claims. No new A–Z requirement was checked off. SC-R06 remains unchecked pending fresh browser evidence.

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
4. Review the 54-commit ahead history for customer or private material before pushing. No push was made.

## Working-tree and preview cautions

At handover, three tracked files remain modified: `LEDGER.json`, `LEDGER.md`, and `proof/master-plan.json`. There are 2,515 untracked paths, including 2,512 under `proof/`, plus a nested checkout and accidental/unrelated files. The proof tree contains screenshots, CDP traces, logs, backup archives and other artifacts that have not been privacy-screened for bulk staging. Do not use `git add .` or `git add -A`; stage only reviewed paths.

The existing X-Ray preview on port 8080 is listening under node PID 58748. Leave it running; do not kill the process to start another server.
