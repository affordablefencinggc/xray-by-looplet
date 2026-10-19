# A–Z and audit evidence reconciliation

**Status:** bounded wording and evidence-ledger correction; no requirement state or checkbox changed.

## Corrections

- SC-03f's proof and ledger already existed in commit `b479b123371a828129a4af875911295158cce9b3`. Both records incorrectly said its local commit was pending. The correction now records the exact existing commit; it does not claim that the original commit had passed Jev review before it was made.
- The audit ledger was missing SC-04e and SC-04g entries even though their step records and source commits existed. It now records each bounded result, its evidence limits, and exact commit.
- T-12 now reflects SC-04f's Manual, Assistant, Mixed, and Unrecorded origins and SC-04g's operator-confirmed part reference. T-12 remains `partial` and unchecked because no model-derived quantities/origin exist.
- T-13's current summary now says that a part ID is exported only while the operator-confirmed reference matches the active project/source/model/part. T-13 remains checked and verified only for its literal summary/detail/unit/rounding criterion.
- AF-13 no longer claims that the export has no association at all. It retains the remaining gap: the operator selects the reference, and the app does not independently verify geometric correspondence between the selected model part and measured quantity.

## Existing slice evidence reconciled

- SC-04e, `per-sheet-rotation-calibration`, commit `a70954ea9e966a82f7389d0e96a1e051cbe4b08e`: generated two-page PDF; rotated/calibrated/reloaded 4.00 m dimension measured at 3.999999279 m; second page kept an independent uncalibrated orientation. Its proof record contains 37/37 focused tests, 22/22 A–Z tests, typecheck/build success, and 46/46 browser operations. T-01 is the only A–Z row this slice checked.
- SC-04g, `takeoff-model-part-links`, commit `61df211cd5e5b6406cca7ce1550f3d69d5384fbd`: source-bound operator-selected link; current part ID appears in export, stale ID is omitted, and quantity/origin stay unchanged. Its proof record contains 58 focused tests, 2,419/2,419 source tests, typecheck success, and 26/26 synthetic browser operations. It does not establish geometric correspondence, model-derived quantities, engineering approval or code compliance.
- SC-03f, `project-register-postcommit-proof`, commit `b479b123371a828129a4af875911295158cce9b3`: the corrected record remains visual evidence only; no product-code or A–Z acceptance claim was added.

The older SC-04d and SC-04f entries describe what their own earlier checkpoints did. This reconciliation does not retroactively rewrite those results as if SC-04g existed at that time.

## Reconciliation verification

- Catalogue generation completed successfully: 28 categories, 375 requirements, 68 profiles, 33 references, 53 actionable audit findings, 5 strengths and 109 positional references. The crosswalk remains 96 direct links, 328 related links and 61 uncovered gaps because AF-13 still has one explicit uncovered clause.
- The register continues to show 8 checked rows and 8 verified assessments. T-12 remains partial/unchecked; T-13 remains verified/checked. No checkbox or assessment state changed.
- Focused assessment, crosswalk, reference-lock and public-assets tests: 23 passed, 0 failed, 0 skipped. The exact output is in [`focused-tests.log`](focused-tests.log).
- The updated public A–Z report passed an isolated browser run: 13/13 operations, zero browser errors, zero cleanup errors. Desktop and tablet captures were visually inspected. The tablet page has no horizontal overflow. The browser proof is summarized in [`browser-r2/browser-summary.json`](browser-r2/browser-summary.json); screenshots show T-12, T-13, AF-13, and the tablet view.
- The existing X-Ray preview served the regenerated A–Z report with HTTP 200 and all updated T-12, T-13, AF-13 and 375-requirement markers; the preview remained running. The sanitized result is [`user-preview-verification.json`](user-preview-verification.json).
- `git diff --check` exited 0. It reported only existing CRLF-to-LF advisory messages for three Markdown files.
- The source references for SC-03f, SC-04e, and SC-04g were confirmed as ancestors of the current branch.
- No customer plan, customer-derived fixture, or customer imagery was used. This is not a product-code change, production/native build, deployment, engineering review, or compliance determination.

## Evidence files

- `scenario.json` — repeatable desktop/tablet browser journey.
- `generation-summary.json`, `generation.exit-code.txt`, `focused-tests.log`, `focused-tests.exit-code.txt`, `diff-check.log`, and `diff-check.exit-code.txt` — executed verification.
- `source-diff.patch` and `changed-files-manifest.json` — exact tracked changes and their file hashes.
- `browser-r2/browser-summary.json` and the four `browser-r2/*.png` captures — sanitized browser result and inspected visual evidence. The raw browser report is kept local; its hash is recorded in the summary.
- `jev-review-request.json` and `jev-review-receipt.json` — exact-content review request and receipt (to be recorded after the review).

## Checkpoint

Checkpoint name: `audit-record-reconciliation`. The bounded reconciliation will be committed before the next topic begins.
