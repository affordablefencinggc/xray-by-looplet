# SC-03c evidence — source drawing revisions

**Scope:** one synthetic drawing family with two uploaded SVG issues. No customer drawing, project, name, image, or fixture was used.

## A–Z acceptance

The exact D-09 acceptance is “Old revision remains retrievable and visibly superseded.” In an isolated browser profile, P1 and P2 were imported as synthetic sources. The operator registered P1, explicitly linked P2 as superseding P1, reviewed the resulting conflict, confirmed P2's printed metadata, and selected P2 as the current issue. The project selector still opened P1 after that selection. After a full app reload, the browser assertions read P1 as **Superseded** and P2 as **Current**. The source register shows both records and the explicit relationship.

Only D-09 is marked verified by this evidence. This does not establish title-block extraction, automatic revision ordering, revision comparison overlays, completeness policy, native delivery, or overall document-workflow readiness.

## Executed proof

- `browser-run-r5/browser-results.json` — 37/37 operations pass; 0 browser errors. The receipt includes the exact operations and persisted post-reload status assertions.
- `browser-run-r5/current-revision-p2.png` — P1 visibly Superseded and P2 Current, with P1 still active in the workspace.
- `browser-run-r5/revision-register-persisted-desktop.png` — reloaded state shows P1 Superseded; the browser result records both statuses after reload.
- `browser-run-r5/revision-register-tablet.png` — 1024×768 layout; register/dialog have no horizontal overflow and all 7 register actions meet the 44px minimum.
- `browser-run-r5/stale-current-requires-review.png` — selecting P2 as a successor does not silently preserve P1 as current; both issues remain Needs review until an operator confirms and selects the current issue.
- `browser-run-r5/retrieved-superseded-source.png` — P1 can still be selected as the active source after P2 is current.
- `register-tests-20261018.log` — 7 focused register and store-guard tests pass.
- `backup-tests-20261018.log` — 19 project-backup tests pass, including a P1→P2 register capture/restore round trip.
- `typecheck-20261018.log` — `npm run typecheck` passes.
- `web-build-20261018.log` — `npm run build:dev` completes successfully.
- `web-build-smoke-20261018.json` — built web output renders at desktop and mobile sizes; both have status 200, no page/console errors, and no horizontal overflow. Corresponding screenshots: `web-build-smoke-20261018.png` and `web-build-smoke-20261018-mobile.png`.
- `industry-validation-tests-r2-20261018.log` — 11/11 industry-spec validation tests pass; `coverage-tests-r2-20261018.log` — 8/8 A–Z assessment/crosswalk tests pass. The first combined validator run exposed that the industry-spec parser omitted privacy-redacted rows and relied on old counts. The parser and expectations now include those rows by ID/state without restoring their removed text; the first failing run is retained in `industry-validation-tests-20261018.log` and `coverage-tests-20261018.log`.
- `git diff --check` passes.

## Final A–Z checklist rendering

- `az-checklist-final-r4-20261018.log` — 20/20 checklist, validator, and audit-crosswalk tests pass. At the SC-03c snapshot, the regenerated A–Z contained all 375 requirements and 7 `verified` states; four checkbox ticks were present, and that slice added only D-09.
- `source-register-final-20261018.log` — 26/26 source-register, store-boundary, and backup tests pass. `typecheck-final-20261018.log` and `web-build-final-r2-20261018.log` record passing checks.
- `az-d09-build-final-r2-20261018.json` — built A–Z view returns HTTP 200 at desktop (1280×800) and mobile (390×844), with no console/page errors or horizontal overflow.
- `az-d09-build-final-r2-20261018.png` and `az-d09-build-final-r2-20261018-mobile.png` — inspected screenshots show D-09 checked, its acceptance text visible, and the desktop row positioned clear of the sticky toolbar.
- `diff-check-final-r4-20261018.log` — generated files and source changes pass `git diff --check`.

The earlier `az-checklist-final-r3-20261018.log` preserves a failed test attempt that initially conflated `verified` state count with checkbox count. The corrected test asserts them separately. At the end of SC-03c, three pre-existing rows—Q-03, Q-14 and Z-12—retained a `verified` state without a checkbox; the SC-03c slice did not alter those older assessments.

## SC-01b follow-up — current A–Z progress snapshot

After the SC-03c snapshot above, Q-03 was independently rechecked against its literal acceptance criterion using the current D-09 UI example. The source change, synthetic fixture identity, executed tests, built output, and inspected desktop/mobile screenshots are recorded in `../steps/SC-01b.md` and the linked files below. Q-03 is now checked; Q-14 and Z-12 remain open because their own acceptance criteria still lack current row-specific proof. The current register therefore has **five** checked rows: B-01, B-07, B-10, D-09, and Q-03. The 375 shown by the page is a filtered-row count, not a completion total.

- `az-progress-tests-r1-20261018.log` — 18/18 checklist, validator, and crosswalk tests pass, including the summary-to-item-count regression.
- `typecheck-progress-r1-20261018.log` — TypeScript check passes.
- `web-build-progress-r1-20261018.log` — web production build passes.
- `az-q03-built-20261018.json`, `az-q03-built-20261018.png`, and `az-q03-built-20261018-mobile.png` — built report is error-free and has no horizontal overflow at 1280×800 and 390×844; inspected images show Q-03 checked with adjacent open rows still unchecked.

This is a new follow-up snapshot; the original SC-03c evidence and its four-tick historical result are preserved unchanged.

The browser smoke also reported the pre-existing missing custom `public/og.jpg` brand note. It did not affect the A–Z page or the visual checks above.

Fast CDP artifacts are content-bound by `browser-run-r5/sha256-manifest.json` and `browser-run-r5/run-binding.json`. Earlier failed attempts are retained separately and are not used as passing evidence.
