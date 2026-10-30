# N-07 H2 result

- Branch: `feature/electrical-n07-panel-schedule-reproof`.
- Tested application code pin: `b614b730c6094de2b12fa9868b89c87b63eecc19`.
- H1 proof commit: `2baea3133`.
- No application source changed; this is a proof-only recheck and N-07 remains partial and unchecked.

## Evidence

- Red first: a scoped removal of the 3-phase unknown-way guidance made the exact unit assertion fail (9 passed, 1 expected failure); the browser expected-red assertions passed at desktop 1280x800 and tablet 834x1112. The changed source file was restored byte-for-byte.
- Green phase guidance and the wider panel-schedule browser journey passed at desktop 1280x800 and tablet 834x1112 with zero browser errors. Real import, calculate, save and reload events were used.
- The focused electrical suites passed 96/96. `node scripts/run-src-tests.mjs` passed 103/103. The master-plan and BOM verifiers passed, and all planning test files passed 70/70.
- Exact command `npx tsc --noEmit` exited 0 with no output. The command and exit are recorded in `tsc.log`.
- Exact command `npm run build` exited 0. The full process tree ran inside a Windows Job Object with a 20 percent hard CPU cap; the cap was read back before resume and the job had zero active processes at exit. The build skipped database migrations because no `DATABASE_URL` was configured. Existing chunk-size and dynamic-import warnings remain in the build log.
- All 20 PNG files were opened and reviewed. The verifier matched their hashes and dimensions against the manifests and the capture review table. Manual arithmetic is recorded in `capture-review.md`.
- `node scripts/proof-expiry.mjs` reported 18 verified rows current, no expired or unpinned verified rows, and 38 stale proofs among rows that remain partial.
- `node scripts/proof-expiry.mjs --register` reported 51 ticked rows current and no expired, unpinned, dependency-free or bad-pin rows. The register command reports only and made no register edit.

## Multi-view limit

The direct desktop and direct 834x1112 tablet result views passed. The multi-view-audit phone and 820x1180 tablet frames displayed the app's existing Read-Only Mode lease instead of the electrical result. The lease ID was masked; no takeover was attempted. Those frames do not verify the feature at phone or MVA tablet size.

## Scope

Examples use synthetic records only. No package was installed. No production, native, hardware, safety, compliance or electrical-engineering sign-off claim is made. The register, coverage outputs and shared test manifest were not changed.
