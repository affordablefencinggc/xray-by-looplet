# SC-01b — Checklist summary and Q-03 proof recheck

## Purpose

Keep the visible A–Z summary synchronized with the 375 item-level states, then recheck the three verified-but-unticked process rows before leaving them open or checking them. This bounded slice does not add requirements or promote profile readiness.

## Findings and changes

- The summary table and item-level A–Z states disagreed. The previous 2026-09-19 line claimed 116/375 state coverage (6 verified + 110 partial), while the supplied catalogue and 375 individual rows showed 104/375 (6 verified + 98 partial). At the SC-01b snapshot, corrected counts were 105/375: 7 verified, 98 partial, 250 gap, 19 dependency-blocked, 1 failed.
- The checklist now explicitly distinguishes seven `verified` states from checked completion boxes. Five rows are ticked: B-01, B-07, B-10, D-09 and Q-03.
- Q-03's stated acceptance is “Completed UI row has inspected PNG plus matching source diff.” The current D-09 register row supplies the example: source changes, synthetic input identity, executed tests, built output, and inspected desktop/mobile screenshots. The note also narrows the old hook claim: it requires a proof-like path in a completion claim but does not mechanically match a screenshot to a diff.
- Q-14 and Z-12 stay unchecked. Current evidence does not show all required capability states as visibly distinct, or an acceptance row reopening after its dependency changes.
- The A–Z assessment test now compares the summary state counts to the 375 parsed rows to catch future drift.

## Evidence

- `evidence-sc-03c/az-progress-tests-r1-20261018.log` — 18/18 focused checklist/crosswalk and privacy-row validator tests.
- `evidence-sc-03c/typecheck-progress-r1-20261018.log` — TypeScript check.
- `evidence-sc-03c/web-build-progress-r1-20261018.log` — web build.
- `evidence-sc-03c/az-q03-built-20261018.json` — built A–Z smoke at the Q-03 anchor, desktop and mobile; HTTP 200, no console/page errors, no horizontal overflow.
- `evidence-sc-03c/az-q03-built-20261018.png` and `az-q03-built-20261018-mobile.png` — inspected captures show Q-03 checked and the neighbouring open rows still unchecked.
- `evidence-sc-03c/az-d09-build-final-r2-20261018.png` and its mobile counterpart — inspected D-09 example.
- `evidence-sc-03c/README.md` records synthetic fixture identity and exact D-09 run evidence.

No customer material was used. The earlier SC-01b response has its own Jev approval; this combined A–Z / source-register checkpoint will receive a fresh review of the exact staged content and evidence. Checkpoint selected by Codex under Daniel's updated rule: `az-audit-drawing-register`.
