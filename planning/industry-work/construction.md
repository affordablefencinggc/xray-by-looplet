# Construction field work: F rows (launch scope, 2026-10-22)

Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. Branch `codex/automatic-live-plan-trace-20261017`.
Scope: `src/studio/industries/construction/**`, this file and `scripts/src-test-files.json` (own lines only). No UI, persistence, dependencies or register ticks.

All results are draft records and arithmetic over supplied data. Nothing here verifies that work happened, that a site is safe, or that progress is as claimed.

## SC-01 Daily site reports (F-04) [implemented; integration open]
- [x] `dailySiteReport.ts`: strict record for labour (workers x hours each), plant hours, weather with hours lost left null unless the author states them, work records and attachments. Every attachment must carry a named author and a 64-hex SHA-256. Flags a duplicate report id, a second report for the same site and date, a duplicate attachment id, an attachment captured on a different written date than the report, and a report with no content. Labour hours are exact products; nothing is rounded.
- [x] 7 tests. Break-on-purpose: removing the capture-date comparison, changing workers x hours to hours only, and defaulting hours lost to 0 each turned the matching tests red.
- Open: no UI, no persistence, no author identity check (author is a supplied name, since the account service is undecided), no photo hashing (the hash is supplied and only its format is checked), no register tick. F-04 stays gap.

## SC-02 Tasks and punch lists (F-05) [implemented; integration open]
- [x] `punchList.ts`: a task has a location (area, optional plan point), optional assignee and due date, and a status. The schema refuses a closed task with no closure evidence, refuses a closure on a task that is not closed, and requires each piece of evidence to name its author and carry a 64-hex hash and capture time. Flags duplicate task ids, open tasks with no assignee, and overdue open tasks against a caller-supplied as-of date (the function never reads the clock; due today is not overdue).
- [x] 8 tests. Break-on-purpose: `>` to `>=` on overdue, removing the closed-needs-closure rule, and skipping the closed-task early exit each turned the matching tests red.
- Open: no UI, no persistence, evidence is retained as supplied and not checked against the defect, author is a supplied name (no account service), no register tick. F-05 stays gap.

## SC-03 Offline field package check (F-01) [implemented; integration open]
- [x] `offlinePackage.ts`: required drawings and checklists against what was bundled, matched by exact id. Reports missing items, a superseded revision, a bundled copy whose hash no longer matches the one recorded at assembly, an item with no recorded assembly hash (not trusted), duplicate ids, and extra bundled items. Totals the bundled bytes.
- [x] 7 tests. Break-on-purpose: removing the revision comparison and removing the hash comparison each turned the matching test red.
- Open: it compares supplied lists; it does not open or hash any file, and there is no offline storage, service worker or sync (B-05 offline restart is a known blocker). F-01 stays gap.

## SC-04 RFI register (F-02) [implemented; integration open]
- [x] `rfiRegister.ts`: each question names an exact drawing and revision (a question with none is refused); status fields must agree (an open RFI carries no response, an answered one needs a response, a closed one needs a response and a closing date). Flags a question on a superseded revision, an unknown drawing, a response before the question was raised, a closure before the response, and an overdue open RFI against a caller-supplied date (due today is not overdue).
- [x] 8 tests. Break-on-purpose: removing the superseded-revision comparison turned two tests red; removing the closed-before-answered comparison turned one red; `>` to `>=` on overdue turned one red.
- Open: no UI, no persistence, no author identity (names are supplied), no link to an actual drawing store. F-02 stays gap.

## SC-05 Inspection and test plan with hold points (F-06) [implemented; integration open]
- [x] `inspectionTestPlan.ts`: steps are hold, witness or surveillance. A hold blocks every later step until it is completed and released by a person on the supplied authorised list (names match as exact text). Reports work done past an unreleased hold, a release by someone not on the list, a release before completion, a release on a hold never completed, a step completed before the previous hold's release, and duplicate step ids. An unauthorised or premature release does not lift the hold. `blockedAtHold` names the first hold still in force.
- [x] 10 tests. Break-on-purpose: dropping the authorised-person check turned the unauthorised-release test red; disabling the work-past-a-hold check turned three tests red. A third break (removing a `!!completedAt` guard) stayed green because JavaScript compares a string with `undefined` as false, so that guard only restates the next comparison; it was kept for readability.
- Open: no UI, no persistence, no identity check (releaser is a supplied name, no account service), release time comes from the record, not a clock. F-06 stays gap.

## SC-06 As-built markup records (F-08) [implemented; integration open]
- [x] `asBuiltMarkup.ts`: a redline links to an exact drawing id and revision and, unless it adds a new object, to an existing object in that drawing. An add needs a position and names no object; a move needs the object and from and to positions; a remove needs the object and no positions. Reports a duplicate redline id, an unknown drawing, a superseded revision, a target not in the drawing, and two redlines changing the same object (reported as conflicting, never merged). The same object id in a different drawing is not a conflict. Redlines never edit a source.
- [x] 8 tests. Break-on-purpose: ignoring the revision comparison, a never-true conflict threshold, and a key that drops the drawing id each turned the matching tests red (the first attempt at the key break did not apply; it was redone by hand and went red).
- Open: no UI, no capture of real redlines from a plan or photo, positions are in the source's own units and are not validated against its extents, no register tick. F-08 stays gap.

## SC-07 Submittal register (F-03) [implemented; integration open]
- [x] `submittalRegister.ts`: each submittal has an ordered review route and a numbered submission history (consecutive from 0). A resubmission must follow a revise-and-resubmit or rejected outcome, never a final approval, and never send the same file hash again. Status is read from the latest submission: approved only when every reviewer on the route has reviewed and every outcome is final (a half-reviewed route stays in review); needs-resubmission after a failed review. Flags a reviewer off the route, a review out of route order, a review dated before its submission, and an overdue review against a caller-supplied date (due today is not overdue). Names match as exact text.
- [x] 9 tests. Break-on-purpose: removing the route-order check, the same-file check, the route-completeness check, and `>` to `>=` on overdue each turned the matching test red.
- Open: no UI, no persistence, no file store (the hash is supplied), reviewers are supplied names (no account service), no register tick. F-03 stays gap.

