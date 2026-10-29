# E-14 A typed forecast of the final cost and its variance (2026-10-29, worker w-quality)

Branch `feature/pricing-e14-forecast` in `C:\repos\xray-engine-w-quality`.

Commits:
- Code and tests: `8d672e644`, `808aba154`, `3829570fa`, written from integration `07a71cc8d`.
- `4d70e4bde`: wave 12's code `05937e5d9` merged in, as the chief asked, with no conflict.

The evidence follows them.

- **Row:** E-14 ("Cost-to-complete and variations"). It stays partial (see Limits).
- **Expiries:** see `gates/gates.txt`. All are already in the wave 12 set: verified E-01, E-02, E-04, E-07, E-10, E-11, E-12 and ticked E-03, through `priceBooks.ts`.
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

E-14's remaining text: "Partial: the acceptance speaks of the current forecast. This reconciles the original budget to the approved budget and cost to date (cost to complete = approved total - cost to date); there is no typed forecast of the final cost (cost to date plus an estimate to complete), so no forecast variance is shown."

## What changed

**The record** (`costControl.ts`, with the event schema in `priceBooks.ts`).
- The estimator can record a forecast: an estimate to complete (dollars and cents, zero allowed when the work is done), an as-of date, its basis, and who made it.
- Like every cost-control record, it is an append-only event that cites the sealed quote's content hash. The issued quote is not touched.

**The figures.**
- **Forecast final cost** = the cost to date when the forecast was recorded + its estimate to complete.
  - A cost recorded after the forecast is not added to it, so it is never counted twice. It is counted as "since this forecast", and the panel says it is not in the forecast and asks for a new one.
- **Forecast variance** = approved total - forecast final cost.
  - Positive means within the approved total; negative means over it, with an alert.
- **Several forecasts.** Every forecast is kept, oldest first; the latest counts.
- **The existing figure.** The cost to complete against the budget (approved total - cost to date) is unchanged and shown beside it.

**The independent check.** `verifyReconciliation` now also re-derives each forecast from its own parts (final, variance, over or within, and the texts) and ties the counted forecast to the latest one recorded. A forecast changed coherently, with final, variance and texts moved together, is still caught by the sum of its parts.

**The panel** (`CostControlSection.tsx`).
- The facts list gains "Forecast final cost" and "Forecast variance".
- A line explains the forecast: "Forecast as of 2027-01-20 by QA estimator: cost to date then 450.00 + estimate to complete 1100.00 = 1550.00. Basis: ...".
- Earlier forecasts are listed under "Earlier forecasts".
- The form "Forecast the final cost" has Estimate to complete, As of, Basis and Forecast by, and the button Record forecast.

## Evidence

### Unit tests

`src/studio/pricing/costControl.test.ts` (`gates/unit.log`) gains 5 tests:
1. **The figures.** Approved 1774.06, cost 450.00, estimate to complete 1500.00 give a final of 1950.00, a variance of -175.94, over.
2. **The latest counts.** A second forecast of 1200.00 gives 1650.00 and +124.06, with both kept. A later 300.00 cost leaves the forecast at 1650.00 and counts 1 since.
3. **The inputs.** Each one is refused when missing or malformed; zero to complete is accepted; the event cites the quote hash; the quote is untouched; it survives a reload.
4. **Tampering.** Changes to the final, the variance, the over flag or a text are caught; so is a counted forecast that is not the latest, the same change in both copies, and a coherent forgery.
5. **The panel's controls.**

**Fails today.** Against the code at `07a71cc8d`, 5 of the 20 tests fail (`gates/tests-before-fix-at-07a71cc8.log`).

**Mutations.** All 9 break-on-purpose mutations of `costControl.ts` turn the tests red (`gates/mutations.json`):
- the forecast leaving out the cost to date;
- a later cost counted twice;
- the variance reversed, or ignoring approved variations;
- the first forecast counted;
- costs since not counted;
- over not flagged;
- the check not tied to the latest forecast, or not re-deriving the final.

### Browser runs

`browser/e14-forecast.mjs` writes `browser/e14-forecast.json`: PASS, 2 runs, 12 checks, 8 captures, 0 browser errors, source `4d70e4bde`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time and real clicks and key presses.

1. **Setup.** "Synthetic fence", 7 at 148.57 AUD, tax excluded 10%; quote Q-E14 approved and issued (original budget AUD 1143.99). Variation "Extra gate" +200.00 approved (approved total 1343.99) and cost "Posts delivered" 450.00. The forecast reads "No forecast yet".
2. **First forecast.** 1100.00 to complete, as of 2027-01-20: forecast final 1550.00, variance "-206.01 (over the approved total)", the line explaining it, and the alert "The forecast final cost is above the approved total by 206.01."
3. **Second forecast.** 800.00 to complete, as of 2027-01-27: forecast final 1250.00, variance "93.99 (within the approved total)", "Earlier forecasts (1)", and no alert.
4. **A later cost.** "Labour week 2" 300.00: cost to date 750.00, the forecast still 1250.00, and "1 cost has been recorded since this forecast and is not in it. Record a new forecast to include it."
5. **Reload.** After a reload the figures and the note are the same.

**Captures** (`runs/*`). I inspected all eight:
- `01-forecast-over.png`
- `02-forecast-within.png`
- `03-cost-since-forecast.png`
- `04-after-reload.png`

### Red runs

Both fail at both sizes. Each was made by breaking one line in the working tree and restoring it with `git checkout`, and I inspected their failure captures.
- **`browser/e14-forecast-red-later-cost-counted-twice.json`.** The forecast takes the cost to date now rather than at the forecast. After the 300.00 cost the forecast reads 1550.00 (750.00 + 800.00) and "over", while the note still says the cost is not in it. The panel's own check shows "DOES NOT RECONCILE".
- **`browser/e14-forecast-red-first-forecast-counts.json`.** After the second forecast the panel still shows 1550.00 and "over" from the first. The check shows "DOES NOT RECONCILE".

### Gates

See `gates/gates.txt`.

## Limits

E-14 stays partial.
- **Inputs.** The forecast is typed by the estimator. It is not built from the remaining measured quantities or the programme.
- **History.** Earlier forecasts are listed but not charted over time.
- **Baselines.** Only a sealed quote can be a baseline, as before.
- **Currencies.** The forecast is per sealed currency, like the rest of cost control.

## Proposed register wording

**E-14:** stays partial. Append:

"Update 2026-10-29 (w-quality; stays partial): A typed forecast of the final cost: the estimator records an estimate to complete as of a date with its basis and name, as an append-only record citing the sealed quote's hash. Forecast final cost = cost to date when the forecast was recorded + its estimate to complete, so a later cost is not counted twice but flagged for a new forecast; forecast variance = approved total - forecast final cost, with an alert when over. Every forecast is kept and the latest counts; the independent check re-derives each one. In the browser at both sizes, approved total 1343.99 and cost 450.00 with 1100.00 to complete give 1550.00, 206.01 over; a second forecast of 800.00 gives 1250.00, 93.99 within, with the first kept; a later 300.00 cost leaves the forecast at 1250.00 and asks for a new one; all kept after a reload. Code commits `8d672e644`, `808aba154`, `3829570fa` (merged with wave 12 at `4d70e4bde`). Proof: `proof/growth/2026-10-29-e14-forecast/README.md`. Remaining: the forecast is typed, not built from remaining quantities or the programme; only a sealed quote can be a baseline."
