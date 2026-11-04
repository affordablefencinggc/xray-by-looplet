# F-04 Daily site reports: author and role, labour, plant, weather, a work record and two kinds of attachment persist through a reload and a backup restore (wk-f04, 2026-11-04)

Requirement: **F-04 Daily site reports** - Labour, plant, weather and work records retain author and attachments.

Before: partial (assessed 2026-10-24, updated 2026-10-29 by w-field). The one full browser run of labour, plant, weather, a work
record, an author and a typed attachment together (`proof/growth/2026-10-24-construction-worksheet/browser/construction-worksheet.mjs`,
step 2l) ran on a dirty tree (its JSON `source.srcChanges` lists seven modified `src` files at `e028b378`) and before the rule
that a stored photo counts only on verified bytes. The 2026-10-29 runs (`field-F-05`, `field-photo-bytes`) used one report with a
work record and a stored photo and no labour, plant or weather. No run put all of it in one report, read it back from stored state,
or carried it through a backup into a second browser context. This package does that on a clean, commit-pinned tree. It is proof
only: no application source was changed (six single or multi-edit deliberate breaks in the expected-red runs, each restored byte for
byte, see below). The register status is the chief's call; nothing here claims verified, and Jev review is pending.

Branch `feature/proof-f04-1104`, from `origin/codex/automatic-live-plan-trace-20261017` at
`0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Clone `C:/repos/xray-engine-w-services`, dev server 127.0.0.1:8121 from that clone.

**The author is a typed name.** The worksheet has a "Report author" box and an "Attachment author" box, and whatever is typed in them
is what is kept. The app has no sign-in that feeds them (the header shows a "Log in" control; nothing in
`src/studio/industries/construction/` reads who is signed in, and I did not sign in). Nothing checks that a typed name belongs to the
person at the keyboard: the journey types "Foreman", "Leading hand", "Apprentice" and then "Somebody Else" over DSR-1's author and the
result prints it as typed (`author-is-whatever-name-is-typed-no-sign-in-check`). "Retains the author" here means "keeps the name
that was typed, and refuses a report or an attachment with none".

## What I ran

Process record (all started by me, all stopped at the end after an identity check): `node scripts/with-app-env.mjs vite dev --host
127.0.0.1 --port 8121` = pid 15876 (parent, `with-app-env.mjs`), pid 82356 (`cmd.exe /d /s /c "vite dev --host 127.0.0.1 --port
8121"`), pid 79764 (`node ...\node_modules\vite\bin\vite.js dev --host 127.0.0.1 --port 8121`), created 2026-11-04 16:30:45 (15876)
and 16:30:46 (the other two), local time. TEMP and TMP were `node_modules/.cache/w-tmp` in the clone. Browser contexts are in-memory (no profile folder). The
backup package is downloaded into the proof folder as `.tmp-*-package.json` and deleted at the end of each run.

1. **The newest earlier daily-site-record harness, unchanged, first.** `browser/photo-bytes-baseline.mjs` is a byte-for-byte copy
   (`cmp` identical) of `proof/growth/2026-10-29-field-photo-bytes/browser/photo-bytes.mjs` (committed 2026-10-29 23:49:52, together
   with `field-F-05/browser/f05-f04-photos.mjs`; it is the one that carries the photo-bytes rule: a stored photo counted, its bytes
   changed in IndexedDB, then removed with the Remove button, then a reload). Run as `node photo-bytes-baseline.mjs
   http://127.0.0.1:8121/ photo-bytes-baseline` at `0454f5cbb`: **PASS, 38 of 38 checks at each size**, 9 captures per size, 0 browser
   errors, `srcChanges` empty (`browser/photo-bytes-baseline.json`, `runs-photo-bytes-baseline/`). So the harness and the app agree at
   this commit before anything new was added. (A warm-up request to the cold dev server took 24 s first.)
