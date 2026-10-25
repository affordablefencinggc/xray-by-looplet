# Post-merge delivery gates

Source tree: `571bffc530d53b9a6bf5b33935e9c8bf1299ffbd` (integration merge included).

- `node scripts/build-countdown.mjs`: exit 0; 56 verified, 106 partial, 375 total.
- `node planning/professional-coverage/generate.mjs`: exit 0; 28 categories, 375 requirements, 68 profiles, workflow revision `99950e12748040cf`.
- `node scripts/run-src-tests.mjs`: exit 0; 202/202 pass, 0 failures. Full output is in `source-tests.log`.
- `npx tsc --noEmit`: exit 0, no diagnostics. See `typecheck.log`.
- Planning suites (`assessment`, `audit-crosswalk`, `audit-reference-lock`, `evidence-paths`, `coordination`): exit 0; 34/34 pass, 0 failures. Full output is in `planning-tests.log`.
- `node scripts/proof-expiry.mjs`: exit 0; 14 verified rows current, 44 partial proofs fresh, 0 stale, 0 unpinned. Full output is in `proof-expiry.log`.
- Pinned N-01 verifier: exit 0; 8/8 checks pass against review, H0, and H1 commits. Output is in `n01-verify.log`.
- Direct synthetic ambiguity check: exit 0; a duplicate existing circuit id was refused without changing the registry, load, way, route, or calculated state. This targeted check is not a persisted source test or browser journey; output is in `ambiguous-rename-direct-check.log`.

The captured Node test output contained terminal glyphs. They were transliterated to ASCII labels (`PASS`, `INFO`, `SUITE`) for the repository proof-text rule; test names, assertions, counts, and outcomes are retained.
