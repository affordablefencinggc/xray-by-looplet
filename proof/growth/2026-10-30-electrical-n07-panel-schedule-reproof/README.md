# N-07 H3 current-integration reproof

## State and tested source

- Row: N-07 remains partial and unchecked; proof only.
- Branch: `feature/electrical-n07-panel-schedule-reproof`.
- Integration source pin: `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561` (wave 28).
- Merge checkout before H3 evidence: `0c90009174625f5052e34017814ede119b57ebeb`; merge base is the integration source pin.
- No N-07 product source or test files changed. The five runtime file hashes in `browser/green.json` match the integration pin. Register, coverage outputs, `scripts/src-test-files.json`, package manifests and lockfile remain untouched.
- No package was installed. `@pdf-lib/fontkit` was already present.

This recheck covers synthetic electrical board/load schedules, phase comparison and the explicit unknown-phase boundary. It does not change the row state or establish electrical design correctness.

## Red and green browser evidence

The red-first unit mutation removed only the 3-phase/unknown-way guidance return in `circuitBoardJoin.ts`. The focused assertion failed as intended: 9 passed and 1 failed. The file was restored to SHA-256 `bea1828dcb5d45a1cf6d50a73edad9a11c0693654d667598972bb5bc574982e3`. Expected-red browser assertions passed at desktop 1280x800 and tablet 834x1112: 6 checks per viewport, with no browser errors.

The green wording journey passed 6/6 at each viewport. It states that the source records must show either three ways, one per phase, or the 3-pole device in the way equipment fields; the supplied records do not show which arrangement applies. The panel-schedule green journey passed 8/8 at each viewport, covering two distinct pasted sources, phase/load cards, board way counts, equipment source fields, phase uncertainty, reload and overflow checks. Four pricing-research requests were cancelled by navigation and are recorded as `net::ERR_ABORTED`; there were no browser errors or failed HTTP responses.

Eighteen accepted H3 captures were opened and read: 4 expected-red, 4 wording-green and 10 schedule-green. Four additional screenshots from the first raw-Vite setup attempt were also opened and read, but excluded from the accepted count because that launch produced `/api/auth/get-session` 404s. The corrected app-env launch had a clean read-only diagnostic. All 22 image observations are in `capture-review.md`, with manifest hashes and dimensions checked by `verify.mjs`.

The separate multi-view audit shows the desktop page with phone 390x844 and tablet 820x1180 frames. Both frames displayed an existing Read-Only Mode workspace lease, so neither frame verifies feature behavior. No takeover was attempted. Direct feature runs at desktop 1280x800 and tablet 834x1112 passed.

## Hand-checked synthetic numbers

The fixture inputs are C1=9 kW on L1, C2=3 kW on L2, C3=6 kW three-phase with its way phase unstated, and C4=1 kW on L3. Total connected load is 9+3+6+1=19 kW. Dividing C3 equally across the three phases adds 2 kW to each: L1=9+2=11, L2=3+2=5, L3=1+2=3 kW. The reported largest imbalance is (11-3)/11=72.727...%, displayed as 72.7%. It exceeds the fixture's supplied 20% threshold. DB-1 has 6 total ways, 4 used and spare ways 5 and 6.

The 37 A device rating cites `SYNTHETIC TEST TABLE - not a standard`, revision `SYNTH-REV-A`. The calculation and threshold are synthetic or user-entered values; they are not electrical advice or a compliance result.

## Tests and gates on the current source pin

- Focused electrical suites: 96 passed, 0 failed.
- Full registered source suite: 14 batches, 5592 tests, 5591 passed, 1 skipped, 0 failed.
- Exact `npx tsc --noEmit`: exit 0, empty diagnostics log.
- Planning: `verify-master-plan.mjs` exit 0, `verify-bom-goldens.mjs` exit 0, planning Node tests 70/70.
- Build: `npm run build` exit 0 under a Windows Job Object hard cap verified at 20% before resume; 0 active job processes after exit. Migration did not run because `DATABASE_URL` was unset. Existing dynamic-import and chunk-size warnings are logged.
- Default expiry: 20 verified rows current, 0 expired, 0 unpinned; 38 partial rows have pins (2 fresh, 36 stale).
- Register expiry: 53 ticked rows current, 0 expired, 0 missing or invalid. No ticked row expired.
- `verify-master-plan.mjs` regenerated two digest lines as a side effect. The original `proof/master-plan.json` was restored exactly and rechecked against the integration pin; it is not part of this delivery.
- The server wrapper and listener recorded for port 8117 are stopped; no listener remains. Attempt history and process details are in `dev-server-process.json` and `attempt-1/`.

## Delivery boundary

The chief owns row register, coverage and test-manifest changes and will re-gate and merge. Keep N-07 partial and unchecked. The synthetic panel schedule does not validate real circuit data, equipment, standards, installation, safety, compliance or qualified engineering review. No production, native, hardware or construction claim is made.