2. **The new journey, green.** `browser/f04-daily-record.mjs`, installed Chrome 155.0.8059.82 headless, desktop 1280x800 then tablet
   834x1112, Playwright locator clicks (trusted mouse events), typing, native select choice, the photo file chooser and a real
   download. Result `browser/green.json`: **PASS, 130 of 130 checks at each size, 34 captures (17 per size), 0 browser errors**.
   `source.commit` = `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`, `source.changes` = `""`, and `source.changesAfterRun` and
   `source.srcDiffAfterRun` are empty too (the harness refuses to start a green or red run with anything changed outside this folder).
   The harness's own SHA-256 is recorded in the JSON (`2464f3e3091a...`). The 130 checks by where they read: 43 on the result as
   shown on the page, 38 on the stored draft in localStorage (typed, after the reload, in the downloaded package, on the recipient), 28
   on input values read back from the page, 15 on refusals in words, 2 on the downloaded file, 4 on photo storage and readiness. Each
   check is soft: a failure is recorded with its message and the journey carries on.
3. **Six expected-red runs**, one named break each (`--expect-red=<variant>`). The harness refuses to start if `git status` shows any
   change outside this folder, applies the break, waits 2.5 s, runs both sizes, restores each edited file from the bytes it read first,
   and requires (a) the failing checks to be exactly the set the break's rule selects from each check's tags (what it asserts, where it
   reads it, live or after a load), (b) the restored SHA-256 to equal the original, (c) `git hash-object` of each file to equal the
   blob at HEAD, (d) `git status` outside this folder and `git diff --stat -- src` to be empty. All six: **EXPECTED-RED-CONFIRMED**, the
   same failing set at both sizes, 0 browser errors.

   | Variant (JSON `browser/expect-red-<variant>.json`) | The deliberate break | Layer(s) | Checks that go red per size (of 130) |
   |---|---|---|---|
   | `author-blank-in-result` | `dailySiteReport.ts` hands the result `authorName: ""` | engine output / result table | 7: every check that reads an author in the result (live, after the variations, reload, restore 1, restore 2, the 2000-character author, the "typed name" check) |
   | `author-dropped-on-save` | `draftStorage.ts` saves each report's `authorName` and `authorRole` blank | saved draft | 30: the stored draft, the reloaded inputs, the package's draft and the restored inputs and drafts hold no author or role, and every result after a load is replaced by the refusal "Report 1 author: enter the identifier." (23 result checks) |
   | `author-dropped-everywhere` | the form keeps `"(not kept)"` instead of the typed author and no longer refuses a blank one (`constructionForm.ts`), the engine blanks it (`dailySiteReport.ts`), the draft saves it blank (`draftStorage.ts`) | form + engine + saved draft | 16: all the author and role checks on the result, the stored draft, the package and the loaded inputs, plus the two checks that a blank author or role is refused in words; no refusal remains to mask the others, so no other check goes red |
   | `attachments-dropped-in-form` | `constructionForm.ts` hands the check no attachments | form | 16: attachment counts and the stored-photo line (live, reload, restore), the date and repeated-id sentences, both "blank attachment author is refused" checks, and the photo-removed checks on the recipient |
   | `attachments-dropped-on-save` | `draftStorage.ts` saves `dsrAttachments` as an empty list | saved draft | 24: stored draft, package, reloaded and restored inputs and drafts, results after a load, the "no doubled attachments" check and the recipient's photo-removed checks; the live result and the live refusals stay green (nothing to see until the draft is read back) |
   | `attachments-dropped-everywhere` | both of the above | form + saved draft | 31 |

   The captures kept for the red runs are the three result views per size (`05-result`, `07-after-reload-result`,
   `15-restored-result`). Where a red capture shows the defect, the app itself still says "No issues reported by this check." while
   the author column is blank or the attachment count is 0; the exception is `author-dropped-on-save`, where the reloaded and restored
   worksheets refuse instead of showing a result (its live capture, 05, is the normal result, as is that of `attachments-dropped-on-save`).
4. **Restore, byte for byte.** After the six runs `git diff -- src` is 0 bytes and `git status` shows only this untracked folder.
   Blob hashes (`git hash-object` = `git rev-parse HEAD:<path>`): `dailySiteReport.ts` `df7236ab921ec536e070f2776b9d287f451895f5`,
   `constructionForm.ts` `68df81d25fb0912413ad4f7d1f4da23648e41211`, `draftStorage.ts` `ae4029eaed3b18e608d61b576bf6f9bbaeb60000`
   (each red JSON records `break.restored[]` with the SHA-256 before and after and both blob hashes).
