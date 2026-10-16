# Sheet takeoff redesign

## Requirement
User supplied an image of the stock sheet table and described takeoff UI as extremely ugly. Improve hierarchy, repetition, colour and usability without changing nesting mathematics or export payloads.

## Changes
- Use inherited paper/navy workbench tokens rather than inline navy/red/cyan/yellow styling.
- Full estimate summary precedes a compact, searchable schedule. Exact matching layouts group by default; every-sheet view remains available with ten entries per page.
- Expand any row for a proportional cut diagram and every original sheet/cut assignment. Exact numeric layout keys avoid merging subtly different cuts based on rounded display strings.
- Show routine scrap neutrally, reserve error styling for actual failures, align numeric columns and expose settings progressively.
- Retain full totals while filtering; label group costs versus per-sheet kerf/offcuts explicitly.
- Label parent-generated data “Roof preset”, “Draft estimate”, and “Not issued”. This does not fix preset/project geometry integration or issued export state.
- Missing roof inputs no longer silently fall back to sample cuts. Unfit cuts produce a visible error instead of misleading zero-cost success. Disabled inputs now actually disable configuration; manual removal is functional. Actual kerf replaces hard-coded 5 mm diagram text.

## Exact change evidence
Working-tree baseline HEAD: `000f60161283aeaebdc996d732766797022bc441`.
Tracked and new-file patch: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\source.diff`.
Final source hashes and baseline preservation checks: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\final-verification.json`.

Product files (six, including test registration):
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\industries\roofing\CuttingListPanel.tsx`
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\industries\roofing\cuttingList.css`
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\industries\roofing\cuttingSchedule.ts`
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\industries\roofing\cuttingSchedule.test.ts`
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\src\studio\industries\roofing\RoofingWorksheet.tsx` (source-label props only)
- `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery\scripts\src-test-files.json` (new test entry only)

## Screenshots, inspected from final development run
- Desktop summary: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-desktop.png`
- Complete grouped schedule: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-desktop-schedule.png`
- Expanded layout: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-expanded.png`
- Tablet schedule, side panel collapsed: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-tablet-schedule.png`
- Dark schedule: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-dark.png`
- Explicit unfit-cut error: `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence\takeoff-ui-20261012\takeoff-ui-r6\takeoff-error.png`

## Outcome and limits
The existing reference preset retains 51 sheets, 58 cuts and $4,882.85, now summarized as eight exact layout groups. These are preset arithmetic parity results, not independent Wardoo measurement acceptance. Nesting/geometry/export engines are unchanged. No general UI redesign, physical tablet support, broader shell layout fix, persistence redesign or MP-01–27 closure is claimed. Narrow panels intentionally use contained horizontal table scrolling.