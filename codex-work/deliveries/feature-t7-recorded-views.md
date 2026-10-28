# Delivery: T7 recorded-view backup and export

Date: 2026-10-27
Branch: `feature/t7-recorded-views`
Verified work tip before this handoff note: 1afba9e6cdec697c749d438a8b957e1e87504bf3
T7 code H0: `59cab5345a2773c6bbde3acad28cc31c9390fa27`
Integrated row-code pin: `b13d9c822ef2d9b1843bd7c1343516c81a8db41f`
Final row-evidence H1: `55d42e94b5177d855a9e352bd2d5684675d65e1d`
Final register/H1 verifier tree: `a5bece48d695fa14eababd3c5174518cf08e7830`
H2 code and verifier checkpoint: a5218e5d3bd11d81e774e4ef8a934af90d380890
Post-H2 evidence checkpoint: f3ee88f6f5dc02c3e57748c8c89080faff4443cd
Register-state reconciliation checkpoint: 1afba9e6cdec697c749d438a8b957e1e87504bf3

## Scope delivered

T7 adds source-bound recorded views to workspace backup format v3. A backup contains a complete explicit list of the current project's recorded views. Version 1 and 2 backups remain readable; a version 2 backup without a view list preserves existing records, and version 3 requires the explicit list. Restore impact review identifies add, replace or remove operations at each exact record key; the workspace recovery journal restores the view record bytes with the workspace.

For R-07(b), the exported Model PNG includes the saved note footer only while the displayed source, camera, selection and display options still match the record. The Render page tells the person to restore the view in Model before using PNG export.

The recorded view remains a camera, selection, display-options and note snapshot. It does not add drawing markup, geometry, calibration, takeoff or construction-readiness claims.

## Row states

For the 12 T7 and refreshed-row entries in the table, checkbox and state values are unchanged from their prior values. The branch also carries the separate electrical merge 5650618e, which moved N-09, N-10, N-11 and N-13 from unchecked gap to unchecked partial. Those four changes are outside this T7 and reproof table. The row-by-row comparison is recorded in proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/delivery-claims-reconciliation.log.
| Row | Before | After | Evidence |
|---|---|---|---|
| R-01 | verified | verified | Integrated orbit, pan, zoom and fit reproof; 48 captures |
| R-02 | verified | verified | Integrated fly and walk reproof; 38 captures |
| R-07 | partial | partial | T7 PNG note export plus integrated viewer reproof |
| R-08 | partial | partial | T7 backup and restore plus integrated viewer reproof |
| R-14 | partial | partial | Integrated keyboard and export reproof; 24 captures |
| X-07 | partial | partial | Refreshed proposal review evidence |
| U-05 | partial | partial | Refreshed focus and contrast evidence |
| U-06 | partial | partial | Refreshed touch and clipping evidence |
| Z-09 | partial | partial | Refreshed resource-limit evidence |
| Z-12 | partial | partial | Refreshed proof-expiry evidence; broader register findings remain open |
| C-12 | partial | partial | Refreshed free-dimension evidence |
| T-05 | partial | partial | Refreshed roof-area-basis evidence |

## Verification

- T7 focused recorded-view, render-tool, backup-validation, portable-archive and workspace-restore suites: 194/194 passed (proof/growth/2026-10-25-r08-record-restore/tests/viewpoint-record-suite.log).
- Seven refreshed row suites: 137/137 passed (X-07 26, U-05 4, U-06 3, Z-09 84, Z-12 9, C-12 4, T-05 7). The earlier H2 index cited incorrect or missing paths. The corrected direct logs and hashes are listed in the independent-review amendment below; use those paths instead of the earlier `reproof-*.log` references.
- Full source suite on the integrated T7 code: 4,454 passed, 1 skipped, 0 failed (proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h1/source-tests-after-integration.log).
- TypeScript check: exit 0. node scripts/with-app-env.mjs vite build: exit 0 under a 20 percent Windows Job Object CPU cap, read back before resume. Gate summary: proof/growth/2026-10-25-r08-record-restore/tests/typecheck-and-build.log.
- Planning and governance tests: 78/78 passed at T7 H1. After final row-pin regeneration, the register, catalogue and coordination suites passed 34/34 (proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/planning-tests-after-final-pins.log).
- Commit-pinned H2 verifiers: 127/127 checks across 11 row packages. Each pins H0 b13d9c82 and H1 a5bece48; the exact verifier and log paths and SHA-256 values are in proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/delivery-evidence-index.json.
- Post-H2 node scripts/proof-expiry.mjs: 15 verified rows current, 0 expired, 0 unpinned; 43 partial rows fresh, 0 stale (proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/proof-expiry-after-h2.log).
- The Z-12 browserless harness passed against code snapshot a5218e5d. It independently reports 15 verified current and 43 partial fresh, and confirms E-02 expires against historical pin 021f3582 but is current against its current pin (proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/z12-harness-after-h2.log and proof/growth/2026-10-22-z12-proof-expiry/browser/z12-proof-expiry.json).
- The separate --register --json report remains incomplete. Of 42 ticked rows outside the pricing-rows package, 1 is current, 16 are expired and 25 have no code pin (proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/register-wide-after-h2.json). Z-12 stays partial and unticked; this delivery does not claim full register-wide expiry coverage.
## Proof paths

