# F-11 Permits and safety observations: expired permits and open hazards named on screen (wk-f11, 2026-11-05)

Requirement: **F-11 Permits and safety observations** - "Expired permits and unresolved hazards remain visible."

Earlier proof this builds on: `proof/growth/2026-10-24-f-rows-construction/steps/F-11.md` (partial), `proof/growth/2026-10-29-field-F-11/README.md`
(a permit resting on its document, an observation closed with a stored photo), `proof/growth/2026-10-29-field-photo-bytes/README.md`
(a photo counts only while its bytes are held). This package is a BUILD-plus-proof package: the analysis below shows the sentence was
not met by the shipped worksheet, so a small change was made (new module, two one-line hook-ins, a new test suite) and then proved in the
browser at both sizes.

Branch `feature/proof-f11-1105` from `70305fec5` (the integration tip). Code commit (H0) `e468325170af5a14c9b499b04d26529cf9429821`.
`src/**` was clean before, during and after every browser run except the deliberate breaks of the expected-red runs, which were restored
byte for byte.

## Step 1: was the sentence already met? No.

What "remain visible" has to mean for a worksheet that compares typed records: an expired permit and an unresolved hazard are named on the
screen for as long as they are expired or unresolved (not only counted), whether or not anything else refers to them; moving the as-of date
moves the marks without retyping; and a reload, a second window, a backup and restore, or an unrelated later edit does not hide them.
Closing a hazard has to need evidence. (The register's remaining boundary - typed permits, no condition judged, a typed as-of date, no
sign-in - is a limit on what is claimed, not part of the sentence. No export of the safety result exists in this worksheet, so none is asked
for: the worksheet's only downloads are "Download unsaved inputs" for error recovery and field copies of the typed inputs.)

What the shipped code did on `70305fec5` (read from `permitsAndObservations.ts`, `constructionForm.ts`, `ConstructionDraftResult.tsx`, then executed):

- `checkSiteSafety` never compares a permit's last day with the as-of date. The as-of date is used for one thing only, the days an
  observation is overdue. An expired permit appears in the result only indirectly, as "Work W needs a hot work permit, but none of that type
  covers its date", and only when some work is dated after the permit's last day. A permit that no work needs, however long expired, is
  only part of the count "N permits".
- A permit that rests on a document that is not confirmed is not even passed to the check (`coveringPermits`), so it cannot be named at all.
- An open observation was named only when it was high severity or past its corrective action date. An open low or medium observation that
  was not yet due, or had no date, was only part of the count "N open".
- Executed probe (scratch script, not in the package): permit valid to 2026-09-30, as-of 2026-11-05 (36 days later), no work, plus one open
  medium observation with no date. Result: `permitCount 1`, `observationCounts { open: 1, closed: 0 }`, `issues []`, so the screen said
  "As of 2026-11-05: 1 permit, 1 open and 0 closed observations." and "No issues reported by this check."
- The browser run `hook-dropped` below is the same thing on the full journey: with the one-line hook removed, the worksheet is the shipped
  worksheet, and 21 of 43 checks fail at both sizes (capture `runs-expect-red-hook-dropped/<size>/02-expired-and-open-in-view.png`: two
  permits expired and two hazards open, and the list names only W2, O1 and O4).

So an expired permit and an open low or medium hazard could sit in the worksheet "visible" only as a number. That is a real gap against the
sentence, not a limit, so Step 3 applies.

## What I changed (code commit `e468325170af5a14c9b499b04d26529cf9429821`)

- NEW `src/studio/industries/construction/safetyVisibility.ts`: `safetyVisibilityIssues` and `safetyVisibilitySentence`. Two new issue kinds:
  `permit-expired` for every permit whose last day is before the as-of date (a permit covers its last day, so it expires the day after;
  days expired are whole days; only the first entry for a repeated permit id counts) and `observation-still-open` for every open
  observation that the older sentences do not already name (not high severity, not past its corrective action date). Sentences:
  - "Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date."
  - "Observation O2 (medium severity) was raised on 2026-10-19 and is still open, with no corrective action date." (or "..., with its
    corrective action due on 2026-11-30.")
  A high-severity or overdue observation keeps its existing sentence and is not named twice.
- `constructionForm.ts` (hook-in): the check's input is built into a constant, and `safetyVisibilityIssues` is called with ALL permits
  entered (covering work or not, document confirmed or not) and the observations exactly as the check saw them (a closure whose photo is
  gone or unverified is already left out there, so that observation stays open and is named). Its issues follow the check's own.
  The result type gains the new kind.
- `constructionIssueText.ts` (hook-in): the first line of `constructionIssueSentence` asks `safetyVisibilitySentence` and returns its
  sentence when it has one.
- NEW `src/studio/industries/construction/safetyVisibility.test.ts` (10 tests). I did not edit `scripts/src-test-files.json`: the chief
  registers the new suite (`src/studio/industries/construction/safetyVisibility.test.ts`).

Nothing else changed: no new setting, mode or screen; no new dependency; nothing under `src/studio/pricing/`.

### Tests first, and how I saw them red then green

- Stub module first (both functions returning nothing), then the suite: `unit/unit-red-before-fix.txt`, **9 fail, 1 pass** (the one that
  passes is the guard "a valid permit and a closed observation still report nothing"). Each failure is a missing sentence or an empty list.
- The module written: `unit/unit-green.txt`, **10 of 10**.
- Broken on purpose, then restored (blob hash of the file equal to the committed one, `git diff -- src` empty):
  `unit/unit-red-broken-expiry-boundary.txt` (`daysExpired > 0` changed to `> 1`: 2 fail) and `unit/unit-red-broken-overdue-skip.txt`
  (an overdue observation no longer skipped, so it is named twice: 2 fail).
- Gates at the code commit (`unit/gates-at-e46832517.txt`): every suite in `scripts/src-test-files.json` plus the new suite, run through a
  local batch loop because `scripts/run-src-tests.mjs` refuses an unregistered suite: 5982 tests, 5981 pass, 0 fail (the one skipped test
  is the same as before). `npx tsc --noEmit`: exit 0. `npm run build` was not run.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, dev server `vite dev` on 127.0.0.1:8122 from that clone (started by me: node 18652,
cmd 41636, vite 25976, created 2026-11-05 08:12; stopped at the end after an identity check). Installed Chrome driven headless by
Playwright, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, real pointer events (locator clicks), typing, native
select choice, the app's own Backups dialog.

1. Baselines, unchanged copies (`cmp` identical) of the newest earlier harnesses, run on `70305fec5` before any source edit and again on
   the committed change: `browser/f11-permit-records-baseline.mjs` (5 checks per size) and `browser/photo-bytes-baseline.mjs` (38 per size).
   All four runs PASS at both sizes, 0 browser errors (`browser/baseline-*.json`, `browser/after-change-*.json`).
2. `browser/f11-permits-hazards.mjs`, the new journey. 43 checks per size, each reads page text or stored state. Worksheet as of 2026-10-25:
   - Empty: an as-of date and nothing else is refused in one sentence.
   - Four permits: P1 hot work valid to 2026-10-22 (expired 3 days), P2 height valid to 2026-10-25 (valid THROUGH the as-of date), P3 valid
     to 2026-12-31, P4 scaffold valid to 2026-09-30 (expired 25 days, no work needs it). Two pieces of work: W1 on 2026-10-21 (P1 covered
     it), W2 on 2026-10-24 (nothing covers it now).
   - Observations: O1 high open, O2 medium open with no date, O3 low open due 2026-11-30, O4 low open due 2026-10-20 (overdue), O5 closed with a
     typed fingerprint, O6 given a closing date and name but no evidence (refused, nothing counted closed), then given the fingerprint (closes
     and leaves the list).
   - As-of date moved to 2026-10-22 (P1 on its last day: not expired), to 2026-12-05 (P1 44, P2 41, P4 66 days; O3 now overdue and named once;
     P3 still valid), to "25/10/2026" (refused), and back to 2026-10-25 (the same list as before).
   - An unrelated edit (a holder, a description), then a renewal of P1 to 2026-12-31 (only P1's mark and W2's report go) and back.
   - Ugly cases: a permit with no expiry date (refused), "22/10/2026" (refused), "2026-02-30" (refused), valid to 2019-01-01 (named, 2854 days).
   - Reload (saved draft read from localStorage, same list), a second window (opens read-only, shows no worksheet and leaves the saved
     draft byte-identical), a backup saved and verified, four records removed (P1, P4, O2, O3 and their marks go), the backup restored
     through Backups > Inspect > Review restore impact > Restore this snapshot and reload (same list back, same saved draft).
   - 2001 characters in a text field (the known defect, recorded, see below), then 200 more expired permits seeded into the saved draft
     (typing 200 permits would test the keyboard, not the list): all 200 are named, the other lines are exactly what they were, the summary
     counts them, the page does not overflow sideways (calculation took 1.2 s to 1.4 s).
   - The first window is closed and a NEW window of the same project reads the same saved draft and names the same marks (the 204-permit list).
   - No filter, sort or hide control exists in the safety result or its fieldset (only Add and Remove buttons): checked by reading the DOM.
3. Green: `node f11-permits-hazards.mjs http://127.0.0.1:8122/ green`: `browser/green.json`, captures `runs-green/` (13 per size).
4. Seven expected-red runs, one deliberate break each (`--expect-red=<variant>`). The harness refuses to start unless everything outside this
   folder is clean, applies the break, waits until the dev server is actually serving the broken module (it fetches the module and looks for
   the original text; an earlier version of this harness did not wait, and one run then passed with the break not yet live), runs both
   sizes, restores each file from the bytes it read first, waits until the original is served again, and checks SHA-256 equality and
   `git diff --stat -- src` empty. Each check carries tags naming what it depends on and each variant names the tags it breaks; the checks
   that must fail are exactly those sharing a tag, and the run is confirmed only if at both sizes exactly those fail.

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Source after |
|---|---|---|---|---|
| Baseline f11-permit-records, on `70305fec5` | PASS 5/5 | PASS 5/5 | 0 | clean |
| Baseline photo-bytes, on `70305fec5` | PASS 38/38 | PASS 38/38 | 0 | clean |
| Same two baselines on the committed change | PASS 5/5, 38/38 | PASS 5/5, 38/38 | 0 | clean |
| **Green** (`browser/green.json`, `source.commit` `e468325170af5a14c9b499b04d26529cf9429821`, `source.changes` empty before and after) | **PASS 43/43** | **PASS 43/43** | 0 | clean |

| Expected red (one break each) | Layer | Fails at both sizes (exactly the predicted checks) | Passes |
|---|---|---|---|
| `expiry-comparison-inverted` | the expiry comparison: days expired computed the wrong way round | 19: every expired-permit sentence, the valid-permit-not-named checks, every full list | 24/43 |
| `expiry-last-day-off-by-one` | the expiry boundary: expired on the last day (`>= 0`) | 12: valid-through-the-as-of-date, as-of-on-a-last-day, every full list at 25 or 22 October | 31/43 |
| `open-filter-inverted` | the unresolved filter: open skipped, closed named | 17: both open-hazard sentences, closed-not-listed, in-view, every full list | 26/43 |
| `panel-hides-new-marks` | the marking in the panel (`ConstructionDraftResult.tsx`): computed, not drawn | 21: every check that needs either new sentence, every full list | 22/43 |
| `hook-dropped` | the calculation hook (`constructionForm.ts`): the worksheet as it was before | the same 21 | 22/43 |
| `backup-drops-drafts` | the backup (`projectBackupStorage.ts`): drafts not captured | 3: restore brings the marks back, the saved draft after restore, the list after the defect step | 40/43 |
| `draft-save-drops-expiry` | the saved draft (`draftStorage.ts`): valid-to saved blank | 7: stored draft, after reload, removing a record, restore (2), after the defect step, 200 permits | 36/43 |

All seven: `EXPECTED-RED-CONFIRMED`, `missing` and `unexpected` empty at both sizes, the same failing ids at both sizes, 0 browser errors,
`restored[].identical` true, `source.changesAfterRun` empty, `break.servedModuleChangedBeforeFirstPageLoad` true, `source.commit`
`e468325170af5a14c9b499b04d26529cf9429821`, one harness (`harness.sha256` `bb94ffc235a35e6afd5cdc42957d78e0832aa2a18b02c7fe12d850ecc6b86c09`,
the same file for the green run and all seven reds). The failing ids are listed per run in `browser/expect-red-<variant>.json`
(`break.perRun`).

## What I read myself

I opened captures from the final green run and, for the others, their equivalents from an immediately earlier green run of the same code,
same steps (that run's files were replaced by the final run, so those are what I opened rather than what is in the folder now; the final
harness differs from the one that made them only in the second-window step, which added captures 07b and 12, and in the dev-server check
before a break, which does not touch the green journey). Desktop is 1280x800, tablet 834x1112.

Final green run, `runs-green/<size>/` (13 each), opened at both sizes: `02-expired-and-open-in-view.png`, `07b-second-window-read-only.png`,
`10-over-limit-refused.png`, `12-new-window-same-marks.png`. Earlier green run, opened at both sizes: `01` to `11`.

- `01-empty-refused.png`: the alert "Site safety: enter at least one permit, piece of work or observation." under the Calculate button; no result.
- `02-expired-and-open-in-view.png`: "As of 2026-10-25: 4 permits, 4 open and 1 closed observations." and the list: W2 uncovered, O1 high,
  O4 overdue 5 days, **P1 expired 3 days, P4 expired 25 days, O2 open (no date), O3 open (due 2026-11-30)**. The whole list is inside the
  window and clear of the sticky bottom bar at both sizes (the `expired-permit-and-open-hazard-in-view` check also measures the line boxes
  and what is at their centre). P2 (valid through the as-of date) and P3 are not named.
- `03-closed-without-evidence-refused.png`: "Observation 6 closing evidence: enter the 64-character lowercase hex SHA-256 of the evidence file.
  An observation closes only with evidence." No result.
- `04-as-of-forward.png`: "As of 2026-12-05: 4 permits, 4 open and 2 closed observations." P1 44, P2 41, P4 66 days expired; O3 and O4 overdue
  (5 and 46 days); O2 still open; P3 not named.
- `05-permit-without-expiry-refused.png`: "Permit 5 valid to: enter the date as YYYY-MM-DD." No result.
- `06-expired-years-ago.png`: P5 valid to 2019-01-01 "has expired, 2854 days before the as-of date", among the other marks; "5 permits".
- `07-after-reload.png`: the same seven lines as 02, nothing retyped.
- `07b-second-window-read-only.png`: a bare card "Project is currently open in another window (Read-Only Mode). Editing tools stay closed in this
  window." with Take Over Session and Retry: no worksheet, nothing to hide or change.
- `08-records-removed-before-restore.png`: "2 permits, 2 open and 2 closed": P1, P4, O2, O3 and their marks are gone (W1 and W2 now both uncovered,
  because P1 is gone); the state the restore must undo.
- `09-after-restore.png`: the same seven lines as 02 again, after Restore this snapshot and reload.
- `10-over-limit-refused.png`: the known defect, see below: a raw JSON alert with a "Download unsaved inputs" button above a worksheet whose
  buttons are greyed.
- `11-two-hundred-permits.png`: "As of 2026-10-25: 204 permits, 4 open and 2 closed observations." then the older lines then Permit Q001, Q002, ...
  each "has expired, 25 days before the as-of date"; no clipped text.
- `12-new-window-same-marks.png`: a new window of the same project (first window closed): the same summary and list, the 204-permit version.

Expected red, opened at both sizes where stated: `runs-expect-red-hook-dropped/<size>/02-expired-and-open-in-view.png` (desktop and tablet): the
shipped worksheet on the same input, "4 permits, 4 open" and only W2, O1, O4 named. `runs-expect-red-expiry-comparison-inverted/desktop-1280x800/02-...png`:
P3 (valid to 2026-12-31) named as "expired, 67 days before the as-of date" and P1 and P4 missing. `runs-expect-red-open-filter-inverted/desktop-1280x800/02-...png`: the
closed O5 named as still open, O2 and O3 missing. The other red captures and the baseline captures were produced and listed in their JSON; I did not open them and do not rely on them.

Composition notes: the last line of some lists sits close to the sticky "Report a problem" bar in the lower captures (04, 06, 11); the
marks of this row are whole and readable in each. In 04 and 06 the Calculate button is partly behind the sticky header (a capture scroll
choice, not an app fault).

## What I relied on

- The page text and stored state the harness reads, recorded per check in `browser/green.json` (sentences, the list, the summary, the saved
  draft in localStorage, the DOM for the control check). None of the checks is a picture alone.
- The application's own rules in `permitsAndObservations.ts` (a permit covers its first and last day; an observation closes only with an
  evidence fingerprint; overdue is in whole days, due today is not overdue) and `constructionForm.ts` (the refusals, the photo and permit
  document handling). I read both files; I changed `constructionForm.ts` only at the one hook and the one type.
- `git status` / `git diff` for "source clean", the SHA-256 of each edited file before and after each break, and the dev server's served
  module for "the break is live".
- The unit suite for the pure rules and for the document-backed permit (below, not in the browser).

## Limits

- Headless installed Chrome driven by Playwright at two sizes only (desktop 1280x800, tablet 834x1112). No phone, no other browser, no real
  touch hardware, no native or hardware claim.
- Synthetic data only: made-up permits, work, observations and names; a typed synthetic SHA-256 fingerprint; the 200 extra permits seeded into
  the saved draft.
- Permits and observations are typed, not read from a permit system; no condition is judged; the as-of date is typed; no sign-in. The mark
  is a sentence in the safety list, not a badge or colour. No standard is encoded, no qualified review has been done and Jev review is
  pending; no production claim.
- Not in the browser: an expired permit that rests on a document that is not confirmed is named expired as well as covering no work
  (unit test `an expired permit whose document is not confirmed is still named expired, as well as covering no work`); the stored-photo
  closing path (the two baselines cover it and pass before and after the change); a repeated permit or observation id counted once (unit).
- Deleting a permit or observation row removes the record and its mark; nothing keeps a trace. "Remain visible" holds for records that are
  in the worksheet. A person who deletes an open hazard row makes it disappear (check `removing-a-record-removes-its-mark` records this state).
- Any edit clears the result until the next Calculate (the panel's own rule: "a result never stays on screen after its inputs change").
- No result export exists for this worksheet, so no export was read; nothing in the sentence asks for one.
- The take-over handshake between two windows is not part of the evidence (see observations).

## Self-walk (empty, duplicate, huge, reload)

- **Empty**: an as-of date and no records is refused in one sentence (`empty-worksheet-refused`, 01). A permit with no valid-to date is refused
  in a sentence and nothing is calculated (05), so an expiry date cannot be left out quietly.
- **Duplicate**: unit level only (a repeated permit id or observation id is named once). Not driven in the browser.
- **Huge**: 200 expired permits are all named and counted, the other lines unchanged, no sideways overflow (11); a permit expired 2854 days
  ago is named (06); 2001 characters in a text field is the known defect below (10).
- **Reload**: the saved draft holds the permits and observations with their dates (read from localStorage), and a reload, a new window
  and a backup restore all give the same list (07, 12, 09). The red variants `draft-save-drops-expiry` and `backup-drops-drafts` show these checks do go red.

## Defects and observations (not fixed)

1. **Over-limit text locks the worksheet** (the known defect, hit as described). 2001 characters in a text field (here "Site safety as-of date")
   give an alert holding raw validation JSON (`[ { "origin": "string", "code": "too_big", "maximum": 2000, "inclusive": true, "path": [
   "safetyAsOf" ], "message": "Too big: expected string to have <=2000 characters" } ]`) with a "Download unsaved inputs" button; Calculate and
   every section button are disabled (`data-draft-save="error"`) until a reload; the saved draft keeps the last good value; after a reload the
   worksheet is usable again. Host behaviour (`IndustryDraftHost.tsx`), shared by every worksheet. Recorded in `green.json` `observations`
   and capture 10. Not part of F-11's sentence.
2. **Take Over Session did not always complete.** In several earlier runs of this journey (at least six size-runs) the second window stayed at
   "Project is currently open in another window (Read-Only Mode)" through three attempts (a click on Take Over Session, a 25 s wait, Retry). In
   probes: 8 of 8 completed in about 5.5 s on a project with nothing open; 5 of 6 completed on the first attempt with a worksheet open and a
   saved draft, one needed a second attempt (22 s). I did not find the cause (`workspaceLock.ts` `requestTakeover`, `WorkspaceStartup.tsx`
   `takeOver`). The final journey does not depend on it: it checks the read-only window and then a new window after closing the first.
3. **Nothing remembers a deleted record** (see Limits).
4. The note under the safety result still says only "An open high-severity observation is always reported." It does not mention that every
   permit past its last day and every open observation is now named. Changing it means editing `ConstructionDraftResult.tsx`, which would
   expire more rows; left as is.

## Rows that expire (`node scripts/proof-expiry.mjs --register` after the commit)

Before my commit: 66 ticked rows outside the pricing-rows package, all current. After: 59 current, **7 expired**: **F-02, F-03, F-04, F-05,
F-08, F-09, F-12** (`constructionForm.ts` is listed by all seven; `constructionIssueText.ts` by F-04, F-05, F-08, F-09, F-12). The 24
pricing-rows rows stay current. The behaviour those rows prove is unchanged by design (the new code only adds two issue kinds to the site
safety list), and their unit suites pass, but I did not re-run their browser harnesses. If the chief prefers no expiry at all: the same
logic can live inside `permitsAndObservations.ts` (only F-11 lists it), but then the two new kinds would show through the host's fallback
text ("permit-expired (permitId: P1, ...)") instead of a sentence, and a permit whose document is not confirmed (filtered out before the
check) could not be named expired.

## Proposed register wording (for the chief)

The WHOLE sentence is demonstrated for the worksheet on screen, at desktop 1280x800 and tablet 834x1112, on one journey pinned to
`e468325170af5a14c9b499b04d26529cf9429821`: every permit past its last day is named with how many days ago, whether or not any work needs it
(a permit valid through the as-of date is not); every open observation is named until it is closed with evidence (a high-severity or
overdue one keeps its own sentence and is not named twice; a closure with no evidence is refused and counts nothing); moving the as-of
date forward and back moves the marks without retyping; an unrelated edit, a reload, a new window and a backup restore leave the same list.
43 of 43 checks at each size, green; seven expected-red runs (the expiry comparison, the expiry boundary, the unresolved filter, the
marking in the panel, the calculation hook, the backup, the saved draft) each turn exactly the predicted checks red at both sizes and the
source was restored byte for byte. What is not claimed: permits and observations are typed (not read from a permit system), no condition
is judged, the as-of date is typed, no sign-in, the mark is a sentence in a list, a deleted row leaves no trace, no result export exists,
two sizes in one headless browser; the document-backed expired permit is proved in unit only.

Suggested text to append to the row after the 2026-10-29 updates (state stays the chief's call):

> Update 2026-11-05 (wk-f11): the safety result now names every permit past its last day (days before the as-of date) and every open
> observation, not only counts them; before this a permit no work needed and an open low or medium observation not yet due were only
> numbers and a worksheet holding both read "No issues reported by this check." Proved at desktop 1280x800 and tablet 834x1112 in headless
> Chrome with real events, 0 browser errors: 43/43 checks at each size (the expired and open marks in view, as-of date forward and back,
> closure only with evidence, unrelated edit, renewal, reload, new window, backup and restore, no expiry date refused, a date in another
> format refused, expired 2854 days ago, 200 permits, a 2001-character field recorded as the known host defect), and seven expected-red
> runs. Remaining: permits and observations are typed, no condition is judged, the as-of date is typed, no sign-in; deleting a row leaves no
> trace; no export of the result exists. No standard is encoded, no qualified review has been done and Jev review is pending; no
> production, native or hardware claim. Code commit `e468325170af5a14c9b499b04d26529cf9429821`. Proof: `proof/growth/2026-11-05-f11-permits-hazards/README.md`.

## Files

- `browser/f11-permits-hazards.mjs`: the journey, green and `--expect-red[=variant]`.
- `browser/f11-permit-records-baseline.mjs`, `browser/photo-bytes-baseline.mjs`: unchanged copies of the earlier harnesses (`cmp` identical to
  `proof/growth/2026-10-29-field-F-11/browser/f11-permit-records.mjs` and `proof/growth/2026-10-29-field-photo-bytes/browser/photo-bytes.mjs`).
- `browser/green.json`, `runs-green/` (26 captures); `browser/expect-red-<variant>.json` and `runs-expect-red-<variant>/` for the seven variants.
- `browser/baseline-*.json`, `runs-baseline-*`; `browser/after-change-*.json`, `runs-after-change-*`.
- `unit/`: the unit red, green, two breaks and the gates log.
- Captures were also filed in `C:/Users/danie/Pictures/xray/xray/F/F-11/` (dated folders) with `shot-filer.mjs`, one label per folder
  (duplicates by SHA-256 skipped).

Pin: Code commit `e468325170af5a14c9b499b04d26529cf9429821`. Code: `src/studio/industries/construction/permitsAndObservations.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionSafetyForm.test.ts`; `src/studio/industries/construction/safetyVisibility.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/construction/safetyVisibility.test.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectBackupStorage.ts`. Re-proof: proof/growth/2026-11-05-f11-permits-hazards/README.md.
