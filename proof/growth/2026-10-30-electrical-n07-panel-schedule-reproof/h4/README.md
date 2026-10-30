# N-07 wave-29 integration follow-up

## Branch and code pins

- Row: N-07 remains partial and unchecked; proof only.
- Feature branch: `feature/electrical-n07-panel-schedule-reproof`.
- Latest integration: `7683fbe5d2223dae570a744277ac999d5ba56e5d` (wave 29).
- This branch merged wave 29 at `c38f0390751e7a5a9a2eeef3debee755395db18a`.
- The green/red browser proof in H3 ran on wave-28 code `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561`. Comparing wave 28 to wave 29 shows no electrical source or test paths changed; all five recorded runtime file hashes still match. The current browser proof therefore carries forward for N-07. The current typecheck, full source suite, planning suite, capped build and expiry commands were rerun on the merged wave-29 branch.
- This follow-up has no electrical product source/test change and installs no package.

## Browser and capture evidence carried forward

H3 expected-red and green browser receipts cover desktop 1280x800 and tablet 834x1112. The red-first unit mutation fails only the target unknown-phase guidance assertion (9 pass, 1 expected fail) and restores the exact source hash. The expected-red browser checks pass. Green phase guidance passes 6/6 at each viewport, and the panel schedule passes 8/8 at each viewport with no browser errors.

All 18 accepted H3 captures and four excluded raw-Vite setup captures were opened/read and are indexed in `h3/capture-review.md`; image size, dimension and SHA checks passed. The failed setup run is not accepted evidence because its raw Vite launch produced `/api/auth/get-session` 404s. The corrected wrapper diagnostic is clean.

The direct feature runs are the desktop and tablet results. The separate MVA desktop view showed phone 390x844 and tablet 820x1180 frames blocked by an existing Read-Only Mode lease. Those frames do not verify feature behavior, and takeover was not attempted.

## Synthetic result arithmetic

C1=9 kW on L1, C2=3 kW on L2, C3=6 kW three-phase with the way phase unstated, and C4=1 kW on L3. Total connected load is 9+3+6+1=19 kW. Equal distribution of C3 adds 2 kW on each phase, giving L1=11, L2=5 and L3=3 kW. The largest imbalance is (11-3)/11=72.727...%, displayed as 72.7%, above the supplied synthetic 20% threshold. DB-1 has 6 ways, 4 used and spare ways 5 and 6. The 37 A device source explicitly says `SYNTHETIC TEST TABLE - not a standard`, revision `SYNTH-REV-A`.

## Current gates on the wave-29 merge

- Focused electrical tests: 96 passed, 0 failed.
- Full registered source suite: 14 batches, 5602 tests, 5601 passed, 1 skipped, 0 failed.
- Exact `npx tsc --noEmit`: exit 0, no diagnostics.
- All nine planning Node test files: 70 passed, 0 failed.
- `npm run build`: exit 0 under a Windows Job Object hard cap verified at 20% before resume; 0 active job processes after exit. Database migration was skipped because `DATABASE_URL` was unset. Existing build warnings are logged.
- Default expiry: 20 verified rows current, 0 expired, 0 unpinned; 38 partial rows with proof pins, 2 fresh and 36 stale.
- Register expiry: 54 ticked rows current, 0 expired, 0 missing/invalid. No ticked row expired.
- No row was changed to expired by this merge. Chief-owned register, coverage, manifest and master-plan paths are unchanged from the wave-29 base.
- The earlier H3 `verify-master-plan.mjs` run at wave 28 passed; its generated `proof/master-plan.json` side effect was restored before the wave-28 handoff. The current follow-up does not rerun that mutating helper.

The authoritative current verifier is `h4/verify-current.mjs`; its log is `h4/verification.log`. It validates the current wave-29 branch base, H3 carry-forward source hashes and capture review, current H4 test/build/expiry logs, row boundaries and chief-owned path immutability.

## Delivery boundary

The chief re-gates and merges. Keep N-07 partial and unchecked. Synthetic user-entered results do not validate real circuits, equipment, standards, installation, safety, compliance or qualified engineering review. No production, native, hardware or construction claim is made. Keep the register's `Jev review pending` state until Daniel says a model receipt counts.