- T7 browser runs and exports: `proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/`
- Integrated R-01/R-02/R-14 proofs: `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/`, `proof/growth/2026-10-25-r02-fly-walk/`, `proof/growth/2026-10-25-r14-3d-keyboard-export/`
- Seven refreshed partial rows and H2 verifiers:
  - `proof/growth/2026-10-22-x07-layout-proposal-review/`
  - `proof/growth/2026-10-22-u05-focus-contrast-labels/`
  - `proof/growth/2026-10-22-u06-touch-no-clipping/`
  - `proof/growth/2026-10-22-z09-resource-limits/`
  - `proof/growth/2026-10-22-z12-proof-expiry/`
  - `proof/growth/2026-10-22-c12-free-dimensions/`
  - `proof/growth/2026-10-22-t05-roof-basis/`
- Supplemental final-pin gates, direct expiry outputs and the hash-indexed evidence manifest: proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/
- Row-state and product-source reconciliation: proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/h2/delivery-claims-reconciliation.log
- Row ledger: walkthrough.md

All 28 screenshots from the seven refreshed rows were opened and inspected. The T7 captures and both generated synthetic PNG exports, plus all dependent R-01/R-02/R-14 captures, were inspected. The 12 existing R-02 clipped red-picker captures were preserved, not opened, staged or committed.

## Changed source files

T7 source and test changes are in H0 `59cab534`:

- `src/studio/BackupRestoreReview.tsx`
- `src/studio/ProjectBackups.tsx`
- `src/studio/RenderStudio.tsx`
- `src/studio/SourceBuildingViewer.tsx`
- `src/studio/SourceModelViewer.tsx`
- `src/studio/backupRestorePreflight.test.ts`
- `src/studio/backupRestorePreflight.ts`
- `src/studio/modelViewSnapshot.test.ts`
- `src/studio/modelViewSnapshot.ts`
- `src/studio/persistence/portableArchive.test.ts`
- `src/studio/persistence/portableArchive.ts`
- `src/studio/persistence/projectArchive.test.ts`
- `src/studio/persistence/projectArchive.ts`
- `src/studio/projectBackup.test.ts`
- `src/studio/projectBackup.ts`
- `src/studio/projectBackupStorage.ts`
- `src/studio/recordedViewPng.ts`
- `src/studio/workspaceRestore.test.ts`
- `src/studio/workspaceRestorePlan.ts`

Shared register and generated files touched: `PROFESSIONAL-A-Z-CHECKLIST.md`, `public/industry-coverage/catalogue.json`, `public/industry-coverage/index.html`, `public/industry-coverage/requirements.csv`, and `walkthrough.md`. No product source changed during the seven row reproofs.

## Decisions and limits

- Refreshed the seven stale partial proof packages discovered by the expiry gate because stale proof blocks delivery. Kept each row partial and unticked; no acceptance boundary was broadened.
- X-07's local unauthenticated `GET /api/auth/get-session` returned one expected 404 per viewport. The harness records these expected environment responses; all other HTTP 400+ responses and browser errors are zero.
- The T7 browser proof covers one synthetic plan trace and one document at desktop 1280x800 and tablet 834x1112. It does not establish a clean-profile, multi-document or multi-view backup, source-change-after-backup, every legacy restore combination, production, native or hardware behavior.
- Camera and source values matched within 0.001 on restore. Cross-page re-rendered pixel hashes differed, so pixel equality is not claimed.
- The 12 preserved R-02 red captures remain uncommitted. No packages were installed.
- This branch is handed to the chief for merge; it was not merged into the integration branch here.

Jev review receipt: proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/review/jev-delivery-r3-receipt.json (r1 and r2 review history is retained alongside it).

## Independent-review amendment (2026-10-28)

This amendment supersedes the affected H2 evidence references above without changing the register or the historical review receipt. The independent review found a missing camera projection-matrix match in R-07 note eligibility, a missing 2x pixel-ratio argument in the reconstruction PNG export, incomplete R-08 validation of existing current-project records during cross-project restore, incorrect refreshed-suite paths in the earlier H2 evidence index, and incomplete labeling of the bundled sample scope.

Corrections and current evidence are indexed at `proof/growth/2026-10-28-t7-review-fixes/h2/delivery-evidence-index.json`. It records the source and unit-test hashes; R-07 plan-view and high-density PNG red/green runs; R-08 cross-project restore red/green runs; each inspected screenshot and exported PNG; and the corrected suite paths below. The historic H2 `reproof-*.log` suite references remain as recorded history and should not be used as evidence.

