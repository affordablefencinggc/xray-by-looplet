# F-10 Crew timesheets and productivity: approved hours against the measured quantity, the ugly cases and the stored-data cases (wk-ph01, 2026-11-06)

Requirement: **F-10 Crew timesheets and productivity** - "Approved hours reconcile work package quantities."

The 2026-10-29 package (`proof/growth/2026-10-29-field-F-10/`) proved the happy path once: 19 hours, 14 approved, 17.5 m measured, 1.25 per approved hour,
then 16 approved and 1.094. This package re-runs that journey unchanged on the current tip and adds a second journey with the ordinary ugly cases and
the stored-data cases, every expected figure computed from the typed inputs. No application source was changed: `git diff -- src` is empty before every
run and after it (recorded in each evidence JSON).

## Analysis first: is the sentence already met? (decided before anything was built)

1. **What the app does.** For each cost code the worksheet totals hours in exact hundredths, counts as approved only the hours approved by someone other
   than the worker on or after the day worked (a self, early or half-entered approval is reported and not counted), reads the installed quantity from the
   takeoff item the cost code is linked to (counted as the Takeoff screen counts it, never typed once linked), and shows the quantity per approved hour
   (Unknown, never zero, without a quantity or without approved hours).
2. **Read as the app reads it, the sentence is met**: approved hours sit beside the measured quantity of the linked item and reconcile as a
   productivity figure; a change to the takeoff or to an approval moves the figure and nothing is typed twice. The first package proved that once;
   what was missing was the ugly cases and what survives a reload, a backup and a restore. So the decision is **proof only**.
3. **One reading is not mine to decide** (OWNER-QUESTIONS 1): "work package". In the takeoff (T-06) a work package groups several items and the takeoff
   totals each package by unit. The worksheet links a cost code to ONE takeoff item: the "Output measured by" list holds items, not packages (checked
   below, `output-list-offers-items-not-work-packages`, with Framing installed typed into the work package "Framing package"). If the owner means the
   package total, that is a build that hooks into `constructionForm.ts`, `ConstructionDraftPanel.tsx` and `ConstructionDraftResult.tsx`, which eight
   ticked rows list (F-02, F-03, F-04, F-05, F-08, F-09, F-11, F-12), so it would be one batched re-proof. Not built.
4. Nothing here needed an engine, an account service or an install.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-ph01-1106`, code identical to the integration tip
`0ad9b54558d63dc4fb366903633fe0611c7fb18c` (the branch head `f02b8faec` adds only the PH-01 proof folder). Dev server `vite dev` on 127.0.0.1:8122 started
by me (process chain 63680 > 80668 > 58120, created 07:22 on 2026-11-07; stopped by me after a PID, creation time and command line check when I restarted it after merging the integration tip; every run below ran on that first server). Installed Chrome (channel
`chrome`) driven headless by Playwright with a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, `requestPointerLock` refused in the page.
The scale and the three runs are traced on the drawing with `page.mouse` (trusted pointer events); forms use locator clicks, typing and native select
choice. Nothing installed. Synthetic fixture only: `proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/Synthetic-T11-Room.pdf` (400 pt scale bar =
10 m, 10 m x 7.5 m room).

1. **Baseline, the earlier harness unchanged.** `browser/f10-approved-hours-baseline.mjs` is a byte-for-byte copy (`cmp` identical, SHA-256
   `8443fdaf8081a1c18e07284eb187cb9615e325d2dfee834ba35017c4d3388954`) of `proof/growth/2026-10-29-field-F-10/browser/f10-approved-hours.mjs`. Run as
   `node f10-approved-hours-baseline.mjs http://127.0.0.1:8122/ baseline`: **PASS, 5 checks per size** (`browser/baseline.json`, captures `runs-baseline/`).
