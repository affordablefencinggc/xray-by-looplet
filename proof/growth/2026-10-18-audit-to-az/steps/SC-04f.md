# SC-04f — Quantity creation-origin visibility

**Status:** Verified bounded slice. The broader T-12 acceptance requirement and SC-04 remain open.

## Requirement

Show whether each takeoff measurement was created manually or by the assistant, preserve that origin through edits and merges, and never imply that a model quantity is linked until the app has a verified model-part association.

## Result

- Newly created Measure geometry records `manual`; the assistant trace tool records `assistant`.
- Runs, gates, and source annotations can retain an origin. Merging two recorded runs preserves their common origin, marks different origins as `mixed`, and treats an old/unrecorded input as `unrecorded` rather than guessing.
- The Takeoff view displays aggregate counts and a concise badge/explanation on each measurement row. Old records without the field show “Origin not recorded.”
- Evidence CSV detail rows include the saved origin; aggregate rows do not assign a creation origin.
- “Model-linked” is present as an explicit zero-count category. The UI states that model quantities remain excluded until a verified model-part association exists.

This completes the bounded implementation and visibility slice. It does **not** satisfy T-12 as a whole: a real model-to-measurement association remains absent, so T-12 stays partial and unchecked. No A–Z checkbox changed in this slice.

## Changed source and tests

- `src/studio/domain.ts`
- `src/studio/store.ts`
- `src/studio/Studio.tsx`
- `src/studio/tracing.ts`
- `src/studio/tracing.test.ts`
- `src/studio/takeoffItems.ts`
- `src/studio/takeoffItems.test.ts`
- `src/studio/TakeoffItemsView.tsx`
- `src/studio/TakeoffItemsView.test.ts`
- `src/studio/assistant/takeoffTools.ts`
- `src/studio/assistant/takeoffTools.test.ts`
- `src/styles.css`

The exact code/test patch is preserved in [`source-diff.patch`](../evidence-sc-04f-quantity-origin/source-diff.patch). The source/evidence checkpoint **`quantity-origin-visibility`** is commit `e6b50e755946fe04e27c0eaed435f5941c7a1e01` and was pushed to `origin/codex/automatic-live-plan-trace-20261017`.

## Executed checks

- Focused tests: **78 passed, 0 failed, 0 skipped**. See [`focused-tests.log`](../evidence-sc-04f-quantity-origin/focused-tests.log) and [`focused-tests.exit-code.txt`](../evidence-sc-04f-quantity-origin/focused-tests.exit-code.txt).
- `npm run typecheck`: exit code **0**. See [`typecheck.log`](../evidence-sc-04f-quantity-origin/typecheck.log) and [`typecheck.exit-code.txt`](../evidence-sc-04f-quantity-origin/typecheck.exit-code.txt).
- `git diff --check` on the exact source files: exit code **0**. See [`diff-check.log`](../evidence-sc-04f-quantity-origin/diff-check.log) and [`diff-check.exit-code.txt`](../evidence-sc-04f-quantity-origin/diff-check.exit-code.txt).
- Isolated raw-CDP scenario: **14/14 operations passed**, zero browser errors, zero cleanup errors. The synthetic SVG fixture saved three 10 m runs with origins manual, assistant, and absent/legacy. The rendered Takeoff summary showed counts Manual 1, AI assistant 1, Origin not recorded 1, Model-linked 0. Tablet assertions found all origin badges visible without horizontal page overflow. The isolated preview's stderr separately captured two aborted-request/ECONNRESET traces with status 500; their cause is not established. This is distinct from the browser report's zero page errors and the user-facing preview on port 8080.
- The screenshots demonstrate the rendered quantity-origin summary at desktop, the per-row origin badge and detail at desktop, and the responsive summary/rows at tablet. These screenshots are visual UI proof, not quantity-calculation proof.
- The existing user-facing preview on port 8080 returned HTTP 200 and remained running. The isolated test preview was loopback-only on port 8188 and was cleaned up.

Evidence:

- [Raw-CDP browser report](../evidence-sc-04f-quantity-origin/raw-cdp-r4/browser-results.json)
- [Browser runner receipt](../evidence-sc-04f-quantity-origin/raw-cdp-r4/launcher-results.json)
- [Desktop quantity-origin summary](../evidence-sc-04f-quantity-origin/raw-cdp-r4/01-quantity-origin-desktop-summary.png)
- [Desktop measurement origin rows](../evidence-sc-04f-quantity-origin/raw-cdp-r4/02-quantity-origin-desktop-rows.png)
- [Tablet quantity-origin view](../evidence-sc-04f-quantity-origin/raw-cdp-r4/03-quantity-origin-tablet.png)
- [Repeatable synthetic scenario](../scenarios/sc-04f-quantity-origin-r2.json)
- [Preview health and ownership](../evidence-sc-04f-quantity-origin/preview-health.log)
- [Origin checkpoint push verification](../evidence-sc-04f-quantity-origin/origin-push-verification.log)
- [Isolated preview stderr](../evidence-sc-04f-quantity-origin/raw-cdp-r4/preview.stderr.log)

## Limits

- Model-linked origin is not generated or accepted from any caller because a verified association between a model part and a measurement does not exist yet. Model-derived quantities remain excluded.
- T-12 remains **partial and unchecked**; this slice only distinguishes manual, assistant, mixed, and unrecorded creation origins and makes the absent model link explicit.
- No customer drawing or customer-derived fixture was used. No full production/native build, deployment, structural adequacy, code compliance, or construction-quantity approval is claimed.

## Review and checkpoint

Jev approved the exact prepared source/evidence package on 2026-10-19 (all applicable criteria approved). The request SHA-256 is `b5b62705fb0d298124e9002f70d79088e6c4628861cbbf1752838ddb3f721248`; see [review receipt](../evidence-sc-04f-quantity-origin/jev-review-receipt.json) and [review request](../evidence-sc-04f-quantity-origin/jev-review-request.json).

Jev approved the revised exact source/evidence package, including the isolated preview stderr caveat, and the exact post-commit report on 2026-10-19 (all applicable criteria approved). See [pre-commit review receipt](../evidence-sc-04f-quantity-origin/jev-review-receipt-r2.json) and [request](../evidence-sc-04f-quantity-origin/jev-review-request-r2.json); request SHA-256 `3c2202f76f3816a1f3b2d24348937d3bc762001a7f50fa2ea5a39ef7b570d243`. The post-commit report review is [here](../evidence-sc-04f-quantity-origin/jev-review-receipt-r3.json) with its [request](../evidence-sc-04f-quantity-origin/jev-review-request-r3.json); request SHA-256 `19ed70e11ad4b5567d408679e4418d87287f7c22b4f927fab41c8274453f2c4b`. Superseded requests and receipts are preserved.

Checkpoint: `quantity-origin-visibility`, commit `e6b50e755946fe04e27c0eaed435f5941c7a1e01` (pushed to origin). Only the listed source, test, ledger, and proof paths were included; unrelated checkout changes were left untouched.
