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

## Addition: inspection test plan section (24 Oct 2026)

A plan id, the people allowed to release a hold point (separated by commas), and each step in order with its type (hold, witness, surveillance), completion time and person, and release person and time. A hold point blocks every later step until it is completed and released by one of those people. Reported in sentences: later work done past an unreleased hold, a release by someone not on the list, a release dated before the completion, a release with no completion, later work completed before the release, and a repeated step id. Times need their time zone (like 2026-10-20T09:30:00+10:00) and are checked with the same rule the engine uses, so 2026-02-30 is refused.

### A defect in the F-06 engine, found while wiring this section and fixed

`inspectionTestPlan.ts` compared timestamps as text. Two times written in different time zones sort wrongly: 10:00+10:00 is 00:00 UTC but sorts after 05:00Z. A hold "released" at 00:00 UTC and completed at 05:00 UTC was reported as fine. The engine now compares moments (`Date.parse`) in all three places. A new engine test was written first and was red against the old code; each of the three comparisons, put back to text, turns a test red. The other engines that take offset timestamps either do not compare them (sync conflicts) or deliberately use the date as written (daily site report), so they did not need the fix.

- Tests: construction suites 135 of 135 (a new `constructionItpForm.test.ts` with 6 tests, registered in the manifest); full suite 0 failures; `tsc` clean.
- Break-on-purpose: seven breaks on the form (need a step, need a releaser, completed-by without a time, only a hold can be released, real timestamp check, blank rows, older-draft default) and three on the engine each turned a test red.
- Chrome: plan ITP-1 with a hold H1 whose release (10:00+10:00 = 00:00 UTC) precedes its completion (05:00 UTC); the screen says work after H1 is blocked and gives two sentences; survives reload. 9 checks and 7 captures per viewport; 03c, 03b and 04 captures inspected.
- A leftover from the previous slice is also fixed here: `constructionForm.test.ts` was missing from commit 457b7f69, so HEAD had one failing test until `cb61985b`.

## Addition: as-built redlines section (24 Oct 2026)

Drawings with their current revision and the objects in them (separated by commas), and redlines (id, exact drawing and revision, add / move / remove, the object it changes, from and to positions, who captured it and when with a time zone, an optional note). An add needs a position and names no object; a move names an object and needs both positions; a remove names an object and carries no positions. Positions may be zero or negative. Reported in sentences: a redline on a superseded revision, on an unknown drawing, or naming an object not in the drawing (each not linked), a repeated redline id, and two or more redlines on one object (reported as conflicting, never merged). A drawing listed twice is refused, because the engine would otherwise let the last one win silently.

- Tests: construction suites 141 of 141 (a new `constructionAsBuiltForm.test.ts` with 6 tests, registered in the manifest); full suite 0 failures in all 11 shards; `tsc` exit 0. The issue sentences for "unknown-drawing" and "superseded-revision" now branch on whether the issue carries a redline id or an RFI id, and a test pins both.
- Break-on-purpose: eleven breaks (need a drawing, duplicate drawing, move or remove needs an object, add cannot name an object, add needs a position, move needs both positions, remove carries no positions, decimal check, blank source rows, blank redline rows, older-draft default) each turned a test red. No engine defect was found in `asBuiltMarkup.ts` this time.
- Chrome: S-101 at revision B; R1 moves wall-1 cleanly; R2 conflicts with R1; R3 is on revision A; R4 names wall-9; the screen says "4 redlines, 2 linked" and gives three sentences; survives reload. 10 checks and 8 captures per viewport; 03d captures inspected.

## Addition: delivery receiving section (24 Oct 2026)

Orders (id, date) with their lines (item, unit, ordered quantity), and delivery dockets (number, order, delivered date, received by) with their lines (item, unit, delivered and rejected quantity). Quantities have at most three decimals and are added in exact thousandths; a rejected quantity is entered as 0 when there is none, never assumed. The table shows ordered, delivered, rejected, accepted and outstanding for each item with the position short, complete or over. Reported in sentences: a docket in another unit than the order (not counted, never converted), an item not on the order, a repeated line, a docket for an unknown order, a docket dated before the order, repeated order or docket ids, and an item ordered twice in different units.

