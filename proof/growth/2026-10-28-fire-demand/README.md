# H-09 sprinkler and hose demand, a stated design basis, and a review bound to the figures (w-services, 2026-10-28)

Branch `feature/services-fire-demand` in `C:\repos\xray-engine-w-services`, branched from
integration 6bdf2f33 (independent of the plumbing and HVAC branches). Code commit: `dcf3fe2e`.

## What was missing (measured at 6bdf2f33)

H-09 "Reviewed coverage and demand calculations retain edition/jurisdiction": the fire
worksheet compared stated head coverage with zone areas and counted hydrants. It had no demand
calculation, no way to say which standard, edition and jurisdiction the figures were worked to,
and no review record.

## What changed

- `fireDemand.ts` (new): sprinkler demand = design density (mm/min, which is L/min per m2) x
  area of operation (m2), in L/min and L/s; plus a cited hose allowance (L/s) when stated; a cited
  available flow is compared with the total exactly (integer ten-thousandths of L/min). Every
  operand needs a source reference. The design basis (standard, edition, jurisdiction) is kept
  with the result; a calculation without all three says "basis not stated". A review records a
  typed reviewer and date against a fingerprint (FNV-1a, 64 bit, a change detector, not a
  security seal) of every checked input and the basis; when the inputs or the basis change the
  review reads "out of date", and it reads "reviewed" again only if they return to exactly what
  was reviewed.
- `fireForm.ts`: optional basis, demand and review fields (earlier drafts still open and
  calculate), `fireReviewFingerprint`, `recordFireReview` (needs a full basis, a reviewer name and
  a date). `calculateFireForm` now returns `{ fireServices, demand }`.
- `FireDraftPanel.tsx`, `FireDraftResult.tsx`, `fireIssueText.ts`: Design basis, Sprinkler and
  hose demand and Review on the worksheet; a "Demand, basis and review" result section; plain
  sentences for basis-not-stated, supply-below-demand and review-out-of-date.
- Tests, in the registered files `fireForm.test.ts` (6 new, 1 adjusted for the new result
  shape) and `fireIssueText.test.ts` (1 new). No new test file.

## Evidence

- `tests/red-before-code.log`: the new tests red at 6bdf2f33 (the review exports did not exist).
- `tests/red-fix-broken.log`: at dcf3fe2e, leaving the basis out of the fingerprint turns the
  review test red; a supply that is never short turns the supply test red. Restored.
- `browser/fire-demand.mjs`, `browser/fire-demand.json`, `runs/`: green at 1280x800 and 834x1112,
  5 checks and 5 captures per viewport, 0 browser errors. Z1 100 m2 covered by 60 + 40 m2; 5 mm/min
  over 72 m2 = 360 L/min (6 L/s), 2 L/s hose, total 8 L/s; 7.99 L/s available and no basis: "Short
  of the demand", "The available flow of 7.99 L/s is less than the demand of 8 L/s.", "No
  standard, edition and jurisdiction is stated ..."; basis stated and 10 L/s: "Worked to QA
  synthetic sprinkler standard, Edition 3 (2025), QA synthetic state (as you state it).", "Covers
  the demand", "Not reviewed."; review recorded: "Reviewed by QA Reviewer (typed, not verified) on
  2026-10-28, against the figures and basis above."; edition changed to 4: "Review out of date
  ..." and "Review again."; after a reload the basis, demand and the review record come back, and
  with the edition put back to 3 it reads reviewed again.
- `tests/browser-red-basis.log`, `runs-red/*-red-basis.png`: with the basis out of the fingerprint
  the journey goes red at both sizes; the capture shows Edition 4 still "Reviewed by ...".
- `tests/browser-red-supply.log`, `runs-red/*-red-supply.png`: with the supply never short it goes
  red at both sizes; the capture shows 7.99 L/s against 8 L/s as "Covers the demand".
- `tests/gates.log`.

All 10 green captures and the four decisive red captures (fire-04 basis break, fire-02 supply
break, each size) were opened and read.

## Limits (the row stays partial)

- Demand is flow only: no pressure at the heads, no pipe friction, no hydraulic calculation of
  the most remote area, no supply duration. A supply that covers the flow says nothing about
  pressure.
- No density, area of operation, hose allowance or standard is chosen or checked; the basis is
  the designer's words, not a referenced standard edition.
- The reviewer is a typed name, not a signed-in identity (owner question 6 default).
- Coverage is still stated coverage per head, not spacing or obstruction rules.
- Remaining boundary: demand is not a hydraulic calculation (no pressure or friction), and the
  review is a typed name rather than a signed-in, qualified reviewer.
- Seen, not changed: the coverage section's own "Not included" list still names "design density
  and discharge"; true of the coverage check, but it now sits above a demand section that uses a
  cited density, and could be read as contradicting it.
- No standard encoded, qualified review outstanding, not a compliance tool. Jev review pending.
