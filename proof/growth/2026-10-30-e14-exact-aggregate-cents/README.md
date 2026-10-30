# E-14: aggregate cents never become unsafe JavaScript numbers (Codex A finding 14; 2026-10-30, worker w-quality)

Branch `feature/qs-e08-component-csv` in `C:\repos\xray-engine-w-quality`, carrying integration `7683fbe5d` (merged at `28cd4e335`).

- **Code commit:** `30fab33e2` (the fix and its tests).
- **Row:** E-14 (partial). Nothing is claimed verified; Jev review is pending.
- **Expiries:** none. No ticked row lists `costControl.ts` or `costControl.test.ts` (`../2026-10-29-quote-pdf-label-wrap/gates/gates.txt`).
- **No new test file.** The test is in `src/studio/pricing/costControl.test.ts`, already in the manifest.
- Gates for the whole delivery: `../2026-10-29-quote-pdf-label-wrap/gates/gates.txt`.

## What was wrong (measured)

Codex A review, `review-2026-10-29/codex-t2.md` section 14: the forecast summed cost to date and final cost as bigint and then stored their minor units (cents) as JavaScript numbers. Above `Number.MAX_SAFE_INTEGER` (9007199254740991 cents, AUD 90071992547409.91) a number cannot hold every cent, and the independent check (`verifyReconciliation`) compared the exact decimal texts with values rebuilt from the rounded numbers and refused a schema-valid reconciliation.

The finding's own input: 91 cost events of AUD 999999999999.99 (each within the 12-digit amount schema; 91 of the 5,000 events allowed), then a forecast with 0 to complete: 9099999999999909 cents.
- Unit test before the fix (`gates/tests-before-fix-at-ab792821.log`): 21 tests, 20 pass, 1 fail: "the schema-valid reconciliation reconciles", actual false.
- In the browser before the fix (`runs-red/`): every figure printed right (the texts were already built from bigints), but the quote hash line under them read "| DOES NOT RECONCILE" at both sizes.

## What changed (`30fab33e2`)

`src/studio/pricing/costControl.ts`: every minor-unit field of the reconciliation (`originalMinor`, each part's `totalMinor`, each variation's and cost's `amountMinor`, the approved, proposed and rejected totals, cost to date, cost to complete, and each forecast's estimate to complete, cost to date at the forecast, final cost and variance) is a `bigint`. The independent check re-derives every total in exact integer cents and compares the latest forecast with its copy through JSON that writes a bigint as its digits (plain `JSON.stringify` refuses a bigint). The panel (`CostControlSection.tsx`) shows only the decimal texts and the over/within flags, so it needed no change. The existing tamper tests now nudge figures by `1n` cents.

Single events were already safe: a 12-digit amount is at most 99999999999999 cents. The reconciliation is computed when shown and is not saved, so no stored record changes shape.

## Evidence

### Unit tests (`src/studio/pricing/costControl.test.ts`)
- After the fix (`gates/unit.log`): 21 tests, 21 pass. The finding-14 test records the 91 costs and the forecast through the app's own functions, then: the reconciliation verifies; no field named `...Minor` anywhere in it is a number that is not a safe integer; cost to date and forecast final cost `90999999999999.09` (9099999999999909 cents), cost to complete and variance `-90999999998425.03` (approved 1574.06, the sealed E-13 example), overrun and over flagged; one cent added to the cost to date, or to the forecast final cost in both of its copies, is refused.
- **Broken on purpose** (`tests/red-mutations.mjs`, `gates/mutations.json`): 4 mutations, each alone, each red; 21/21 again after each restore: the cost to date held as a number again (6 tests red); the forecast final cost held as a number again (4); the check rounding the cost to date through a number before comparing its text (1, the finding-14 test); the check comparing the forecast copies with plain JSON (4).

### Browser journey (`browser/exact-cents.mjs`)
Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses throughout. A typed priced line (Synthetic fence, 7 each at AUD 148.57, tax excluded 10%), quote Q-E14X approved and issued (sealed original budget AUD 1143.99); then in Variations and cost to complete, 91 costs of 999999999999.99 typed into the Cost label, amount, date and source fields and recorded one by one (132 s and 138 s), and a forecast of 0 to complete, then a reload.
- **Green** at `30fab33e2` (`browser/exact-cents.json`): PASS, 2 runs, 12 checks, 6 captures. At both sizes: 91 cost lines; Approved total 1143.99, Cost to date 90999999999999.09, Cost to complete -90999999998855.10, Forecast final cost 90999999999999.09, Forecast variance -90999999998855.10 (over the approved total); the quote hash line has no "DOES NOT RECONCILE"; after a reload the same figures, 91 lines, and still no "DOES NOT RECONCILE". No browser errors.
- **Expected red** with `costControl.ts` from `30fab33e2^` in the working tree (`browser/exact-cents.red.json`, `runs-red/`): failed at both sizes at "the-independent-check-reconciles": the same exact figures, and the hash line ending "| DOES NOT RECONCILE". Restored with `git checkout` afterwards.

### Captures (each opened and looked at)
- `runs/*/01-reconciliation-exact.png`, `02-quote-hash-line.png` (the hash line was already in view, so the two are the same view), `03-after-reload.png`: the figures above, the forecast basis line, the alert "The forecast final cost is above the approved total by 90999999998855.10.", the quote hash on its own, the overrun alert and the first cost lines (2027-01-10 | Synthetic cost 1: 999999999999.99 | source: Synthetic invoice INV-1 ...).
- `runs-red/*/01`, `02`, `99`: the same figures with "| DOES NOT RECONCILE" after the quote hash.

## Limits
- The composed estimate (E-13, `estimateComposition.ts`) still stores its group minor units as numbers, so a sealed quote total itself past the safe range is not covered by this change (not measured here). That is outside this finding; the review's input does not reach it, and a real quote is far below it.
- Development browser and node only. Jev review is pending.

## Proposed register wording

**E-14** (partial; stays partial for its own items): "Codex A finding 14 closed 2026-10-30 (w-quality): every cent figure of the reconciliation is held exactly (bigint), so totals past JavaScript's safe integer range reconcile: 91 costs of AUD 999999999999.99 and a forecast of 0 to complete give cost to date and forecast final cost 90999999999999.09 and the independent check passes (before, the panel said DOES NOT RECONCILE). In the browser at both sizes the 91 costs are typed through the form and the figures and the check hold after a reload. Code commit `30fab33e2`. Proof: `proof/growth/2026-10-30-e14-exact-aggregate-cents/README.md`."