5. **The unit suites on the same breaks** (`node --experimental-strip-types --test` on `constructionDsrForm.test.ts` and
   `dailySiteReport.test.ts`): green 19 of 19 (`unit/f04-unit-green.txt`). With the engine author break 18 pass and 1 fails ("labour
   hours are workers times hours each, plant hours add, author and attachments are kept"); with the form placeholder author 18 pass and
   1 fails ("bad values are refused in plain words naming the row and field"); with no attachments handed over by the form 12 pass and
   7 fail (`unit/f04-unit-red-*.txt`). The saved-draft breaks are not covered by these suites (they are about `draftStorage.ts`), which
   is why the browser run is the proof for them. Sources restored, blob hashes equal.

### The journey, per size (all typed through the screen)

Fixture (synthetic, ASCII): a plain synthetic drawing is imported; `Synthetic-site-photo.png` (a 1 x 1 synthetic PNG, 70 bytes,
SHA-256 `6b7fa434f92a...`) is added through Checks > Evidence & exports.

- **DSR-1** (SITE-A, 2026-10-20, created 2026-10-20T17:00:00+10:00), author **Foreman**, role **Site supervisor**, weather **Light
  rain**, **1.5** hours lost. Labour: Carpenter 3 workers x 7.1 h and Labourer 1 x 0.2 h (21.5 h; floating point gives
  21.499999999999996). Plant: Excavator 0.1 h and Roller 0.2 h (0.3 h). Work record "Frame level 1 walls" at "Level 1". Attachment 1
  typed: id P1, file P1-wall-frame.jpg, author Foreman, captured 2026-10-20T09:30:00+10:00, typed SHA-256 fingerprint. Attachment 2 a
  stored photo chosen from the project, author **Apprentice**, captured 2026-10-20T14:50:00+10:00.
- **DSR-2** (SITE-B, same date), author **Leading hand**, role Crew leader, no weather, no labour, no plant, and **only a work
  record** ("Clean up and secure materials").
- **Empty first:** nothing entered says "Nothing entered yet" and shows no daily-reports section; a labour line with no report is
  refused in words ("Daily site reports: enter at least one report before listing labour, plant, work or attachments.").
- **Result** (read from the table, the photo list and the issue list, not from a picture): DSR-1 `SITE-A 2026-10-20 Foreman 21.5 0.3
  1.5 2` and DSR-2 `SITE-B 2026-10-20 Leading hand 0 0 Unknown 0`; one list item, "Report DSR-1: stored photo Synthetic-site-photo.png
  (fingerprint 6b7fa434f92a...), captured 2026-10-20T14:50:00+10:00."; and "No issues reported by this check." (DSR-2 raises no "has no
  labour, plant or work records" sentence because its work record counts as content).
- **Stored draft** (localStorage, read directly): every field of both reports, both labour lines, both plant lines, both work
  records and both attachments (id, file name, fingerprint, capture time, photo id, author) equal the fixture.
- **Live variations**, each back to the fixture afterwards: weather conditions and hours cleared reads **Unknown, not zero**; hours lost
  without conditions, over 24, a blank author, a blank role, a blank typed-attachment author and a blank stored-photo-attachment
  author, labour hours with three decimals or over 24, plant hours with three decimals, zero workers and a plant line for an unlisted
  report are each refused in a plain sentence naming the row and field, and no result is shown beside the refusal; DSR-2's work record
  removed gives "Report DSR-2 has no labour, plant or work records." and added back makes it go; the typed attachment captured the
  day before gives "Report DSR-1: attachment P1 was captured at 2026-10-19T09:30:00+10:00, which is not on the report's date."; the
  stored photo's attachment id set to P1 gives "Report DSR-1 lists attachment P1 more than once."; a third report named DSR-1 gives
  "Report 3: DSR-1 is listed more than once."; renamed DSR-3 on SITE-A the same date gives "Site SITE-A has more than one report for
  2026-10-20 (DSR-1, DSR-3)."; 100000 workers x 24 h plus 0.2 h reads 2400000.2; a 2000-character author is kept whole in the result;
  after all of it, every input and the result equal the fixture again.
- **Reload:** every input, the stored draft (unchanged) and the result are the same, with no Calculate pressed.
- **Backup:** Project > Backups > Save project backup > Download. The downloaded file's `records.industryDrafts` holds the draft
  (equal to the stored draft, then every field against the fixture) and its photo asset has the photo's id and SHA-256, and its bytes
  decode to the photo whose hash is that SHA-256.
- **Over the limit (sender, after the package):** a 2000-character work description is kept; 2001 characters is refused, the worksheet
  locks and the last good draft comes back after a reload.
- **Recipient (a second browser context with nothing in it, its own different project id recorded first):** Backups > Import backup
  (the downloaded file) > the contents list names "Industry drafts" > Review restore impact > Restore this snapshot and reload > Open
  workspace > Estimate > construction worksheet. The project id equals the sender's; the stored draft equals the package's; the stored
  photo's bytes are held and verified on this device (`assetReadiness` state `ready`); every input, the stored draft per subject and
  the result are the same as the sender's fixture, with no Calculate pressed. The same package is then imported and restored a second
  time: same project, same draft, same result, still two reports and two attachments (no doubling), and the recipient's own project is
  still in its library.
- **Photo removed on the recipient** with the app's own Remove button (nothing retyped): DSR-1 counts 1 attachment (the typed one),
  the issue list is exactly "Report DSR-1's attachment Synthetic-site-photo.png is no longer in the project, so it is not counted as
  an attachment.", the stored-photo line is gone, the typed attachment is still in the draft; the same after a reload.

### What the result names, and what only the draft keeps

This matters for "check the result text names each". The result table has Report, Site, Date, Author, Labour hours, Plant hours,
Weather hours lost and Attachments. It does not print the author's role, the trades or plant items, the weather conditions, the work
record text, or a typed attachment's id, file name, author, time or fingerprint. Those are kept in the draft and the backup and are
visible as the typed inputs; the result reaches them only through counts and sentences.

| Retained thing | Read from the result | Read from stored state and inputs |
|---|---|---|
| Report author (name) | Author column: Foreman, Leading hand (live, reload, restore 1 and 2) | stored draft, inputs, package |
| Author's role | not printed | stored draft, inputs, package (blank refused in words) |
| Labour | Labour hours 21.5 (exact) | trades, workers, hours: stored draft, inputs, package |
| Plant | Plant hours 0.3 (exact) | items and hours: stored draft, inputs, package |
| Weather | Weather hours lost 1.5, or Unknown when not stated | conditions text and hours: stored draft, inputs, package |
| Work record | not printed; a report with only a work record is not reported empty, and is once it is removed | description and location: stored draft, inputs, package |
| Typed attachment | counted (2); named by the date and repeated-id sentences | id, file name, author, time, fingerprint: stored draft, inputs, package |
| Stored-photo attachment | counted; the photo line names the file, 12 characters of the fingerprint and the capture time | photo id, author, time; the photo's bytes are in the package and verified on restore |
| Each attachment's author | not printed | stored draft, inputs, package (blank refused in words for both kinds) |

## What I read myself

Every capture below was opened and looked at. D = desktop 1280x800, T = tablet 834x1112.

Green, `runs-green/desktop-1280x800/` and `runs-green/tablet-834x1112/` (17 each, all 34 opened):
- `01-reports.png` (D, T): Report 1 with DSR-1, SITE-A, date, created at, author Foreman, role Site supervisor, weather Light rain,
  hours lost 1.5; Report 2 starts below (DSR-2, SITE-B).
- `02-labour-and-plant.png` (D, T): Labour line 1 Carpenter 3 x 7.1 and Labour line 2 Labourer 1 x 0.2, both for DSR-1 (the plant
  lines start below the fold; their values are checked from the page).
- `03-work-records.png` (D, T): Work record 1 (DSR-1, Frame level 1 walls, Level 1) and Work record 2 (DSR-2, Clean up and secure
  materials, no location); on T Attachment 1 starts below.
- `04-attachments.png` (D, T): Attachment 1 typed (P1, Typed (no photo stored in the project), P1-wall-frame.jpg, Foreman,
  2026-10-20T09:30:00+10:00, fingerprint `396d3484...`) and Attachment 2 starting (Synthetic-site-photo.png chosen as the stored
  photo, author Apprentice on D). Attachment 2's author and capture time are at or below the sticky bar on both sizes and are checked
  from the page, not from this capture.
- `05-result.png` (D, T): "Daily site reports" table, DSR-1 `Foreman 21.5 0.3 1.5 2`, DSR-2 `Leading hand 0 0 Unknown 0`, the stored
  photo line, "No issues reported by this check." and the section's note.
- `06-after-reload-form.png` (D, T): after a reload, Report 1 still holds its author, role, weather and hours lost.
- `07-after-reload-result.png` (D, T): the same table, photo line and "No issues" (it looks the same as 05 by design).
- `08-backup-saved-and-downloaded.png` (D, T): the Project backups dialog, "F-04 daily record package", both referenced files
  "Stored and verified" (the drawing and Synthetic-site-photo.png), "Package verified; download requested", one active backup, 7.0 KB,
  1 plan and 1 photo. The dialog title reads "New project" while the page header reads "Untitled project"; that is how the app names an
  unnamed project and is not part of F-04.
- `09-weather-unknown.png` (D, T): DSR-1 weather hours lost reads Unknown with the labour, plant and attachment figures unchanged.
- `10-blank-author-refused.png` (D, T): "Report 1 author: enter the identifier." in the error box under the Calculate button; no result.
- `11-empty-report-reported.png` (D, T): DSR-2's work record removed; the issue list adds "Report DSR-2 has no labour, plant or work
  records."
- `12-attachment-from-another-day.png` (D, T): "Report DSR-1: attachment P1 was captured at 2026-10-19T09:30:00+10:00, which is not on the
  report's date."
- `13-same-site-and-date.png` (D, T): a third report DSR-3 (author Night watch) on SITE-A: "Site SITE-A has more than one report for
  2026-10-20 (DSR-1, DSR-3)."
- `14-restored-form.png` (D, T): the recipient after restore: Report 1 with author, role, weather and hours lost as the sender's.
- `15-restored-result.png` (D, T): the recipient's result: the same table, photo line and "No issues".
- `16-restored-again-result.png` (D, T): after the second restore of the same package, the same result.
- `17-restored-photo-removed.png` (D, T): on the recipient after the photo is removed: DSR-1 Attachments 1, and the sentence "Report
  DSR-1's attachment Synthetic-site-photo.png is no longer in the project, so it is not counted as an attachment."; no photo line.
- Honest note on 14 to 16: they look the same as the sender's captures by design. That the recipient really is a different, empty
  profile is shown by the JSON (`found.recipientOwnProjectBeforeRestore` differs from `found.projectId`), not by the picture.
- No overflow or clipped control seen at either size except the app's sticky "Report a problem" bar overlapping the bottom of the
  scroll area.

Expected red, `runs-expect-red-<variant>/` (3 per size; 24 of the 36 opened):
- `author-blank-in-result`: D 05, 07, 15 and T 05 - the Author column is empty for both reports in the live, reloaded and restored
  result; the rest of the table is as green and the app says "No issues reported by this check."
- `author-dropped-on-save`: D 05, 07, 15 and T 07 - 05 is the normal result (the live form is intact); 07 and 15 show only
  "Report 1 author: enter the identifier." where the result was, after the reload and on the recipient.
- `author-dropped-everywhere`: D 05, 07, 15 and T 05 - Author column empty, no refusal, "No issues reported by this check."
- `attachments-dropped-in-form`: D 05, 07, 15 and T 05 - DSR-1 Attachments 0, no stored-photo line, "No issues reported by this check."
- `attachments-dropped-on-save`: D 05, 07, 15 and T 07 - 05 is the normal result (Attachments 2 and the photo line); 07 and 15 show
  Attachments 0 and no photo line.
- `attachments-dropped-everywhere`: D 05, 07, 15 and T 05 - Attachments 0 and no photo line in all.
- Not opened: T 07 and 15 of `author-blank-in-result`, `author-dropped-everywhere`, `attachments-dropped-in-form` and
  `attachments-dropped-everywhere`; T 05 and 15 of `author-dropped-on-save` and `attachments-dropped-on-save` (their content is in
  the JSON: `break.perRun[].failures`).

Baseline (the unchanged old harness), `runs-photo-bytes-baseline/` (9 per size): opened D `02-intact-dsr.png` (DSR-1 with the photo
as its one attachment, `Foreman 0 0 Unknown 1`, "No issues"), D `04-changed-dsr.png` (bytes changed in IndexedDB: Attachments 0 and
"no longer matches the fingerprint recorded with it, so it is not counted as an attachment") and T `07-removed-dsr.png` (photo
removed: "is no longer in the project, so it is not counted as an attachment"). The other 15 baseline captures were not opened; the
baseline's 38 checks per size read page text.

Also read: `browser/green.json` (every check with its id, tags and pass flag, the source block, the found values), the six red JSONs
(`break.perRun[]` with expected, failed, missing and unexpected sets, `break.restored[]`, the diff while broken), `browser/photo-bytes-baseline.json`,
and the unit outputs in `unit/`.

## What I relied on

- The app's own rules, read from source to choose the fixture and the expected words: `dailySiteReport.ts` (hours added in exact
  hundredths, weather hours lost null unless stated, the report row), `constructionForm.ts` (the DSR form: author, role and
  attachment author required, a photo counted only on verified bytes, the 2000-character field limit), `ConstructionDraftPanel.tsx`
  and `ConstructionDraftResult.tsx` (the inputs and the result), `constructionIssueText.ts` (the sentences). The expected sentences
  in the harness are the app's printed words; the figures (21.5, 0.3, 2400000.2) are computed by hand from the fixture, not read from
  the app.
