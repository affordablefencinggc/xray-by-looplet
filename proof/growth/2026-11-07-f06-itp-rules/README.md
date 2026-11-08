# F-06 Inspection and test plans: the hold rules over a longer plan, times in three zones, the stored-data cases, and the two defects found and fixed (wk-ph01, 2026-11-07 and 2026-11-08)

Requirement: **F-06 Inspection and test plans** - "Hold points prevent progression until authorized release."

The 2026-10-29 journeys (`proof/growth/2026-10-29-field-F-06/`) proved a release resting on a project inspection record (confirmed, unconfirmed, file changed). The base
rules (who may release, release before completion, work past an unreleased hold, times as moments) were proved by unit tests and by one short journey in
`2026-10-24-construction-worksheet`. This package walks the base rules in the browser over a six-step plan in three time zones, then a refused-input pass, a reload, a
five-hundred-step plan, a project backup and its restore.

**Two stages.** On 2026-11-07 the journey was run on the unchanged app and found two defects (below), with the app source untouched (`before-fix/`: green 18/18 per size and eleven
one-line breaks, all kept). On 2026-11-08 the chief gave the go to fix both in `inspectionTestPlan.ts`, test first; the fix is its own commit, and this package's top level (`browser/`, `runs-*`)
is the same journey re-run on the fixed code, with the two observation checks turned into ordinary checks that assert the right behaviour. `git diff -- src` is empty before and after every browser
run (recorded in each evidence JSON as `source.changes` and `source.changesAfterRun`).

## Analysis first: which words of the row are demonstrated, and why (decided before anything was run)

1. **Demonstrated by the shipped app.** The plan reads "Work after hold point H is blocked until it is completed and released" while a hold is open. A release by a person
   not on the list, a release dated before the completion, and a release with no completion do not lift the hold. Work recorded as done past an unreleased hold, and work
   completed before the release, are each reported in words. Times are compared as moments across zones. Witness and surveillance steps never block. These are the
   "authorized release" words, and they hold.
2. **Not demonstrated, and not in the app: "prevent progression".** The app records and reports; it cannot stop anyone doing anything. Nothing else in the app (progress
   claims, delivery, permits, temporary works) reads the plan, so a progress claim after an unreleased hold is accepted. The row's own "Remaining" already says so
   ("nothing in the app actually stops work"). Whether that is what the owner meant by "prevent" is OWNER-QUESTIONS 1.
3. **Not demonstrated: who released.** Names match as exact text and there is no sign-in (OWNER-QUESTIONS 3); a release by "surveyor" is refused when the list says "Surveyor"
   (checked below), which is a strictness, not an identity check.