### A defect in the F-09 engine, found by reading it while wiring this section, and fixed

`deliveryReceiving.ts` added two order lines for the same item together even when they were in different units (100 lm and 5 ea became 105 "ea"), keeping the later unit. A correct docket in lm was then reported as a unit mismatch and the quantity was wrong. The second line is now reported (`order-line-unit-conflict`) and not added; the same item twice in the same unit is still added. A new engine test was written first and was red against the old code (`unit-differs-from-order` for a correct docket); with the fix it passes, and removing the conflict check turns it red.

### A layout defect, found in the desktop capture and fixed

At desktop width the middle column is narrow and the shared result rules broke the table headers mid-word ("Ordere d", "Outstandi ng", "Complet e"); with natural widths the table then ran past the card edge, and with the card contained the Position column was hidden behind a scroll. `constructionDrafts.css` (the same approach plumbing used) now lets headers wrap only at spaces, lets the card and its grid children shrink, tightens the cell padding, and the table wraps are keyboard-focusable regions. The final desktop capture shows all eight columns inside the card.

- Tests: construction suites 150 of 150 (a new `constructionDeliveryForm.test.ts` with 8 tests, registered in the manifest); full suite 0 failures; `tsc` clean; screen walk over every screen reported no problems.
- Break-on-purpose: thirteen breaks on the form and one on the engine each turned a test red.
- Chrome: PO-1 timber 100 lm ordered, 105 delivered, 5 rejected, 100 accepted: Complete; the nails' docket is in ea against an order in box so it is not counted and 10 box stay outstanding; TIMBER-90 ordered again in ea is reported and not added; survives reload. 11 checks and 9 captures per viewport; 03e captures inspected after each layout change, and 03b rechecked.

## Addition: crew timesheets section (24 Oct 2026)

Timesheet entries (id, worker, date, cost code, hours) and outputs (cost code, unit, installed quantity from the progress record). Hours are more than 0, at most 24 in one entry and at most two decimals, so totals are exact in hundredths. An installed quantity is optional: blank means not recorded, and productivity (installed quantity per hour) then reads Unknown, never zero. Reported in sentences: a worker with more than 24 hours in a day (the hours are still counted so the figure stays visible), the same worker, day and cost code entered twice, an installed quantity for a cost code nobody worked on, and repeated entry ids or output cost codes.

No engine defect was found in `crewTimesheets.ts` this time.

- Tests: construction suites 156 of 156 (a new `constructionTimesheetForm.test.ts` with 6 tests, registered in the manifest); full suite 0 failures in all 11 shards; `tsc` exit 0.
- Break-on-purpose: nine breaks (need an entry, hours positive, hours at most 24, hours two decimals, hours decimal check, blank installed quantity is unknown, blank entry rows, blank output rows, older-draft default) each turned a test red.
- Chrome: FRAME 35.25 hours with 40 m2 installed reads 1.135 per hour; PAINT 1.5 hours with no installed quantity reads Unknown, Unknown, Unknown; Sam with 28 hours in a day, FRAME entered twice that day, and an output for GHOST are each reported; survives reload. 12 checks and 10 captures per viewport; 03f captures inspected.

## Addition: permits and safety observations section (24 Oct 2026)

Permits (id, type, holder, issued by, valid from and to, conditions, conditions acknowledged; each list separated by semicolons), pieces of work (id, description, date, the permit types needed) and observations (id, raised date and person, severity, description, optional corrective-action due date, and an optional closure: date, who, and the SHA-256 fingerprint of the evidence file). A permit covers its first and last day. Reported in sentences: work with no permit of the needed type covering its date, work that relies on a covering permit whose conditions are not all acknowledged, a condition not acknowledged, an acknowledgement of a condition the permit does not have, an observation closed before it was raised, an open observation past its due date, an open high-severity observation (always), and repeated permit, work or observation ids. A permit that ends before it starts, a closure without a valid evidence fingerprint, and bad dates are refused in a sentence.