- The worksheet's per-project draft save (`IndustryDraftHost`, `draftStorage.ts`, localStorage key `xray.industry-drafts.v1:<id>`)
  and the project backup package carrying `records.industryDrafts` as a JSON string and every referenced photo as an asset with its
  bytes (`projectBackup.ts`, `ProjectBackups.tsx`). The harness reads both independently of the screen.
- The earlier harnesses' shapes: `photo-bytes.mjs` (import, photo picker, Remove button), the F-03 package journey
  (`proof/growth/2026-11-04-f03-submittal-route/browser/f03-route-due-history.mjs`: backups, download, recipient context) and the F-05
  closure journey (`proof/growth/2026-11-04-f05-closure/browser/f05-closure.mjs`: the break and restore machinery). Backups screen
  steps are not re-proved here (B-09 owns them).
- The unit suites `constructionDsrForm.test.ts` and `dailySiteReport.test.ts` for the cases a browser run does not drive.
- Playwright and installed Chrome 155; nothing installed or upgraded.

## Limits

- The author, role, trades, plant, weather conditions and hours lost, work records and attachment details are typed, as the register
  says. **The author is a typed name; there is no sign-in feeding it and nothing verifies it.** Weather is never fetched. A typed
  attachment is a typed id, file name and fingerprint: no file is opened for it. A stored-photo attachment takes the photo's name and
  fingerprint from the project; its capture time here was typed (a 1 x 1 synthetic PNG has none), and no capture context (location,
  device) is read from anything.
