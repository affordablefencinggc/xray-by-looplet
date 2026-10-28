# T7 recorded-view backup and PNG note

Date: 2026-10-27
Branch: feature/t7-recorded-views
Implementation checkpoint: 59cab5345a2773c6bbde3acad28cc31c9390fa27
Integration merge: b13d9c822ef2d9b1843bd7c1343516c81a8db41f
Browser proof source: 08eada20ad00e38b3426a6943d04f6546c92e747

## Scope

R-08(b) adds source-bound recorded-view records to workspace backup format v3. The backup lists records for the current project's documents and matching source hashes. Restore review shows the view changes at their exact destination keys; the existing restore journal writes the records with the rest of the workspace. Legacy v1 and v2 packages remain readable. A v2 package with no view list preserves existing view records; v3 requires an explicit complete list.

R-07(b) adds the saved note as a footer in the exported Model PNG when the displayed source, camera, selection and display options still match the record. The Render page tells the person to restore the record in Model and then select PNG.

The recorded view remains a camera, selection and display-options snapshot with a plain-text note. It is source-bound and does not add drawing markup, geometry, calibration, takeoff or construction-readiness claims.

## Evidence

- `browser/r08-backup-restore.json`: PASS, 28 checks and 16 screenshots across desktop 1280x800 and tablet 834x1112; zero browser errors. The run backs up one synthetic plan-trace record, removes it from the local context, sees an add in restore impact review, restores the exact record bytes, opens the workspace and verifies camera/source values.
- `browser/r07-recorded-png.json`: PASS, 10 checks and 4 screenshots across the same viewports; zero browser errors. Two exported PNGs contain the synthetic note footer. Desktop output is 1278x512 for a 1278x480 canvas; tablet output is 832x699 for an 832x667 canvas.
- `h0/red-browser-r08-without-view-backup.log` and `h0/red-browser-r07-without-note.log`: expected red runs against the pre-T7 behavior at both viewports.
- `h1/dependent-row-refresh.log`: R-01 PASS (48 captures), R-02 PASS (38 captures) and R-14 PASS (24 captures), all against source b13d9c82 with no source changes.
- `h1/source-tests-after-integration.log`: full source suite, 4,454 passed, 1 skipped, 0 failed. `h1/typecheck-after-integration.log`: TypeScript check exit 0.
- Browser evidence was captured locally on host Daniels with headless Chromium against `http://127.0.0.1:8123/`. The pointer-lock guard is installed before every page navigation by the shared harness boot function. No packages were installed.

## Integrated row refresh

The original R-08/R-07 Ruffles replay was rerun on the integrated viewer code: 48 checks, 14 screenshots and zero browser errors. All 14 captures and both Ruffles PNG exports were opened and inspected. The refreshed result is `../2026-10-25-r08-record-restore/browser/r08-record-restore.json`.

The combined focused recorded-view, render-tool, adversarial-store, backup-validation, portable-archive and workspace-restore suites passed 194/194. Their output is `../2026-10-25-r08-record-restore/tests/viewpoint-record-suite.log`. Integrated typecheck, source-suite and capped-build records are copied to that R-08 package's `tests/` directory for its commit-pinned verifier.

R-01, R-02 and R-14 were also refreshed on the integrated code. Their 48, 38 and 24 captures were opened and inspected. The 12 preserved R-02 clipped red-picker captures were not opened or included.

## Self-walk and limits

Walked one synthetic printed-scale plan trace at both target viewports. Recorded a note, saved a v3 workspace backup, removed the matching local record, inspected the restore impact, restored the workspace and record, then exported the matching view to PNG. The browser screenshots and both exported PNGs were opened and inspected.

Not verified: a clean browser profile or separate device; multi-document and multi-view backups; source changes after a backup; every v1/v2 restore shape in the browser; production build behavior outside the local build gate; native hardware; customer plans; lighting and weather settings; the AI image renderer; designed-model and Ruffles views for this T7 export path. The R-08 cross-page restore reproduced camera parameters within 0.001, but its rendered pixel hash differed after re-render, so this proof does not claim pixel equality. R-07 and R-08 remain partial.

