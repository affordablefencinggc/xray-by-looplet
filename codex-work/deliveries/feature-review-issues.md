# Delivery - feature/review-issues

Clone: `C:\repos\xray-engine-codex-b`
Branch: `feature/review-issues`
Evidence tip before the first delivery-note commit: `78bac81b0d4c09e38c0c43322f023730e995e6dd`
Application code pin: `012c405c0126b4b448a2b15796021000493726cd`
Integration base: `6bdf2f330dcec6a0a9e8db6d5990a4e8ad1ec2a3` (`codex/automatic-live-plan-trace-20261017`). The final branch has no `src/` changes after the application code pin; see `proof/growth/2026-10-28-topic3-finish/final-source-pin.log`.

T7 `2686b4c0` is merged in the chief's scratch clone and is under independent review. No additional T7 fix request was received during this lane. The chief re-gates and merges this branch. This note proposes row states; Codex B did not edit the chief-owned register, coverage files, or test manifest.

## Proposed row states for the chief's re-gate

The branch-base checklist records R-03, R-09, R-10, R-11, R-12 and R-13 as gaps; R-04 through R-08 and R-14 as partial. The proposed after-state is partial for each row below. No row is claimed closed or verified by Codex B.

| Row | Before | Proposed after | Remaining boundary |
|---|---|---|---|
| R-03 | gap | partial | Open and non-manifold cuts are uncapped. Plan-trace and reconstruction snapshots carry section state; the authored viewer stores section settings by project revision rather than in the shared camera snapshot. |
| R-04 | partial | partial | Source layers are raw labels and catalog categories are not disciplines; authored phase facets come from lifecycle tags, and phase filtering does not rebuild separate geometry. Authored visibility is not in camera snapshots. |
| R-05 | partial | partial | Authored elements expose parameters; catalogued reconstruction can open its source region, but the full source-evidence path is not established. |
| R-06 | partial | partial | The integrity scan uses documented face and pair caps and a tolerance, and covers a limited class of duplicate and floating faces. |
| R-07 | partial | partial | Saved-camera PNG proof covers the bundled Ruffles reconstruction; it does not establish general lighting or render parity across model types. |
| R-08 | partial | partial | Restore is proven in the supported source-matched viewer path; a general multi-model workflow is not established. |
| R-09 | gap | partial | The accuracy text names the verified printed-scale source and mesh-rounding bound. Source-scale, plan-reading and pointer-location uncertainty are not quantified. Imperial units and saved issue markup are not covered. |
| R-10 | gap | partial | Typed author names are not verified accounts; JSON and CSV exports are not BCF. Local storage and backup/restore are covered. |
| R-11 | gap | partial | Comparison is baseline-to-current by stable object identity; arbitrary saved-revision pairs and shared history remain open. |
| R-12 | gap | partial | Federation proof is an extent preview using synthetic/catalog models, not a combined mesh, clash check or real external model set. |
| R-13 | gap | partial | Presentation records are local; typed decisions are not signatures or legal acceptance, and the workflow is not multi-user. |
| R-14 | partial | partial | Keyboard navigation and PNG paths are covered; video export and screen-reader use were not exercised. |
| U-04 | chief tracker | evidence submitted | Large-plan/model runs use synthetic fixtures. The phone/tablet device frames were read-only because another window held the project. |

## Evidence and gates

- R-01/R-02 viewer-dependent reproofs: `proof/growth/2026-10-28-r01-current-reproof/` and `proof/growth/2026-10-28-r02-current-reproof/`. Their affected source paths are unchanged from code pin `006b19edc6de9f0427574385adebaa573a90bd64` through the checked branch head. R-01: 8 walks, 138 checks, 48 green screenshots plus 4 expected-red screenshots. R-02: 4 walks, 106 checks, 38 green screenshots plus 10 expected-red screenshots.
- R-03: `proof/growth/2026-10-28-r03-sections/`; R-04: `proof/growth/2026-10-28-r04-visibility/`; R-09: `proof/growth/2026-10-28-review-measure/`; R-10: `proof/growth/2026-10-28-r10-issues/`. Their H2 verifiers pass and their captures were opened. R-09 recorded 20 checks: a 440-point wall differed by 0.00222 mm, within the 0.0027 mm mesh-rounding bound; an unverified scale was refused at both viewports.
- R-05/R-06: `proof/growth/2026-10-28-r05-r06-integrity/`; desktop/tablet, 6 scenario walks, 8 captures, 16 focused tests. `MagicPencilDraftsman.ts` uses `setMaterialTransparency`; no direct `material.transparent` assignment was found. See `proof/growth/2026-10-28-topic3-finish/magic-pencil-transparency.log`.
- R-07: `proof/growth/2026-10-28-r07-current-reproof/`; desktop/tablet, 16 green checks, 20 browser screenshots and 4 exported PNGs, 33 focused tests. Source paths are unchanged from the application baseline through the checked head.
- R-08: `proof/growth/2026-10-28-r08-current-reproof/`; desktop/tablet, 48 checks, 14 screenshots, 2 exports, 33 focused tests. Backup/archive/viewer/restore source paths are unchanged from its code pin through the checked head.
- R-11/R-12/R-13: `proof/growth/2026-10-28-review-3d-review/`; H1 manifest and H2 verifier cover 4 scenario walks, 14 captures and zero browser errors. The tablet R-13 expected-red capture was brought into view before capture; a guard failure from the pre-fix run is preserved.
- R-14: `proof/growth/2026-10-28-r14-current-reproof/`; desktop/tablet, 6 walks, 126 checks, 24 screenshots and 6 PNG exports. Keyboard navigation paths are unchanged from its code pin through the checked head.
- U-04: `proof/growth/2026-10-28-review-3d-review/steps/U-04.md` and the `h1-current-u04.json` / `h2-current-u04.log` receipts. The model walk uses a runtime-only synthetic 1,180-object fixture based on the unchanged public 272-object Ruffles sample. The plan walk uses a synthetic 13-page vector PDF with 3,200 line segments per page. Green budgets passed; a deliberately tight local expected-red budget failed in both viewports. All 18 browser captures were opened and read. These local measurements are not product targets.
- Multi-view audit: `proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/`. Desktop 1280x800 showed the empty workspace. Phone 390x844 showed the same-session read-only lock. Tablet 820x1180 showed the same-session read-only lock. No takeover or retry was used. The report records one 404 from `/api/auth/get-session`, zero browser errors, and a partial result for loaded-workspace phone/tablet navigation.