- The result does not print the role, trades, plant items, weather conditions, work text or a typed attachment's details; for those
  "retained" is shown from the stored draft, the inputs and the downloaded package, not from the result (table above). I did not look
  for any other exported or printed form of a daily report; none is part of this worksheet's screen.
- Persistence is the worksheet's per-project draft save in this browser's localStorage and, in a backup, the `industryDrafts` record
  plus the photo asset. It is not a site-diary system of record, and nothing sends a report anywhere. The recipient is a fresh browser
  context in the same Chrome on the same machine, not another device or a clean machine (B-09, B-12 and B-13 keep those boundaries).
- Restoring gives the draft library a new generation tag by design (B-09); the harness compares the `form` content and does not look at
  the tag.
- The bytes of a stored photo are checked when the project opens (earlier finding); the journey does not change them while the project
  is open. The corrupt-bytes case is covered by the unchanged baseline run, not by the new journey.
- Hours are counted to hundredths; a labour or plant entry is at most 24 hours. Workers are at most 100000 (see the first
  observation below).
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.
- Desktop 1280x800 and tablet 834x1112 only, as the project rule and the brief fix. The global multi-view-audit phone frame was not
  run: this is an unattended headless proof run with no UI change, and the brief names only those two sizes. No phone result is
  claimed.

