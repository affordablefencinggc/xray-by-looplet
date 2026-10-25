# Delivery: Walk 39 item A - N-01 and N-03

## Branch and tip

- Branch: feature/electrical-walk39-a.
- Integration source tip dd08d36c was merged with merge commit e4cb08a85bafa03f3fe720f184d1fee0d8cffb37.
- H2 tip before this delivery note: 7380d9fa89406bff5f6d275cdf7bbef8db313e71. This note commit will be the final branch tip; the outbox records that SHA.
- Commits: review 02d445bc98612aa684ddd8d071068dedaffc8fe3; H0 code and focused tests f03251d7e7393440f9d4185ebf40950b383b2c2d; H1 evidence 768978c370b591ec97378b55dfe17b375cf801d9; H2 verifier 7380d9fa89406bff5f6d275cdf7bbef8db313e71.

## Rows

| Row | Before | After | Result |
| --- | --- | --- | --- |
| N-01 | partial, unchecked | partial, unchecked | No drawing or schedule means there is nothing to compare. The draft diagram now fits its visible panel width. Source drawing/CAD extraction and reconciliation, an alias model, independent calculation review, and qualified electrical review remain absent. |
| N-03 | partial, unchecked | partial, unchecked | Missing source references are named together beside the voltage-drop section; one source box fills the five references and a refusal preserves other results. Cable selection from a supplied table and an outside-limit run remain unverified. |

No row was ticked. The verified count remains 57 of 375.

## Change

N-01 now suppresses missing-document findings when neither drawings nor schedules are listed. The diagram scales to the available panel width and identifies the node as a source reference. The baseline and fixed runs both show the source arrow already ending at the board, so its direction was not changed.

N-03 now keeps its missing-reference refusal within the voltage-drop section, lists all five missing references together, and provides one source field that fills all five source-reference values. A refusal keeps the prior load schedule and diagram visible. The calculation still uses figures entered by the user; it does not select or size a cable.

## Evidence and gates

- H1 red and green production-output runs are in proof/growth/2026-10-26-walk39-electrical-a/h1/. The red run used review commit 02d445bc98612aa684ddd8d071068dedaffc8fe3; green used code commit f03251d7e7393440f9d4185ebf40950b383b2c2d.
- The Playwright harness passed two viewports per run: desktop 1280x800 and tablet 834x1112. All eight captures were visually inspected. The recorded page-error, console-error, HTTP-failure, and failed-request arrays are empty.
- H1 step records: proof/growth/2026-10-26-walk39-electrical-a/h1/steps/N-01.md and proof/growth/2026-10-26-walk39-electrical-a/h1/steps/N-03.md.
- H2 verifier and output: proof/growth/2026-10-26-walk39-electrical-a/h2/verify.mjs and proof/growth/2026-10-26-walk39-electrical-a/h2/verification.log. The verifier passed after its commit and pins the H0 and H1 commits.
- Post-merge npx tsc --noEmit passed.
- node scripts/run-src-tests.mjs: 4,251 tests, 4,250 passed, 0 failed, 1 skipped.
- Planning and coordination suites: 34 passed, 0 failed.
- node scripts/proof-expiry.mjs: 15 verified rows current, 0 expired, 0 unpinned; 43 pinned partial rows fresh, 0 stale.
- The maintained DANS1 worker built the merged-tip Vercel web output with -WebOnly: dependency install, typecheck, focused tests, and web build all exited 0 at High priority with 16 workers. Source and output records are in proof/growth/2026-10-26-walk39-electrical-a/h2/. No native build was run because this item changed web source only.
- Countdown at H2: 57 verified of 375, unchanged by this delivery.

## Shared files

The H1 tick commit made small unchecked-row evidence edits in PROFESSIONAL-A-Z-CHECKLIST.md, then regenerated public/industry-coverage/catalogue.json, public/industry-coverage/index.html, and public/industry-coverage/requirements.csv. planning/professional-coverage/validation.json was not changed because no row was verified. The delivery ledger entry for this item was appended to walkthrough.md after H2; it records the same proof and leaves both rows partial and unchecked.

## Self-walk

- With no drawings or schedules, the baseline showed two false identity findings at both sizes. The fixed run showed the no-document explanation and zero identity findings.
- At both sizes, the diagram width matched the visible panel: 494 of 494 pixels on desktop and 724 of 724 pixels on tablet. The source label was clear. Baseline evidence showed the arrow already ran from source to board.
- With five missing voltage-drop source references, the fixed run showed one local refusal listing all five. Typing SYNTHETIC voltage note once filled the five references. After the refusal, the 7.2 kW load schedule and diagram remained visible.
- A synthetic run returned 1.664 V and 0.416% against the user-entered 5% limit. The tablet result capture shows all five result columns and the visible sideways-scroll note.
- This item-A walk did not recheck empty or duplicate rename, repeated import, reload, undo, or an outside-limit voltage-drop run. The full N-01 and N-03 rows therefore remain partial and unchecked.

## Decisions taken and limits

- Keep N-01 and N-03 partial because this proof covers only the stated edge cases. No source drawing or CAD reconciliation, cable table selection, outside-limit run, or independent electrical review was demonstrated.
- Leave the diagram arrow unchanged because the baseline already pointed from the source to the board.
- Run the post-merge web build on DANS1 because the changes are web-only. No native, hardware, safety, suitability, production deployment, or compliance claim is made.
- The voltage-drop figures in this browser proof are synthetic user inputs, not values from a standard or cable catalogue.

## Review record

Register-row review remains pending; the delivery-note review does not change either row from partial and unchecked. The initial and second request/receipt pairs are retained as superseded because they predate the walkthrough entry and this note revision.

Final request: proof/growth/2026-10-26-walk39-electrical-a/h2/review/jev-delivery-request-final2.json.
Final receipt: proof/growth/2026-10-26-walk39-electrical-a/h2/review/jev-delivery-receipt-final2.json.