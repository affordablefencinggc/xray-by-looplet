# Construction field work: F rows (launch scope, 2026-10-22)

Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. Branch `codex/automatic-live-plan-trace-20261017`.
Scope: `src/studio/industries/construction/**`, this file and `scripts/src-test-files.json` (own lines only). No UI, persistence, dependencies or register ticks.

All results are draft records and arithmetic over supplied data. Nothing here verifies that work happened, that a site is safe, or that progress is as claimed.

## SC-01 Daily site reports (F-04) [implemented; integration open]
- [x] `dailySiteReport.ts`: strict record for labour (workers x hours each), plant hours, weather with hours lost left null unless the author states them, work records and attachments. Every attachment must carry a named author and a 64-hex SHA-256. Flags a duplicate report id, a second report for the same site and date, a duplicate attachment id, an attachment captured on a different written date than the report, and a report with no content. Labour hours are exact products; nothing is rounded.
- [x] 7 tests. Break-on-purpose: removing the capture-date comparison, changing workers x hours to hours only, and defaulting hours lost to 0 each turned the matching tests red.
- Open: no UI, no persistence, no author identity check (author is a supplied name, since the account service is undecided), no photo hashing (the hash is supplied and only its format is checked), no register tick. F-04 stays gap.

## Next slices
F-05 tasks and punch lists (a defect closes only with recorded evidence), F-01 offline package manifest, F-08 as-built markup records, then F-02 RFIs and F-06 inspection and test plans with hold points.
