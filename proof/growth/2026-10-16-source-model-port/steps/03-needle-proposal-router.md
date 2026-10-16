# Step 03 — Guarded Needle proposal router

## Requirement

Expose Needle-assisted tool proposals to the MCP surface without giving the
router authority to execute a proposed action; force telemetry off.

## Source change

- Commit: `1316e7bc` — `feat(mcp): add guarded local Needle action proposals`.
- Added `engine/server/needle_router.py`, optional dependencies in
  `engine/server/requirements-needle.txt`, router tests, and MCP handlers in
  `engine/server/mcp_server.py`.
- The router returns validated proposals only; the application remains the
  executor. Its telemetry setting is forced off, with a bounded tool allowlist
  and optional local model dependency.

## Executed checks

- `$env:PYTHONPATH='engine/python'; python -m pytest -q engine/python/xray engine/server`
  — 361 passed, 1 skipped, 243 subtests passed, including the MCP and Needle
  router tests.
- `git diff --check` — passed for the final integration change.

## Visible evidence

This is a guarded server tool path with no user-facing visual state; no
screenshot applies.

## Limits

The integration proposes actions. It does not execute them or enable telemetry.
