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

## Next slices
F-08 as-built markup records, F-06 inspection and test plans with hold points, F-03 submittals.