### A defect in the F-11 engine, found by reading it while wiring this section, and fixed

The engine's own comment says a permit's conditions "must be acknowledged by name before work relies on it", but the code counted any permit whose dates covered the work as covering it, and only reported the unacknowledged condition on the permit separately. Work resting on a permit with an unacknowledged condition was never flagged as such. It now reports `work-relies-on-permit-with-unacknowledged-conditions` (naming the permits) when covering permits exist but none is fully acknowledged, and the original `work-without-a-covering-permit` only when no permit covers the date. A new engine test was written first and was red against the old code. One older test that encoded the old behaviour now expects the extra issue for its work item, changed deliberately. Removing either the reliance check or the all-conditions-acknowledged rule turns a test red.

- Tests: construction suites 165 of 165 (a new `constructionSafetyForm.test.ts` with 8 tests, registered in the manifest); full suite 0 failures in all 11 shards; `tsc` exit 0.
- Break-on-purpose: nine breaks on the form (need something to check, permit cannot end before it starts, closing needs the evidence format, closing is all or nothing, lists split on semicolons, blank permit, work and observation rows, older-draft default) and two on the engine each turned a test red.
- Chrome: hot work permit P1 (2026-10-20 to 22) with "extinguisher" unacknowledged; W1 on 2026-10-21 relies on it and cannot yet; W2 on 2026-10-25 has no covering permit; O1 low and 10 days overdue, O2 high and open, O3 closed with evidence; survives reload. 13 checks and 11 captures per viewport; 03g captures inspected.

## Addition: progress claims section (24 Oct 2026)

Contract items (code, unit, contract quantity, rate), claims (number from 1, period end) and, for each claim, the cumulative quantity complete to that date for each item. Rates are typed in whole currency units with at most two decimals (12.50, 12.5 and 12 are all read exactly, as 1250, 1250 and 1200 cents) and amounts are shown the same way, with no currency symbol and no currency assumed. Each item's cumulative amount is quantity times rate, rounded half up to the cent once; a claim's amount is the difference of cumulative amounts, so rounding never builds up. An item left out of a later claim is carried at its previous figure and flagged, never treated as zero; an over-claim or a fall is shown and reported, not capped or hidden. Reported in sentences: repeated item codes, claims out of order, a period that does not move on, a line for an unknown item, a repeated line, claimed less than before, more than the contract quantity, and an item not restated.

No engine defect was found in `progressClaims.ts`: it was read for defects first and uses exact integer arithmetic throughout.

### A test gap found by breaking the form on purpose

Removing the step that turns "12.5" into 1250 cents stayed green: every rate in the tests had two decimals, so a rate typed as 12.5 would have been read as 12.05 with nothing noticing. A test now covers one decimal, none, and a leading-zero fraction, and that break goes red.

- Tests: construction suites 174 of 174 (a new `constructionClaimsForm.test.ts` with 9 tests, registered in the manifest); full suite 0 failures in all 11 shards; `tsc` exit 0.
- Break-on-purpose: twelve breaks (need an item, need a claim, duplicate item, claim number above zero, duplicate claim number, claim line needs a claim, rate two decimals, rate pads cents, rate above zero, blank item rows, blank claim line rows, older-draft default) each turned a test red.
- Chrome: PIPE 100 m at 12.50 and CONC 10.5 m3 at 300.10 over three claims: claim 1 is 2000.50 (500.00 + 1500.50); claim 2 is 375.00 with CONC carried at 5 and flagged; claim 3 has PIPE at 110 of 100, shown as 110% and reported, not capped; cumulative 2875.50; survives reload. 14 checks and 12 captures per viewport; 03h captures inspected, and the footnote reworded in plain words and recaptured.

