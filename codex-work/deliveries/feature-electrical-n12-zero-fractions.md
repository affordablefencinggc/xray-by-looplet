# Delivery: N-12 sourced zero fractions

Branch: `feature/electrical-n12-zero-fractions`.

The feature source is pinned at `80cc2d67ff8867ea0ce2e30d7be125cc9ecbda0c`. The H1 proof commit is `0ae0d7b5963d704f3e4fd5c4c0dc5e2f814e1abd`. Integration `3d714f1b` was merged at `aace740a`; wave 14 integration `8ed455d98f3d61c2ec01333390cbb00406bc0b9a` was then merged at final proof tip `ed743b3949bb0b73c4fe0570d16f497127c5aa29`. Wave 14 changed no electrical source files; the final browser run and gates use the wave 14 merge tip. The `h2/` package contains the refreshed verifier and gate logs.

## Row and change

| Row | Before | After | Register checkbox |
|---|---|---|---|
| N-12 | Partial | Partial | Unchecked |

When a person supplies source references, an explicitly entered zero battery usable fraction now produces 0 kWh usable energy, and an explicitly entered zero EV charger simultaneity produces 0 kW coincident load. Missing simultaneity remains Unknown. Negative values, values above one, and missing sources remain refused. Positive values whose product underflows to zero remain refused; only an exactly zero fraction can produce a valid zero result.

The source changes are limited to `src/studio/industries/electrical/energySystemCheck.ts`, `electricalForm.ts`, `energySystemCheck.test.ts` and `electricalForm.test.ts`. H0 adds tests before the fix; the H0 baseline has expected failures. A later test first failed on positive underflow before the final guard was committed. The test and fix commit pins are recorded in `proof/growth/2026-10-29-electrical-n12-zero-fractions/README.md` and `steps/N-12.md`.

## Browser and calculation evidence

- H0 expected-red at desktop 1280x800 and tablet 834x1112: each baseline run refused both sourced zero inputs. Each had 3/3 checks, zero browser errors and two captures. The four captures were opened.
- H1 green on `ed743b39` at desktop 1280x800: 5/5 checks; at tablet 834x1112: 4/4 checks. A sourced zero gives 0 kWh and 0 kW; missing simultaneity stays Unknown. Both had zero browser errors. The four final captures were opened.
- The desktop multi-view-audit capture shows the phone and tablet frames. Both displayed Read-Only Mode because the project was already open in the desktop window. The direct 834x1112 tablet run was editable and passed. No phone editing claim is made.
- Hand checks: `10 kWh x 0 = 0 kWh`; `7.4 kW x 0 = 0 kW`; `1e-200 x 1e-200` underflows to zero and is refused by the range guard.

Proof package: `proof/growth/2026-10-29-electrical-n12-zero-fractions/`. The commit-pinned verifier is `h2/verify.mjs`; its passing output is `h2/verification.log`.

## Merged-tip gates

- Focused electrical tests: 81/81 passed.
- Full source suite: 5,453 total; 5,452 passed, 0 failed, 1 skipped across 14 batches.
- Real `npx tsc --noEmit`: exit 0.
- Planning suites: 34/34 passed.
- `node scripts/proof-expiry.mjs`: 18 verified rows current, 0 expired; 40 pinned partial rows, 2 fresh and 38 stale.
- `node scripts/proof-expiry.mjs --register`: 48/48 ticked rows current, 0 expired. No ticked row expired.
- The H2 verifier checks all eight red/green captures for SHA-256, file length and PNG dimensions; checks their source pins and run results; and confirms the register, coverage outputs and test manifest match wave 14 integration.

The full web build was not run. The project requires the DANS1 build worker, which runs `npm ci` in its isolated snapshot. The current install authorization covered this clone only if its dependencies were missing; the dependencies were present, so I did not start the worker. No local build was started because no 20 percent aggregate CPU cap was established.

## Remaining boundary

N-12 remains partial and unchecked. Inputs remain typed and source-bound; there is no equipment or manufacturer library, yield, shading, orientation, temperature, battery-life or grid-connection model, protection or earthing review, wiring rule, or qualified electrical review. No standards data was added. No safety, compliance, production, native or hardware claim is made.

The register, coverage files and test manifest are unchanged relative to wave 14 integration `8ed455d9`; the verifier checks that diff. The first content review receipt is preserved at `proof/growth/2026-10-29-electrical-n12-zero-fractions/review/jev-review-receipt-r1.json`; it reviewed the pre-wave-14 note snapshot. The current content review receipt is `proof/growth/2026-10-29-electrical-n12-zero-fractions/review/jev-review-receipt-r2.json`. This content review does not count as owner/model approval. The register must keep `Jev review pending` until Daniel says a Jev model review receipt counts.
