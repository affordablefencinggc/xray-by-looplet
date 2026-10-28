# R-10 model issues proof

Date: 2026-10-28

Branch: `feature/review-issues`

Implementation checkpoint: `1397b6e1` (`feat(R-10): add persistent model issues`)

Review checkpoint: `31afa308` (`review(R-10): assess issue gaps`)

## Machine checks

The focused tests were run before and after implementation. The red-first test run failed because the planned `modelIssues.ts` module did not exist yet; after the implementation, the focused backup, workspace restore, preflight and archive tests passed 87/87. TypeScript passed with `npm run typecheck`.

Focused command:

```powershell
node --experimental-strip-types --test src/studio/projectBackup.test.ts src/studio/workspaceRestore.test.ts src/studio/backupRestorePreflight.test.ts src/studio/persistence/projectArchive.test.ts src/studio/persistence/portableArchive.test.ts
```

Browser runner syntax check:

```powershell
node --check proof/growth/2026-10-28-r10-issues/browser/r10-issues.mjs
```

## Browser journey

The deterministic browser run used a synthetic printed-scale plan, Chromium headless, and device scale factor 1. The viewport captures are 1280x800 and 834x1112. The green path selected source objects by pointer, created two issues, added a threaded comment, changed status and due date, filtered and sorted the list, exported JSON and CSV, cleared issue storage, reloaded, imported and restored a v4 project backup, completed the recovery screen's **Open workspace** step, then reopened the saved issue camera. The run reported no browser errors.

The expected-red path hid only the issue controls with a CSS fault mutation. The visible-control assertion failed as expected at both viewports; no application source was changed for this run.

```powershell
node proof/growth/2026-10-28-r10-issues/browser/r10-issues.mjs
node proof/growth/2026-10-28-r10-issues/browser/r10-issues.mjs --expect-red
```

## Human capture review

All four captures were opened and inspected after the passing runs:

- Green: [desktop 1280x800](runs/desktop-1280x800.png)
- Green: [tablet 834x1112](runs/tablet-834x1112.png)
- Expected-red: [desktop 1280x800](runs-red/desktop-1280x800.png)
- Expected-red: [tablet 834x1112](runs-red/tablet-834x1112.png)

Green captures show the restored issue fields and comment thread at both sizes. Expected-red captures show the model and plan summary with the issue panel hidden by the injected mutation.

## Scope and limits

The issue record is project-scoped and tied to the model scene hash and source saved-view identity. Author fields accept typed names and do not verify user accounts. JSON and CSV exports include the saved view; they are not BCF packages. Browser storage and local project backup/restore are proven here. No production, native, hardware, multi-user identity or BCF claim is made.

## Final source reproof (2026-10-28)

Code pin: `012c405c0126b4b448a2b15796021000493726cd`, including the invalid-archive preservation guard for revision, issue and presentation stores. Browser green and expected-red runs were repeated after this code change at 1280x800 and 834x1112. Green created two source-linked issues, threaded a comment, updated status and due date, filtered and sorted, exported JSON and CSV, reloaded and restored a v4 backup, then restored the saved issue camera. The expected-red run hid the controls and failed the visible-control assertion at both sizes. Browser errors: 0.

Final run logs: `browser/r10-final-green.log` and `browser/r10-final-expected-red.log`. Final captures: `runs/` and `runs-red/`; all four were opened after the final run. H1 and H2 pins are in `h1-current-reproof.json` and `verification.log`.

The register remains chief-owned. Proposed state remains partial: browser-local records and typed authors are proven; shared identity, BCF, production and native behavior are not claimed.
