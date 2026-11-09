# F-06 third gap: work is compared with the latest release time among all earlier holds (wk-ph01, 2026-11-08)

Requirement: **F-06 Inspection and test plans** - "Hold points prevent progression until authorized release."

Chief's go (2026-11-08, recorded in ROAD as a decision): fix the third gap found while fixing the first two (`proof/growth/2026-11-07-f06-itp-rules/README.md`, observation 2): one test first, red on the
old code then green, and a unit proof plus one re-run of the green browser journey, because the fix does not change what the page says in that journey.

## The gap and the fix

Before: the check kept the release time of the LAST counted release in plan order. A later hold released sooner than an earlier one replaced the earlier, later release time, so work done before the earlier
release was not reported. Case: H1 done 08:00 released 12:00, H2 done 09:00 released 10:00, S3 done 11:00. S3 was done before H1's release (12:00) and must be reported against H1; only H2 (done 09:00,
before H1's release) was reported.

After (`src/studio/industries/construction/inspectionTestPlan.ts`, commit `97a10c733892bf09ed09b17636b48188e91a7289`, 6 lines added, 3 removed): the release kept is the one with the LATEST moment so far, compared as moments (not as text), and the issue names that hold.
Where only one hold has been released, or releases come in time order, nothing changes, which is why the 500-step journey reads the same.

## Test first

All in the existing suite `src/studio/industries/construction/inspectionHoldOrder.test.ts` (no new suite to register; 3 tests added, 11 in the file). ASCII TAP logs in `unit/`.

| Step | Commit | Result |
|---|---|---|
| Three tests added: the H1/H2/S3 case; the same with releases written in two time zones (H2's text sorts later but is the earlier moment); the sentences the worksheet shows | `587d30f8f` | on the old code **3 of 32** tests in the three ITP suites fail (tests 19, 20, 21): `unit/red-on-old-code.log` |
| The fix | `97a10c733892bf09ed09b17636b48188e91a7289` | **32/32** pass: `unit/green-after-fix.log`; 354/354 across `src/studio/industries/construction/*.test.ts` and `src/studio/industries/*.test.ts` (run, not logged) |
| Fix broken three ways on purpose, predictions written into `unit/break-the-fix.mjs` and committed before the run | script `0092176b3`, evidence `15b444c52` | all three red exactly as predicted; the file restored byte for byte (SHA-256 `fc39213c963bb920f1502142abb66b48b26ba64810deeddaf880d5db7b8bb6b3`, blob `339d6fd831caa4f5528b0576981929657bbbd906` equal to the committed one), `git diff --stat -- src` empty afterwards (`unit/breaks.json`) |

The three breaks: the release time of the most recent hold is kept again (tests 19, 20, 21 red); the latest is chosen by comparing the text, not the moments (test 20 red, the zone case); the earliest is kept instead
of the latest (tests 17, 19, 20, 21 red; 17 is the existing "with several released holds" test, which is how I learned the prediction needed it).

Honest note: my first prediction for the third break was 19, 20, 21; the run needs 17 as well, and I corrected the prediction in the script (committed in `0092176b3`) BEFORE running it, by reading the existing test's data (H2 released after H1), not after seeing the result.

## Browser: one green re-run, no new journey

The fix changes what the page says only for a plan in which a later hold is released sooner than an earlier one; the F-06 journey has no such plan (its releases are in time order), so by the chief's rule a unit proof and one green re-run is enough.
`browser/f06-itp-rules.mjs` is the F-06 journey of `proof/growth/2026-11-07-f06-itp-rules/browser/` with one line changed (`packageRel`; `browser/harness-vs-2026-11-07.diff`), SHA-256 `733a3b7557af024d614978a3f22e28e4715741be22818b54ddf3ed261154786e`.
Run on a dev server I started (`vite dev` on 127.0.0.1:8122, chain 49484 > 51736 > 72512, created 2026-11-08 21:22:32) from the branch `feature/fix-f06-third-gap-1108` at `15b444c52`, served module checked to contain the fix, stopped afterwards after an identity check.
Installed Chrome headless, a fresh profile per run, desktop 1280x800 and tablet 834x1112, real locator clicks and typing.

Result `browser/green.json`: **PASS 18/18 at both sizes, 0 browser errors**, `source.changes` and `source.changesAfterRun` empty. Captures `runs-green/<size>/` (12 per size, 3.6 MB). I opened desktop 10 (500 steps: "Work after hold point HB277 is blocked until it is completed and released." and the list against HB277, same as the previous run).
Relied on, not opened: the other 23 captures (the checks in the JSON are the evidence).

## What I did not do or verify

- No browser plan that shows the new behaviour: a journey with a later hold released sooner than an earlier one is not driven in the browser; the unit tests assert the sentences the worksheet builds (`calculateConstructionForm` and `constructionIssueSentence`), not the rendered page.
- The expected-red breaks were run on the unit suites, not through the browser (the journey does not exercise this path).
- No phone-size look (the multi-view frame cannot host this app headless). Desktop 1280x800 and tablet 834x1112 only.
- Jev review pending; nothing here is a standard, a sign-in or a production claim.

## Test suites to register

None new (`inspectionHoldOrder.test.ts` is already registered by the chief, commit 0e0757b4e).

## Rows that would expire

None: `inspectionTestPlan.ts` and `inspectionHoldOrder.test.ts` are listed by no ticked row (register text and `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`, checked with my `who-lists` helper over `registerRows`). `proof-expiry --register` on the committed tip is in the delivery message.

## Proposed register wording (for the chief)

In the F-06 row, replace "work done before an earlier hold's release is not reported when a later hold was released sooner (found, unfixed)" with: "work done before ANY earlier hold's release is reported against the hold with the latest release (a later hold released sooner no longer hides it); unit tests red on the old code (3 of 32), fix broken three ways on purpose, the F-06 browser journey re-run green 18/18 per size".

Pin: Code commit `97a10c733892bf09ed09b17636b48188e91a7289`. Code: `src/studio/industries/construction/inspectionTestPlan.ts`; `src/studio/industries/construction/inspectionHoldOrder.test.ts`; `src/studio/industries/construction/inspectionTestPlan.test.ts`; `src/studio/industries/construction/constructionItpForm.test.ts`. Re-proof: proof/growth/2026-11-08-f06-third-gap/README.md.