2. **The journey** `browser/f10-reconcile.mjs` (SHA-256 `0aa75cb6009137d939cfeecdbff49c65676bcffd7ecec3f02f1718e1a5d0f797`, recorded in every evidence JSON; the green run and every red run use that one file). Checks are
   soft: a failed check is recorded and the journey goes on. Each check carries tags naming what it depends on; an expected-red variant carries tags too,
   and the checks that must fail are exactly those sharing a tag. Predictions were written before any red run, from a small independent replica of the
   rule with one toggle per break (my own reading of the register sentence and the unit tests, not the app's function), which also told me that two of my
   first hour values (1.15 and 2.55) sum to exactly 4 as floats and so could not show the float break; I changed them to 4.35 and 0.57 and 0.07 and 0.14.

## The inputs and the independent figures

All names, dates and hours are synthetic. Ten timesheet entries and four outputs are typed; every figure below is computed in the harness by integer
arithmetic in hundredths from those inputs (`expectFrom`), never read from the app.

| Cost code | Entries | Approved hours | Installed | Per approved hour |
|---|---|---|---|---|
| FRAME | E1 Sam 0.07 (Foreman, same day), E2 Alex 0.14 (Foreman, next day), E3 Jo 4.35 (approved by Jo), E4 Kim 0.57 (approved the day before) | 0.07 + 0.14 = 0.21 of 5.13 (4.92 not approved) | 17.5 m (runs 10 m + 7.5 m, measured by Framing installed) | 17.5 / 0.21 = 83.333 |
| LINING | E5 Ann 14 (approved), E5 again Bob 5 (the id repeated: skipped), E8 Cy 3 (approver, no date), E9 Cy 2 (approved; Cy, the day and the code a second time) | 14 + 2 = 16 of 19 | 10 m (run 03, measured by Lining installed) | 10 / 16 = 0.625 |
| PAINT | E6 Ann 12 (no approval; Ann has 14 + 12 = 26 hours that day) | 0 of 12 | 40 m2 typed | Unknown (not zero) |
| TRIM | E10 Lee 1 (approved by "lee", the worker's own name in lower case) | 1 of 1 | none | Unknown |
| GHOST | no entries; an output for it is typed (5 m) | | | reported |

Totals: 37.13 hours, 17.21 approved. Later: a thousand entries of 0.07 hour (BULK, seeded into the saved draft) add 70 hours and 70 approved:
107.13 and 87.21, installed 25 m typed, 0.357 per approved hour. The measured quantities come from the fixture geometry (`geometry.mjs`):
10 + 7.5 = 17.5 m and 10 m.

## The journey, per size (23 checks each)

1. Takeoff (real pointer events): scale locked, two length items, three runs traced and assigned; Framing installed typed into the work package
   "Framing package". 2. The worksheet: ten entries and four outputs typed; the output list offers the two items and no package. 3. Calculate: the summary,
   each row, and every issue sentence (the application's own words, spelled out in the harness). 4. Run 02 un-assigned in the Takeoff: FRAME reads 10 m and
   10 / 0.21 = 47.619; assigned again: 17.5 m. 5. Lining installed removed while LINING is linked: "Cost code LINING was linked to a takeoff item that is no
   longer in the project, so its installed quantity is unknown." and Unknown; one Undo brings the item and the 10 m back. 6. Refusals in words, one field at
   a time: 25 hours ("one entry cannot be more than 24 hours"), 7.255 hours ("at most 2 decimal places"), 30 February ("not a real calendar date");
   nothing is drawn; the field put right gives the earlier result again. 7. Reload: approvals, links and result unchanged. 8. A thousand entries of
   0.07 hour seeded into the saved draft: totals add exactly, the page does not overflow sideways. 9. A project backup (Project > Backups), the four FRAME
   entries removed (FRAME has no hours left and its output is reported), then the restore: the entries, the approvals and every figure come back.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| Baseline (unchanged earlier harness) `browser/baseline.json` | PASS 5 checks | PASS 5 checks | 0 | PASS |
| **Green** `browser/green.json` | **PASS 23/23** | **PASS 23/23** | 0 | PASS; `changesAfterRun` "" |

Eleven expected-red runs, each one one-line break in application source (`browser/expect-red-<variant>.json`), each at both sizes. The failing set equals
the predicted set at both sizes and is identical between the sizes, there is no unexpected and no missing check, the file is restored (SHA-256 and git blob
equal the HEAD blob), `git diff --stat -- src` is empty afterwards, and there are 0 browser errors. All eleven are `EXPECTED-RED-CONFIRMED`:

| Variant | The one-line break (file) | Checks that went red (of 23 per run) |
|---|---|---|
| `self-approval-allowed` | a worker approving their own hours counts as approved (`crewTimesheets.ts`) | summary-hours-exact, frame-row-approved-0.21-exact, frame-productivity-on-approved-hours, every-issue-in-words-and-nothing-else, installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, good-result-back-after-the-refusals, reload-keeps-approvals-links-and-result, thousand-entries-of-0.07-hour-add-exactly, restore-brings-the-entries-and-the-figures-back (11) |
| `approval-before-work-allowed` | an approval dated before the work counts as approved (`crewTimesheets.ts`) | the same eleven |
| `hours-as-floats` | hours are summed as floating point numbers, not whole hundredths (`crewTimesheets.ts`) | frame-row-approved-0.21-exact, installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, reload-keeps-approvals-links-and-result, thousand-entries-of-0.07-hour-add-exactly, restore-brings-the-entries-and-the-figures-back (7) |
| `productivity-on-total-hours` | productivity divides by every typed hour, not the approved hours (`crewTimesheets.ts`) | frame-row-approved-0.21-exact, frame-productivity-on-approved-hours, lining-row-duplicate-not-counted, installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, reload-keeps-approvals-links-and-result, restore-brings-the-entries-and-the-figures-back (8) |
| `zero-approved-reads-infinite` | a code with no approved hours divides by zero instead of reading Unknown (`crewTimesheets.ts`) | paint-no-approved-hours-reads-unknown-not-zero (1) |
| `duplicate-id-counted` | an entry whose id was used before is counted again (`crewTimesheets.ts`) | summary-hours-exact, lining-row-duplicate-not-counted, every-issue-in-words-and-nothing-else, installed-follows-an-unassigned-run, removed-takeoff-item-said-in-words-installed-unknown, good-result-back-after-the-refusals, reload-keeps-approvals-links-and-result, thousand-entries-of-0.07-hour-add-exactly, removing-the-frame-entries-changes-the-result, restore-brings-the-entries-and-the-figures-back (10) |
| `over-24-hours-silent` | a worker over 24 hours in a day is no longer reported (`crewTimesheets.ts`) | every-issue-in-words-and-nothing-else, good-result-back-after-the-refusals, reload-keeps-approvals-links-and-result, restore-brings-the-entries-and-the-figures-back (4) |
| `link-reads-counts` | a linked cost code takes the number of counted measurements as its installed quantity (`constructionForm.ts`) | frame-row-approved-0.21-exact, frame-productivity-on-approved-hours, lining-row-duplicate-not-counted, installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, undo-brings-the-item-and-the-figure-back, reload-keeps-approvals-links-and-result, restore-brings-the-entries-and-the-figures-back (9) |
| `approved-column-shows-total` | the Approved column shows the total hours (`ConstructionDraftResult.tsx`) | frame-row-approved-0.21-exact, lining-row-duplicate-not-counted, paint-no-approved-hours-reads-unknown-not-zero, installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, reload-keeps-approvals-links-and-result, restore-brings-the-entries-and-the-figures-back (8) |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (`projectBackupStorage.ts`) | restore-brings-the-entries-and-the-figures-back (1) |
| `draft-save-drops-approval` | the saved draft stores every approver blank (`draftStorage.ts`) | installed-follows-an-unassigned-run, installed-back-after-assigning-the-run-again, removed-takeoff-item-said-in-words-installed-unknown, good-result-back-after-the-refusals, reload-keeps-approvals-links-and-result, thousand-entries-of-0.07-hour-add-exactly, removing-the-frame-entries-changes-the-result, restore-brings-the-entries-and-the-figures-back (8) |

What went wrong on the way, so it is not hidden. (1) A first pass of the reds, on an earlier hash of the harness, showed four variants that never started
(the dev server serves the module with types removed, `1000` written `1e3` and JSX turned into calls, so the break check could not find its text), one
whose last capture threw when a restore that brought nothing back left no page to photograph, and one whose prediction was wrong: with the saved draft
dropping approvers I predicted only the checks after the reload, but the worksheet also reads its saved draft each time the Estimate tab is opened, so the
four checks after the first return to that tab went red too (`installed-follows-an-unassigned-run`, `installed-back-after-assigning-the-run-again`,
`removed-takeoff-item-said-in-words-installed-unknown`, `good-result-back-after-the-refusals`). I corrected the break table (`liveFind` for the served form of
the text), the capture and that prediction, then re-ran the green run and all eleven variants on the one final harness hash; the figures above are from
that run. (2) `link-reads-counts` failed once in that final run before the journey started ("the dev server did not serve the broken module within 60 s",
the file watcher was late; no page was loaded and `src` was unchanged) and passed when run again alone on the same harness file.

## Captures

`runs-green/<size>/` (11 per size), filed in `C:/Users/danie/Pictures/xray/xray/F/F-10/2026-11-07/` (green as `f10-reconcile-<size>-green-<name>`).
Opened and read by me: desktop 01b, 03, 03b, 04, 05, 07, 08 and 09 (and 01, 02 in the earlier run of the same journey); tablet 03, 04, 05 and 07.
Not opened: tablet 01, 01b, 02, 03b, 06, 08 and 09, desktop 06; the red-run captures.

- 01b: Takeoff items: Framing installed 17.50 m (2 measurements) with Work package "Framing packa..." typed; Lining installed 10.00 m with no package.
- 03: 37.13 hours in total, 17.21 approved; FRAME 5.13 / 0.21 / 4.92, m, 17.5 (measured: Framing installed), 83.333; LINING 19 / 16 / 3, 10, 0.625; PAINT 12 / 0 /
  12, m2, 40, Unknown; TRIM 1 / 1 / 0, Unknown, Unknown; seven sentences. 03b is the same list scrolled to the sentences and the closing note
  ("An approval is a typed name and date, not a sign-in; nothing verifies attendance or work done.").
- 04: LINING reads Unknown for installed and per approved hour and the sentence about the removed takeoff item is in the list. 05: "Timesheet entry 1
  hours: enter at most 2 decimal places." under the Calculate button, nothing drawn (at tablet too).
- 07: after the four FRAME entries are removed: 102 hours, 87 approved, no FRAME row, and "An installed quantity is given for cost code FRAME, but no
  timesheet entry uses that cost code." 08: after the restore the same figures as 09. 09: 107.13 hours, 87.21 approved; BULK 70 / 70 / 0, m, 25, 0.357.

## Observations (found by this journey, not fixed; none makes the sentence false)

1. **The output list offers takeoff items, not work packages** (OWNER-QUESTIONS 1).
2. **An approver whose name differs only in case counts as someone else** (Lee approved by "lee": counted approved). Names match as exact text and there is
   no sign-in. A person can approve their own hours by changing the case; the closing note says an approval is a typed name and date.
3. A thousand same-day entries for one worker read as one sentence "more than one entry for cost code BULK" and one "70 hours recorded ... more than the
   24 hours in a day" (correct by the rules, and the hours are still counted).
4. A refused field (25 hours) removes the whole result until the field is put right (by design: "nothing is drawn"). A 2001-character field locks the
   worksheet until a reload (the known host defect of every worksheet); not re-run here.
5. The installed quantity is the active drawing's takeoff only (said in the closing note); a project measured across several drawings is not summed.

## What I did not verify (limits)

- Sign-in: an approval is a typed name and date; nothing proves who approved. No attendance is verified. No standard is encoded; Jev review is pending.
- More than one drawing, a sample drawing (its measurements are not counted), a unit mismatch between a cost code and its item, and measurements held for
  overlap review were not driven in the browser (the unit suites hold them).
- A second window, the 2001-character field, and a phone look (390x844, 820x1180; the global device frame cannot host this app headless) were not done.
- Headless installed Chrome on a development server at two sizes; the thousand entries are seeded into the saved draft (typing them would test the
  keyboard); no production, native or hardware claim.
- ASCII: every file in this folder (README, evidence JSON, both harness sources) is ASCII.

## Test suites to register

None. No source or test file was added or changed.

## Rows that would expire

None: nothing in `src` changed. For the files the breaks touch temporarily (restored byte for byte, so nothing expired): `constructionForm.ts`,
`ConstructionDraftPanel.tsx` and `ConstructionDraftResult.tsx` are each listed by F-02, F-03, F-04, F-05, F-08, F-09, F-11 and F-12; `constructionIssueText.ts` by
F-04, F-05, F-08, F-09, F-11, F-12; `draftStorage.ts` by F-04, F-09, F-12, H-09, H-14; `projectBackupStorage.ts` by R-12 (register) and R-08 (pricing-rows
package); `crewTimesheets.ts` and `projectTakeoff.ts` by none (checked with `scripts/proof-expiry-lib.mjs` `registerRows` and `rows.mjs`). A work package
build would edit the first three and expire those eight rows.

## OWNER-QUESTIONS (for the chief; not decided here)

1. In "Approved hours reconcile work package quantities", is a work package the takeoff item the cost code is linked to (met as it is), or the T-06 work
   package (the total of the items filed under it, per unit)? If the package: a cost code would take its installed quantity from a package (when its
   items share one unit), and the output list would offer packages; a batched re-proof of eight F rows follows.
2. Should an approval by a name that differs from the worker's only in case (or in spacing inside the name) count as someone else? Today it does.
3. Does the sentence need authenticated approval (a sign-in)? That is the account-service decision; today an approval is a typed name and date.

## Proposed register wording (for the chief)

If a work package is the takeoff item a cost code is linked to: the sentence is met on the synthetic T-11 room drawing at 1280x800 and 834x1112 (this
package: 23 checks per size, 0 browser errors, on top of the 2026-10-29 journey re-run unchanged: 5 per size), with exact hundredths (0.07 + 0.14 approved
reads 0.21; a thousand entries of 0.07 read 70), approvals by the worker, dated before the work or half entered reported and not counted, a duplicate id
skipped, a 26-hour day reported and counted, zero approved hours reading Unknown, the installed quantity following the takeoff (a run un-assigned, an item
removed and brought back with Undo), refusals in words, a reload, a project backup and its restore. Remaining: an approval is a typed name and date (no
sign-in); no attendance is verified; the quantity is the active drawing's takeoff; a work package is read as one item; Jev review pending.

Pin: Code commit `f02b8faecb27b40ec3f4d13cd979201f80e5554f`. Code: `src/studio/industries/construction/crewTimesheets.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/projectTakeoff.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffTrades.ts`; `src/studio/industries/construction/crewTimesheets.test.ts`. Re-proof: proof/growth/2026-11-06-f10-timesheets/README.md.
