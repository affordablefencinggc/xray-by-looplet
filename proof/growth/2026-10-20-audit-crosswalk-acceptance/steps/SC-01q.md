# SC-01q — Strict audit-to-A–Z match scope

**State:** complete for this crosswalk correction. The larger A–Z mapping and product acceptance work remains open. No A–Z requirement state or checkbox changed.

## Change

Direct links now mean that the full A–Z acceptance materially covers the full audit finding. AF-04's takeoff reconciliation, AF-11's component identity and trade classification, and AF-35's full-project readiness no longer claim direct A–Z coverage. Adjacent rows remain related scope, and the missing acceptance stays explicit.

The generated report now shows 53 actionable findings, 5 observed strengths, 109 positional references, 85 direct A–Z links, 339 related A–Z links, 1 direct extension link, 2 related extension links, and 62 uncovered acceptance gaps. Of the 53 actionable findings, 32 have no direct A–Z link. This is a coverage map; it does not prove that mapped product functions work.

## Verification

- Generator completed with 375 requirements, 28 categories, 68 industry profiles, 53 actionable findings, 5 strengths, 58 notes, and 109 references. Post-commit regeneration produced no diff in the six scoped source/report files.
- Focused crosswalk tests passed 15/15 before and after the source commit. The suite checks IDs, assessment states, verified ticks, scope relations, uncovered acceptance, and generated report totals.
- Post-commit Fast CDP browser run: 20/20 operations passed against source commit `22d47567699324681162b75547a5a7502bb1e64e`; zero browser errors and zero cleanup errors. It checked the 375-row report, preserved state totals, the 85/339/62 crosswalk summary, exact AF-04/AF-11/AF-35 classifications and uncovered text, collapse behavior, and tablet page overflow.
- The post-commit browser runner reports `sourceTreeClean: false` because unrelated local changes and untracked artifacts already exist in this shared checkout. The scenario is scoped to the generated report and does not claim a clean-tree full-source bind, production build, or deployment.
- The isolated preview's stderr logged five unhandled aborted-request events (`ECONNRESET`, HTTP status 500) during the browser run/cleanup, plus the runner's Node `DEP0190` warning. Their cause is unestablished; the browser scenario itself reports zero browser and cleanup errors. No clean preview-server-log claim is made.
- Visually inspected captures: `browser-crosswalk-postcommit-r1/screenshots/desktop-af04-1280x900.png`, `desktop-default-1280x900.png`, and `tablet-collapsed-768x1024.png`. The report displays the corrected direct/related/uncovered columns without horizontal page overflow at tablet width.
- A first browser scenario attempt used the wrong `td` indexes in its assertions (the table row header is a `th`). That run failed at the AF-04 assertion without browser errors. The scenario was corrected; the pre-commit and post-commit runs then each passed 20/20. The first run is retained as a harness-correction record, not a product failure.
- Jev approved the source crosswalk scope review. Receipt: `C:/Users/danie/.codex/reviews/xray-az-crosswalk-strict-scope-20261020-r1.receipt.json`.

## Files and recovery

- Source checkpoint `az-crosswalk-acceptance-scope`: commit `22d47567699324681162b75547a5a7502bb1e64e` on `codex/automatic-live-plan-trace-20261017`; local only, not pushed.
- Source files: `planning/professional-coverage/audit-crosswalk-relations.mjs`, `planning/professional-coverage/audit-crosswalk.test.mjs`, `planning/professional-coverage/validation.json`, and generated `public/industry-coverage/catalogue.json`, `index.html`, and `workflows.json`.
- Tracking and handover files committed with the proof checkpoint: `COMPLETE-CHECKLIST.md`, `XRAY-TOPDOWN-MINDMAP-TODO.md`, `proof/growth/2026-10-18-audit-to-az/LEDGER.md`, and `HANDOVER-TAKEOVER-20261020-AZ-CROSSWALK.md`.
- Browser scenario: `sc-01q-crosswalk-scenario.json`. Results and screenshots: `browser-crosswalk-r2/` (initial test-harness indexing failure), `browser-crosswalk-r3/` (pre-commit pass), and `browser-crosswalk-postcommit-r1/` (post-commit pass). Machine logs are `sc-01q-generation.log`, `sc-01q-focused-tests.log`, `sc-01q-diff-check.log`, `sc-01q-status-preservation.log`, `sc-01q-postcommit-generation.log`, and `sc-01q-postcommit-tests.log` in this directory.
- The proof/handover checkpoint is `8fb67e09e9962c9024fd05af0105af831c6bec3f` (`az-crosswalk-proof-handover`), with 50 paths total. Retrieve its exact path inventory with `git show --name-status 8fb67e09e9962c9024fd05af0105af831c6bec3f`.

## Remaining

The current A–Z register remains at 375 requirements and 68 profiles: 10 verified/checked, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed, and 0 in-progress. `XRAY.EXT.001` (legacy alias F-15) remains separate from the A–Z rows. Sixty-two uncovered acceptance gaps and 32 actionable findings without direct A–Z links remain open. Do not mark an A–Z feature complete from this mapping change.

No customer documents were used. No engineering, structural, construction-code compliance, production/native-build, or deployment approval is claimed.
