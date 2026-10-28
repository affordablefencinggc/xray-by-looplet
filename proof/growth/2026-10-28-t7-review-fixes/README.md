# T7 independent review fixes

Date: 2026-10-28
Branch: feature/t7-review-fixes
Code pin: 7c4fd672b4738d453bdad229c18bac98f826bdd5

## Scope

This proof package closes the independent review findings for T7 recorded views before Topic 3 work resumes. It does not change the chief-owned register, coverage outputs, test manifest, or rows.mjs.

The Plan button now publishes the plan camera state without rejecting it because the projection remains perspective. Recording the Plan view therefore updates the recorded camera. A PNG made while the displayed camera no longer matches the record omits the stale note.

The PNG footer now uses the WebGL renderer pixel ratio when it draws the note on the detached canvas. A 2x display therefore keeps the note at the same physical pixel scale as the canvas.

Restore preflight now preserves omitted price-book data and sheet organization for version 2 and version 3 backups. Cross-project restore also validates the destination project's current recorded views before enabling restore.

## Verification

Unit evidence:

- h0/t7-focused-green-final.log: 83 passed, 0 failed.
- h0/model-view-camera-guard-green.log: 20 passed, 0 failed.
- h0/green-review-regressions.log: 65 passed, 0 failed for restore preservation.
- h0/red-review-regressions.log: expected-red when a version 2 or version 3 backup omission deletes existing price books or sheet organization.
- h0/model-view-camera-guard-red-final.log: expected-red when projection-matrix equality is removed.
- h0/sourcebuilding-dpr-guard-red-final.log: expected-red when the renderer pixel ratio is omitted from the PNG footer.

Browser evidence is headless Playwright with real pointer and keyboard actions at 1280x800 and 834x1112. The six final result JSON files and every referenced capture and export are pinned by h2/delivery-evidence-index.json and checked by h2/verify.mjs.

Fresh dependency reproofs are in `proof/growth/2026-10-28-r01-viewer-reproof/` and `proof/growth/2026-10-28-r02-viewer-reproof/`. R-01 has 8 green journeys, 138 checks, 48 green captures, and an expected-red Fit regression at each viewport (4 red captures total). R-02 has 4 green journeys, 106 checks, 38 green captures, and two expected-red regressions at each viewport (16 red captures total). Their verifiers confirm desktop 1280x800 and tablet 834x1112 coverage and verify that source files are unchanged between the browser evidence commits. `proof/growth/2026-10-28-r01-viewer-reproof/proof-expiry-after-reproof.log` records the unchanged chief-owned register state: R-01/R-02 are expired since b13d9c82, R-07/R-08 are stale against that pin despite the fresh T7 proof packages here, and R-14 remains partial and stale. These proof packages do not change the register, coverage outputs or test manifest; the chief re-pins accepted evidence.

- R-07 Plan view: green result has 24 passing steps and 6 captures. Expected-red has 8 failed assertions that reproduce the stale note path.
- R-07 high-density PNG: green result has 10 passing steps and 8 captures. Both PNGs use 22px note text at 2x device scale. Expected-red has 2 failed assertions and uses 11px note text.
- R-08 cross-project restore: green result has 42 passing steps and 20 captures. A corrupt destination view blocks restore and leaves the damaged bytes unchanged. Expected-red has 4 failed assertions and allows restore over the corrupt current view.
- R-08 backup omission preservation has a separate package at `proof/growth/2026-10-28-t7-backup-restore-review/`: its green run passes 42 checks over 20 captures; its expected-red baseline fails the v2 omitted-data preservation check at both viewports. The separate verifier pins the run JSONs, captures, backup exports, source and byte-for-byte restoration of the baseline source files.
- Every browser JSON names source commit 7c4fd672b4738d453bdad229c18bac98f826bdd5. The expected-red runs record intentional baseline mutations. They are expected failures, not product-green claims.

