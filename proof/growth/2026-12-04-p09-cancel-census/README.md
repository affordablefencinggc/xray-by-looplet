# P-09 cancellation census correction

The stock cancellation census at `6e4e4c396c69300ece47c2c5fd5a64da007d5663` passed 9 of 10 tests. Its one failure named exactly `lib/pricingResearchBudget.server.ts` and `lib/pricingResearchUsage.server.ts`. Its pricing-research entry also described the operation as storing nothing. [Original TAP](before.tap.gz)

The proposed diff changes that one entry. It identifies the durable SQL credit hold and settlement keyed by a hash of the request ID. It distinguishes cancellation before provider dispatch from cancellation after dispatch, including an unknown charge. Candidate links stay on screen. The two production modules enter the files column, and `lib/pricingResearchBudget.test.ts` joins the existing provider test in the tests column. [Applicable patch](chief-cancel-census.patch)

With the proposal loaded in memory, the same ten tests passed. The verifier also passed `git apply --check` against the checkout, applied the patch to a disposable LF copy using Git, compared the resulting bytes with the ESM loader, and confirmed that the physical census retained its original bytes. The projected Git blob is `f51e063c195ba2e8e802008add5d94154d0c94ca`. [Receipt](receipt.json) / [Passing TAP](after.tap.gz)

Run the independent verification, or run only the projected census.

```sh
node proof/growth/2026-12-04-p09-cancel-census/verify.mjs
node --import ./proof/growth/2026-12-04-p09-cancel-census/register-census.mjs --test --test-concurrency=1 src/studio/persistence/adversarialCancelFiles.test.ts
```

The loader verifies patch, input and output hashes and delegates every module other than the designated census to Node. The physical census and its owner-controlled directory were read only in the private checkout. [Verifier](verify.mjs) / [Loader](register-census.mjs)
