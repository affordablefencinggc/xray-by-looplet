# N-05 merged-tip gates

Feature source pin: `2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f`.
Integration merged: `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561`.
Branch tip used for browser and gates: `3fd33218997f5bdfd2db8cb0d1cca0243065990f`.
Host: `DANIELS` for the local web build. No package installation was performed.

## Tests

- Test-first red proof: both targeted N-05 red runs exited 1 on baseline `9253473d2b570ab3967c586dda5c71c037280211`; the source restore receipt records byte-for-byte restoration. The N-05 electrical source files were unchanged from that baseline through the latest integration `7ffa125d3`.
- Focused N-05 suites at the merged tip: 105 passed, 0 failed.
- Full source suite via `node scripts/run-src-tests.mjs`: 5,602 tests total; 5,601 passed, 1 skipped, 0 failed across the registered batches.
- Planning/governance suites: 34 passed, 0 failed.
- Exact `npx tsc --noEmit`: exit 0.

ASCII logs are in `h2/merged-gates/`; `log-normalization.json` records the SHA-256 hashes of each normalized log and its raw byte copy in the local temp archive. `tsc-exact.log` records the exact TypeScript command and exit code.

## Build

`npm run build` exited 0 inside a Windows Job Object hard cap of 20 percent (2000/10000), read back before resuming the process. The build process tree ended with zero active job processes. It ran on host `DANIELS`, not DANS1. The database migration skipped because `DATABASE_URL` was unset. Existing dynamic-import and large-chunk warnings are retained in `h2/merged-gates/build.stderr.log`.

## Proof expiry

Both `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register` completed on the merged branch tip. Default view: 20/20 verified rows current, 0 expired; 38 partial proof pins, 2 fresh and 36 stale while their states remain partial. Register view: 53/53 ticked rows current, 0 expired. No ticked row expired, so none required a same-branch re-proof. The register, public coverage, and test manifest were not edited.

## Browser evidence

Expected-red: 2 captures at desktop 1280x800 and tablet 834x1112 against baseline `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561`, no browser errors. Green: 14 captures across desktop 1280x800, phone 390x844, and tablet 834x1112 with no browser errors. All 16 counted captures were opened and read; details are in `h1/capture-review.md`. One screenshot from the excluded direct-Vite environment attempt was also opened and is disclosed in `h1/attempt-notes.md`.

The side-by-side multi-view-audit frames report Read-Only Mode because the same local project is open in the desktop page. The feature itself was checked in direct phone and tablet Playwright viewports. The audit did not take over the project session. The corrected dev server used the app-env wrapper and its recorded process PIDs, start times, command lines, and shutdown are in `h1/server-r5/`.