Observations (none fixed, none changes the acceptance sentence):

1. **Workers above the limit are refused with a raw schema message.** 100001 workers gives "reports 0 labour 0 workers:
   Too big: expected number to be <=100000" (zero-based indices, no row number, and the limit is not on the form), unlike the form's
   other refusals. Recovery is just to correct the number; no result is shown beside it
   (`workers-over-the-limit-are-refused-and-no-result-is-shown`, `found.workersOverLimit`).
2. **One character over the 2000-character field limit shows the raw validation JSON and locks the worksheet until a reload**, as the
   F-03 package found for its title field; here it is a work-record description
   (`[ { "origin": "string", "code": "too_big", "maximum": 2000, ... "path": [ "dsrWork", 1, "description" ] ... } ] Download unsaved
   inputs`, `found.overLimitRefusal`). The last good draft comes back after a reload.
3. **The only guard against an author vanishing is the form's refusal.** A draft that lost its author on save is refused on reload and
   restore ("Report 1 author: enter the identifier.", no result). With that refusal and the other layers removed, or with attachments
   lost, the result shows a blank author or a zero count and says "No issues reported by this check." The harness catches it; the app
   would not say anything.
4. After a reload and after a restore the result appears without pressing Calculate (the draft is stored as calculated).

## Self-walk

