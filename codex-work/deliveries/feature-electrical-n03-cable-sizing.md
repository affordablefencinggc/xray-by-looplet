# Delivery: N-03 cable sizing from a user-supplied table

## Branch and row

- Branch: `feature/electrical-n03-cable-sizing`.
- H2 code and proof tip before this delivery note: `b42308473139b63ce6e05793a781d0817041cf6e`.
- Integration was merged at `af50fc457b0e9d9c084756f162ad7fc52de9c2f5` before the H1 browser reproof.
- Latest integration tip 0887f1c9c79c9f7b84411dd6ec04edfec384508b was merged in commit 03940830b5e65e139ddf2e52a9216c0537bd4864 before the final gates. The merge did not change the N-03 H0/H1 code files.
- H0 review commit: `c65a5bcfd8963b149d6ae6c01cefc981be0dd226`.
- H0 code commits: `20276449866fc12eb78fd88dfe368eae5e3f78e7`, `725c4aa44f649f7417331d5fc9504675f0202589`, and `cdd461b931d7d165180d313a08c98ac1aaaadb42`.
- H1 browser evidence commit: `a7373498a6d9c5f91ec086b8ec835effb405b56d`; partial-row evidence commit: `fe48faa2effd35585673f8999484d5388b50bbc3`; baseline-switch and proof-text commits: `b2e33f47513ede782e2cb05f6d0e85d8485e4fbd` and `1844cea55c118d64c35d90a8e0d811890009e865`.
- H2 verification commit: `b42308473139b63ce6e05793a781d0817041cf6e`.
- N-03 remains partial and unchecked. The verified register count remains 57 of 375.

## What changed

N-03 now accepts a bounded six-column CSV cable table from the user. It filters by the stated installation method and selects the smallest supplied size that passes the typed derated-current and voltage-drop limits. Results retain the table source and edition, show current and drop margins, and show the nearest current and drop rows independently when no row passes. The selected three-phase count is recorded without an additional multiplier. No standard or manufacturer values were added to code. Code files: `src/studio/industries/electrical/cableSizing.ts`, `cableSizing.test.ts`, `CableSizingSection.tsx`, `ElectricalDraftPanel.tsx`, `electricalForm.ts`, `electricalForm.test.ts`, and `src/studio/industries/industryDrafts.css`. The new source test is registered in `scripts/src-test-files.json`.

Cable-table form state is optional so older saved forms still open. The browser journey verified that a valid import is applied, invalid replacement preserves the previous table, valid re-import does not duplicate rows, and the import and selection survive reload.

## Exact synthetic example

The browser fixture is explicitly labelled `SYNTHETIC TEST TABLE - not a standard` in both source and edition fields. It uses the following rows for `SIM-ROUTE`:

| Size | Supplied capacity | Supplied coefficient |
|---|---:|---:|
| 1 mm2 | 20 A | 5 mV/A/m |
| 2 mm2 | 30 A | 2 mV/A/m |
| 4 mm2 | 45 A | 1 mV/A/m |

For the first browser calculation, the synthetic inputs are 19 A design current, 30 m route length, 230 V supply, 3 phases, 0.3 percent allowed drop, and 0.75 derating factor. Each input has synthetic source text in the fixture.

- 1 mm2: 20 A x 0.75 = 15 A derated capacity, a -4 A current margin. The supplied coefficient gives 5 x 19 x 30 / 1000 = 2.85 V; 2.85 / 230 x 100 = 1.239130 percent. It fails both stated limits.
- 2 mm2: 30 A x 0.75 = 22.5 A derated capacity, a 3.5 A current margin. The supplied coefficient gives 2 x 19 x 30 / 1000 = 1.14 V; 1.14 / 230 x 100 = 0.495652 percent. It passes the current comparison and fails the 0.3 percent drop limit.
- 4 mm2: 45 A x 0.75 = 33.75 A derated capacity, a 14.75 A current margin. The supplied coefficient gives 1 x 19 x 30 / 1000 = 0.57 V; 0.57 / 230 x 100 = 0.247826 percent. It passes both supplied comparisons and is the smallest row that does.

The browser asserted the selected 4 mm2 row, 33.75 A capacity, 14.75 A margin, 0.57 V, 0.247826 percent, source and edition, and the displayed three-phase note. Unit tests assert the calculation and source/edition. This is arithmetic against synthetic inputs, not a checked electrical calculation.

