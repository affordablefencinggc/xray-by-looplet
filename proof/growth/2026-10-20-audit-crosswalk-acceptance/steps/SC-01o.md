# SC-01o — Audit crosswalk acceptance coverage and live A–Z report

**State:** complete for this bounded crosswalk/report slice. The general A–Z remains open; no A–Z requirement status or checked box changed.

## Scope

- Clarified uncovered acceptance wording for AF-01, AF-04, AF-05, AF-07, AF-10, AF-12, AF-27, AF-28, AF-35, and AF-53. The text now calls out per-sheet calibration gates; fragmented, duplicated, missing and unclassified geometry; title-block conflict confirmation; text evidence versus geometry; whole-building work families; quantity origins and assumptions; exact page/region and piece-level counting; a reversible cumulative foundation-up sequence; missing/stale evidence; and synthetic/public desktop/tablet end-to-end proof that excludes private customer material.
- Replaced a hardcoded `375` in the generated scope note with the current generated requirement count (`items.length`).
- Added regression coverage for all ten strengthened acceptance statements and for the dynamic count.
- The supplied F-15 label is currently a legacy alias of the separate extension `XRAY.EXT.001`, excluded from the 375 A–Z requirement rows and their status totals.

## Verification

- Generation: 28 categories, 375 A–Z requirements, 68 industry profiles, 33 benchmark sources, 77 workflow topics, 53 actionable audit findings, 5 positive observations, 58 crosswalk notes, and 109 positional references. The crosswalk reports 96 direct A–Z links, 328 related links, 61 uncovered acceptance gaps, and 29 actionable findings without a direct A–Z link.
- Focused generator/report tests: **19 passed, 0 failed, 0 skipped** (`focused-tests-final.log`). `git diff --check` passed (`diff-check.log`).
- Baseline comparison confirms every one of the 375 requirement rows kept its ID, title, acceptance text, assessment state, checked value, assessment text, code, and evidence references. The current state totals remain 10 verified, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed, and 0 in-progress (`status-preservation.log`).
- Isolated browser scenario: **36/36 operations passed**, with an empty browser error list. It checked the 375-row default view; A–Z category navigation; `A-01` search (1 row); Residential Building profile `IND-39` (115 rows); category A (14 rows); verified filter (10 rows); reset (375 rows); tablet overflow and touch-target bounds; the expanded 58-note crosswalk; and the cumulative piece-count wording in AF-28. Screenshots are in `browser-final/screenshots/`.
- Inspected captures: [desktop default](browser-final/screenshots/desktop-default-1280x800.png), [expanded crosswalk](browser-final/screenshots/desktop-crosswalk-open-1280x800.png), [AF-28 cumulative step](browser-final/screenshots/desktop-af28-gap-1280x800.png), and [tablet layout](browser-final/screenshots/tablet-default-768x1024.png). The committed [sanitized browser summary](browser-final/browser-summary.json) records the original runner-result hash and screenshot hashes; the runnable [scenario](final-browser-scenario.json), [generation log](generation.log), [test log](focused-tests-final.log), and [status-preservation record](status-preservation.log) are retained beside this note. Machine-specific runner logs with local profile paths remain in the working directory and are excluded from the checkpoint.
- The existing user preview on port 8080 was left running. Browser verification used an isolated local preview on port 8093 and cleaned it up afterward.

## Limits and remaining work

- This improves the completeness and findability of the audit-to-A–Z map. It does not implement the uncovered product capabilities or prove that related A–Z features pass. The 61 uncovered acceptance gaps and 29 findings without direct links remain open.
- Current A–Z scope is 375 rows. Some older records in `COMPLETE-CHECKLIST.md` describe a historical 376-row scope with F-15 included as a requirement; that is superseded by the current extension classification and must not be used as the live count.
- The isolated preview log records three aborted-request HTTP 500 / `ECONNRESET` traces; their cause is unestablished. The browser reported zero errors, but this is not a claim that every preview-server request was clean.
- No customer plan, production/native build, deployment, engineering approval, or construction-code compliance review was used or claimed.

## Recovery

Source checkpoint: `ea04012397cf52a362e1227fd69fe593d1f29ab2` (`checkpoint: audit-crosswalk-acceptance-coverage`) on `codex/automatic-live-plan-trace-20261017`; local only, not pushed. It changes only `planning/professional-coverage/audit-crosswalk-relations.mjs`, `planning/professional-coverage/audit-crosswalk.test.mjs`, `planning/professional-coverage/generate.mjs`, `planning/professional-coverage/public-assets.test.mjs`, and generated `public/industry-coverage/catalogue.json`, `index.html`, and `workflows.json`. The A–Z assessment register is unchanged.

Evidence directory: `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/`. The browser run started at HEAD `d814fcfae5e4f4fcca6fe3d7b43d0e06c094ad23` with `sourceTreeClean: false`; the crosswalk/generator edits were present in that working tree and were subsequently committed as `ea04012397cf52a362e1227fd69fe593d1f29ab2`. The run artifact hashes the scenario and browser runner, but not the complete app tree, so it is not a clean-tree, full-source-hash binding. An additional explicit-path checkpoint records this proof, the branch ledger, checklist activity log, TODO, and takeover handover.
