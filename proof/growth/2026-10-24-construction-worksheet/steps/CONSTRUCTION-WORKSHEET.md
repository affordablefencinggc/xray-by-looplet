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
