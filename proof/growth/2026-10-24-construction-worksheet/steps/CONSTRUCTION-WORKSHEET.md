# Construction worksheet: RFI register slice

Status: draft screen only. Nothing here approves a response, releases work or replaces a project's own register. No register row is ticked by this slice (F-02 stays where the register has it).

## What was built

- `src/studio/industries/construction/constructionForm.ts`: form of strings, blank rows skipped, one plain sentence for the first bad row, real calendar dates only, and the as-of date is the one typed (nothing reads the clock).
- `constructionIssueText.ts`: plain sentences for the six RFI issue kinds, with a raw-kind fallback.
- `ConstructionDraftPanel.tsx` and `ConstructionDraftResult.tsx`: the RFI register fieldset and its result.
- `draftStorage.ts` and `IndustryDraftWorkbench.tsx`: a `construction` draft slot and the "Construction - RFI register" option.

## Click path

Estimate > Costs & pricing > Industry worksheets > Worksheet list > Construction - RFI register.

## What the browser journey proves

Run: `node proof/growth/2026-10-24-construction-worksheet/browser/construction-worksheet.mjs` at desktop 1280x800 and tablet 834x1112, real Playwright locator clicks, installed Chrome, isolated profile.

1. The worksheet opens with no result.
2. As of 2026-10-20 with drawing A-101 at revision C: RFI-1 (open, due 2026-10-10, asked on revision B) is reported as asked on a superseded revision and 10 days overdue; RFI-2 (answered, revision C) has no findings; counts read 1 open, 1 answered, 0 closed.
3. Editing any input removes the result.
4. A half-filled RFI is refused with "RFI 3 subject: enter the identifier." and no result beside it.
5. 2026-02-30 as the as-of date is refused: "RFI register as-of date: that is not a real calendar date."
6. The draft survives a reload.

Result: PASS on both viewports, 0 browser errors, 7 checks and 5 captures each. All 10 captures were inspected.

## Gates run

- construction form and issue-text suites: 11 of 11; draft storage suite 9 of 9; full `node scripts/run-src-tests.mjs`: 0 failures in all 11 shards; `npx tsc --noEmit`: clean.
- `node scripts/smoke-all-screens.mjs`: 90 screens visited, 0 problems.
- Break-on-purpose: ten breaks (date format, real calendar date, need an RFI, open cannot carry a response, answered needs a response, answered has no closing date, closed needs a closing date, blank RFI rows, blank drawing rows, empty worksheet reports nothing) each turned a test red.

## Not covered

Only the RFI register is on this screen. The other construction engines (offline package, submittals, inspection test plan, as-built markup, delivery receiving, crew timesheets, permits and observations, progress claims, temporary works, sync conflicts, daily site report, punch list) are not on a screen yet.

## Addition: submittal register section (24 Oct 2026)

Submittals (id, title, review route in order separated by commas, optional review due date), submissions (submittal, revision number from 0, submitted date, SHA-256 fingerprint of the file) and reviews (submittal, revision, reviewer, date, outcome). Reports in sentences: an unchanged file resubmitted, a review dated before its submission, a reviewer who is not on the route, a review out of route order, a resubmission after a final approval or without a failed review, non-consecutive revision numbers and an overdue review. Duplicate submittal ids, a submission or review naming something that is not in the list, a bad fingerprint, a bad revision number and bad dates are refused in a sentence. A blank submission revision is named as such before any review is matched against it.

### A defect in the F-03 engine, found by this screen and fixed

The journey sent revision 1 reviewed by the Engineer and by a Stranger (not on the route; the Architect never reviewed) and the register said "Approved by every reviewer". `submittalRegister.ts` decided approval by counting: as many reviews as reviewers on the route, all final. Two approvals from the wrong people, or one person twice, passed. Approval now requires every reviewer on the route to have a final outcome and no review to be anything else; the same rule decides "resubmitted after final approval". A new engine test (`approval needs each reviewer on the route to have approved...`) was written first and was red against the old engine; it is green now, and dropping either half of the new rule turns it red again.

- Tests: construction suites 127 of 127 (a new `constructionSubmittalForm.test.ts` with 7 tests, registered in the manifest), full suite 0 failures, `tsc` clean.
- Break-on-purpose: twelve breaks on the form (need a submittal, duplicate submittal, submission needs a submittal, review needs a submission, route needs a reviewer, duplicate reviewer on route, submittal needs a submission, fingerprint format, revision whole number, blank submittal rows, blank review rows, older-draft default) each turned a test red.
- Chrome: SUB-1 with two submissions reads "In review" with four sentences (unchanged file fingerprint, Engineer reviewed before submission, Stranger not on the route, 10 days overdue as of the typed date); survives reload. 8 checks and 6 captures per viewport; 03b captures inspected, and 03 and 05 re-inspected.

## Not covered (updated)

The RFI register and the submittal register are on this screen. The other construction engines are not on a screen yet.
