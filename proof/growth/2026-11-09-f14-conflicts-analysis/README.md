# F-14 Offline synchronization conflicts: two field devices on one base, every version after the choices, a reload and a restore, and a conflict too large to choose (wk-ph01, 2026-11-09)

Requirement: **F-14 Offline synchronization conflicts** - "Conflicting field edits require review without losing either copy."

The 2026-10-29 package (`proof/growth/2026-10-29-field-F-14/`) proved one office and one tablet with one conflict (the punch list), chosen once, and a last-write-wins red. This package does not repeat that. It adds
the case where conflicts really arise (two field devices working from the same base), what happens to every version afterwards (a choice each way, the same files brought back again, a reload, a restore on
a fresh device), and a conflict in a section too large for the saved draft. No application source was changed: `git diff -- src` is empty before every run and after it (recorded in each evidence JSON as `source.changes` and `source.changesAfterRun`).

## Analysis first: which words of the row are demonstrated, and why (decided before anything was run)

1. **"Conflicting field edits".** The worksheet travels as a file: a field copy carries its 13 sections and a SHA-256 of each (sorted-key JSON). A section is compared whole, three ways, against the base the
   ISSUING device recorded when it gave the copy out (a forged base in a returned file is not trusted). Same on both: nothing. Only the field changed: taken. Only this device changed: kept. Both changed
   differently: a conflict. Demonstrated by the unit suite and the 2026-10-29 journey for one field device. New here: two field devices on one base (two copies, two ids), which is where two people edit the same
   record. A deletion against an edit is a conflict too (unit probe 1).
2. **"require review".** A conflict waits: this device's version stays in the worksheet, the field's is stored beside it as "awaiting review", a side-by-side table names each difference, Calculate says how many
   sections wait, and either of two buttons settles one section. "Require" here means shown and kept until chosen; nothing else in the app waits for it (a worksheet with a conflict pending can still be calculated, saved and handed on).
3. **"without losing either copy".** Each version is kept whole as data inside the worksheet's saved draft. Three questions follow, each driven in a browser: does every version survive the choices, a repeated bring-back,
   a reload and a restore (yes); can a person get a kept version back (no, there is no control for it); does it always fit (no, the saved draft of a project is limited to 2,000,000 characters).