## Clone-wide stale partial-row reproof

The register-wide expiry gate reported seven stale partial rows after the integrated merge: X-07, U-05, U-06, Z-09, Z-12, C-12 and T-05. Their implementation code paths were present at H0 `b13d9c822ef2d9b1843bd7c1343516c81a8db41f`. Each row was rerun at desktop 1280x800 and tablet 834x1112 where browser proof applies; Z-12 is browserless. All 28 screenshots were opened and inspected. The focused suites passed 26/26, 4/4, 3/3, 84/84, 9/9, 4/4 and 7/7 respectively. The X-07 harness explicitly records the local unauthenticated `/api/auth/get-session` 404 once per viewport as an expected environment response; no other HTTP 400+ or browser errors were observed. All seven rows remain partial and unticked. The final register-wide expiry result is pinned in the H2 evidence.

## H2 verification and final expiry

The row-code snapshot is H0 `b13d9c822ef2d9b1843bd7c1343516c81a8db41f`; the verifier pins use H1 `a5bece48d695fa14eababd3c5174518cf08e7830`. All 11 row-package verifiers passed 127/127 checks. Each verifier and its `verification.log` are listed with SHA-256 values in `h2/delivery-evidence-index.json`.

Post-H2 verification was rerun at code snapshot `a5218e5d3bd11d81e774e4ef8a934af90d380890`:

- `h2/planning-tests-after-final-pins.log`: the register, catalogue and coordination suites passed 34/34.
- `h2/proof-expiry-after-h2.log`: direct `node scripts/proof-expiry.mjs` output, 15 verified current, 0 expired, 0 unpinned, 43 partial fresh and 0 partial stale.
- `h2/z12-harness-after-h2.log` and `../2026-10-22-z12-proof-expiry/browser/z12-proof-expiry.json`: Z-12 passed on the H2 code snapshot; E-02 is expired against historical pin 021f3582 and current against its current pin.
- `h2/register-wide-after-h2.json`: separate `--register --json` result for 42 ticked rows outside pricing: 1 current, 16 expired and 25 without a code pin.
- `h2/coverage-regeneration-after-final-pins.log`: planning coverage regenerated successfully after the final row pins.
- `h2/delivery-evidence-index.json`: direct browser checks, exported-file hashes, suite outputs, all 11 verifier paths and hashes, and the distinct pricing-lane and register-wide expiry results.

Z-12 remains partial. The register-wide report remains incomplete; this delivery does not claim the expired or unpinned rows are current. The 12 T7 and refreshed-row entries kept their prior checkbox and state. The branch also carries the separate electrical merge 5650618e, which moved N-09, N-10, N-11 and N-13 from gap to partial; the exact state comparison is recorded in h2/delivery-claims-reconciliation.log. No package or tool was installed.

## Independent-review amendment (2026-10-28)

The browser results in this original package are historical. The R-07 and R-08 result JSONs are superseded by the red/green review-fix runs at `proof/growth/2026-10-28-t7-review-fixes/` and the omitted-field restore runs at `proof/growth/2026-10-28-t7-backup-restore-review/`. The old R-08 green result duplicated capture 06 instead of showing the restored note in capture 07; use the corrected supplemental run for the visible note. The old expected-red JSONs no longer point to red export bytes, so their export references have been removed and their result files are marked superseded.

The original R-07/R-08 backup journey used a synthetic plan trace. The later R-07 high-density journey used the bundled public Ruffles reconstruction. No customer plan was used. The historical evidence index is corrected to mark both fixture types, point the seven refreshed suites at their direct logs, and record the actual SHA-256 for `h2/register-wide-after-h2.json`. Its earlier `reproof-*.log` references are retained only as history.

Current correction evidence, exact source-list disclosure for the earlier chief-owned `rows.mjs` edit, and proposed partial register wording are in `proof/growth/2026-10-28-t7-review-fixes/README.md`. The chief-owned register and coverage files were not edited in this amendment.
