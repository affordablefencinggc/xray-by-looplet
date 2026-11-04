# F-03 Submittals: route, due date, overdue and a three-step resubmission history persist (wk-f03, 2026-11-04)

Requirement: **F-03 Submittals and shop drawing review** - Review route, due date and resubmission history persist.

Before: partial (2026-10-24, updated 2026-10-29 by w-field). The 2026-10-29 browser journey
(`proof/growth/2026-10-29-field-F-03/browser/f03-submittal-files.mjs`) typed only the route and never touched the due-date field. No
browser run set a review due date, showed it overdue, ran a route of two reviewers through a multi-step history, or carried any of it
through a backup and restore. This package does that. It is proof only: no application source was changed (one deliberate break in the
expected-red run, restored byte for byte, see below). The register status is the chief's call; nothing here claims verified, and Jev
review is pending.

Branch `feature/proof-f03-1104`, from `origin/codex/automatic-live-plan-trace-20261017` at
`428939709a10015d61464bc516c6f888e0e72f93`. Dev server 127.0.0.1:8122 from this clone (clone `C:/repos/xray-engine-w-quality`).

## What I ran

1. **The old harness, unchanged, first.** `browser/f03-submittal-files.mjs` is a byte-for-byte copy of the 2026-10-29 harness (`cmp`
   identical). Run as `node f03-submittal-files.mjs http://127.0.0.1:8122/ f03-baseline` at `428939709`: **PASS**, 5 checks and 5
   captures at each size, 0 browser errors (`browser/f03-baseline.json`, captures under `runs-f03-baseline/`; its `srcChanges` is
   empty). So the harness and the app still agree at this commit before anything new was added. (The very first start of the cold dev
   server timed out on `page.goto` at the harness's 20 s; a warm-up visit fixed it and the run above is the clean one.)
2. **The new journey, green.** `browser/f03-route-due-history.mjs`, installed Chrome 155.0.8059.82 headless, desktop 1280x800 then
   tablet 834x1112, Playwright locator clicks, typing and native select choice, a real file download. Result
   `browser/f03-route-due-history.json`: **PASS, 38 of 38 checks at each size, 30 captures (15 per size), 0 browser errors**.
   `source.commit` = `428939709a10015d61464bc516c6f888e0e72f93`, `source.changes` = `""` (the harness refuses to run green with
   anything changed under `src`).
3. **The new journey, expected red.** One deliberate break in `src/studio/industries/construction/submittalRegister.ts` line 117:
   `dayNumber(submittal.reviewDueOn)` replaced by `dayNumber(parsed.asOf)`, so the overdue rule ignores the due date (days overdue is
   always 0). `node f03-route-due-history.mjs http://127.0.0.1:8122/ --expect-red` -> `browser/f03-route-due-history-red.json`:
   **RED-AS-EXPECTED**. At each size 30 checks stay green and exactly 8 fail, the 8 that assert the overdue words:
   `result-overdue-3-days`, `reload-result-overdue-3-days`, `boundary-one-day-after-due-reads-1-day-singular`,
   `route-third-reviewer-is-overdue-again`, `huge-due-date-in-1900-counts-whole-days`, `final-reload-huge-overdue-words`,
   `restore-1-result-overdue-3-days`, `restore-2-result-overdue-3-days`. Every route, history, persistence, restore and boundary check
   that does not depend on the overdue words stayed green, and 0 browser errors. The red JSON records the break
   (`source.changes` = `M src/studio/industries/construction/submittalRegister.ts` and the diff). Red captures are kept only for the
   three result views (`runs-red/`, 6 files).
4. **Restore, byte for byte.** After the red run the line was put back with the edit tool. `git diff` is 0 bytes, `git status` shows
   only this untracked folder, and `git hash-object src/studio/industries/construction/submittalRegister.ts` =
   `c955912e80e57e5adc332b20f6b2f982fab34f37` = `git rev-parse HEAD:src/studio/industries/construction/submittalRegister.ts`.
5. **The unit suites on the same break** (`node --experimental-strip-types --test` on `constructionSubmittalForm.test.ts` and
   `submittalRegister.test.ts`): green 20 of 20 (`unit/f03-unit-green.txt`); with the break 18 pass, 2 fail by name ("one reviewer
   short reads as in review and goes overdue by the typed date" and "overdue applies only to submittals still in review; due today is
   not overdue") (`unit/f03-unit-red-break.txt`); after the restore 20 of 20 again.

### The journey, per size (all typed through the screen)

Fixture (synthetic, ASCII): as-of date 2026-10-20; submittal SUB-1 "Window shop drawings", route **Architect, Engineer**, review due
date **2026-10-17**; submissions revision 0 (2026-10-01), 1 (2026-10-08), 2 (2026-10-14), each with its own typed SHA-256 fingerprint
(of a fixed synthetic string, computed by the harness); reviews: rev 0 Architect 2026-10-03 revise and resubmit; rev 1 Architect
2026-10-09 approved as noted, Engineer 2026-10-10 **rejected**; rev 2 Architect 2026-10-15 approved (the Engineer has not reviewed
revision 2). That is a failed review between each pair of submissions and a route of two reviewers.

- **Empty first:** with nothing entered, Calculate says "Nothing entered yet" and there is no submittal section.
- **Result as of 2026-10-20:** `SUB-1 | 3 | In review` and exactly one issue, "Submittal SUB-1 had its review due on 2026-10-17 and is
  still in review, 3 days overdue." (no other issue: the history is clean, every resubmission follows a failed review, every file
  differs, every review is on the route, in order and after its submission).
- **Reload:** every field read back from the screen equals the fixture, the stored draft is identical, the same result and sentence.
- **Backup:** Project > Backups > Save project backup > Download. The downloaded file's `records.industryDrafts` holds the construction
  draft and equals the stored draft (route, due date, 3 submissions, 4 reviews).
- **Variations in the sender after the package was taken:** as-of = due date is not overdue (same day); as-of 2026-10-18 reads "1 day
  overdue" (singular); due date cleared (optional) gives no overdue; the Engineer approves revision 2 (review 5) and the status reads
  "Approved by every reviewer" with no overdue sentence; a third reviewer on the route (Architect, Engineer, Contractor) puts it back to
  In review and overdue; the route reversed (Engineer, Architect) is reported "Engineer reviewed out of the route order" for revision 1
  and revision 2; the route restored and review 5 removed returns to the fixture exactly.
- **Recipient (a fresh browser context with nothing in it, its own different project id recorded first):** Backups > Import backup
  (the downloaded file) > the contents list names "Industry drafts" > Review restore impact > Restore this snapshot and reload > Open
  workspace > Estimate > construction worksheet. The restored project id equals the sender's; the stored draft equals the sender's at
  the moment of the package (not the sender's later variations); every field equals the fixture; the result and the overdue sentence
  are the same. Then the same package is imported and restored a second time: same project id, same draft, same fields, same result,
  still 1 submittal, 3 submissions, 4 reviews, no Submission 4. The recipient's own project is still in its library.

## What I read myself

Every capture below was opened and looked at (46 files). Sizes: D = desktop 1280x800, T = tablet 834x1112.

Green, `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (15 each):

- `01-route-and-due-date.png` (D, T): Submittal 1 with as-of 2026-10-20, id SUB-1, title Window shop drawings, **route Architect,
  Engineer**, **due date 2026-10-17**.
- `02-submissions-1-and-2.png` (D, T): Submission 1 (revision 0, 2026-10-01) and Submission 2 (revision 1, 2026-10-08), each with a
  different typed fingerprint (`1cc177229558...`, `e2807f617064...`); on both sizes the second fingerprint box sits at the bottom
  edge under the sticky bar, so its full value is checked from the page, not from the picture.
- `03-submission-3.png` (D, T): Submission 3 (revision 2, 2026-10-14, fingerprint `0af88ca751bd...`) followed by Review 1.
- `04-reviews-1-and-2.png` (D, T): Review 1 (revision 0, Architect, 2026-10-03, Revise and resubmit) and Review 2 (revision 1,
  Architect, 2026-10-09, Approved as noted). On both sizes the outcome box of Review 2 is partly hidden under the sticky "Report a problem" bar;
  its value is checked from the page (`reload-every-field-is-the-same`), not from this capture.
- `05-reviews-3-and-4.png` (D, T): Review 3 (revision 1, Engineer, 2026-10-10, **Rejected**) and Review 4 (revision 2, Architect,
  2026-10-15, Approved; the box is partly under the sticky bar on both sizes, value checked from the page).
- `06-result-overdue.png` (D, T): "Where each submittal stands as of 2026-10-20", SUB-1, 3, In review, and the bullet "Submittal SUB-1
  had its review due on 2026-10-17 and is still in review, 3 days overdue."
- `07-after-reload-form.png` (D, T): after a reload, Submittal 1 still shows route Architect, Engineer and due date 2026-10-17.
- `08-after-reload-result.png` (D, T): after a reload, the same table row and the same overdue sentence.
- `09-backup-saved-and-downloaded.png` (D, T): the Project backups dialog, "F-03 route and history package", "Package verified;
  download requested", one active backup (4.2 KB). The dialog title reads "New project" while the page header reads "Untitled project";
  that is how the app names an unnamed project and is not part of F-03.
- `10-route-both-approved.png` (D, T): after the Engineer approves revision 2 the row reads "Approved by every reviewer", "No issues
  reported by this check" and no overdue sentence.
- `11-route-order-reversed.png` (D, T): with the route reversed the row still reads Approved and two bullets say "revision 1: Engineer
  reviewed out of the route order." and "revision 2: Engineer reviewed out of the route order."
- `12-huge-title-refused.png` (D, T): a 2001-character title: a raw validation message ("too_big ... maximum 2000 ... path submittals,
  0, title ... Too big: expected string to have <=2000 characters") with a "Download unsaved inputs" button, and the visible
  worksheet buttons greyed out (T also shows the long title still in the field).
- `13-restored-form.png` (D, T): the recipient after restore: Submittal 1 with route and due date as the sender's.
- `14-restored-result.png` (D, T): the recipient's result: In review, 3, the overdue sentence.
- `15-restored-again-result.png` (D, T): after the second restore of the same package, the same result.
- Honest note on 13 to 15: they look the same as the sender's captures by design. That the recipient really is a different, empty
  profile is shown by the JSON (`found.recipientOwnProjectBeforeRestore` differs from `found.projectId`), not by the picture.
- No overflow or clipped control seen at either size except the sticky bar overlapping the bottom of the scroll area, which is the
  app's existing bar.

Expected red, `runs-red/` (3 per size, 6 files): `06-result-overdue.png`, `08-after-reload-result.png`, `14-restored-result.png` at D and T:
each shows "SUB-1, 3, In review" and "No issues reported by this check." - the overdue sentence is gone, in the first result, after a
reload and on the recipient.

Baseline (the unchanged old harness), `runs-f03-baseline/` (5 per size, 10 files): `01-files-registered.png` (Project dialog,
Specification "Window shop drawings rev 0", "Source hash matches this register entry"), `02-submissions-linked.png` (Submission 2 on
the rev 0 file), `03-same-file.png` (the sentence "revision 1 has the same file fingerprint as the one before it, so the file did not
change."), `04-changed-file.png` (each file by its own fingerprint, "No issues reported by this check."), `05-after-reload.png` (the
same). Same four-states story as in `2026-10-29-field-F-03`; nothing odd.

Also read: `browser/f03-route-due-history.json` (every check with its id and pass flag, source block, 0 browser errors),
`browser/f03-route-due-history-red.json` (the 8 failed checks per size with the text the page actually showed) and
`browser/f03-baseline.json`.

## What I relied on

- The app's own rules: `submittalRegister.ts` (overdue = whole days from the typed as-of date to the due date, only while the latest
  submission is In review; status approved only when every reviewer on the route has a final outcome) and the construction worksheet
  form and result components. I read them to choose the fixture; the expected words in the harness are the app's printed sentences
  (`constructionIssueText.ts`), and the 46313-day figure for a 1900 due date is computed in the harness with its own date arithmetic,
  not taken from the app.
- The worksheet's per-project draft save (`IndustryDraftHost.tsx`, `draftStorage.ts`, localStorage key `xray.industry-drafts.v1:<id>`)
  and the project backup package carrying `records.industryDrafts` as a JSON string. The harness reads both independently of the
  screen (stored draft; downloaded file) as well as the visible fields.
- The existing unit tests (`constructionSubmittalForm.test.ts`, `submittalRegister.test.ts`, 20 of 20) for the cases a browser run
  does not drive.
- Backups screen steps copied in shape from `proof/growth/2026-10-29-b09-complete-restore/browser/b09-complete-restore.mjs`
  (not re-proved here).
- Playwright and installed Chrome 155 headless; nothing installed or upgraded.

## Limits

- The history, route, reviews, as-of date and fingerprints are typed, as the register says. Fingerprints here are SHA-256 of fixed
  synthetic strings, not of real files; no file is opened (the 2026-10-29 package covers choosing a project file by its fingerprint).
- Persistence is the worksheet's per-project draft save in this browser's localStorage and, in a backup, the `industryDrafts` record.
  It is not a submittal system of record, nothing sends a submittal to a reviewer, and the "recipient" is a fresh browser context in
  the same Chrome on the same machine, not another device or a clean machine (B-09, B-12 and B-13 keep those boundaries).
- B-09 records that a restore gives the draft library a new generation tag by design; the harness compares the `form` content, which
  is identical, and does not look at the tag.
- The result never prints the route. The route is visible only as the typed field; its effect is shown through status (both reviewers
  needed), the third-reviewer case and the out-of-route-order sentence.
- One due date belongs to the submittal ("the current submission's review"), not to each submission, and it counts only while the
  latest submission is In review. A past due date on a submittal that Needs resubmission (latest review failed) is not driven in the
  browser; that case is only in the unit tests.
- The as-of date is typed; the app never reads the clock, and this run did not test "today".
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Desktop 1280x800 and tablet 834x1112 only, as the project rule and the brief fix. The global multi-view-audit phone frame was not
  run: this is an unattended headless proof run with no UI change, and the brief names only those two sizes. No phone result is
  claimed.
- Finding (it does not falsify the acceptance sentence): every text field of the construction worksheet is capped at 2000
  characters in the saved-draft schema
  (`constructionForm.ts` line 18, `z.string().max(2000)`), but the input has no `maxLength`. The 2001st character is refused with
  the raw validation JSON as the message (capture 12) and the whole construction worksheet locks (Calculate disabled, the sections
  greyed) until the page is reloaded; the last saved draft, with the 2000-character title, comes back (checked). Recovery works, the
  wording does not read as a person would write it.
  No other defect found, and no browser error in any run.

## Self-walk

- **Empty:** nothing entered gives "Nothing entered yet" and no submittal section (`empty-worksheet-says-nothing-entered`); an empty
  due date is accepted as optional and nothing is called overdue (`empty-due-date-is-optional-no-overdue`).
- **Duplicate:** a second submittal with id SUB-1 is refused in words, "Submittal 2: SUB-1 is listed more than once." (shown in the
  result area instead of the table); removing the row brings the result back (`duplicate-submittal-id-is-refused-in-words`,
  `duplicate-removed-result-is-back`).
- **Huge:** a due date in 1900 gives "... 46313 days overdue." (whole days, computed independently); a 2000-character title is kept
  and survives a reload; 2001 characters is refused (finding 1) and the last good draft survives a reload
  (`huge-due-date-in-1900-counts-whole-days`, `huge-title-of-2000-characters-is-kept`,
  `huge-title-of-2001-characters-is-refused-and-the-worksheet-locks`, `final-reload-last-good-draft-persists`).
- **Reload:** twice, once with the fixture (before the backup) and once at the end after the huge-value steps; every field and the
  overdue words checked each time (`reload-*`, `final-reload-*`).
- **Import twice:** the same downloaded package restored twice into the fresh recipient: same project, same draft, no doubled history,
  and the recipient's own project kept in its library (`restore-2-*`, `import-twice-no-doubled-history`,
  `recipient-library-keeps-own-project`). The "Add to backup library" button was not used; the journey restores straight from
  the review screen.

## Proposed register wording (for the chief)

Is ALL of the acceptance sentence ("Review route, due date and resubmission history persist") demonstrated? **Yes for the sentence as
worded**: the route, the due date and a three-submission history with failed reviews between them are shown to persist through a
reload and through a project backup downloaded and restored into a fresh browser context (twice), at desktop and tablet in headless
Chrome, with the overdue words, the status and the route effects read back, and an expected-red that fails exactly the overdue checks.
What this does not change is the register's own stated boundary (typed history, worksheet draft rather than a system of record, no real
file content, no qualified review, Jev pending), so I would keep the state **partial** unless the chief decides that boundary sits
outside the acceptance sentence.

> Update 2026-11-04 (wk-f03): the acceptance sentence is now exercised in a browser journey. A submittal SUB-1 with a two-reviewer
> route (Architect, Engineer) and a review due date, three submissions with a failed review between each pair and four reviews reads,
> as of 2026-10-20, "In review" with 3 submissions and "Submittal SUB-1 had its review due on 2026-10-17 and is still in review, 3
> days overdue." The route, due date, as-of date and all submissions and reviews are the same after a reload, and the same after
> Backups > Save project backup > Download > a fresh browser context > Import backup > Restore, done twice (stored draft and every
> field equal the sender's, no doubled history). The route's effect is shown (both reviewers needed for Approved, a third reviewer
> keeps it In review, a reversed route reports reviews out of order); same day as the due date is not overdue, one day reads "1 day
> overdue", an empty due date is accepted, a duplicate submittal id is refused in words, a 1900 due date counts whole days, and a
> 2001-character field is refused (the 2000-character limit shows as raw validation text and locks the worksheet until reload). Proved
> at desktop 1280x800 and tablet 834x1112 in headless Chrome 155 with real events, 38 checks per size, 0 browser errors, 46 captures
> read, with a green run and an expected-red run (overdue rule ignoring the due date: the 8 overdue-word checks fail per size, the 30
> others stay green; 2 of 20 unit tests fail on the same break). Remaining: the history, route and reviews are typed and kept in the
> worksheet's draft and its backup record, not a submittal system of record; nothing sends a submittal or opens a file's content; the
> recipient is a fresh browser context on the same machine, not a clean machine; a past due date on a submittal that needs
> resubmission is covered by unit tests only. No standard is encoded, no qualified review has been done and Jev review is pending; no
> production, native or hardware claim. Code commit `428939709a10015d61464bc516c6f888e0e72f93`. Proof:
> `proof/growth/2026-11-04-f03-submittal-route/README.md`.

## Files

- `browser/f03-route-due-history.mjs` (the journey; `--expect-red`, `--viewport=desktop|tablet`, `--tag=name`),
  `browser/f03-route-due-history.json` (green), `browser/f03-route-due-history-red.json` (expected red).
- `browser/f03-submittal-files.mjs` (unchanged copy of the old harness) and `browser/f03-baseline.json`.
- `runs/`, `runs-red/`, `runs-f03-baseline/` (captures), `unit/` (the two unit runs).
- Captures were also filed in the screenshot library under `C:/Users/danie/Pictures/xray/xray/F/F-03/2026-11-04/` (22 non-duplicates
  copied and 14 duplicates skipped by hash for `runs/` and `runs-red/`; 8 and 2 for `runs-f03-baseline/`). The two unit-run text files
  have the test reporter's tick symbols replaced by `[pass]`, `[fail]` and `[info]` to keep the text ASCII.

Pin: Code commit `428939709a10015d61464bc516c6f888e0e72f93`. Code: `src/studio/industries/construction/submittalRegister.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionSubmittalForm.test.ts`. Re-proof: `proof/growth/2026-11-04-f03-submittal-route/README.md`.