All captures referenced by the six results were opened and read. The public bundled Ruffles reconstruction and synthetic plans were used. No customer plan was used.

## Prior rows.mjs edit disclosure

Commit 7ac80865 changed chief-owned `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` without disclosure in the earlier T7 handoff. This fix branch does not edit that file. The exact additions to its row source lists were:

- R-08: `src/studio/SourceModelViewer.tsx`, `src/studio/BackupRestoreReview.tsx`, `src/studio/ProjectBackups.tsx`, `src/studio/backupRestorePreflight.ts`, `src/studio/backupRestorePreflight.test.ts`, `src/studio/persistence/portableArchive.ts`, `src/studio/persistence/portableArchive.test.ts`, `src/studio/persistence/projectArchive.ts`, `src/studio/persistence/projectArchive.test.ts`, `src/studio/projectBackup.test.ts`, `src/studio/projectBackup.ts`, `src/studio/projectBackupStorage.ts`, `src/studio/workspaceRestore.test.ts`, and `src/studio/workspaceRestorePlan.ts`.
- R-07: `src/studio/SourceModelViewer.tsx` and `src/studio/recordedViewPng.ts`.

The same rows.mjs diff changed the `viewpoint record` suite note for both rows from `modelViewSnapshot.test.ts, renderTool.test.ts and the adversarial stores suite` to `recorded view, render tool, adversarial stores, backup validation, portable archive and workspace restore suites`. It replaced two R-08 limit entries with three entries describing the record contents, v2/v3 backup behavior and the tested browser limits; it also replaced the R-08 unreadable-record and automatic-plan-trace wording. For R-07 it added a limit describing the synthetic plan-trace PNG note, source/camera/selection/options matching, tested viewports and lack of pixel-equality claim. The exact commit diff is available with `git show 7ac80865 -- proof/growth/2026-10-22-az-pricing-rows/rows.mjs`.

## Corrected suite references

The prior H2 delivery index cited incorrect or missing logs for the 137/137 refreshed-row total. The seven direct logs below exist and their paths and hashes are checked by the verifier:

| Row | Log | Passed |
|---|---|---:|
| X-07 | proof/growth/2026-10-22-x07-layout-proposal-review/tests/layout-ai-suite.log | 26 |
| U-05 | proof/growth/2026-10-22-u05-focus-contrast-labels/tests/focus-contrast-suite.log | 4 |
| U-06 | proof/growth/2026-10-22-u06-touch-no-clipping/tests/touch-targets-suite.log | 3 |
| Z-09 | proof/growth/2026-10-22-z09-resource-limits/tests/z09-storage-suites.log | 84 |
| Z-12 | proof/growth/2026-10-22-z12-proof-expiry/tests/proof-expiry-suite.log | 9 |
| C-12 | proof/growth/2026-10-22-c12-free-dimensions/tests/free-dimensions-suite.log | 4 |
| T-05 | proof/growth/2026-10-22-t05-roof-basis/tests/roof-basis-suite.log | 7 |

Total: 137 passed. These suites are historical T7 refresh evidence; this amendment does not rerun them or upgrade their row states.

## Proposed register wording

Keep both rows partial. The following is the proposed wording for the chief's register update after review; this branch does not edit the register.

- R-07: Partial. A source-matched recorded-view PNG keeps its note at the tested desktop and tablet sizes, including 2x pixel density; the note is suppressed when the Plan camera no longer matches the record. Materials, lighting, and authored-scene render parity remain unproven. Jev review pending.
- R-08: Partial. Workspace backup v3 stores an explicit list of recorded views; restore review shows exact-key add, replace, and remove actions. Version 2 and version 3 omissions preserve existing price books and sheet organization, and version 2 omissions preserve existing view records. Corrupt current-project views block cross-project restore. Browser coverage is one synthetic trace and one document; clean-profile and broader legacy restore combinations remain unproven. Jev review pending.

No production, native, or hardware claim is made.
