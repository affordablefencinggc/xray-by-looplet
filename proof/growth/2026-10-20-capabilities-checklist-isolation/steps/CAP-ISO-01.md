# CAP-ISO-01 — Capability checklist project isolation

**Status:** Implemented and verified on `codex/automatic-live-plan-trace-20261017`.

## Scope

Keep the local “Capabilities & live checklist” self-checks attached to the active project. When a project changes, the previous project's checks must not flash, be editable, or be saved into the new project while its checklist state is loading.

## Change

- Checklist state is loaded from the storage key for the requested project ID and carries that ID with the loaded snapshot.
- A snapshot for another project renders as not ready with no checks; its checkboxes are disabled until the matching project snapshot is loaded.
- A write is accepted only when the active project ID and loaded snapshot ID match.
- Invalid stored values remain isolated to their project and return the existing local read-error message.
- Added focused regression coverage and registered the test in the source-test manifest.

## Verification

- Focused test: 3 passed, 0 failed — `validation/focused-test.log` and `focused-test.exit-code.txt`.
- Registered source suite: 2,533 passed, 0 failed, 0 skipped — `validation/source-suite.log` and `source-suite.exit-code.txt`.
- Typecheck: exit 0 — `validation/typecheck.log` and `typecheck.exit-code.txt`.
- Scoped ESLint: exit 0 — `validation/lint.exit-code.txt` (ESLint emitted no diagnostics).
- Development production bundle: exit 0 — `validation/build-dev.log` and `build-dev.exit-code.txt`.
- `git diff --check`: exit 0; source-test manifest entry present — `validation/diff-check.exit-code.txt`.
- Fast CDP browser scenario: PASS, 38/38 operations, 0 browser errors — `browser/capabilities-project-switch-r7/browser-results.json`.
- Browser proof uses two synthetic project IDs. It confirms separate stored checks, that an edit in Project B leaves Project A unchanged, return-to-A behavior, search and checked filtering, clean close, and tablet dialog bounds. Screenshots: `project-a-checklist-desktop.png`, `project-b-checklist-desktop.png`, and `project-b-checklist-tablet.png` in the same run directory.

## Limits

- The development production bundle compiled. A browser scenario against the built preview remains unverified; the successful interactive browser proof is against the development app.
- This change scopes checklist self-checks by project on the current browser profile. It does not implement account-level/user-level storage isolation.
- No A–Z requirement was checked off by this change.
- No customer project or drawing was used; the browser fixtures are synthetic.
