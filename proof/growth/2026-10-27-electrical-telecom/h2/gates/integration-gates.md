# N-10 integration gate result

Gate target: fetched integration tip `1360a218dd07d5a5d260723b1ff3faf55e10c65e`. It was already an ancestor of feature commit `07262a158a8f07cd285ef49c93ff99b1a21f58de` (`git rev-list --left-right --count HEAD...FETCH_HEAD` returned `12 0`), so there was no integration merge to record.

## Results at feature commit `07262a158a8f07cd285ef49c93ff99b1a21f58de`

- `npx tsc --noEmit`: PASS.
- `node scripts/run-src-tests.mjs`: PASS, 4,419 tests, 4,418 passed, 0 failed and 1 skipped.
- The five professional coverage and industry coordination suites: PASS, 34 tests, 0 failed.
- Wrapped Vite web build: PASS. It ran under a Windows Job Object hard cap set and read back at 20 percent of 32 logical processors; the build job had 0 active processes after exit. See `web-build-cap.json` and the stdout/stderr logs.
- `node scripts/proof-expiry.mjs`: FAIL, exit 1. The integration tree contains 2 expired rows (`R-01`, `R-02`) and 9 stale partial rows (`X-07`, `U-05`, `U-06`, `Z-09`, `C-12`, `T-05`, `R-14`, `R-08`, `R-07`) in other lanes. Those paths are outside this N-10 lane. N-10 did not appear in the stale or expired entries.

The proof-expiry failure blocks delivery. No delivery note, branch push or outbox delivery line is created from this gate run. N-10 remains partial and unchecked; work continues with the next Topic 2 row.
