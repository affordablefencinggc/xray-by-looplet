# N-11 wave 31 recheck

Branch: `feature/electrical-n11-security-schedule`
Code and browser pin: `2afdefae51ec4ae9968b7d6c44fdd903b9d08480`
Requested integration `7683fbe5` is an ancestor; this pin also contains wave 31.

This is a proof-only recheck. N-11 remains partial and unchecked because supplied coverage notes are not derived from plans or images, and the worksheet does not evaluate camera views, access rules, security effectiveness, standards, installation, or qualified review. No product source, source test, manifest, register, coverage, lockfile, or dependency changed.

## Browser proof

- Expected-red at the historical pre-N-11 UI baseline: 17/17 operations at desktop 1280x800 and 17/17 at tablet 834x1112; zero browser errors.
- Green at the tested wave 31 source: 84/84 desktop operations and 73/73 direct tablet operations; zero browser errors.
- Green captures: 8 desktop and 6 tablet. Expected-red captures: 1 desktop and 1 tablet. All 16 successful captures were opened and read; see `capture-review.md` and the JSON manifests in `browser/`.
- The synthetic green journey shows six sourced records (four typed and two imported), a missing-area finding, a repeated device ID finding, refusal and clearing of an extra password column, a separate existence-only restricted-record flag, and persistence after reload.
- MVA screenshots 07 and 08 show the desktop page with the injected multi-view frame at phone 390x844 and tablet 820x1180. Both device frames display the existing read-only workspace lease. No take-over or write action was used. Direct tablet feature behavior is covered separately at 834x1112.
- The CUA browser host was unavailable in this run, so MVA was captured in the local headless Chrome CDP session. The scenario injects the multi-view-audit script and captures both requested device states alongside the desktop page.

The first wave 31 expected-red launcher attempt (`browser-red-wave31-r1`) was an infrastructure failure before Chrome launched: its readiness probe requested the full app route and the request timed out/aborted during initial rendering. It is not counted as a product red result. The H3 launcher now probes Vite's lightweight `/@vite/client` endpoint; the full app route remains exercised by the browser scenario. The retry passed at both sizes.

## Gates

- Focused N-11 tests: 90/90.
- Source suite: 5,635 passed, 1 skipped, 0 failed across 14 batches (5,636 total).
- Exact `npx tsc --noEmit`: exit 0.
- Planning suites: 34/34.
- `node scripts/with-app-env.mjs vite build`: exit 0 on Daniels inside a Windows Job Object hard-capped at 20%; cap read-back succeeded and no child process remained.
- Default expiry: 20 verified rows current, 0 expired, 0 unpinned; 38 partial rows with pinned proofs, 2 fresh and 36 stale.
- `node scripts/proof-expiry.mjs --register`: 55 checked rows current, 0 expired; no ticked row expired.
- Database migration was skipped because `DATABASE_URL` was unset. No package was installed.

Gate commands and full logs are under `gates/`. `steps/N-11-wave31.md` records the requirement, evidence, and remaining limits.