4. **Not demonstrated: live synchronisation.** There is none: copies are files a person moves, and only the worksheet travels this way. Two physical devices were not used.
5. **Decision: proof only.** Nothing is false in the cases of part 1. Four observations below (parts 2 and 3) are limits of "without losing", none of them a loss of data in the cases driven; they are not fixed, and
   OWNER-QUESTIONS 1 to 5 ask the owner what he wants.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f14-analysis-1109` from integration `79c416509`. Dev server `vite dev` on 127.0.0.1:8122 started and stopped by me (chain 89952 > 78140 > 50640, created
2026-11-09 21:16:20 to 21:16:22; stopped after an identity check of process id, creation time and command line). Installed Chrome (channel `chrome`) headless, Playwright, one browser per run and **one browser context per device**
(separate cookies, localStorage and IndexedDB): the office, tablet 1, tablet 2 and a fresh device (journey 1); the office and a tablet (journey 2). Desktop 1280x800 and tablet 834x1112 (the viewport of every device in that run). Real locator clicks, typing,
native file choices and real downloads; the two files a device saves are carried to the other by the script, standing in for a person. Nothing installed. Synthetic names and values only.
Unit-level probes (`unit/probes.mjs`, output `unit/probes.out.json`) call the worksheet's own field copy functions for questions the browser does not drive.

### Journey 1, `browser/f14-fan-out.mjs` (SHA-256 `3f4c3d9b92e0b49ef7f7e80f6a9df01d2b84d9ac236d8f80d8c6242412baf938`)

The office types RFI-1 and punch task T1 (assignee Lee), hands the project to the tablets as a downloaded backup, and saves **two** field copies (A and B: two copy ids, one base; the base prints are asserted equal). Tablet 1 restores the backup, opens
copy A, changes T1's assignee to "Sam (tablet 1)" and adds a daily site report at SITE-A, and saves its return. Tablet 2 does the same from copy B with "Kim (tablet 2)", the same report at SITE-B, and RFI-1's due date 2026-11-05. The office changed
nothing meanwhile. It brings back tablet 1's return (everything is taken), then tablet 2's: the RFI register is taken; the punch list and the daily site report changed on both. The person keeps this device's punch list and uses the field copy's
daily site report. Then tablet 2's return is brought back AGAIN and tablet 1's too (a repeated file must add nothing), the page is reloaded and Calculate read, and the project is backed up and restored on a fresh device.

Every expected sentence, table, list and stored value is computed in the file by `simulate()`, a **replica of the three-way rule written from the register sentence and the 2026-10-29 README**, from labelled versions of three sections
(r0/r2, d0/d1/d2, p0/p1/p2) mapped to what each shows on the page. Nothing is read back from the app for an expectation. The replica takes one toggle per break and wrote the predictions (`browser/predict.txt`, committed before any run). Honest
note on independence: the replica has the same shape as the app's rule (it is the rule), so it checks the app's bookkeeping, not the idea; and the replica does not hash, it labels.

13 checks per size: two copies from one base; the returns carry the issued base; the first return is taken; the second return's sentence, its two side-by-side tables, and what the office worksheet then shows; what Calculate says waits; the
versions after the choices (worksheet, kept list, stored draft); an observation that a kept copy has no control; the same return again adds nothing; the other return again adds nothing; the kept copies after a reload; the kept copies on a fresh device restored from a backup.

### Journey 2, `browser/f14-big-section.mjs` (SHA-256 G1 `9cec8bbda8da1e9b99f6da0e16e1891374cdac93c006353708f044b9382fe934`, G2 `29a5330b95488adc6f0a2d7cad6d683eeb2f256a3547a706a2b13a0e93ba92e0`)

The punch list is seeded (into each device's saved draft, a stand-in for typing) with 400 tasks whose text is as long as a worksheet field allows (1,904 characters): a section of 808,293 characters, the size of a list of a few thousand ordinary tasks (probe 4). The office issues a copy, the
tablet changes every assignee (seeded), the office changes every assignee too (seeded), the return (852,930 bytes) is brought back. The conflict is stored (two whole copies fit: 1,647,823 characters of the 2,000,000). The person then chooses. The checks assert what the app does
today (an observation, not a requirement): 6 per size.

G1 and G2 differ in one line (`browser/harness-big-G1-to-G2.diff`): the draft-limit break first never started because the dev server serves `2_000_000` as `2e6` and single quotes as double, so its served-text match was corrected (see What went wrong). The green run and the
differences break ran on G1; the draft-limit break ran on G2. The replica-free checks of G2 are those of G1.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| Journey 1 green `browser/green.json` | **13/13** | **13/13** | 0 | PASS; `changesAfterRun` "" |
| Journey 2 green `browser/green-big.json` | **6/6** | **6/6** | 0 | PASS; `changesAfterRun` "" |

**Journey 1: six one-line breaks, each confirmed red exactly as predicted, identical at both sizes**, source restored byte for byte (SHA-256 and git blob equal to HEAD), `git diff --stat -- src` empty afterwards, 0 browser errors:

| Variant | The one-line break (file) | Predicted = observed, both sizes | Checks red | Harness |
|---|---|---|---|---|
| `return-takes-the-field-section` | a section that differs is always taken from the field copy (last write wins) (fieldCopies.ts) | CONFIRMED | choices, other-again, reload, restore, result, same-again, second-worksheet, second-sentence, second-tables (9 of 13) | A |
| `conflict-does-not-keep-the-field-version` | a conflict is reported but the field copy's version is not stored (fieldCopies.ts) | CONFIRMED | choices, other-again, reload, restore, result, same-again, second-tables (7 of 13) | A |
| `earlier-returns-ignored` | what an earlier return of the same copy already brought back is forgotten (fieldCopies.ts) | CONFIRMED | other-again, reload, restore, same-again (4 of 13) | A |
| `choice-drops-the-version-not-chosen` | using the field copy's version no longer keeps this device's version (fieldCopies.ts) | CONFIRMED | choices, other-again, reload, restore, same-again (5 of 13) | A |
| `saved-draft-drops-kept-copies` | the saved worksheet draft stores the kept copies empty (draftStorage.ts) | CONFIRMED | choices, reload, restore (3 of 13) | A |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (projectBackupStorage.ts) | CONFIRMED | restore (1 of 13) | A |

**Journey 2: two one-line breaks, both confirmed** (to show what the observations rest on: the limit, and the 50):

| Variant | The one-line break (file) | Predicted = observed, both sizes | Checks red | Harness |
|---|---|---|---|---|
| `draft-limit-raised` | the limit on a project's saved drafts is ten times larger (draftStorage.ts) | CONFIRMED | after-reload, keep-saved, cannot-save-field-version, unsaved-file (4 of 6) | G2 |
| `differences-limit-raised` | the table of differences shows up to 5000 lines, not 50 (fieldCopies.ts) | CONFIRMED | fifty-rows (1 of 6) | G1 |

Check names are shortened (`choices` is `choices-keep-every-version`, `restore` is `restore-on-a-fresh-device-keeps-the-copies`, and so on; the full ids are in each JSON).

What each break shows. `return-takes-the-field-section` is the old last-write-wins in a new place (the second tablet's section silently replaces the first's: nothing is kept, nothing waits). `conflict-does-not-keep-the-field-version` reports a conflict but stores nothing,
so there is no table and no choice. `earlier-returns-ignored` makes the same file brought back twice raise new conflicts. `choice-drops-the-version-not-chosen` keeps one version of the two after using the field's. The two layer breaks (the saved draft drops the kept copies; the backup drops the drafts) show
the reload and the restore are really read back.

## The figures (from the inputs, hand-checked)

- Journey 1, bringing back tablet 1's return on an unchanged office: the office still holds the base for the punch list and the daily site report, so both are taken: "Taken from the field copy: Daily site reports, Punch list ... The same on both: 11 sections" (13 - 2).
- Then tablet 2's return, whose base is the same: RFI register taken (the office still holds the base), the other two differ from the base on both sides: "Taken from the field copy: RFI register. Kept from this device: none. Changed on both, both versions kept for your choice: Daily site reports, Punch list. The same on both: 10 sections." (13 - 1 - 2).
  The tables: "Report 1 site id | SITE-A | SITE-B" and "Task 1 assignee | Sam (tablet 1) | Kim (tablet 2)".
- After keeping this device's punch list (Sam) and using the field copy's daily site report (SITE-B): the kept list holds three entries: the field's SITE-B (chosen), the field's Kim (not chosen), this device's SITE-A (not chosen). Every version of both sections is either in the worksheet or in that list: Sam, Kim, SITE-A, SITE-B.
- Bringing tablet 2's return back again: punch list: this device's Sam is not a base, the field's Kim is a base of an earlier bring-back, so "Kept from this device: Punch list"; daily site reports: both are SITE-B, the same. Nothing new waits or is kept (3 kept copies). Tablet 1's again: punch list the same; daily site reports: the field's SITE-A is a base of an earlier bring-back, so kept from this device.
- Journey 2: 400 tasks of 1,904 characters: the seeded section is 808,293 characters (`JSON.stringify` of the tasks, computed in the file); the saved draft was 809,451 characters seeded, 814,648 before the bring-back, 1,647,823 after it (two whole copies and the rest), 1,647,842 after keeping this device's version; a third whole copy would be 3 x 808,293 = 2,424,879 characters, above the 2,000,000 limit.
- Probe 4 (unit): a punch list in which every task changes on both sides each round, each round resolved by using the field's version: the first round whose bring-back or choice no longer fits is round 35 for 100 tasks (23,012 characters a draft), round 12 for 300 tasks (67,012), round 4 for 1,000 tasks (221,013).

## Observations (not fixed; each one a limit of "without losing either copy")

1. **A kept copy cannot be opened or restored.** The kept-copies list is a heading and one sentence per copy ("Punch list: a version not chosen, kept, from Tablet 2, kept ..., decided ..."); it holds no button, link or field and says nothing of what the version contains (checked in the browser: 0 controls, no content word in the list). The only other place a kept version shows is the side-by-side table while a conflict awaits a choice. After a choice the version not chosen is data in the saved draft and in a project backup file; a person cannot get it back through the app, and a choice cannot be undone (a second choice is refused: "This conflict has already been chosen; both versions stay in the kept copies.").
2. **The kept copies share a 2,000,000-character budget and are never pruned.** Each conflict keeps one or two whole sections regardless of how little differs, in the saved draft that holds every worksheet of the project. Using the field copy's version needs a third whole copy. Journey 2: a 808,293-character section can be brought back and can be kept (this device's version) but cannot be chosen the field's way: the worksheet shows "Saved industry drafts exceed the supported size. Original data is preserved." and a "Download unsaved inputs" button, the worksheet is disabled, and nothing is lost: the downloaded file holds both versions (the field's chosen in the worksheet, this device's in the kept copies), and after a reload the draft is as it was after the bring-back, the conflict still waiting, so the same choice would meet the same limit (by the same arithmetic; not re-driven) until the section is made smaller. With the limit raised tenfold (a break) the same choice is saved. Probe 4 shows how soon a section of ordinary size fills it: 12 conflict exchanges for a list of 300 tasks, 4 for 1,000. The alert is the host's general one: it does not name the choice or say what to do.
3. **The side-by-side table shows the first 50 differences and says nothing of the rest.** With 400 tasks differing on both sides the table shows 50 rows and no word that 350 more exist (checked in the browser; with the limit raised in a break it shows all 400). Both versions are kept whole, so nothing is lost, but the person is asked to review a conflict whose size the table hides.
4. **Probes 2 and 3 (unit, not in the browser).** A device that has opened a field copy can only return it, never issue one of its own: after the office opens its own copy, or a tablet opens the office's, its next "save" is a return of that copy. A tablet cannot hand work on to a second tablet. (A deletion against an edit is a conflict that keeps both: the field's version is an empty list, shown as "(not in this version)" for each task.)
5. Sections are compared whole (stated by the 2026-10-29 package): two people editing different tasks of one punch list always conflict. That is safe (it over-reports) and it makes observations 2 and 3 more likely to matter.

## Which captures I opened, and which I only relied on

Final runs, **opened**: journey 1 green tablet `02-office-second-return` (both conflict tables, the two buttons each, "Kept copies on this device (2)") and desktop `04-fresh-device-kept-copies` (three kept copies on the restored device); journey 1 reds `runs-expect-red-return-takes-the-field-section` desktop `02` (the office's sections silently replaced: "Taken from the field copy: RFI register, Daily site reports, Punch list ... Changed on both: none") and `runs-expect-red-choice-drops-the-version-not-chosen` desktop `03` (two kept copies, the office's own version missing);
journey 2 green tablet `03-office-cannot-save-the-field-version` (the size message, "Download unsaved inputs", the disabled worksheet) and the red `runs-expect-red-draft-limit-raised` desktop `03` (no size message; the panel reads "Punch list: the field copy's version is now in the worksheet; this device's is kept in the kept copies." and "Kept copies on this device (2)").
From earlier debug runs of the same journeys (harness versions before the evidence runs; the captures were deleted): journey 1 desktop `02` and `03`, journey 2 desktop `02` (the first rows of 400) and `03`.
**Not opened:** every other capture (journey 1 green desktop 02, 03 and tablet 03, 04; journey 2 green desktop 02, 03 and tablet 02; the other red captures); for them the checks in the JSON are the evidence. Captures are kept lean: green 3 (journey 1) and 2 (journey 2) per size, red 2 per variant (desktop only); the package is about 4 MB.

## What went wrong on the way (kept, not hidden)

- The first draft of my own unit probes was run while a break from journey 1's loop was applied to `src` and read the broken `fieldCopies.ts` (a deletion against an edit then "took" the field's empty list and the office's edit was lost). It was my mistake (I ran it during the loop), not the app's: the probes were re-run on clean source and their output is the committed one.
- Journey 2's `draft-limit-raised` break did not start on the first try ("the dev server did not serve the original module within 120 s"): my served-text match used the source's `2_000_000` and single quotes, and the dev server serves `2e6` and double quotes. The JSON of that attempt is kept as `browser/expect-red-draft-limit-raised-setup-failed.json`; the match was corrected (G2) and the break re-run alone. The green run and the other break stay on G1; I did not re-run them on G2.
- Nothing else: both journeys passed green at the first debug run on desktop, and every other break was confirmed as predicted at its first evidence run. (I add this so that "passed first time" is not taken for no checking: the checks compare against the replica or against literals fixed before the run, and each is turned red by a break above, except the three observation checks, which no break reaches by design.)

## Limits (not verified)

- Headless installed Chrome on a development server, five browser contexts in one browser; not two physical devices. Desktop 1280x800 and tablet 834x1112 only; **no phone-size look** (the multi-view device frame cannot host this app headless).
- The two files are carried between devices by the script. No live sync and no team storage exist; only the worksheet travels this way.
- Journey 2 seeds 400 long tasks, not thousands of ordinary ones, to reach the size quickly; the figures that carry the claim are the section's characters and the draft's limit, and probe 4 (unit) gives the rounds for ordinary sizes. Journey 2 asserts the app's present behaviour; if the app is changed to fit large conflicts, its checks are meant to go red and be rewritten.
- Not driven in the browser: a tablet's own differing sections kept "before a field copy replaced them" (unit tests cover it); a forged return (2026-10-29 review-fix package); saving a new field copy on the office while a conflict still waits; the 2000-entry cap on kept copies.
- Jev review is pending; no standard is encoded, no sign-in, no production, native or hardware claim.

## Tests to register

None. No application source or test suite was added or changed.

## Rows that would expire

None: no source file was edited. For information (files the breaks touched temporarily, restored byte for byte): `fieldCopies.ts` is listed by F-14 only (unticked); `draftStorage.ts` by F-04, F-09, F-12, H-09 and H-14; `projectBackupStorage.ts` by R-12 and R-08. `proof-expiry --register` on the committed tip is in the delivery message.

## OWNER-QUESTIONS (for Daniel; the chief numbers them)

1. Should a person be able to open and restore a kept version (a "view" and a "use this version again" on each kept copy), or is "kept" meant only as a record in the saved draft and in the backup?
2. The kept copies are whole sections inside a 2,000,000-character budget shared by all of a project's worksheets, and they are never pruned: a list of 300 tasks fills it after about 12 conflict exchanges, 1,000 tasks after about 4, and a large section cannot be chosen the field's way at all. What should give: keep only the rows that differ, store kept copies in the browser's larger storage, let a person delete a copy once decided, or warn before the budget is reached?
3. The table of differences shows the first 50 and says nothing of the rest. Should it say how many more and let the person see all?
4. Sections are compared whole, so two people editing different tasks of one punch list always conflict. Is that acceptable, or should rows be merged when they differ in different rows?
5. A device that opened a field copy can only return it. Should a tablet be able to pass work on to a second tablet (issue a copy of its own), or is office-to-field-and-back the only route?

## Proposed register wording (not applied; the chief edits the register)

State stays **partial**. Add after the 2026-10-29 sentences: "Second and third journeys, 2026-11-09 (wk-ph01, `proof/growth/2026-11-09-f14-conflicts-analysis/README.md`): two site tablets given two copies of one base; the office brings back both returns (the first taken, the second a conflict in two sections shown side by side), chooses each way, brings the same files back again (nothing new waits or is kept), reloads and restores on a fresh device: every version is still there; at 1280x800 and 834x1112 in headless Chrome, 0 browser errors, 13 checks per size against a replica written from the register sentence, six one-line breaks each red as predicted. A conflict in a large section (808,293 characters) can be brought back and kept but not chosen the field's way: the saved draft limit of 2,000,000 characters stops it, with both versions kept in the unsaved-inputs download and in the draft as it was. Remaining: kept copies cannot be opened or restored in the app; they share the 2,000,000-character budget and are never pruned (a list of 300 tasks fills it in about 12 conflict exchanges); the table shows the first 50 differences without saying more exist; a device that opened a copy can only return it; sections compare whole; no live sync; not two physical devices; Jev review pending."

Pin: Code commit `617d5d907f2408c9038fd70a03b11de0f3f29860`. Code: `src/studio/industries/construction/fieldCopies.ts`; `src/studio/industries/construction/fieldSections.ts`; `src/studio/industries/construction/syncConflicts.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionSyncForm.test.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/industries/IndustryDraftHost.tsx`; `src/studio/projectBackupStorage.ts`. Re-proof: proof/growth/2026-11-09-f14-conflicts-analysis/README.md.
