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

## Next slices
F-03 submittals and shop drawing review, F-09 delivery docket and receiving, F-10 crew timesheets.
