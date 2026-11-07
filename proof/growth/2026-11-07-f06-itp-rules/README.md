# F-06 Inspection and test plans: the hold rules over a longer plan, times in three zones, and the stored-data cases (wk-ph01, 2026-11-07)

Requirement: **F-06 Inspection and test plans** - "Hold points prevent progression until authorized release."

The 2026-10-29 journeys (`proof/growth/2026-10-29-field-F-06/`) proved a release resting on a project inspection record (confirmed, unconfirmed, file changed). The base
rules (who may release, release before completion, work past an unreleased hold, times as moments) were proved by unit tests and by one short journey in
`2026-10-24-construction-worksheet`. This package walks the base rules in the browser over a six-step plan in three time zones, then a refused-input pass, a reload, a
five-hundred-step plan, a project backup and its restore. No application source was changed: `git diff -- src` is empty before every run and after it (recorded in
each evidence JSON).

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
4. **Decision: proof only.** Two small defects were found (below). Neither makes the row's sentence false in the sense the app implements it, so nothing was built; both are
   one-line fixes in `inspectionTestPlan.ts`, which no ticked row lists (see Rows that would expire), awaiting the chief's go.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f13-f06-1107` from `43c5ee614` (the chief's `merge/wave-1107b` was not marked pushed). Dev server `vite dev`
on 127.0.0.1:8122 started by me (process chain 82260 > 58628 > 71480, created 18:39:05 on 2026-11-07), stopped by me at the end after an identity check. Installed Chrome (channel
`chrome`) driven headless by Playwright, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, `requestPointerLock` refused in the page. Typing, locator
clicks and native select choice in the worksheet; no drawing is needed (the plan does not read one). Nothing installed. Synthetic names, dates and steps only.

`browser/f06-itp-rules.mjs` (SHA-256 `41185b06c042b935b37839b6e16555dd269fa15fc6e53c4ddaf996ecd997bcb9`, recorded in every evidence JSON; the green run and all eleven red runs use that one file) is the
journey. Checks are soft (a failed one is recorded and the journey goes on). Every expected summary and sentence is computed in the file by a **replica of the rule written from
the register sentence** (`replica()`, one toggle per break), from the typed inputs; nothing is read back from the app. The replica also wrote the predictions: before any red run
I ran `node f06-itp-rules.mjs --predict`, which lists, per break, the checks whose observable the replica says the break changes.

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
| 4 | 6 steps, 2 hold points. No hold point is blocking later work. | S4 completed before hold point was released (no hold id: observation 1) |
| 5 | 6 steps (the repeat is skipped) | S4 is listed more than once, only the first is counted |
| 6 | 8 steps, 3 hold points. Work after hold point H5 is blocked | S4 listed more than once; S6 done while H5 has not been released |
| 500-step plan | 500 steps, 250 hold points. No hold point is blocking later work. | HB279 and SB278 done while HB277 has not been released (observation 2) |

## The journey, per size (18 checks each)

1. Empty: a plan and releasers with no step is refused in one sentence. 2 to 7. States 1 to 6 above, typed with real keys. 8. Refusals in words, one field at a time, the same
result back once the field is put right: a half-typed release ("Step 8 release time: enter the date and time with its time zone"), a release on a witness step ("Step 4: only a
hold point can be released"), a time with no zone ("Step 1 completion time: enter a real date and time with its time zone"). 9. Reload: the stored steps (id, type, completion, releaser,
release time) equal the typed ones and the result is the same. 10. A five-hundred-step plan seeded into the saved draft (typing it would test the keyboard): holds released one
minute after completion, hold HB277 never released; the result matches the replica and the page does not overflow sideways (1280 and 834 wide). 11. Project backup, three steps
removed (the result changes), restore: the plan and the result come back.

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Outcome |
|---|---|---|---|---|
| **Green** `browser/green.json` | **PASS 18/18** | **PASS 18/18** | 0 | PASS; `changesAfterRun` "" |

Eleven expected-red runs, each one one-line break in application source (`browser/expect-red-<variant>.json`), each at both sizes. The failing set equals the predicted set at both
sizes and is identical between the sizes, there is no unexpected and no missing check, the file is restored (SHA-256 and git blob equal the HEAD blob), `git diff --stat -- src` is empty
afterwards, and there are 0 browser errors. All eleven are `EXPECTED-RED-CONFIRMED`:

