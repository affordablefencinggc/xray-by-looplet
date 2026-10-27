# N-11 H0 verification

Baseline: the new N-11 form test failed before implementation because the strict electrical form did not accept the security schedule fields. See `red-security-form.log` (61 passed, 1 failed, expected exit 1).

After implementation:

- `npx tsc --noEmit`: pass, exit 0 (`typecheck.log`).
- Focused electrical form, schedule, importer and issue-text suites: 84 passed, 0 failed (`focused-tests.log`).
- Registered source suite: 4,426 passed, 0 failed, 1 skipped across 13 batches (`source-suite.log`).
- Professional coverage and industry coordination suites: 34 passed, 0 failed (`planning-suites.log`).
- `git diff --check`: pass.

All examples are synthetic. The schedule stores supplied identifiers, descriptions and sources, plus a separate boolean for restricted-record existence. It has no credential-value field. The fixed CSV header rejects extra columns and the importer returns no row data on refusal.
