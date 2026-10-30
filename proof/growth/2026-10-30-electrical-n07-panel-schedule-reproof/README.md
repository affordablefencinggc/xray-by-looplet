# N-07 panel schedule follow-up - wave 29

## Current branch and state

- Feature branch: `feature/electrical-n07-panel-schedule-reproof`.
- Latest integration: `7683fbe5d2223dae570a744277ac999d5ba56e5d` (wave 29), merged at `c38f0390751e7a5a9a2eeef3debee755395db18a`.
- N-07 stays partial and unchecked. This branch is proof-only; no electrical source or test file changed.
- The H3 browser proof ran on wave-28 pin `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561`. Wave 29 changed no electrical source or test paths; the five recorded runtime hashes remain unchanged. H3's red/green browser results and 22 reviewed captures carry forward. Current full source, focused, planning, typecheck, build and expiry gates were rerun on the wave-29 branch in H4.
- H3's `verify.mjs` and `verification.log` refer to the pre-wave-29 branch snapshot. The current authoritative verifier is `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h4/verify-current.mjs`, whose log reports 106 checks.

## Behavior and visual evidence

The red-first unit mutation removed only the unknown 3-phase-way guidance. The target assertion is the sole failure (9 pass, 1 expected fail), and the exact original source hash was restored. The expected-red browser checks pass. Green wording passes 6/6 and the panel schedule passes 8/8 at desktop 1280x800 and tablet 834x1112.

Eighteen accepted browser captures plus four excluded raw-Vite setup captures were opened/read and indexed in `h3/capture-review.md`. The raw-Vite attempt is not accepted because it produced `/api/auth/get-session` 404s; the corrected app-env server diagnostic is clean and the server is stopped. The direct feature runs at desktop and tablet pass. In the separate MVA paired view, the phone 390x844 and tablet 820x1180 frames show the existing Read-Only Mode lease; feature behavior inside these frames is unverified and takeover was not attempted.

The fixture is synthetic: C1=9 kW on L1, C2=3 kW on L2, C3=6 kW three-phase with way phase unstated, C4=1 kW on L3. Total is 9+3+6+1=19 kW. Equal C3 distribution adds 2 kW per phase, giving L1/L2/L3 11/5/3 kW. The imbalance (11-3)/11=72.727...% displays as 72.7%, above the supplied 20% threshold. DB-1 has 6 ways, 4 used and spares 5 and 6. The 37 A source is labelled `SYNTHETIC TEST TABLE - not a standard`, revision `SYNTH-REV-A`.

## Gates on the wave-29 branch

- Focused electrical suites: 96 passed, 0 failed.
- Full registered source suite: 14 batches; 5602 tests, 5601 passed, 1 skipped, 0 failed.
- Exact `npx tsc --noEmit`: exit 0, no diagnostics.
- All nine planning Node test files: 70 passed, 0 failed.
- `npm run build`: exit 0 under a Windows Job Object hard cap read back at 20% before resume; zero job processes remained. Database migration was skipped because `DATABASE_URL` was unset. Existing build warnings are retained in the log.
- Default proof expiry: 20 verified rows current, 0 expired, 0 unpinned; 38 partial pins, 2 fresh and 36 stale.
- `node scripts/proof-expiry.mjs --register`: 54 ticked rows current, 0 expired, 0 missing/invalid. No ticked row expired.
- Chief-owned register, coverage, test-manifest and master-plan files are unchanged relative to the wave-29 base. The wave-28 master-plan verifier passed earlier and its generated side effect was restored; that potentially mutating verifier was not rerun on wave 29.
- No package was installed.

The chief re-gates and merges. Keep N-07 partial and unchecked. This evidence does not validate real electrical records, standards, installation, safety, compliance or qualified engineering review. No production, native, hardware or construction claim is made. Keep the register's `Jev review pending` state until Daniel says a model receipt counts.
