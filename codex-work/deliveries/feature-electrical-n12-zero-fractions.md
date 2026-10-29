# Delivery: N-12 sourced zero fractions

Branch: `feature/electrical-n12-zero-fractions`.

The feature source is pinned at `80cc2d67ff8867ea0ce2e30d7be125cc9ecbda0c`. The H1 proof commit is `0ae0d7b5963d704f3e4fd5c4c0dc5e2f814e1abd`. Integration `3d714f1b46ca4f8ff9ba8fabca3076829f4a0947` was merged; the final green browser run and gates use merge tip `aace740ab0b278802ad6bb993ea08cfcac2c7885`. H2 is `76b706692ca41d5da3c31f2077dd767cd800cad7`; the final handover note and review receipt follow it.

## Row and change

| Row | Before | After | Register checkbox |
|---|---|---|---|
| N-12 | Partial | Partial | Unchecked |

When a person supplies source references, an explicitly entered zero battery usable fraction now produces 0 kWh usable energy, and an explicitly entered zero EV charger simultaneity produces 0 kW coincident load. Missing simultaneity remains Unknown. Negative values, values above one, and missing sources remain refused. Positive values whose product underflows to zero remain refused; only an exactly zero fraction can produce a valid zero result.

The source changes are limited to `src/studio/industries/electrical/energySystemCheck.ts`, `electricalForm.ts`, `energySystemCheck.test.ts` and `electricalForm.test.ts`. H0 adds tests before the fix; the H0 baseline has expected failures. A later test first failed on positive underflow before the final guard was committed. The test and fix commit pins are recorded in `proof/growth/2026-10-29-electrical-n12-zero-fractions/README.md` and `steps/N-12.md`.

## Browser and calculation evidence

- H0 expected-red at desktop 1280x800 and tablet 834x1112: each baseline run refused both sourced zero inputs. Each had 3/3 checks, zero browser errors and two captures. The four captures were opened.
- H1 green at desktop 1280x800: 5/5 checks; at tablet 834x1112: 4/4 checks. A sourced zero gives 0 kWh and 0 kW; missing simultaneity stays Unknown. Both had zero browser errors. The four final captures were opened.
- The desktop multi-view-audit capture shows the phone and tablet frames. Both displayed Read-Only Mode because the project was already open in the desktop window. The direct 834x1112 tablet run was editable and passed. No phone editing claim is made.
- Hand checks: `10 kWh x 0 = 0 kWh`; `7.4 kW x 0 = 0 kW`; `1e-200 x 1e-200` underflows to zero and is refused by the range guard.

Proof package: `proof/growth/2026-10-29-electrical-n12-zero-fractions/`. The commit-pinned verifier is `h2/verify.mjs`; its passing output is `h2/verification.log`.

## Merged-tip gates

- Focused electrical tests: 81/81 passed.
- Full source suite: 5,427 total; 5,426 passed, 0 failed, 1 skipped across 14 batches.
- Real `npx tsc --noEmit`: exit 0.
- Planning suites: 34/34 passed.
- `node scripts/proof-expiry.mjs`: 19 verified rows current, 0 expired; 39 pinned partial rows, 3 fresh and 36 stale.
- `node scripts/proof-expiry.mjs --register`: 48/48 ticked rows current, 0 expired. No ticked row expired.
- The H2 verifier checks all eight red/green captures for SHA-256, file length and PNG dimensions; checks their source pins and run results; and confirms the register, coverage outputs and test manifest match integration.

The full web build was not run. The project requires the DANS1 build worker, which runs `npm ci` in its isolated snapshot. The current install authorization covered this clone only if its dependencies were missing; the dependencies were present, so I did not start the worker. No local build was started because no 20 percent aggregate CPU cap was established.

## Remaining boundary

N-12 remains partial and unchecked. Inputs remain typed and source-bound; there is no equipment or manufacturer library, yield, shading, orientation, temperature, battery-life or grid-connection model, protection or earthing review, wiring rule, or qualified electrical review. No standards data was added. No safety, compliance, production, native or hardware claim is made.

The register, coverage files and test manifest are unchanged relative to integration `3d714f1b`; the verifier checks that diff. The register must keep `Jev review pending` until Daniel says a Jev model review receipt counts. The content review receipt is `proof/growth/2026-10-29-electrical-n12-zero-fractions/review/jev-review-receipt-r1.json`.