## Addition: temporary works and crane lifts section (24 Oct 2026)

Temporary works items (id, description, who designed, checked and approved it, when approved, when first relied on; the checker and approval are optional) and, for lifts: cranes, the points of each crane's load chart (radius and capacity in kilograms as the manufacturer gives them), and lifts (crane, radius, load, rigging and hook block masses; rigging and hook block are entered as 0 when there is none, never assumed). A lift's hook load is the load plus rigging plus hook block. Capacity is read from the chart at the first radius at or beyond the planned radius, never interpolated, so it errs towards the lower figure; a radius beyond the chart has no capacity (Unknown, none assumed); a hook load equal to the capacity is within it. Reported in sentences: an item with no checker or the designer as checker, no approval, an approval with the approver or date missing, an approval after first use, a lift over capacity, a radius beyond the chart, a lift for an unknown crane, and repeated ids or chart radii.

### A defect in the F-12 engine, found by reading it while wiring this section, and fixed

`temporaryWorksAndLifts.ts` added load, rigging and hook block as floating-point numbers. 1000.1 + 0.2 + 0.1 is 1000.4000000000001, so a lift exactly at a 1000.4 kg capacity was reported as over capacity, against the engine's own rule that a hook load equal to the capacity is within it. A false "over capacity" on a safety check. Masses now carry at most three decimals of a kilogram (more is refused, not rounded) and the hook load and the comparison are exact, in grams. The test written first (`a hook load made of decimal kilograms that adds up to the capacity is within it, with no floating-point drift`) was red against the old code and passes now. Breaking a single comparison back to a float one stays green because the hook load is already exact when it reaches it (equivalent code, not a gap); the regression that matters, the float sum, was the red-before-fix result, and the three-decimal refusal is pinned by a test that goes red when it is removed.

- Tests: construction suites 182 of 182 (a new `constructionTempWorksForm.test.ts` with 7 tests, registered in the manifest); full suite 0 failures in all 11 shards; `tsc` exit 0.
- Break-on-purpose: eight breaks on the form and one on the engine's decimal rule turned a test red; two engine comparison breaks were equivalent code, as explained above.
- Chrome: crane C1 (10 m 8000 kg, 20 m 4000 kg, 30 m 2000 kg): L1 at 18 m with 3500 kg reads the 20 m figure, 87.5 percent, within; L2 at 25 m reads the 30 m figure (2000 kg), so 2050 kg is over at 102.5 percent; L3 at 35 m is beyond the chart and reads Unknown; L4 at exactly 1000.4 kg on a 1000.4 kg crane reads 100 percent, within; TW-1 has no checker and TW-2 was approved after first use; survives reload. 15 checks and 13 captures per viewport; 03i captures inspected.

## Addition: offline field package section (24 Oct 2026)

Required items (id, drawing or checklist, revision), bundled items (id, revision, SHA-256 fingerprint, size in bytes) and the fingerprint each item had when the package was assembled. Items are matched by exact id and revision. Reported in sentences: a required item missing from the package, the wrong revision, a bundled file that no longer matches its assembly fingerprint, a bundled item with no assembly fingerprint, an extra bundled item that is not required, repeated required or bundled items, and two different assembly fingerprints for one item. A fingerprint that is not 64 lowercase hex characters and a size that is not a whole number of bytes are refused in a sentence. The check compares the lists and fingerprints typed; it does not open or verify the files.

### A weakness in the F-01 engine, found by reading it while wiring this section, and fixed

`offlinePackage.ts` built the assembly-fingerprint lookup with `new Map(...)`, so two different expected fingerprints for one item were settled silently by whichever came last. A bundled copy that matched the first would read as a mismatch, and one that matched the last would read as clean, with nothing said about the contradiction. Two different fingerprints for one item are now reported as `conflicting-expected-hashes` and the bundled copy is not compared against either; the same fingerprint listed twice is harmless and raises nothing. The test written first (`two different expected hashes for one item are reported, not settled by whichever comes last`) was red against the old code and passes now; each half of the fix turns a test red when removed.