- **Empty:** nothing entered gives "Nothing entered yet" and no daily-reports section (`empty-worksheet-says-nothing-entered`); a
  labour line with no report is refused in words (`labour-with-no-report-is-refused-in-words`); a report with no content is reported
  (`report-with-its-work-record-removed-is-reported-empty`); a blank author, role or attachment author is refused
  (`blank-*-is-refused-in-words`); weather not stated reads Unknown (`weather-not-stated-reads-unknown-not-zero`).
- **Duplicate:** a repeated report id is refused in words (`repeated-report-id-is-refused-in-words`); two reports for one site and
  date, and a repeated attachment id, are reported (`two-reports-for-one-site-and-date-are-reported-in-words`,
  `repeated-attachment-id-is-reported-in-words`); the same package imported twice leaves one project with two reports and two
  attachments (`restore-2-*`, `import-twice-no-doubled-reports-or-attachments`, `recipient-library-keeps-own-project`).
- **Huge:** 100000 workers x 24 h adds exactly to 2400000.2 (`huge-labour-figure-is-added-exactly`); a 2000-character author is kept
  whole in the result (`huge-author-of-2000-characters-is-kept-whole-in-the-result`); a 2000-character work description is kept and
  2001 is refused, locks the worksheet and the last good draft survives a reload
  (`huge-work-description-of-2000-characters-is-kept`, `work-description-of-2001-characters-is-refused-and-the-worksheet-locks`,
  `after-the-refusal-and-a-reload-the-last-good-draft-persists`); 100001 workers is refused (observation 1).
- **Reload:** after the typing and the variations (`reload-*`), after the over-limit refusal, on the recipient after each restore
  (`restore-1-*`, `restore-2-*`) and on the recipient after the photo was removed (`restored-then-removed-after-reload-*`).

## Proposed register wording (for the chief)