| Variant | The one-line break (file) | Checks red (of 18 per run) |
|---|---|---|
| `unauthorised-release-lifts-hold` | a release by someone not on the list lifts the hold (`inspectionTestPlan.ts`) | state2-release-by-a-name-in-another-case-keeps-the-hold (1) |
| `early-release-lifts-hold` | a release dated before the completion lifts the hold (`inspectionTestPlan.ts`) | state3-release-before-completion-in-another-zone-keeps-the-hold (1) |
| `times-compared-as-text` | two times are compared as text, not moments (`inspectionTestPlan.ts`) | states 1 to 6, the observation about the early-work sentence, after-the-refusals, reload (9) |
| `work-past-a-hold-not-reported` | work done past an unreleased hold is not reported (`inspectionTestPlan.ts`) | state 2, state 3, state 6, after-the-refusals, reload, the 500-step plan and its observation, removing-three-steps, restore (9) |
| `blocked-hold-never-named` | the result never names the blocking hold (`inspectionTestPlan.ts`) | state 2, state 3, state 6, after-the-refusals, reload (5) |
| `duplicate-step-counted` | a repeated step id is counted again (`inspectionTestPlan.ts`) | state 5, state 6, after-the-refusals, reload (4) |
| `witness-blocks-like-a-hold` | a witness step blocks like a hold point (`inspectionTestPlan.ts`) | states 1 to 6, the early-work observation, after-the-refusals, reload (9) |
| `releasers-split-on-semicolon` | the list of releasers is split on semicolons, so it is one name (`constructionForm.ts`) | 13: every check that depends on a release counting |
| `result-hides-issues` | the plan's issue list is not drawn (`ConstructionDraftResult.tsx`) | 13: every check that reads a sentence |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (`projectBackupStorage.ts`) | restore-brings-back-the-plan-and-the-result (1) |
| `draft-save-drops-releasers` | the saved draft stores every releaser blank (`draftStorage.ts`) | reload-keeps-the-plan-and-the-result, restore-brings-back-the-plan-and-the-result (2) |

What went wrong on the way, so it is not hidden. (1) The first pass of the reds ran while the machine was loaded by other work (60 Chrome and 69 node processes were running, none
mine except one); five variants failed on 30 second waits (a page control, a click) or because the dev server was late to serve the edited module, none because of a break. I raised my
waits to 90 seconds, cut the seeded plan from one thousand to five hundred steps (the 30 second limit was being hit by the 1000-step render), and re-ran the green run and all eleven
variants on the final harness hash. (2) On the second full pass `draft-save-drops-releasers` was marked not confirmed: my prediction was wrong. With every saved releaser blank, the restore
step too finds a plan with a typed release time and no releaser ("Step 1 released by: enter the identifier."), because the seeded plan is saved again through the same break; I corrected
the tag set to both checks and re-ran all eleven again on the hash above. (3) A wait inside the journey keyed on a field that this same break blanks; it now keys on one it does not.

## Captures

`runs-green/<size>/` (12 per size), filed in `C:/Users/danie/Pictures/xray/xray/F/F-06/2026-11-07/`.
Which captures I opened, and from which run. The harness changed between runs (waits, a thousand steps cut to five hundred, one prediction), never the steps of the journey, so a capture of an earlier run shows the same
screen the final run's checks assert; I say which is which.
- From the **final run** (the one in this folder): desktop 06 (state 5) and 12 (after the restore), and two red captures: `runs-expect-red-unauthorised-release-lifts-hold/desktop` 03 (H3 released by surveyor and the hold
  lifted, nothing else reported) and `runs-expect-red-times-compared-as-text/desktop` 04 (H1 reported as released before it was completed, and work past it).
- From the **first green run** (a thousand-step plan, earlier hash, since overwritten): desktop 02, 03, 04, 05, 07, tablet 04 and 08.
- From the **second full pass** (five hundred steps, hash `67a91fcc7...`, since overwritten): desktop 05 and 10, tablet 07 and 12.
- **Not opened** in any run: every other capture, among them desktop 01, 08, 09, 11, tablet 01, 02, 03, 05, 06, 09, 10, 11 and every other red capture (their checks and JSON are the evidence).

