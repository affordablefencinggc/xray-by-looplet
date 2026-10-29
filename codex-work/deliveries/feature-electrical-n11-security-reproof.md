# Delivery note: N-11 current-integration security reproof

Branch: `feature/electrical-n11-security-reproof`
Product pin tested: `b614b730c6094de2b12fa9868b89c87b63eecc19`

This is a proof-only recheck of N-11 at the current integration pin. The row remains partial and unchecked. No application source, source test, manifest, register, coverage, lockfile, or dependency files changed.

## Evidence

- H1: `proof/growth/2026-10-30-electrical-n11-security-reproof/h1/steps/N-11-current-integration.md`
- Browser results: expected-red `h1/browser/N-11-red-r5.json`; green `h1/browser/N-11-green-r4.json`.
- H2: `proof/growth/2026-10-30-electrical-n11-security-reproof/h2/verification.log` and `h2/verify.mjs`.

The expected-red historical review baseline lacked the security-record section (17/17 operations passed at each requested viewport). The integration green run passed 84/84 desktop operations at 1280x800 and 73/73 direct tablet-size operations at 834x1112, with zero browser errors. It records four typed and two synthetic CSV-imported rows; preserves source file and line, reports the incomplete row and repeated identifier, rejects the extra password column without retaining or returning the sentinel, and keeps the restricted-record existence flag separate. All 14 green screenshots and both expected-red screenshots were opened and read.

Focused tests were 90/90. The full source suite was 5,518 passed, 1 skipped, 0 failed across 14 batches (5,519 total); planning/governance 34/34; exact `npx tsc --noEmit` exit 0. The web build exited 0 under a verified 20 percent CPU cap, using `node scripts/with-app-env.mjs vite build` without running database migration. Existing build warnings are in the H2 gate logs.

Final expiry: 18 verified rows current, 0 expired, 0 unpinned. The `--register` gate reports 51 ticked rows current and 0 expired; no ticked row expired.

The MVA phone frame (390x844) and embedded tablet frame (820x1180) displayed the existing read-only workspace lease. Their N-11 feature states are unverified; no take-over or write action was used. The separate direct 834x1112 browser run passed.

## Verification boundaries

This proof covers synthetic typed/imported records and local UI behavior only. It does not validate actual cameras, access control, installed devices, security effectiveness, standards, compliance, qualified review, production, native applications, or hardware. The register and coverage remain chief-owned; the chief re-gates and merges. No packages were installed.