The same browser journey changed the synthetic design current to 35 A, with the same 30 m route, 230 V supply, and 0.3 percent limit, and a derating factor of 1. The three rows then produce 5.25 V (2.282609 percent), 2.1 V (0.913043 percent), and 1.05 V (0.456522 percent), respectively; all exceed the supplied drop limit. The browser asserted a no-match result and identified 2 mm2 as nearest on current and 4 mm2 as nearest on drop. This is still only a synthetic no-match demonstration.

## Self-walk

- Opened a saved form with the optional N-03 field absent; it opened with an empty cable table.
- Imported the valid synthetic CSV; all 3 rows loaded, and the selected row result showed its source and edition.
- Tried replacing it with an unknown column; the importer refused it and the previous 3 rows remained saved.
- Re-imported the valid table; it remained 3 rows instead of appending duplicates.
- Reloaded the page; table, installation method, and selected 4 mm2 result remained.
- Tried the smaller-row step-up case: 1 mm2 fails capacity and drop, 2 mm2 passes capacity but fails drop, and 4 mm2 passes both supplied tests.
- Changed to the 35 A synthetic no-match case; no row passed, with nearest-current 2 mm2 and nearest-drop 4 mm2 shown.
- Checked the populated circuit-entry table at 1280x800 and 834x1112. Desktop measured 496/496 px; tablet showed a 1120 px table in a 726 px wrapper with the horizontal-scroll note visible.
- Undo after a cable-table edit was not exercised.

## Browser evidence

The H1 green browser run at merged tip `af50fc457b0e9d9c084756f162ad7fc52de9c2f5` passed 8 desktop checks at 1280x800 and 7 tablet checks at 834x1112, with zero browser errors. The expected-red baseline passed 2 checks at each viewport, also with zero browser errors. I inspected all 8 captures: 6 green and 2 red.

The green checks cover old saved-form compatibility, layout, sourced smallest-passing selection, invalid replacement preservation, re-import without duplicates, reload persistence, and independent nearest current/drop rows. Green layout captures are `h1/runs/desktop-1280x800/circuit-entry-layout.png` and `h1/runs/tablet-834x1112/circuit-entry-layout.png`; selected results and no-match rows are captured in the same viewport folders.

The red baseline captures are `h1/runs-red/desktop-1280x800/baseline-cable-missing-wide-table.png` and `h1/runs-red/tablet-834x1112/baseline-cable-missing-wide-table.png`. They show the N-03 section missing and the 1120 px circuit table overflowing 496 px desktop and 726 px tablet wrappers. Green screenshots include `h1/runs/desktop-1280x800/selected-cable-result.png`, `h1/runs/tablet-834x1112/selected-cable-result.png`, `h1/runs/desktop-1280x800/nearest-rows-no-match.png`, and `h1/runs/tablet-834x1112/nearest-rows-no-match.png`.

The supplemental raw-CDP run on a fresh empty draft failed the desktop circuit-entry table-fit assertion at operation 14 of 22, with zero browser errors. It remains unresolved. The populated-project Playwright layout passed at both required viewports; these are different draft states and both results are retained.

## Gates

- `node scripts/run-src-tests.mjs`, recorded in `h1/gates/src-tests.log`: 13 batches, 4318 tests, 4317 passed, 0 failed, 1 skipped; exit 0. It ran at the merged code tip before the H1 register-only update.
- `npx tsc --noEmit`, recorded in `h1/gates/typecheck.log`: exit 0 at the merged code tip.
- Planning suites, recorded in `h1/gates/planning-tests.log`: 34 passed, 0 failed; rerun after the N-03 partial row update.
- Production Vite build from H1 row commit `fe48faa2effd35585673f8999484d5388b50bbc3`, recorded in `h2/web-build-cap.json` and `h2/web-build.stdout.log`: exit 0 on DANIELS under a Windows Job Object 20 percent CPU hard cap, read back before resume. DANS1 keyless SSH was denied, so the authorized local fallback was used. No native build was run.
- Proof expiry at `fe48faa2effd35585673f8999484d5388b50bbc3`, recorded in `h2/proof-expiry.log`: 15 verified rows current, 43 partial rows fresh, 0 expired, 0 stale; exit 0.
- Commit-pinned H2 verification passed after H2 commit `b42308473139b63ce6e05793a781d0817041cf6e`; see `h2/verify.mjs` and `h2/verification.log`.
- Generated coverage files were regenerated after merge commit 03940830b5e65e139ddf2e52a9216c0537bd4864 and remained clean at the delivery tip; the post-merge generation and diff check are recorded in h2/merged-integration-0887/generated-coverage.log.

## Final gates after merging integration

