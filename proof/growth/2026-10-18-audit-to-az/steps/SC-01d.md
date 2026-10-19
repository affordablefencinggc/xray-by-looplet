# SC-01d — Reassess stale Q-14 and Z-12 statuses

**Status:** assessment correction verified; no new A–Z row completed or checked. Browser screenshot inspection remains pending.

## Request

Use the Professional A–Z as the running acceptance list and tick rows only as their complete stated behavior is implemented and proven.

## Assessment correction

- **Q-14 — Honest capability states:** changed from stale `verified` to `partial`. The A–Z register distinguishes gap, partial, in-progress, failed, dependency-blocked, and verified; it does not represent `planned` as a separate A–Z state. No current row-specific test demonstrates that planned, partial, failed, and verified remain visibly distinct. The other capability checklist's planned option does not prove this A–Z acceptance.
- **Z-12 — Proof expiry after changes:** changed from stale `verified` to `partial`. The rule is stated, and a separate task ledger checks freshness for tasks that declare dependencies. The A–Z does not bind rows to dependencies or reopen a completed checkbox when its code, proof, or declared build changes; no current A–Z acceptance test demonstrates this.
- Both rows remain unchecked. No other row's status or checkbox changed in this slice.

## Evidence

- `../evidence-sc-01d/generate.log` — generator reports 28 categories and 375 requirements.
- `../evidence-sc-01d/focused-test.log` — 7/7 focused tests pass, including checklist-state count reconciliation.
- `../evidence-sc-01d/catalogue-state-check.json` — 375 rows, the same five checked and verified IDs, and Q-14/Z-12 each `partial` and unchecked.
- `../evidence-sc-01d/local-route-check.json` — local report HTTP 200; 375 total, five checked, five assessed as verified; Q-14 and Z-12 are open and display the corrected partial status.
- `git diff --check` — clean apart from existing line-ending conversion notices.

## Result

At the SC-01d snapshot, A–Z totals were **5 verified + 100 partial + 250 gap + 19 dependency-blocked + 1 failed = 375 requirements**. The five checked rows were B-01, B-07, B-10, D-09, and Q-03. The corrected statuses improved accuracy; they did not count as product-feature completion.

No customer documents or customer-derived imagery were read or included. Jev approved the earlier user-facing status correction on 2026-10-18 (accuracy, coverage, clarity); the combined checkpoint receives a fresh review. Checkpoint selected by Codex under Daniel's updated rule: `az-audit-drawing-register`.
