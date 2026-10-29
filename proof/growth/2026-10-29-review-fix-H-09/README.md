# H-09 review fix: a fire review needs figures (w-services, 2026-10-29)

Codex A's independent review (C:\repos\xray-coordination\review-2026-10-29\codex-t2.md, finding 3, medium): a complete design basis alone
made the checked inputs non-null, so `recordFireReview` accepted a reviewer and date with no schedule and no demand, and the result read
"Reviewed" with a null demand, contrary to its own "Enter the figures before recording a review." message.

Base: integration 0c23bdb0, branch `feature/services-review-fixes`.

## Code (commit 61d131b86)

- `src/studio/industries/fire/fireForm.ts`: figures are a coverage schedule or a demand. `recordFireReview` and `fireReviewFingerprint`
  refuse with "Enter the figures before recording a review." when there are none; `calculateFireForm` does not report a stored review as
  reviewed when there are no figures (an earlier build could have saved one): it reads "Not reviewed.". A schedule alone, or a demand alone,
  can still be reviewed. The basis rule is unchanged (a review still needs the standard, edition and jurisdiction).
- Test (in the registered `src/studio/industries/fire/fireForm.test.ts`): a basis alone cannot be reviewed and has no review fingerprint; a
  review stored against that empty calculation reads not-reviewed with no issue; a schedule-only and a demand-only worksheet can be reviewed.
  - `tests/red-before-code.log`: red on today's code.
  - `tests/red-fix-broken.diff` / `.log`: a basis counted as figures again: red.
  - `tests/green.log`: 18 of 18.

## Browser re-run (browser/fire-demand.mjs)

A copy of proof/growth/2026-10-28-fire-demand/browser/fire-demand.mjs with one step added first: on the fresh fire worksheet the basis alone is
stated (standard, edition, jurisdiction), a reviewer and date typed and "Record review of these figures" pressed; the worksheet must say
"Enter the figures before recording a review." and keep no review record. The basis is then cleared and the original journey runs unchanged.

- Green at code commit ecacce736, clean source tree: `browser/fire-demand.json`, `tests/browser-green.log`. PASS at desktop 1280x800 and
  tablet 834x1112, no browser errors. `fire-00-basis-only-review-refused.png` shows the refusal at both sizes; the rest as before (360 L/min,
  6 L/s, total 8 L/s, short of 7.99 L/s with no basis, covered by 10 L/s, reviewed, out of date at Edition 4, reviewed again at Edition 3
  after a reload). Hand check: 5 mm/min x 72 m2 = 360 L/min = 6 L/s; 6 + 2 = 8 L/s.
- Expected red with the fix broken (a basis counts as figures): `browser/fire-demand-red.json`, `tests/browser-red.log`, RED-AS-EXPECTED at
  both sizes; `runs-red/tablet-834x1112/fire-00-basis-only-review-refused.png` shows "Last review recorded: QA Reviewer ..." with every
  demand figure "Not entered".
- The refusal stays on screen under the Review section until a review is recorded (step 4), so it also appears in some later captures.
- Captures read: all twelve in `runs/` and the red capture above.
- Gates: `proof/growth/2026-10-29-review-fix-H-04/tests/gates.log` (shared).

## Proposed register wording (H-09)

Add to the H-09 row (state unchanged, partial): "Review fix 2026-10-29 (Codex A finding 3): a review needs figures; a design basis with no
schedule and no demand can no longer be reviewed, and a review stored against no figures does not read reviewed. Re-run at desktop 1280x800
and tablet 834x1112 with the basis-only review refused first, red when a basis alone counts as figures. Code commit `61d131b86`. Proof:
`proof/growth/2026-10-29-review-fix-H-09/README.md`."
