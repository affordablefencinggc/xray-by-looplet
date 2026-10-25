# Delivery: Walk 39 item B - N-01, N-02 and N-03

## Branch and reviewed tip

- Branch: feature/electrical-walk39-b.
- Integration source tip 5144473b8a3736f2c27ca458318492cd5c37ca5f is already included through merge commit df8652de598a72e68b22e73ce6f2a74840549582.
- H2 tip before this delivery note: 86e6dedb549f17d33463bc649a6c9bc59f5cea75. This note and its review records will be the final branch commit.
- Row review: c5220e8f7c342ad338bb088b7587c9bcc5fa417f.
- H0 code and tests: 48947165b5e732246270af8cbac17226db8e5b6b.
- H1 browser evidence: bdea9f3eb682cb85e9885b7dcad284a1813fe386.
- H2 verifier: 86e6dedb549f17d33463bc649a6c9bc59f5cea75.
- Expected-red browser baseline: b2b7c881dd58a2c694fad11ce39b430dd694a5ed.

## Rows

| Row | Before | After | Result |
| --- | --- | --- | --- |
| N-01 | partial, unchecked | partial, unchecked | The supplied supply-to-main-to-sub-board path is drawn and its 17 kW connected total matches the entered schedule. This does not demonstrate drawing extraction or identity reconciliation. |
| N-02 | partial, unchecked | partial, unchecked | The feed tree reports 17 kW connected load, 8.5 kW demand, and phase totals of 8.2/4.4/4.4 kW from typed synthetic values. No independent calculation or diversity rule is applied. |
| N-03 | partial, unchecked | partial, unchecked | Typed synthetic values produce an editable 21.17 A starting current and a 2.914 V total drop, or 0.7285% of 400 V. No cable is selected or sized from a supplied table. |

No row was ticked. The register remains at 57 verified of 375, with 318 rows remaining.

## Change and evidence

H0 added optional supply and board-feed records, fed-board diversity and incoming submain drop fields, board-tree connected and demand rollups, phase totals, and a scheduled-load current starting value that remains editable. The single-line SVG displays the stated supply, main board and sub-board path. The values are source-linked typed inputs; a new worksheet says that no supply is stated until the user supplies it.

The expected-red run used baseline b2b7c881dd58a2c694fad11ce39b430dd694a5ed. It showed no feed controls or edges, no parent roll-up and no scheduled-current suggestion. The green run used merge tip df8652de598a72e68b22e73ce6f2a74840549582. The electrical source directory is unchanged between H0, that served tip and H1; H2 verifies these identities. The H1 commit pins the browser package and three row-specific step files.

The Playwright harness passed at desktop 1280x800 and tablet 834x1112 for both red and green runs. All 14 screenshots were inspected and their SHA-256 hashes, byte lengths and PNG dimensions passed H2 checks. Both green runs have no page errors or horizontal overflow. They record the local preview's /api/auth/get-session 404 and /api/pricing-research request aborted as the page closes; no other unexpected diagnostics were recorded. The full run records are under proof/growth/2026-10-26-walk39-electrical-b/h1/.

H2 verification passed 11/11 checks. It is in proof/growth/2026-10-26-walk39-electrical-b/h2/verify.mjs and verification.log.

## Gates

All gates ran on the H1 code tip, after merging the latest integration source, which did not move past 5144473b8a3736f2c27ca458318492cd5c37ca5f.

- npx tsc --noEmit: exit 0; tsc-noemit.log is empty.
- node scripts/run-src-tests.mjs: 4,266 passed, 0 failed, 1 skipped of 4,267; src-tests.log.
- Required professional-coverage and coordination tests: 34 passed, 0 failed; planning-tests.log.
- node scripts/with-app-env.mjs vite build: exit 0. DANS1 was unavailable from DANIELS by WinRM and ICMP. The authorized local run used a Windows Job Object 20 percent aggregate CPU hard cap, read back before resume; the job had zero active children at exit. The output was a production web build, not a deployment or installation.
- node scripts/proof-expiry.mjs: 15 verified rows current and 43 pinned partial proof records fresh; 0 expired, stale or unpinned.
- node scripts/build-countdown.mjs: 57 verified of 375; 318 remaining.
- git diff --check: pass.

The build output retains existing non-fatal Node deprecation, ineffective dynamic-import and large-chunk warnings. The H2 folder contains the build cap receipt and stdout/stderr logs. The temporary browser servers were stopped after the proof runs.

## Shared files

H1 updated unchecked evidence references in PROFESSIONAL-A-Z-CHECKLIST.md and appended the Walk 39 item B entry to walkthrough.md. The generated files public/industry-coverage/catalogue.json, public/industry-coverage/index.html and public/industry-coverage/requirements.csv were regenerated. N-01, N-02 and N-03 remain unchecked and partial; the verified count did not change.

## Self-walk

- At both target viewports, a new worksheet displayed No supply stated until feed inputs were entered.
- I entered a stated supply, MB-1 and SB-2, a board feed diversity value, and a sourced submain drop. The SVG showed one supply-to-board edge and one board-to-board edge, with two board nodes; its connected total matched the schedule at 17 kW.
- The board cards showed 8.5 kW demand at MB-1 and phase totals of 8.2/4.4/4.4 kW. The typed synthetic parent calculation was 1.9 kW plus 6.6 kW fed-board demand, equalling 8.5 kW.
- The scheduled-load suggestion was 21.17 A from 13.2 kW, three phases, 400 V and power factor 0.9. I overrode it with 10.4 A; the field remained editable after reload.
- Circuit drop 1.664 V plus the stated 1.25 V upstream submain gave 2.914 V, or 0.7285% of 400 V. The H1 proof inspected the after-reload state at both viewports.
- Multiple feed levels, a feed cycle, a threshold breach, missing-diversity behavior, and a supplied cable-table selection were not tested in this item B walk.

## Decisions taken and limits

- Keep all three rows partial and unchecked. The evidence uses manually entered synthetic values and does not independently verify a drawing, schedule or electrical design.
- N-01 source drawing/CAD extraction and reconciliation remain unproved. N-02 does not apply a diversity rule or wiring standard. N-03 does not select a cable from a user-supplied table.
- No cable suitability, safety, standards compliance, installation, production deployment, native build, hardware acceptance or qualified electrical review is claimed.

## Review record

The first request/receipt pair is retained as superseded because it predates this response summary. The final Jev request and receipt are proof/growth/2026-10-26-walk39-electrical-b/h2/review/jev-delivery-request-r2.json and proof/growth/2026-10-26-walk39-electrical-b/h2/review/jev-delivery-receipt-r2.json.

The first returned receipt records status=response_received and approved=true. Its choices were accuracy=approve (confidence 0.37; probabilities approve 0.58, revise 0.41, insufficient_evidence 0.01), requirement_coverage=approve (confidence 0.97; probabilities 0.98, 0.02, 0), actionability=approve (confidence 0.95; probabilities 0.97, 0.03, 0), and evidence_match=approve (confidence 0.56; probabilities 0.71, 0.28, 0.01). This is retained as the content-review response, not as row approval; the row reviews remain pending and no row state changes.