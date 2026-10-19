# SC-03j — Assistant source-scope dispatch and result boundary

**Status:** verified bounded sub-slice; parent SC-03 and AF-02 remain open

**Checkpoint:** `assistant-source-result-scope`

## Requirement

An assistant action bound to a project and selected drawing/sheet must not start after that source scope changes, and an already-completed result must not be returned as current-source success if the scope changes while the result receipt is being saved.

## Change

- Recheck the immutable project/drawing/sheet scope synchronously at the actual handler-dispatch boundary after the durable tool-intent await.
- Recheck scope after source-bound handlers and edits finish. This compares source scope only, so a legitimate design-revision advance from the edit itself is not mistaken for a source switch.
- If scope changes before the handler, record `tool-not-executed`; if a handler ran and its scope can no longer be confirmed, preserve the uncertain-outcome path.
- After persisting a source-bound `tool-result`, check scope again before returning it to the assistant. If scope changed or could not be confirmed, retain the true result receipt, append `tool-result-scope-changed`, mark the packet blocked, and withhold the result from the current turn.
- Independent reference tools do not inherit the active drawing gate.

## Source files

- `src/studio/assistant/workPacket.ts`
- `src/studio/assistant/workPacketRuntime.ts`
- `src/studio/assistant/workPacket.test.ts`

## Verification

- Focused work-packet tests: **51 passed, 0 failed, 0 skipped**.
- Full `npm run test:src`: **2,483 passed, 0 failed, 0 skipped** across seven batches.
- `npm run typecheck`, changed-file ESLint, `npm run build:dev`, and `git diff --check`: exit 0.
- Evidence summary, committed focused transcript, and exit-code records: `proof/growth/2026-10-18-audit-to-az/evidence-sc-03j-source-result-race/`. Check transcripts and the full source-suite transcript are retained locally but excluded from the commit; the summary records results and per-batch aggregates.
- Tests use synthetic snapshots and deferred promises. No customer plan, live provider, or browser session was used.

## Limits

This closes two asynchronous source-scope windows in governed assistant work; it does not complete the broader AF-02 or parent SC-03 acceptance, and no A–Z checkbox changes. Full UI/provider concurrency is not exercised. The separately identified `manage_source_sheet` expected-revision binding is outside this slice and remains open.

## Review and commit

Jev approved the exact staged source, tests, proof, and records before the local checkpoint commit. Receipt: `C:/Users/danie/.codex/reviews/sc-03j-assistant-source-result-scope-20261019-r2.receipt.json`. Commit: `2ab480c947daacc2de4b6b76e90e57e9595b0f90`. No push or merge is claimed.