- 02 state 1: six steps, two hold points, no hold blocking, "No issues reported by this check.", the closing note ("a typed release is a record you typed, not a verified inspection, and
  nothing proves who released it (no sign-in). Names are matched exactly as typed and times are compared as moments, whatever time zone each is written in.").
- 03 state 2: H3 released by surveyor, "who is not on the list of people who may release a hold. The hold stays in force."; S4 done while H3 has not been released; blocked at H3.
- 04 state 3 (tablet): H3 "is dated as released before it was completed. The hold stays in force."; the text of the release sorts later but the moment is earlier.
- 05 state 4: "Step S4 was completed before hold point was released." (the hold id is missing, observation 1). 06 state 5: S4 listed more than once, only the first counted.
- 07 state 6: 8 steps, 3 hold points, blocked at H5, S4 repeated, S6 done past H5. 08 (tablet): "Step 8 release time: enter the date and time with its time zone ..." under Calculate.
- 10: 500 steps, 250 hold points, "No hold point is blocking later work." with the two sentences about HB277 (observation 2). 12: the same after restoring the backup.

## Observations (defects found, not fixed; each is a small change in `inspectionTestPlan.ts`, which no ticked row lists)

1. **The sentence for work completed before a hold's release does not name the hold**: "Step S4 was completed before hold point  was released." (two spaces). The engine passes the id
   of the hold that is open, and none is open once the release counts. The existing unit test pins the empty id (`holdStepId: ""`). Fix: remember the id of the hold whose release
   is being compared (about two lines) and update that one test.
2. **A later released hold clears the block of an earlier hold that was never released.** In a 500-step plan hold HB277 is completed and never released, yet after HB279 is released the
   headline reads "No hold point is blocking later work.", while two sentences still say work was done past HB277. The register row says the plan "says work after the first unreleased
   hold is blocked". Cause: `openHold` is overwritten by each later unreleased hold and set to null by each later effective release. Fix: keep the first open hold until it
   is itself effectively released (about three lines) and two unit tests. Not made here: it changes what the plan says, and the chief decides.
3. Names match as exact text: a release by "surveyor" against the list "Surveyor" does not count (state 2). A person can be refused for a typo; nobody is accepted for one. By design.
4. A refused field removes the whole result until put right ("nothing is drawn"). A 2001-character field locks the worksheet until a reload (the known host defect of every worksheet); not re-run here.
5. Steps typed one at a time make a long form; at 834 wide the section is usable, no overflow measured (docWidth 834, section right 780).

## What I did not verify (limits)

- Nothing in the app stops work; no other worksheet reads the plan (OWNER-QUESTIONS 1). Not driven: a progress claim, a permit or a delivery after an unreleased hold.
- A release resting on an inspection record (the 2026-10-29 journeys cover it; not re-run here). A second window. The 2001-character field. A phone look (390x844, 820x1180; the global
  device frame cannot host this app headless).
- Sign-in: a release is a typed name and time; nothing proves who released a hold. No standard is encoded; Jev review is pending.
- Headless installed Chrome on a development server at two sizes; the five-hundred-step plan is seeded into the saved draft; no production, native or hardware claim.
- ASCII: every file in this folder (README, evidence JSON, harness) is ASCII.

## Test suites to register

None. No source or test file was added or changed.

## Rows that would expire

None: nothing in `src` changed. `inspectionTestPlan.ts`, `inspectionTestPlan.test.ts`, `constructionItpForm.test.ts` and `progressClaims.ts` are listed by no ticked row in the register text and by no row in
`proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (checked with `scripts/proof-expiry-lib.mjs` `registerRows` and `rows.mjs`), so fixing observation 1 or 2 would expire no row. For the files the
breaks touch temporarily (restored byte for byte, so nothing expired): `constructionForm.ts`, `ConstructionDraftResult.tsx` and `ConstructionDraftPanel.tsx` are each listed by F-02, F-03, F-04, F-05, F-08, F-09, F-11 and F-12;
`draftStorage.ts` by F-04, F-09, F-12, H-09 and H-14; `projectBackupStorage.ts` by R-12 and R-08.

## OWNER-QUESTIONS (for the chief; not decided here)

1. "Hold points prevent progression until authorized release": is it met when the plan reads blocked and reports work past a hold (as today), or must the app refuse something? If
   it must refuse, what: a progress claim for an item after an unreleased hold, a delivery, a permit? That is a build that reads the plan from the other worksheets (`constructionForm.ts`,
   listed by eight ticked rows: one batched re-proof).
2. Observation 2 is a change in what the plan says (a hold stays in force until it is itself released). Go to fix it, with the two small tests?
3. Does "authorized" need authentication (a sign-in; the account-service decision), or is a typed name from the list enough?
4. Names match exactly. Should "surveyor" count for "Surveyor"? (It makes a self-release by case easier, as in F-10.)

## Proposed register wording (for the chief)

If "prevent progression" means the plan reads and reports a block: the sentence is met on synthetic plans at 1280x800 and 834x1112 (this package: 18 checks per size, 0 browser errors, eleven
one-line breaks each turning exactly its predicted checks red at both sizes, on top of the 2026-10-29 journeys), with an unauthorised, early or lower-case release not lifting a hold,
times compared as moments across +10:00, Z, -05:00 and +13:00, a repeated step skipped, witness steps never blocking, refusals in words, a reload, a five-hundred-step plan, and a project
backup and restore. Remaining: the app records and reports but stops nothing and no other worksheet reads the plan; a release is a typed name (no sign-in); the sentence for work before a
release names no hold, and a later released hold clears the block of an earlier unreleased one (both found here, unfixed); Jev review pending.

Pin: Code commit `PIN_SHA`. Code: `src/studio/industries/construction/inspectionTestPlan.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/projectBackupStorage.ts`; `src/studio/industries/construction/inspectionTestPlan.test.ts`; `src/studio/industries/construction/constructionItpForm.test.ts`. Re-proof: proof/growth/2026-11-07-f06-itp-rules/README.md.
