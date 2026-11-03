# N-11 wave 31 recheck

Requirement: Device coverage and restricted credentials stay separate.

State: partial and unchecked. This recheck adds evidence only; it does not change the chief-owned register.

Tested integration commit: `2afdefae51ec4ae9968b7d6c44fdd903b9d08480`. The explicitly requested `7683fbe5` integration commit is an ancestor. N-11 H0 code commits remain `2cd2b1535` and `68b72bd50`.

The historical pre-N-11 UI baseline produced expected red: the security schedule section was absent, 17/17 planned checks passed at 1280x800 and 17/17 at 834x1112, and there were no browser errors. The current code produced green: 84/84 at 1280x800 and 73/73 at 834x1112, with no browser errors. Scenarios use real CDP pointer events and synthetic inputs.

The current journey records four typed and two CSV-imported devices. It reports the supplied repeated ID and missing area, retains source references, refuses an extra password column and clears the pasted value, keeps the restricted-record existence checkbox separate, and persists the draft after reload. All 16 successful captures were opened and read; details and filenames are in `capture-review.md`, while capture hashes and dimensions are in `browser/N-11-red-wave31-r2.json` and `browser/N-11-green-wave31-r5.json`.

Checks: focused N-11 90/90; source suite 5,635 passed, 1 skipped, 0 failed; exact `npx tsc --noEmit` exit 0; planning 34/34; capped local web build exit 0 at 20 percent; default expiry 20/20 verified proofs current; register expiry 55/55 checked rows current and 0 expired. The exact commands and logs are under `gates/`.

MVA: desktop is shown beside phone and tablet device frames. Both frames show the shared workspace Read-Only Mode, so N-11 behavior in those embedded frames is unverified; direct tablet behavior is verified at 834x1112. CUA did not expose a browser host, so MVA ran in the local headless Chrome CDP session. No takeover action was used.

Remaining limits: no plan/image-derived device coverage, camera-view or access-rule evaluation, security-effectiveness check, standards validation, installed-device review, qualified review, production, native, or hardware claim. The initial H3 red attempt failed in preview readiness before browser launch; it is recorded as infrastructure failure and excluded. A corrected readiness probe was used for the passing expected-red retry.
