# U-13 public register refresh

**Checkpoint:** `u13-register-refresh`.
**Commit:** `6bfeb44adea21585ed008bcbe690108662a79429` on `codex/automatic-live-plan-trace-20261017`.

## Scope

Regenerate the public A–Z JSON and CSV from the already-committed assessment so the published catalogue includes the latest synthetic project-isolation evidence. This is a publication-sync checkpoint only: it does not complete U-13 or change any requirement state or checkbox.

## Evidence

- `node planning/professional-coverage/generate.mjs` completed successfully; captured in [`generate.log`](generate.log).
- Focused public-assets and audit-crosswalk tests: **14 passed, 0 failed, 0 skipped**; [`tests.log`](tests.log), exit status [`tests.exit-code.txt`](tests.exit-code.txt).
- A catalogue assertion confirms **375 requirements**, **68 profiles**, and U-13 remains **partial and unchecked** with all five evidence references and the remaining onboarding/switch-workflow scope present; [`catalogue-validation.json`](catalogue-validation.json).
- The generated public HTML already contains the same current U-13 assessment. The generation run did not change it.
- `git diff --check` passes for the generated catalogue and CSV.
- The source assessment and underlying synthetic isolation evidence are already recorded in `PROFESSIONAL-A-Z-CHECKLIST.md`, `proof/growth/2026-10-18-audit-to-az/steps/SC-04g.md`, and the three U-13 isolation step records.

## Review

Jev approved the exact publication-sync content and scope on 2026-10-19. Request SHA-256: `d083852f1dbebd61e4d855978967093d5e8f4860edeb69269641229b1f64acee`. Receipt: [`jev-review-receipt.json`](jev-review-receipt.json). The revised record is submitted again with the review metadata included; its request and receipt are preserved as `jev-review-request-r2.json` and `jev-review-receipt-r2.json`.

## Changed files

- `public/industry-coverage/catalogue.json`
- `public/industry-coverage/requirements.csv`
- This step record and the five local evidence files in this folder.
- The exact Jev review requests and receipts in this folder.

No application behavior changed. No customer drawing or customer-derived fixture was used in this publication refresh. U-13 remains partial and unchecked; no A–Z status was promoted.

## Checkpoint

`u13-register-refresh`.