## SC-08 Delivery docket and receiving (F-09) [implemented; integration open]
- [x] `deliveryReceiving.ts`: orders against dockets, summed in exact thousandths (at most three decimals accepted). Accepted = delivered minus rejected; each item is complete, short (with outstanding quantity) or over. A docket line in a different unit from the order is reported and not counted, never converted. Flags a docket for an unknown order, an item not on the order, an item listed twice, delivery before the order date, and duplicate docket numbers or order ids. Rejecting more than was delivered is refused.
- [x] 8 tests. Break-on-purpose: ignoring rejections, skipping the unit check and skipping the date check each turned the matching tests red. A first test set missed the `Math.round` to `Math.trunc` break because its values convert exactly in floating point; a test with 1.005 (stored as 1004.9999999999999) was added and now catches it.
- Open: no UI, no persistence, no photo or signature capture of the docket, no price or cost link, no register tick. F-09 stays gap.

## SC-09 Crew timesheets and productivity (F-10) [implemented; integration open]
- [x] `crewTimesheets.ts`: hours total per cost code and overall in exact hundredths (at most two decimals, 24 maximum per entry); installed quantity in exact thousandths. Productivity (quantity per hour) is reported only where an installed quantity was recorded and is null otherwise, never zero. Flags a worker over 24 hours in a day (still counted, exactly 24 is not over), the same worker, day and code entered twice (once), duplicate entry ids, an output for an unknown cost code, and duplicate output codes. Names match as exact text.
- [x] 8 tests. Break-on-purpose: `>` to `>=` on the 24-hour limit, null productivity changed to zero, `Math.round` changed to `Math.trunc` on hours, and the once-only repeat report each turned the matching test red.
- Open: no UI, no persistence, no attendance or identity check (worker names are supplied), no rates or payroll, no link to the progress record (installed quantity is supplied). F-10 stays gap.

## SC-10 Permits and safety observations (F-11) [implemented; integration open]
- [x] `permitsAndObservations.ts`: work that needs a permit type must have a permit of exactly that type whose dates cover the work date (first and last day included) and whose conditions have all been acknowledged by name. Flags work with no covering permit (one issue per missing type), an unacknowledged condition, an acknowledgement of a condition the permit does not have, an observation closed before it was raised, an open observation past its corrective-action date (due today is not overdue), and every open high-severity observation whether overdue or not. An observation closes only with a closer and a 64-hex evidence hash. A permit ending before it starts is refused.
- [x] 9 tests. Break-on-purpose: `<=` to `<` on the permit end date, dropping the permit-type match, dropping the acknowledgement check, requiring a due date before reporting a high-severity observation, and `>` to `>=` on overdue each turned the matching test red.
- Open: no UI, no persistence, no judgement of any condition or severity (all supplied), issuer and holder are supplied names (no account service), no register tick. F-11 stays gap.

## SC-11 Progress claims (F-13) [implemented; integration open]
- [x] `progressClaims.ts`: cumulative quantity-complete claims against contract items. Quantities in exact thousandths (at most three decimals), rates in whole minor units, amounts in exact integers (BigInt). Each item's cumulative amount is quantity x rate / 1000 rounded half up once; a claim's amount is the difference of cumulative amounts, so rounding never accumulates across claims. Reports per-claim quantity, percent complete and amounts. Flags and still shows an over-claim (exactly the contract quantity is allowed) and a fall in cumulative quantity. An item left out of a later claim is carried at its previous figure and flagged, never treated as zero; an item never claimed is zero and not flagged. Also flags claims out of numbering or period order, an unknown item, an item listed twice in a claim, and duplicate item codes.
- [x] 8 tests. Break-on-purpose: truncating instead of rounding half up, loosening the over-claim limit by one unit, treating an unstated item as zero, and rounding the per-claim difference instead of differencing cumulative amounts each turned a test red.
- Open: no UI, no persistence, no retention, tax, variation or adjustment handling, no link to the progress record or the sealed quote (quantities and rates are supplied), no assessor or certification step. F-13 stays gap.

## SC-12 Temporary works and lifts (F-12) [implemented; integration open]
- [x] `temporaryWorksAndLifts.ts`: a temporary work item must have a checker other than its designer and an approver and approval date on or before its first use (approval on the first-use day is fine; a half-recorded approval and approval after first use are reported). A lift's hook load is load plus rigging plus hook block; capacity is read from the supplied crane chart at the first tabulated radius at or beyond the planned radius, never interpolated, so it errs toward the lower figure. A radius beyond the last tabulated radius, or an unknown crane, gives no capacity (null), never a guess. A hook load equal to capacity is within it. Flags duplicate item, crane, chart-radius and lift ids; chart order does not matter.
- [x] 10 tests. Break-on-purpose: radius lookup `>=` to `>`, ignoring rigging and hook block, `>` to `>=` on capacity, dropping the designer-checker rule, `>` to `>=` on the approval date, and removing the chart sort each turned a test red. The `>=` on capacity first stayed green because the equality test did not assert that no issue is raised; that assertion was added.
- Open: no UI, no persistence, no lift geometry, dynamic factors, ground bearing or wind (all outside this record), the capacity chart is supplied and unchecked against the manufacturer, names are supplied (no account service). It is not a lift plan or an engineering check. F-12 stays gap.

## Next slices
F-14 offline synchronization conflicts.