4. **Decision, first stage: proof only.** Two small defects were found (below). Neither made the row's sentence false in the sense the app implements it, so nothing was built then.
   **Second stage (chief's go, 2026-11-08): both fixed, test first.**

## The two defects and the fix

Found by this journey on the unchanged app:

1. **The sentence for work completed before a hold's release did not name the hold**: "Step S4 was completed before hold point  was released." (two spaces). The engine passed the id of
   the hold that was open, and none is open once the release counts. The unit test pinned the empty id (`holdStepId: ""`).
2. **A later released hold cleared the block of an earlier hold that was never released.** In the 500-step plan hold HB277 is completed and never released, yet after HB279 was released the
   headline read "No hold point is blocking later work.", while two sentences still said work was done past HB277. The register row says the plan "says work after the first unreleased hold is blocked".
   Cause: `openHold` was overwritten by each later unreleased hold and set to none by each later effective release.

The fix (`src/studio/industries/construction/inspectionTestPlan.ts`, commit `b60684b1e817581f4b66d1ce08a573d81bf15e95`, 10 lines added, 7 removed): `openHold` is set once, to the first hold that is not effectively released, and
never changed: that hold's release is on the hold itself, so no later step can lift it. A separate pair (`releasedHold`, `releasedHoldAt`) remembers the most recent hold whose release counted, and the
early-work issue carries that hold's id. The register wording and the comment on `blockedAtHold` ("The first hold that is not effectively released") now agree with the code.

Test first, each in its own commit:

| Step | Commit | Result (ASCII TAP logs in `unit/`) |
|---|---|---|
| New suite `src/studio/industries/construction/inspectionHoldOrder.test.ts` (8 tests) and the existing pinned assertion changed from `holdStepId: ""` to `"S1"` | `da3acd6629a56a2cd2b2938ae42b4b8a599036cf` | on the old code **7 of the 29 tests in the three ITP suites fail**: `red-on-old-code.log` (the old sentence is in the log: "Step S2 was completed before hold point  was released.") |
| The fix | `b60684b1e817581f4b66d1ce08a573d81bf15e95` | **29/29 pass**: `green-after-fix.log`; 351/351 across `src/studio/industries/construction/*.test.ts` and `src/studio/industries/*.test.ts` (run, not logged) |
| Fix broken three ways on purpose, predictions committed before the run (`unit/break-the-fix.mjs`) | `299badda56927a5bf39bc5749720c2ef26cb2c50` | each break red exactly as predicted: later release clears the block (tests 11, 14, 18), later unreleased hold takes over (12), early-work issue loses the hold (16, 17, 18, 25); the file is restored byte for byte (SHA-256 `d30aa0640ffef81e7f474b97464c8c2e803e84610ce9c020eb65645a7beafa74`, blob `283543c0165e80395df46a7f728fdc5aab15c988` equal to the committed one); `unit/breaks.json`, `unit/red-fix-broken-*.log` |

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f13-f06-1107`. Installed Chrome (channel `chrome`) driven headless by Playwright, a fresh on-disk profile per run, desktop 1280x800 and tablet
834x1112, `requestPointerLock` refused in the page. Typing, locator clicks and native select choice in the worksheet; no drawing is needed (the plan does not read one). Nothing installed. Synthetic names, dates and steps only.
Dev servers (`vite dev` on 127.0.0.1:8122, started and stopped by me after identity checks of process id, creation time and command line): before the fix, chain 82260 > 58628 > 71480 (2026-11-07 18:39:05);
after the fix, 37984 (via 64740 and 60700, 2026-11-08 07:03) for the green run and ten breaks, and a fresh server 71336 (via 58444 and 64936, 2026-11-08 20:18), started after merging the integration tip, for the last four breaks.

`browser/f06-itp-rules.mjs` is the journey. Checks are soft (a failed one is recorded and the journey goes on). Every expected summary and sentence is computed in the file by a **replica of the rule written from
the register sentence** (`replica()`, one toggle per break), from the typed inputs; nothing is read back from the app (the two checks that were observations assert literal text). The replica also wrote the
predictions: before any red run I ran `node f06-itp-rules.mjs --predict` (`browser/predict.txt`, committed before the runs), which lists, per break, the checks whose observable the replica says the break changes.
Two versions of the harness are in the evidence: **F** (SHA-256 `f59f69484c850be041aed9338d18fcf37696d8530e72a5cdcb444e6eef15c655`) ran the green run and ten breaks; **G** (SHA-256 `25c75b3ac4cbb7c22b7325b2b2239aa73dadbe66400270eccd459bfa197e2a30`) differs only in the edit of break
`later-release-clears-the-block` (`browser/harness-after-fix-break-A.diff`, one line) and ran that break and the three that had not started (below). The replica and the predictions are identical in both.
The pre-fix harness (SHA-256 `41185b06c042b935b37839b6e16555dd269fa15fc6e53c4ddaf996ecd997bcb9`) is kept as `before-fix/browser/f06-itp-rules.mjs`.

## The plan and the figures

Plan ITP-7, people who may release a hold: `Engineer, Surveyor`. Steps (state 1): S1 surveillance done 07:00+10:00; W0 witness never done; H1 hold done 08:00+10:00
released by Engineer at 2026-10-19T23:30:00Z (as moments: completed 22:00Z on the 19th, released 23:30Z, 1.5 hours later; as text the release sorts BEFORE the
completion); W2 witness done 00:45Z; H3 hold done 11:30+10:00 (01:30Z) released by Surveyor at 2026-10-19T21:00:00-05:00 (02:00Z); S4 surveillance done 03:00Z. Then, retyping only what
differs: state 2 the H3 release by `surveyor`; state 3 H3 released at 2026-10-20T12:00:00+13:00 (23:00Z on the 19th, before the completion, though later as text); state 4 H3 released
at 13:00+10:00 (03:00Z) with S4 done at 12:30+10:00 (02:30Z); state 5 a second step with the id S4; state 6 a final hold H5 never completed or released and a handover S6 done after it.

| State | Expected headline | Expected sentences (computed by the replica) |
|---|---|---|
| 1 | 6 steps, 2 hold points. No hold point is blocking later work. | none ("No issues reported by this check.") |
| 2 | 6 steps, 2 hold points. Work after hold point H3 is blocked until it is completed and released. | H3 released by surveyor, not on the list, the hold stays; S4 done while H3 has not been released |
| 3 | same blocked headline | H3 dated as released before it was completed; S4 done while H3 has not been released |
| 4 | 6 steps, 2 hold points. No hold point is blocking later work. | "Step S4 was completed before hold point H3 was released." (before the fix: "before hold point  was released.") |
| 5 | 6 steps (the repeat is skipped) | S4 is listed more than once, only the first is counted |
| 6 | 8 steps, 3 hold points. Work after hold point H5 is blocked | S4 listed more than once; S6 done while H5 has not been released |
| 500-step plan | 500 steps, 250 hold points. Work after hold point HB277 is blocked until it is completed and released. | 223 sentences, every step done after HB277 (SB278, HB279, SB280 ... SB500), each "while hold point HB277 before it has not been released" (before the fix: 2 sentences and the headline "No hold point is blocking later work.") |

The 500-step plan now also has a second hold that is never released, HB401 (the one-line change to the seed that lets the break "a later unreleased hold takes over" show): no sentence names HB401, the first unreleased hold is HB277.

## The journey, per size (18 checks each)

1. Empty: a plan and releasers with no step is refused in one sentence. 2 to 7. States 1 to 6 above, typed with real keys. 8. Refusals in words, one field at a time, the same
result back once the field is put right: a half-typed release ("Step 8 release time: enter the date and time with its time zone"), a release on a witness step ("Step 4: only a
hold point can be released"), a time with no zone ("Step 1 completion time: enter a real date and time with its time zone"). 9. Reload: the stored steps (id, type, completion, releaser,
release time) equal the typed ones and the result is the same. 10. A five-hundred-step plan seeded into the saved draft (typing it would test the keyboard): holds released one
minute after completion, holds HB277 and HB401 never released; the result matches the replica and the page does not overflow sideways (1280 and 834 wide). 11. Project backup, three steps
removed (the result changes), restore: the plan and the result come back.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| **Green, after the fix** `browser/green.json` (harness F) | **PASS 18/18** | **PASS 18/18** | 0 | PASS; `changesAfterRun` "" |
| Green, before the fix `before-fix/browser/green.json` | PASS 18/18 | PASS 18/18 | 0 | PASS (the two observation checks asserted the defects) |

Fourteen expected-red runs after the fix, each one one-line break in application source (`browser/expect-red-<variant>.json`), each at both sizes: eleven that were run before the fix (the breaks of the 2026-11-07 stage, re-run on the fixed code) and three that
put the old behaviour back one line at a time. The failing set equals the predicted set at both sizes and is identical between the sizes, there is no unexpected and no missing check, the file is restored (SHA-256 and git blob equal
the HEAD blob), `git diff --stat -- src` is empty afterwards, and there are 0 browser errors.

| Variant | The one-line break (file) | Predicted = observed, both sizes | Checks red (of 18 per run) | Harness, source, errors |
|---|---|---|---|---|
| `later-release-clears-the-block` | a later released hold clears the block of an earlier unreleased one (the old behaviour) (inspectionTestPlan.ts) | CONFIRMED | 500-headline, 500-plan, removing-three, restore (4) | G; src changes "" / ""; errors [] |
| `later-unreleased-hold-takes-over` | a later unreleased hold takes over from the first one (the old behaviour) (inspectionTestPlan.ts) | CONFIRMED | 500-headline, 500-plan, removing-three, restore (4) | F; src changes "" / ""; errors [] |
| `early-work-issue-loses-the-hold` | the work-before-release issue carries an empty hold id (the old behaviour) (inspectionTestPlan.ts) | CONFIRMED | state4, state4-names-hold (2) | F; src changes "" / ""; errors [] |
| `unauthorised-release-lifts-hold` | a release by someone not on the list lifts the hold (inspectionTestPlan.ts) | CONFIRMED | state2 (1) | F; src changes "" / ""; errors [] |
| `early-release-lifts-hold` | a release dated before the completion lifts the hold (inspectionTestPlan.ts) | CONFIRMED | state3 (1) | F; src changes "" / ""; errors [] |
| `times-compared-as-text` | two times are compared as text, not as moments (inspectionTestPlan.ts) | CONFIRMED | after-refusals, reload, state1, state2, state3, state4, state4-names-hold, state5, state6 (9) | F; src changes "" / ""; errors [] |
| `work-past-a-hold-not-reported` | a step done while an earlier hold is unreleased is no longer reported (inspectionTestPlan.ts) | CONFIRMED | after-refusals, 500-headline, 500-plan, reload, removing-three, restore, state2, state3, state6 (9) | F; src changes "" / ""; errors [] |
| `blocked-hold-never-named` | the result never names the hold that blocks later work (inspectionTestPlan.ts) | CONFIRMED | after-refusals, 500-headline, 500-plan, reload, removing-three, restore, state2, state3, state6 (9) | F; src changes "" / ""; errors [] |
| `duplicate-step-counted` | a step whose id was used before is counted again (inspectionTestPlan.ts) | CONFIRMED | after-refusals, reload, state5, state6 (4) | F; src changes "" / ""; errors [] |
| `witness-blocks-like-a-hold` | a witness step blocks later work like a hold point (inspectionTestPlan.ts) | CONFIRMED | after-refusals, reload, state1, state2, state3, state4, state4-names-hold, state5, state6 (9) | F; src changes "" / ""; errors [] |
| `releasers-split-on-semicolon` | the people who may release a hold are split on semicolons, so the typed list is one name (constructionForm.ts) | CONFIRMED | after-refusals, 500-headline, 500-plan, reload, removing-three, restore, state1, state2, state3, state4, state4-names-hold, state5, state6 (13) | G; src changes "" / ""; errors [] |
| `result-hides-issues` | the plan's issue list is not drawn (ConstructionDraftResult.tsx) | CONFIRMED | after-refusals, 500-headline, 500-plan, reload, removing-three, restore, state1, state2, state3, state4, state4-names-hold, state5, state6 (13) | G; src changes "" / ""; errors [] |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (projectBackupStorage.ts) | CONFIRMED | restore (1) | F; src changes "" / ""; errors [] |
| `draft-save-drops-releasers` | the saved worksheet draft stores every releaser blank, so a reload finds no release (draftStorage.ts) | CONFIRMED | reload, restore (2) | G; src changes "" / ""; errors [] |

Harness column: F = SHA-256 `f59f69484c850be041aed9338d18fcf37696d8530e72a5cdcb444e6eef15c655`, G = SHA-256 `25c75b3ac4cbb7c22b7325b2b2239aa73dadbe66400270eccd459bfa197e2a30` (the one-line change in the edit of the first break). "state4" is the check that the 6-step plan's early-work result matches the replica, "state4-names-hold" the one that asserts the literal sentence naming H3; "500-headline" is `five-hundred-step-headline-names-the-first-unreleased-hold`, "500-plan" `five-hundred-step-plan-matches-the-rule`. The full ids are in each JSON.
The first four rows are the old behaviour put back one line at a time: each is red exactly where the old defect showed (the 500-step plan, and the early-work sentence); the other ten are the earlier breaks, now red on the fixed code as they were before the fix.

The eleven runs of the 2026-11-07 stage on the unchanged app are in `before-fix/browser/` (`expect-red-<variant>.json`; their capture paths are relative to the package, so read them with the `before-fix/` prefix).

What went wrong on the way, so it is not hidden.

- **Before the fix (2026-11-07).** (1) The first pass of the reds ran while the machine was loaded by other work (60 Chrome and 69 node processes were running, none mine except one); five variants failed on 30 second waits (a page control,
  a click) or because the dev server was late to serve the edited module, none because of a break. I raised my waits to 90 seconds, cut the seeded plan from one thousand to five hundred steps, and re-ran the green run and all eleven
  variants on the final harness hash. (2) On the second full pass `draft-save-drops-releasers` was marked not confirmed: my prediction was wrong. With every saved releaser blank, the restore
  step too finds a plan with a typed release time and no releaser ("Step 1 released by: enter the identifier."), because the seeded plan is saved again through the same break; I corrected
  the tag set to both checks and re-ran all eleven again. (3) A wait inside the journey keyed on a field that this same break blanks; it now keys on one it does not.
- **After the fix (2026-11-08).** Four of the fourteen break runs did not start: "the dev server did not serve the broken module within 120 s". Their JSON files are kept as `browser/expect-red-<variant>-setup-failed.json`. One of them,
  `later-release-clears-the-block`, was my own mistake: its edit appended a statement to a line, so the served module still contained the original text and the harness's wait (original text gone) could never finish;
  I changed the edit to a replacement (harness G). The other three (`releasers-split-on-semicolon`, `result-hides-issues`, `draft-save-drops-releasers`) failed the same wait on files the earlier stage had no trouble with, at times when the file
  watcher was late. I merged the integration tip, started a fresh dev server, and re-ran the four one at a time with a 30 second pause. Results in the table above show which harness each ran on. The green run and the ten other breaks stay on harness F, as run; I did not re-run them on G.

## Captures

`runs-green/<size>/` (12 per size), filed in `C:/Users/danie/Pictures/xray/xray/F/F-06/2026-11-08/` (by `shot-filer.mjs`, duplicates by SHA-256 skipped; the 2026-11-07 captures are in `.../2026-11-07/`).
Which captures I opened.
- From the **fixed-code green run** (harness F): desktop 05 (state 4: "Step S4 was completed before hold point H3 was released."), 10 (the 500-step headline naming HB277 and the list of steps done after it) and 12 (the same after restoring the backup);
  tablet 05 (same sentence) and 10 (same headline).
- From the **fixed-code red runs**: `runs-expect-red-later-release-clears-the-block/desktop-1280x800` 10 (harness G; the old behaviour is back: "No hold point is blocking later work." with two sentences against HB277 and two against HB401) and
  `runs-expect-red-early-work-issue-loses-the-hold/desktop-1280x800` 05 ("Step S4 was completed before hold point  was released.", the hold id empty).
- From the **2026-11-07 stage** (now under `before-fix/`): from its final run, desktop 06 (state 5) and 12, and two red captures: `before-fix/runs-expect-red-unauthorised-release-lifts-hold/desktop-1280x800` 03 and `before-fix/runs-expect-red-times-compared-as-text/desktop-1280x800` 04;
  from its first green run (a thousand-step plan, earlier hash, since overwritten): desktop 02, 03, 04, 05, 07, tablet 04 and 08; from its second full pass (five hundred steps, hash `67a91fcc7...`, since overwritten): desktop 05 and 10, tablet 07 and 12.
  Those screens are the same journey steps; where the fix changed what a screen says (04 and 10) I read the new capture above.
- **Not opened** in any run: every other capture (among them desktop 01, 08, 09, 11, tablet 01, 02, 03, 06, 09, 11, 12 of the fixed-code green run and all other red captures); for them the checks in the JSON (text read from the page and compared with the replica) are the evidence.

- 02 state 1: six steps, two hold points, no hold blocking, "No issues reported by this check.", the closing note ("a typed release is a record you typed, not a verified inspection, and
  nothing proves who released it (no sign-in). Names are matched exactly as typed and times are compared as moments, whatever time zone each is written in.").
- 03 state 2: H3 released by surveyor, "who is not on the list of people who may release a hold. The hold stays in force."; S4 done while H3 has not been released; blocked at H3.
- 04 state 3 (tablet): H3 "is dated as released before it was completed. The hold stays in force."; the text of the release sorts later but the moment is earlier.
- 05 state 4: "Step S4 was completed before hold point H3 was released." with "No hold point is blocking later work." 06 state 5: S4 listed more than once, only the first counted.
- 07 state 6: 8 steps, 3 hold points, blocked at H5, S4 repeated, S6 done past H5. 08 (tablet): "Step 8 release time: enter the date and time with its time zone ..." under Calculate.
- 10: 500 steps, 250 hold points, "Work after hold point HB277 is blocked until it is completed and released." and the list of steps done after HB277, each against HB277 (223 sentences; the capture shows the first forty). 12: the same after restoring the backup.

## Observations

Fixed (they were observations 1 and 2 on 2026-11-07): the early-work sentence naming no hold, and a later released hold clearing the block of an earlier unreleased one.

1. **A consequence of the fix, for the owner to look at.** With "work after the first unreleased hold is blocked", every step recorded as done after the first unreleased hold is listed: 223 sentences in the 500-step plan (two before the fix, because the
   block was lifted by the next released hold). The list is long and repetitive (OWNER-QUESTIONS 2). Not changed.
2. **A third gap in the same check, found by a probe while fixing, not fixed.** Work is compared with the release time of the most recent released hold only. With H1 done 08:00 and released 12:00, H2 done 09:00 and released 10:00, and S3 done 11:00,
   only H2 is reported (done before H1's release); S3, also done before H1's release at 12:00, is not, because H2's earlier release time replaced H1's. The probe is a unit-level call, not driven in the browser
   (OWNER-QUESTIONS 5). It would be a small change (compare with the latest release time among the earlier holds) plus a test; the chief decides.
3. Names match as exact text: a release by "surveyor" against the list "Surveyor" does not count (state 2). A person can be refused for a typo; nobody is accepted for one. By design.
4. A refused field removes the whole result until put right ("nothing is drawn"). A 2001-character field locks the worksheet until a reload (the known host defect of every worksheet); not re-run here.
5. Steps typed one at a time make a long form; at 834 wide the section is usable, no overflow measured (docWidth 834, section right 780).

## What I did not verify (limits)

- Nothing in the app stops work; no other worksheet reads the plan (OWNER-QUESTIONS 1). Not driven: a progress claim, a permit or a delivery after an unreleased hold.
- A release resting on an inspection record (the 2026-10-29 journeys cover it; not re-run here). A second window. The 2001-character field. A phone look (390x844, 820x1180; the global
  device frame cannot host this app headless).
- Sign-in: a release is a typed name and time; nothing proves who released a hold. No standard is encoded; Jev review is pending.
- Headless installed Chrome on a development server at two sizes; the five-hundred-step plan is seeded into the saved draft; no production, native or hardware claim.
- The green run and ten breaks ran on harness F and four breaks on harness G, and the green run came before the merge of the integration tip; the application code under test is the same (the merge brought no change under `src/studio/industries/construction`, `draftStorage.ts` or `projectBackupStorage.ts`).
- ASCII: every file in this folder (README, evidence JSON, harness, logs) is ASCII.

## Test suites to register

`src/studio/industries/construction/inspectionHoldOrder.test.ts` (new, 8 tests; add it to `scripts/src-test-files.json`, the runner refuses an unlisted suite).

## Rows that would expire

None. The fix edits `src/studio/industries/construction/inspectionTestPlan.ts` and `inspectionTestPlan.test.ts` and adds `inspectionHoldOrder.test.ts`; the register text of every ticked row and `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`
list none of the three (checked with `scripts/proof-expiry-lib.mjs` `registerRows` and `rows.mjs`). `node scripts/proof-expiry.mjs --register` on the committed tip `54f8ee1ca12c0b1317c72621928549b96e90001f` (the merge of the integration tip b4b4a1700, before this README commit) ends:

```
25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale (they still say partial; what they were proved against has moved).
75 ticked rows outside the pricing-rows package: 75 current, 0 expired (a file they list changed since their proof: the behaviour may be fine, the proof is not current), 0 name no code commit, 0 list no files, 0 name a commit this repository does not have.
```

F-06 itself is an unticked partial row, so its old pin (`09f50132`) is stale by design until the chief edits the register. For the files the breaks touched temporarily (restored byte for byte, so nothing expired): `constructionForm.ts`, `ConstructionDraftResult.tsx` and `ConstructionDraftPanel.tsx` are each listed by F-02, F-03, F-04, F-05, F-08, F-09, F-11 and F-12;
`draftStorage.ts` by F-04, F-09, F-12, H-09 and H-14; `projectBackupStorage.ts` by R-12 and R-08.

## OWNER-QUESTIONS (for the chief; not decided here)

1. "Hold points prevent progression until authorized release": is it met when the plan reads blocked and reports work past a hold (as today), or must the app refuse something? If
   it must refuse, what: a progress claim for an item after an unreleased hold, a delivery, a permit? That is a build that reads the plan from the other worksheets (`constructionForm.ts`,
   listed by eight ticked rows: one batched re-proof).
2. Now that the first unreleased hold keeps blocking, every later step recorded as done is listed against it (223 sentences in the 500-step plan). Is the full list right, or should the plan say how many steps are past the hold and list only the first few?
3. Does "authorized" need authentication (a sign-in; the account-service decision), or is a typed name from the list enough?
4. Names match exactly. Should "surveyor" count for "Surveyor"? (It makes a self-release by case easier, as in F-10.)
5. Observation 2 (third gap): should work be compared with the latest release time among ALL earlier holds, not only the most recent released one? Go to fix it with a test?

## Proposed register wording (for the chief)

The sentence is met on synthetic plans at 1280x800 and 834x1112 (this package: 18 checks per size, 0 browser errors, fourteen one-line breaks each turning exactly its predicted checks red at both sizes, on top of the 2026-10-29 journeys), with an unauthorised, early or lower-case release not lifting a hold,
the first unreleased hold keeping the plan blocked after a later hold is released, work before a release reported against the hold named, times compared as moments across +10:00, Z, -05:00 and +13:00, a repeated step skipped, witness steps never blocking, refusals in words, a reload, a five-hundred-step plan,
and a project backup and restore. The two defects found by the first run of this journey (the sentence for work before a release named no hold; a later released hold cleared the block of an earlier unreleased one) are fixed, test first
(`inspectionHoldOrder.test.ts`; 7 tests red on the old code), and the browser journey was re-run on the fixed code. Remaining: the app records and reports but stops nothing and no other worksheet reads the plan; a release is a typed name (no sign-in);
work done before an earlier hold's release is not reported when a later hold was released sooner (found, unfixed); Jev review pending.

Pin: Code commit `b60684b1e817581f4b66d1ce08a573d81bf15e95`. Code: `src/studio/industries/construction/inspectionTestPlan.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/industries/construction/inspectionTestPlan.test.ts`; `src/studio/industries/construction/constructionItpForm.test.ts`; `src/studio/industries/construction/inspectionHoldOrder.test.ts`. Re-proof: proof/growth/2026-11-07-f06-itp-rules/README.md.
