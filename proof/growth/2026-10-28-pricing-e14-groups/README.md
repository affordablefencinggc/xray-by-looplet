# E-14 Chrome QA finding: cost control dropped a same-currency tax group (2026-10-28, worker w-quality)

Branch `feature/pricing-e14-groups` in `C:\repos\xray-engine-w-quality`, from integration 6bdf2f33. Code commit `85ef32c0e`; evidence after it. No register edit; Jev review pending; development browser only.

## Finding (Chrome QA, proof/growth/2026-10-28-chrome-audit-E-14-E-15-current on feature/chrome-checklist-audit)

A sealed quote held an AUD 1650.00 tax-excluded group and an AUD 3000.00 tax-included group. Cost control showed an original budget of AUD 1650.00, gave no way to include or choose the second group, and silently left out 3000.00. Seen at both sizes. Reproduced here by the red run below.

Cause: `costControl.ts` `chooseCurrency` took the first sealed group with the chosen currency. The pure layer even refused to pick a currency with "Choose the currency to measure against: AUD, AUD". The panel listed AUD once and passed "AUD", so the first group won.

## Fix

- `costControl.ts`: the baseline for a currency is every sealed group in that currency, summed (here 4650.00). The parts are returned on the reconciliation as `originalParts` (`tax excluded (10%) 1650.00`, `tax included 3000.00`). Currency choice counts distinct currencies. The independent `verifyReconciliation` now also refuses an original budget that is not the sum of its listed parts.
- `CostControlSection.tsx`: the original budget shows its parts when there is more than one: "AUD 4650.00 (1650.00 tax excluded (10%) + 3000.00 tax included)".
- Variations and costs are still recorded per currency, so they apply to the whole budget in that currency.

## Evidence

- Unit: `src/studio/pricing/costControl.test.ts` has three new tests, 13/13 (`gates/unit-costControl.log`). The fixture asserts it really has two AUD groups. Baseline 4650.00 with its parts, a 1000.00 cost and an approved 350.00 variation give 5000.00 approved and 4000.00 to complete, the check refuses a reconciliation with a missing part, and the panel source shows the parts. There are 3 mutations, all red (`gates/mutations.json`).
- Browser: headless Chromium, real clicks and keys, both sizes (`browser/e14-groups.mjs`). The quote is made through the app's own forms, following the Chrome QA steps: two typed rates (1500 plus 10% tax, 3000 including tax), then review, approve and seal, then mark as issued. The result is `browser/e14.json`: PASS, 8 checks, 4 captures, 0 browser errors.
  - The sealed groups are `[AUD exclusive 1650.00], [AUD inclusive 3000.00]`.
  - The original budget reads "AUD 4650.00 (1650.00 tax excluded (10%) + 3000.00 tax included)" with 4650.00 to complete.
  - A 1000.00 cost gives 3650.00 to complete, and this is kept after a reload.
  - I read all four captures.
- Red: `browser/e14-red-first-group-only.json`. With the first-group behaviour restored, the original budget reads "AUD 1650.00" and 1650.00 to complete, at both sizes. That is the Chrome QA finding.
- Gates: `gates/gates.txt`.

## Limits

- The two groups are summed into one budget per currency. Cost to complete is not split by tax treatment, and a cost or variation is not tagged with a tax basis. OWNER-QUESTION, with the default applied: one budget per currency, parts shown.
- The row's existing partial boundary (no typed final forecast; only sealed quotes are baselines) is untouched.
- Quotes sealed before this change are read the same way. Nothing stored changes, since the sum is computed when it is read.

## Proposed register wording

E-14 stays **partial**. Add: "Chrome QA 2026-10-28 found that a sealed quote with an AUD tax-excluded group (1650.00) and an AUD tax-included group (3000.00) was measured against 1650.00 only. The baseline for a currency is now every sealed group in it (4650.00), shown with its parts, and the independent check refuses a total that is not the sum of its parts." Code `85ef32c0e`; proof `proof/growth/2026-10-28-pricing-e14-groups/README.md`.