| Row | Refreshed suite log | Passed |
|---|---|---:|
| X-07 | `proof/growth/2026-10-22-x07-layout-proposal-review/tests/layout-ai-suite.log` | 26 |
| U-05 | `proof/growth/2026-10-22-u05-focus-contrast-labels/tests/focus-contrast-suite.log` | 4 |
| U-06 | `proof/growth/2026-10-22-u06-touch-no-clipping/tests/touch-targets-suite.log` | 3 |
| Z-09 | `proof/growth/2026-10-22-z09-resource-limits/tests/z09-storage-suites.log` | 84 |
| Z-12 | `proof/growth/2026-10-22-z12-proof-expiry/tests/proof-expiry-suite.log` | 9 |
| C-12 | `proof/growth/2026-10-22-c12-free-dimensions/tests/free-dimensions-suite.log` | 4 |
| T-05 | `proof/growth/2026-10-22-t05-roof-basis/tests/roof-basis-suite.log` | 7 |

The additional R-07 browser journey uses the bundled public Ruffles reconstruction at 2x device pixel density; the earlier T7 backup/restore journey remains based on a synthetic trace. No customer plan was used. R-07 and R-08 remain partial, the seven refreshed rows remain partial, and no production, native or hardware behavior is claimed. The earlier broad-suite, typecheck, build and register-wide assertions are not re-run or upgraded by this amendment.


## Independent-review disclosure and register wording (2026-10-28)

The independent review fix code and evidence are pinned at 7c4fd672b4738d453bdad229c18bac98f826bdd5. The evidence package is proof/growth/2026-10-28-t7-review-fixes/README.md with its machine-checked index at h2/delivery-evidence-index.json. The focused 83/83 and browser counts apply to this fix package, not to the seven historical refresh suites.

The earlier handoff did not disclose that commit 7ac80865 edited chief-owned `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`. This fix branch does not edit that file. The exact source-list entries added in that commit were:

- R-08: `src/studio/SourceModelViewer.tsx`, `src/studio/BackupRestoreReview.tsx`, `src/studio/ProjectBackups.tsx`, `src/studio/backupRestorePreflight.ts`, `src/studio/backupRestorePreflight.test.ts`, `src/studio/persistence/portableArchive.ts`, `src/studio/persistence/portableArchive.test.ts`, `src/studio/persistence/projectArchive.ts`, `src/studio/persistence/projectArchive.test.ts`, `src/studio/projectBackup.test.ts`, `src/studio/projectBackup.ts`, `src/studio/projectBackupStorage.ts`, `src/studio/workspaceRestore.test.ts`, and `src/studio/workspaceRestorePlan.ts`.
- R-07: `src/studio/SourceModelViewer.tsx` and `src/studio/recordedViewPng.ts`.

The same diff changed both `viewpoint record` suite notes from `modelViewSnapshot.test.ts, renderTool.test.ts and the adversarial stores suite` to `recorded view, render tool, adversarial stores, backup validation, portable archive and workspace restore suites`. It replaced two R-08 limit entries with three covering record contents, v2/v3 backup behavior and tested browser limits, and replaced the R-08 unreadable-record and automatic-plan-trace wording. For R-07 it added a limit for the synthetic plan-trace PNG note, source/camera/selection/options matching, tested viewports and lack of a pixel-equality claim. The commit diff is available with `git show 7ac80865 -- proof/growth/2026-10-22-az-pricing-rows/rows.mjs`.

The earlier 137/137 refreshed-row reference was also not supported by its cited log paths. The corrected seven direct log paths and SHA-256 values are in the new evidence index. Their counts total 137; they are historical T7 refresh suites and were not rerun in this amendment.

Proposed R-07 register wording: Partial. A source-matched recorded-view PNG keeps its note at the tested desktop and tablet sizes, including 2x pixel density; the note is suppressed when the Plan camera no longer matches the record. Materials, lighting, and authored-scene render parity remain unproven. Jev review pending.

Proposed R-08 register wording: Partial. Workspace backup v3 stores an explicit list of recorded views; restore review shows exact-key add, replace, and remove actions. Version 2 and version 3 omissions preserve existing price books and sheet organization, and version 2 omissions preserve existing view records. Corrupt current-project views block cross-project restore. Browser coverage is one synthetic trace and one document; clean-profile and broader legacy restore combinations remain unproven. Jev review pending.

Jev model review receipt r3: approve, lowest confidence 0.49. The register remains Jev review pending until Daniel says that a model review receipt counts.

## Exact delivery correction (2026-10-28)

Replace the earlier T7 outbox phrase `Jev r3 approved` with `Jev model review receipt r3: approve, lowest confidence 0.49; Jev review pending in register.` The receipt is a model review of the delivery text; Daniel has not said that a model receipt counts for register review.