- Tests: construction suites 190 of 190 (a new `constructionOfflineForm.test.ts` with 7 tests, registered in the manifest); full suite 0 failures in every shard; `tsc` exit 0.
- Break-on-purpose: seven breaks on the form and two on the engine each turned a test red.
- Chrome: A-101 at revision A against a required B, A-102 missing, CL-1 no longer matching its assembly fingerprint and EXTRA-1 not required; "3 required, 3 bundled, 1700 bytes in total. The package is not complete." and four sentences; survives reload. 16 checks and 14 captures per viewport; 03j captures inspected.

## Addition: offline synchronisation section (24 Oct 2026)

Shared records as the server holds them (id, version, SHA-256 fingerprint) and the pushes offline devices want to send back (device, record, the version it edited from, the fingerprint of what it now holds, and the edit time with its time zone). Each push is classified against the server's current version: it applies cleanly when edited from the current version, it is a conflict when edited from an old version with different content, it is stale with nothing lost when edited from an old version but its content already matches the server, and it is rejected when its record is not on the server or it was edited from a version the server does not have. Two devices changing the same record from the current version with different content disagree, and neither is applied. A conflict or a disagreement is a list for a person to resolve with both versions kept: nothing is merged and no winner is chosen. Repeated server records and a device pushing the same record twice are reported. A version that is not a whole number, a fingerprint that is not 64 lowercase hex characters, and an edit time without a time zone are refused in a sentence.

No engine defect was found in `syncConflicts.ts`: it was read for defects first. One behaviour was noted but left alone because it is safe and not a defect: a device pushing content identical to the server from the current version counts as disagreeing with another device that changed the record, which asks a person to look rather than applying either.

- Tests: construction suites 197 of 197 (a new `constructionSyncForm.test.ts` with 7 tests, registered in the manifest); full suite 0 failures in all 12 shards; `tsc` exit 0.
- Break-on-purpose: nine breaks (need a push, version and base version whole numbers, both fingerprint formats, edit time with a zone, blank server rows, blank push rows, older-draft default) each turned a test red.
- Chrome: R1 at version 3 and R2 at version 1; Tablet-1 and Tablet-2 disagree on R1, Tablet-3 conflicts on R2, Tablet-4 is stale with nothing lost, Tablet-5 pushes an unknown record; "3 pushes need a person to resolve them. Both versions are kept."; survives reload. 17 checks and 15 captures per viewport; 03k captures inspected.

## Addition: daily site reports section (24 Oct 2026)

Reports (id, site, date, author and role, the time created with its time zone, and optionally the weather conditions and hours lost) with, for each report, labour lines (trade, workers, hours each), plant lines (item, hours), work records (description, optional location) and attachments (id, file name, SHA-256 fingerprint, author, capture time with its time zone). Hours have at most two decimals and are added in exact hundredths. Weather hours lost reads Unknown unless the author stated it (0 is a stated value), and is never filled in from a forecast. An attachment's date is the date as written in its own time zone. Reported in sentences: two reports for one site and date, an attachment captured on another day, a repeated attachment, a report with no labour, plant or work records, and repeated report ids. Hours lost without weather conditions, more than 24 hours, more than two decimals, a worker count of zero, and bad dates, times and fingerprints are refused in a sentence.

### A defect in the F-04 (daily site reports) engine, found by reading it while wiring this section, and fixed

`dailySiteReport.ts` totalled labour hours (workers times hours each) and plant hours as floating-point numbers, so 3 workers at 7.1 hours showed as 21.299999999999997 instead of 21.3. The crew timesheet engine already used exact hundredths; this one now does too. Hours carry at most two decimals (more is refused, not rounded) and the totals are exact. The test written first (`labour and plant hours add in exact hundredths, with no floating-point drift`) was red against the old code and passes now; each of the three changes turns a test red when removed.