The latest integration tip 0887f1c9c79c9f7b84411dd6ec04edfec384508b was merged as 03940830b5e65e139ddf2e52a9216c0537bd4864. These gates ran on that merged commit:

- Source suite: 13 batches, 4324 tests, 4323 passed, 0 failed, 1 skipped; exit 0.
- Typecheck: npx tsc --noEmit; exit 0.
- Planning suites: 34 passed, 0 failed; exit 0.
- Coverage generation: node planning/professional-coverage/generate.mjs; exit 0. The generated public/industry-coverage outputs had no diff.
- Local Vite production build: DANIELS, 20 percent Windows Job Object hard cap set and read back before resume, 32 logical processors, build process 3128, zero active job processes after exit; exit 0. Its stderr also records a Node DEP0190 child-process warning, an ineffective dynamic import warning for SiteImport.tsx and FirstPersonArm.ts, and a Vite chunk-size warning. These warnings were not assessed as part of N-03.
- One trailing space was removed from the saved Vite reporter stderr line for diff hygiene; the normalization record is proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/web-build-stderr-normalization.log.
- Proof expiry: 15 verified rows current, 43 partial rows fresh, 0 expired, 0 stale; exit 0.
- Commit-pinned N-03 H2 verifier passed after the integration merge.

Post-merge gate artifacts:
- Source tests: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/src-tests.log
- Typecheck: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/typecheck.log
- Planning: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/planning-tests.log
- Coverage generation and clean-output check: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/generated-coverage.log
- Proof expiry: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/proof-expiry.log
- Pinned H2 verifier: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/h2-verification.log
- Capped-build runner, output, cap record, and stderr normalization: proof/growth/2026-10-26-n03-cable-sizing/h2/merged-integration-0887/run-capped-build.ps1, web-build.stdout.log, web-build.stderr.log, web-build-cap.json, and web-build-stderr-normalization.log.
## Evidence

- Fresh N-03 review and H0 implementation: `proof/growth/2026-10-26-n03-cable-sizing/review/N-03.md` and `proof/growth/2026-10-26-n03-cable-sizing/h0/`.
- H1 acceptance, H0/H1 commit pins, reproducible source switch, machine-readable red/green results, screenshot hashes, and inspected captures: `proof/growth/2026-10-26-n03-cable-sizing/h1/steps/N-03.md`, `h1/switch-source.mjs`, `h1/red-harness.json`, `h1/green-harness.json`, and the `h1/runs-red/` and `h1/runs/` folders.
- H2 build cap, proof-expiry output, commit-pinned verifier, and verification log: `proof/growth/2026-10-26-n03-cable-sizing/h2/`.
- Jev content-review requests and exact response receipts: `proof/growth/2026-10-26-n03-cable-sizing/review/`. The review is content-only, not an electrical qualification or independent checked calculation. The N-03 row remains partial and unchecked.

## Shared files touched

- `PROFESSIONAL-A-Z-CHECKLIST.md`: N-03 remains unchecked and partial, with the new evidence and limits recorded.
- `walkthrough.md`: N-03 H1 browser results and H2 gates.
- `scripts/src-test-files.json`: added the cable-sizing test file to the source-test manifest.
- Generated coverage: `public/industry-coverage/catalogue.json`, `public/industry-coverage/index.html`, and `public/industry-coverage/requirements.csv`.

## Decisions taken

- Used only the explicitly labelled `SYNTHETIC TEST TABLE - not a standard`; no customer table, standard value, or customer plan was used.
- Kept N-03 partial and unchecked because no user-supplied table, independently checked case, or qualified electrical review was provided.
- The feature reproduces arithmetic from supplied values and does not establish cable suitability.
- The required integration merge temporarily raised git status to 164 entries because 65 incoming paths were combined with 99 existing entries, including 82 unrelated untracked N-01 proof files. The merge was committed as 03940830; none of those N-01 paths were staged. Exact counts are recorded in h2/merged-integration-0887/merge-status-count.log.
- Did not run a native build because the change is web source only. This delivery makes no production-browser, native, or hardware acceptance claim.

## Known limits

- No real user-supplied cable table, independent checked calculation, or qualified electrical review was available. The feature does not establish suitability, safety, compliance, or permission.
- The supplemental raw-CDP empty-draft desktop table-fit assertion failed and remains unresolved. The populated-project browser proof passed at desktop and tablet widths; the tablet table is reachable through its horizontal-scroll note.
- Undo after a cable-table edit was not exercised.
- The browser proof used the development server. A production Vite build passed, but production-browser, native, and hardware behavior were not verified.