Final gates:

- `npx --no-install tsc --noEmit`: exit 0. Log: `proof/growth/2026-10-28-topic3-finish/typecheck.log`. No package was installed.
- Direct current-source discovery: 509 test files in 13 batches, 4,813 tests passed, 0 failed. Log: `proof/growth/2026-10-28-topic3-finish/source-suite-full.log`.
- `node scripts/run-src-tests.mjs`: exit 1 because the chief-owned `scripts/src-test-files.json` does not yet list `modelComparison.test.ts`, `modelFederation.test.ts`, `modelIntegrity.test.ts`, `modelMeasurement.test.ts` and `modelPresentation.test.ts`. Details: `proof/growth/2026-10-28-topic3-finish/source-test-runner-manifest-error.log`. The manifest was left unchanged.
- `node scripts/proof-expiry.mjs`: exit 1 at checked source/evidence HEAD `d667606ea6a425ba9433ea403360ed8de582fcc7`. It reports 15 verified rows (13 current, 2 expired) and 43 partial pinned rows (17 fresh, 26 stale). In this lane, the register still shows R-01/R-02 as expired and R-07/R-08/R-14 as stale. Current evidence packages are on this branch for the chief to re-gate and repin. The register remains untouched. Latest run: `proof/growth/2026-10-28-topic3-finish/proof-expiry-delivery-final.log`.
- Planning suites required by `codex-work/README.md`: exit 0, 34 passed, 0 failed. Command and transcript: `proof/growth/2026-10-28-topic3-finish/planning-suite-final.log`.
- Current-head H2 verifiers were rerun at `d667606ea6a425ba9433ea403360ed8de582fcc7`; the refreshed receipts cover R-01, R-02, R-05/R-06, R-08, R-11/R-12/R-13 and U-04. They confirm the pinned application sources remain unchanged; R-03/R-04/R-07/R-09/R-10/R-14 verifiers also pass at this head. See the corresponding `verification.log` and `h2-current-*.log` files cited above.
- `npm run build` was not run because the available `scripts/dans1-build-worker.ps1` build path is restricted to DANS1, while the current host is Daniels.
- The proof server on port 8214 was stopped after browser work; process and port checks are recorded in `proof/growth/2026-10-28-topic3-finish/server-lifecycle.log`.

## Files and decisions

The application changes are pinned through `012c405c0126b4b448a2b15796021000493726cd`; `git diff --name-only 012c405c0126b4b448a2b15796021000493726cd d667606ea6a425ba9433ea403360ed8de582fcc7 -- src` returned no paths. Later commits in this branch update proof and verification records only. Main implementation areas include model sections and visibility, measurement, issues, comparison, federation, integrity and presentation; the three model viewers; `MagicPencilDraftsman.ts`; model-view snapshots; and backup, archive and restore paths. Their corresponding tests are included in the pinned source diff. The chief-owned register, generated coverage, test manifest and `rows.mjs` have no tree diff from the recorded integration base.

Historical T7 disclosure: commit `7ac80865272089a8c007839d3e248ae9720005e4` changed the chief-owned `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` by 31 lines (25 insertions, 6 deletions). It added 16 R-07/R-08 source-list entries (15 unique) and revised a suite reference, limits and wording. That commit is an ancestor of the recorded integration base, so the path has no current tree diff against that base. The change is disclosed here for the chief to review; the exact change is in `proof/growth/2026-10-28-t7-review-fixes/h2/verify.mjs` and `proof/growth/2026-10-28-t7-review-fixes/h2/delivery-evidence-index.json`.

Decisions taken: propose partial for all R-03 through R-14 rows and leave all register changes and re-pinning to the chief. Keep U-04 as evidence submitted with the read-only device-frame result stated above. Leave the five new source test files out of the chief-owned manifest and report that gate as red until the chief registers them. Do not install packages; do not claim a build because the available build worker is DANS1-only and this host is Daniels.

## Jev wording and review state

Jev model review receipt r3: approve, lowest confidence 0.49. The receipt is `proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/review/jev-delivery-r3-receipt.json`. Jev review pending in the register until Daniel says a model receipt counts. The fresh exact-content handoff review receipt will be linked in the outbox line. The model receipt does not change the register state.

No production, native or hardware claim is made. The plan/model performance evidence is limited to the listed synthetic fixtures and local test budgets. The clone still has untracked local diagnostic scratch; it was not staged or removed, and it is not part of the committed delivery evidence.