Is ALL of the acceptance sentence ("Labour, plant, weather and work records retain author and attachments") demonstrated? **Yes for the
sentence as worded**, with the qualifications in Limits: one report keeps its author and role, labour, plant, weather and a work
record, and its typed and stored-photo attachments each with their own author, capture time and fingerprint; all of it is the same
after a reload and after a project backup downloaded and restored into a fresh browser context (twice), at desktop and tablet in
headless Chrome, read from the result where the result prints it (author name, labour and plant hours, weather hours lost, attachment
count, the stored-photo line, the empty-report sentence) and from the stored draft, the inputs and the package where it does not; and
an expected-red set shows that an author or an attachment dropped from the result, from the form, or from the saved draft turns the
matching checks red at both sizes and nothing else. What it does not change is the register's own stated boundary (typed author, no
sign-in, typed weather, no capture context from a device, no qualified review, Jev pending), so I would keep the state **partial**
unless the chief decides that boundary sits outside the acceptance sentence.

> Update 2026-11-04 (wk-f04): the acceptance sentence is now exercised in one clean, commit-pinned browser journey. Report DSR-1 keeps
> its author (Foreman) and role, weather (Light rain, 1.5 hours lost), labour (3 x 7.1 h and 1 x 0.2 h, read as 21.5 h), plant (0.1 h
> and 0.2 h, read as 0.3 h), a work record, a typed attachment and a stored-photo attachment, each attachment with its own author, capture
> time and fingerprint; DSR-2 keeps another author and a work record alone (not reported empty). The result reads `Foreman 21.5 0.3 1.5
> 2` and `Leading hand 0 0 Unknown 0` with the stored-photo line and no issue; the same after a reload and after Backups > Save project
> backup > Download > a fresh browser context > Import backup > Restore, done twice (stored draft, every input and the result equal
> the fixture, the photo's bytes held and verified on the recipient, no doubled history); on the recipient, removing the stored photo
> leaves the typed attachment counted and says the photo is gone. Not stated weather reads Unknown; a blank author, role or attachment
> author, hours lost without conditions, impossible hours and workers, a repeated report id are refused in words; an empty report, an
> attachment from another day, a repeated attachment and two reports for one site and date are reported; 100000 workers x 24 h adds
> exactly. Proved at desktop 1280x800 and tablet 834x1112 in headless Chrome 155 with real events, 130 checks per size, 0 browser
> errors, 34 green captures read, with six expected-red runs (author blank in the result; author dropped on save; author dropped
> from the form, result and draft; attachments dropped in the form; on save; at both), each failing exactly its predicted checks
> (7, 30, 16, 16, 24, 31 of 130 per size) and nothing else, and the unit suites failing on the matching breaks. The result prints the
> author's name but not the role, trades, plant items, weather conditions, work text or a typed attachment's details: those are shown
> from the stored draft, the inputs and the package. Remaining: the author is a typed name (no sign-in) and nothing verifies it;
> weather is typed, never fetched; a typed attachment is a typed fingerprint and no file is opened; no capture context (location,
> device) is read; the recipient is a fresh browser context on the same machine, not a clean machine. No standard is encoded, no
> qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit
> `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Proof: `proof/growth/2026-11-04-f04-daily-record/README.md`.

## Files

- `browser/f04-daily-record.mjs` (the journey; `--expect-red=<variant>`, `--viewport=desktop|tablet`), `browser/green.json`, the six
  `browser/expect-red-<variant>.json`.
- `browser/photo-bytes-baseline.mjs` (unchanged copy of the 2026-10-29 harness) and `browser/photo-bytes-baseline.json`.
- `runs-green/`, `runs-expect-red-<variant>/`, `runs-photo-bytes-baseline/` (captures), `unit/` (the unit runs; the test reporter's
  tick symbols are replaced by `[pass]`, `[fail]` and `[info]` to keep the text ASCII; the unit-break runner was a throwaway script
  outside the repository applying the same edits as the browser breaks).
- Captures were also filed in the screenshot library under `C:/Users/danie/Pictures/xray/xray/F/F-04/2026-11-04/` (55 non-duplicates
  copied and 33 duplicates skipped by hash, one folder at a time with a label per variant).

Pin: Code commit `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Code: `src/studio/industries/construction/dailySiteReport.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/industries/construction/constructionDsrForm.test.ts`; `src/studio/industries/construction/dailySiteReport.test.ts`. Re-proof: proof/growth/2026-11-04-f04-daily-record/README.md.
