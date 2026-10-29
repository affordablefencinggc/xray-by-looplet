# N-11 current-integration reproof

Status: proof-only recheck; N-11 remains partial and unchecked.

## Pins and scope

- Branch: `feature/electrical-n11-security-reproof`.
- Tested product tree and current integration pin: `b614b730c6094de2b12fa9868b89c87b63eecc19`.
- Historical expected-red review baseline: `f88ee8aa728dce5b73cf13d181076bf72a5744a8`.
- No application source, source test, manifest, register, coverage, lockfile, or dependency changes were made in this reproof.
- The baseline browser run temporarily used the five claimed UI/form files from the review parent. The integration source was restored byte-for-byte before the green run; see `source-switch-integration-r3.json` and its command log.

## Gates

- Focused N-11 tests: 90 passed, 0 failed (`h0/focused-tests.log`).
- Full source suite: 14 batches, 5,518 passed, 1 skipped, 0 failed (5,519 total).
- Planning/governance suite: 34 passed, 0 failed.
- Exact `npx tsc --noEmit`: exit 0.
- Web build: exit 0 under a verified Windows Job Object CPU hard cap of 20 percent. The build was `node scripts/with-app-env.mjs vite build`; it did not run the separate database migration. Existing build warnings are recorded in `h2/gates/web-build.stderr.log`.
- Final proof expiry: 18 verified rows current, 0 expired, 0 unpinned. `--register`: 51 ticked rows current, 0 expired; no ticked row expired.

## Browser evidence

The expected-red baseline run confirms the historical review parent does not render the N-11 security-record section: 17 of 17 operations passed at both 1280x800 and 834x1112, with zero browser errors and one capture per viewport. Both red captures were opened and read. Result: `h1/browser/N-11-red-r5.json`.

The current integration green run passed 84 of 84 operations at 1280x800 and 73 of 73 at 834x1112, with zero browser errors. It records six supplied device rows: four typed and two imported from pasted CSV lines 2 and 3. The draft retains an incomplete row without an area and flags the repeated `CAM-SYN-01` identifier for review across two supplied sheets. An extra `password` CSV column refuses the whole import and leaves the textarea cleared; the synthetic credential sentinel is not returned or retained. The separate restricted-record checkbox is recorded without credential details. These are user-entered synthetic inputs, not real project records. All 14 green captures were opened and read. Results: `h1/browser/N-11-green-r4.json` and `h1/runs-green-r4/`.

Desktop result: 1280x800, 84 of 84 operations passed; eight captures reviewed.

Direct tablet-size result: 834x1112, 73 of 73 operations passed; six captures reviewed.

Phone result: the MVA 390x844 frame showed `Project is currently open in another window (Read-Only Mode)`. Its feature behavior is unverified. The embedded MVA tablet frame at 820x1180 showed the same lease notice, so its feature behavior is also unverified. No takeover or write action was used. Direct tablet-size behavior was checked separately at 834x1112. The two MVA captures are included in the eight desktop captures.

## Limits

This reproof checks only the synthetic typed/imported schedule, source notes, repeated and missing-field findings, refused credential-column clearing, and the separate existence flag. It does not assess camera views, access-control rules, installed devices, security effectiveness, standards, compliance, qualified review, production, native applications, or hardware. N-11 remains partial and unchecked for chief re-gating.