### A layout detail, found in the desktop capture and fixed

The report table wrapped identifiers and dates at their own hyphens ("SITE- A", "2026- 10-20") in the narrow middle column. Those cells now stay on one line and the table still fits all eight columns.

- Tests: construction suites 204 of 204 (a new `constructionDsrForm.test.ts` with 6 tests, registered in the manifest); full suite 0 failures in all 12 shards; `tsc` exit 0; the screen walk reported no problems.
- Break-on-purpose: ten breaks on the form and three on the engine each turned a test red.
- Chrome: DSR-1 with 3 x 7.1 h + 1 x 0.2 h of labour reads 21.5 hours and 0.1 + 0.2 h of plant reads 0.3 hours, with the weather Unknown; DSR-2 for the same site and date states 2.5 hours lost and has no records; the duplicate site and date, the photo from the day before and the empty report are each reported; survives reload. 18 checks and 16 captures per viewport; 03l captures inspected before and after the layout fix.

## Addition: punch list section (24 Oct 2026), which completes the construction worksheet

Tasks (id, title, area, an optional plan point with both x and y, an optional assignee and due date, a status of open, in progress or closed) and evidence (task, id, SHA-256 fingerprint, author, capture time with its time zone). A task closes only with who closed it, when (with its time zone) and at least one piece of evidence; an open or in-progress task may carry none of them, and a closed task missing any is refused in a sentence. Plan points may be zero or negative. Reported in sentences: an open task past its due date (whole days, due today is not overdue, a closed task is never overdue), an open task with no one assigned, and repeated task ids. Closure is a recorded claim: this does not check that the evidence shows the defect is fixed.

No engine defect was found in `punchList.ts`: it was read for defects first.

- Tests: construction suites 212 of 212 (a new `constructionPunchForm.test.ts` with 8 tests, registered in the manifest); full suite 0 failures in all 12 shards; `tsc` exit 0; the screen walk reported no problems.
- Break-on-purpose: ten breaks (need a task, duplicate task, evidence needs a task, closed needs closing details, closed needs evidence, open cannot carry a closure, plan point both or neither, blank task rows, blank evidence rows, older-draft default) each turned a test red.
- Chrome: as of 2026-10-22 one open, one in progress and one closed task; T1 10 days overdue, T2 with no one assigned; a fourth task set to closed with no closing details refused with "Task 4: a closed task needs who closed it and when."; survives reload. 20 checks and 17 captures per viewport; 03m captures inspected.
- The worksheet picker option, which said only "Construction - RFI register", now names everything on the screen.

## Status of the whole construction worksheet

All 13 construction engines are now on one screen: RFI register, submittal register, inspection test plan, as-built redlines, delivery receiving, crew timesheets, permits and safety observations, progress claims, temporary works and crane lifts, offline field package, offline synchronisation, daily site reports and the punch list. Each is a draft screen with plain-sentence results and a browser journey at desktop 1280x800 and tablet 834x1112. No register row is ticked by any of them: F-01 to F-14 stay where the register has them, and a qualified review and a Jev review are still pending.

Engine defects found by reading each engine while wiring it, each with a failing test written first, and fixed: F-03 submittal approval counted approvals instead of checking who approved; F-06 inspection test plan compared timestamps in different time zones as text; F-09 delivery receiving added one item ordered in two units into one line; F-11 permits let work rely on a permit with an unacknowledged condition; F-12 lifts added hook loads in floating point, giving a false "over capacity"; F-01 offline package settled two different assembly fingerprints by whichever came last; F-04 daily site reports added hours in floating point. F-02 (RFIs), F-05 (punch list), F-08 (as-built), F-10 (crew timesheets), F-13 (progress claims) and F-14 (synchronisation) were read and needed no fix. (An earlier version of this record and of the chat summary called the daily site report defect "F-10": that is the crew timesheet row. The daily site report is F-04 and the punch list is F-05.)
