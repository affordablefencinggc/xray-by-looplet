# N-07 current-integration reproof handoff

## Decision taken

Keep N-07 partial and unchecked. This branch carries proof only; the register, coverage and source-test manifest are chief-owned and were not changed.

## Tested source and branch

- Feature branch: `feature/electrical-n07-panel-schedule-reproof`.
- Tested integrated source pin: `7ffa125d3ef542b6fa724e1fe6419f0ed91a7561` (wave 28).
- The proof checkout merged that integration at `0c90009174625f5052e34017814ede119b57ebeb`; the current five runtime source hashes match the tested pin.
- The reproof does not modify product source/tests or install a package.

## Evidence to re-gate

- Current proof overview: `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/README.md`.
- Current H3 capture review and 106-check verifier: `proof/growth/2026-10-30-electrical-n07-panel-schedule-reproof/h3/capture-review.md`, `h3/verify.mjs`, `h3/verification.log`.
- Expected-red unit mutation fails only the target assertion (9 pass, 1 fail); the browser expected-red is green because it proves the missing guidance in the counterfactual. The exact source SHA was restored.
- Wording green: 6/6 at desktop 1280x800 and tablet 834x1112. Panel-schedule green: 8/8 at each viewport. There are 18 current proof captures and 4 excluded raw-server setup-attempt captures; all 22 were opened/read and indexed.
- Manual synthetic arithmetic: total 19 kW; phases 11/5/3 kW; imbalance 72.7% against supplied 20% threshold; DB-1 has 6 ways, 4 used, spares 5 and 6.
- Focused tests 96/96; registered source suite 5591 passed, 1 skipped, 0 failed (5592 total); planning tests 70/70; exact `npx tsc --noEmit` exit 0; build exit 0 under the verified 20% CPU hard cap.
- Expiry: 20 verified rows current, 0 expired, 0 unpinned; 53/53 ticked register rows current, 0 expired. No ticked row expired.
- The default expiry check reports 38 partial rows with pins, 2 fresh and 36 stale; this does not change this row's partial state. Chief-owned files were verified unchanged.

## Limits

The direct synthetic journeys pass at desktop and tablet. The MVA phone (390x844) and tablet (820x1180) frames were blocked by an existing Read-Only Mode workspace lease; feature behavior is not verified inside those frames and takeover was not attempted. The fixture does not validate real circuit or equipment records, installation, standards, safety, compliance or engineering review. No production, native or hardware claim is made.

The chief re-gates and merges. Keep the register's `Jev review pending` state until Daniel says a model receipt counts.
