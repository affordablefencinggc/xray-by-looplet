# SC-01k — Label the full A–Z register count accurately

**Status:** verified bounded wording slice. No A–Z requirement state or checkbox changed.

## Scope

The public A–Z report counted every row in the register while labelling that number “Testable requirements.” Since the catalogue also contains dependency-blocked and unimplemented rows, the header could overstate what the count means. This changes only the count label and adds a regression check for the label and denominator.

## Change

- `planning/professional-coverage/generate.mjs`: change the first count label to “Requirements in A–Z register.”
- `public/industry-coverage/index.html`: regenerate the same wording into the rendered report.
- `planning/professional-coverage/public-assets.test.mjs`: derive the total from catalogue rows and assert the matching count, the new label, no “Testable requirements” text, and the matching visible filter denominator.
- The audit checklist and all catalogue row states/checkboxes are unchanged by this topic.

## Verification

- `node --test planning/professional-coverage/public-assets.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs` — 14 passed, 0 failed, 0 skipped. Full output: `proof/growth/2026-10-19-az-register-label/focused-tests.log`.
- Fresh isolated raw-CDP report journey — 9/9 operations passed. It confirmed 375 catalogue rows, the exact “Requirements in A–Z register” label, no remaining “Testable requirements” phrase, the displayed “375 of 375 requirements shown” denominator, no desktop/tablet horizontal overflow, and zero browser errors.
- Visually inspected `browser-run-r1/az-register-desktop.png` (1440×960) and `browser-run-r1/az-register-tablet.png` (1024×768). The report displays 8 checked and 8 verified rows; those pre-existing counts are unchanged by this wording slice.
- Detailed operation/browser report: `proof/growth/2026-10-19-az-register-label/browser-run-r1/browser-results.json`. The runner's SHA-256 manifest and launch/cleanup report are alongside it.
- The temporary preview's stderr contains seven aborted-request diagnostics (`ECONNRESET`, status 500), one standard-input `EPIPE`, and a Node `DEP0190` warning. Their timing and cause were not established. The browser scenario still returned PASS with zero browser errors. These diagnostics are recorded rather than described as harmless.
- The user-facing 8080 preview remained alive throughout. The isolated preview and browser process were cleaned up by the runner.

## Limits

This is a report-label correction, not an implementation or acceptance pass for any A–Z capability. It does not make all 375 rows testable or complete. No row was checked; the catalogue remains 375 requirements and 68 profiles. Only desktop/tablet browser sizes were exercised for this topic. No customer plan or customer-derived data was used.

## Checkpoint

`az-register-label-honesty`; source/proof commit `60b786c00341ce64ca0f1846eb1fdecb3b73d276` was fast-forward pushed to `origin/codex/automatic-live-plan-trace-20261017` and verified with `git ls-remote`. The separate `github` remote was not changed. Jev approved the exact source, step proof, ledger entry, evidence, and file scope on 2026-10-19. Request SHA-256: `8664e035973de5d4fd75f84d43e017c1d675621c5c134bd172bc5fb0ae33d504`. Receipt: `proof/growth/2026-10-19-az-register-label/jev-review-receipt-r2.json`.
