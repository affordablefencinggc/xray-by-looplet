# F-05 Tasks and punch lists: one clean closure journey, pinned to the tip (wk-f05, 2026-11-04)

Requirement: **F-05 Tasks and punch lists** - "Assigned location-based defect closes only with recorded evidence."

Earlier proof this builds on: `proof/growth/2026-10-29-field-F-05/README.md` (a task located by a mark on a registered drawing, closed
with a stored photo) and `proof/growth/2026-10-29-field-photo-bytes/README.md` (a photo counts only while it is in the project and its
verified bytes are held; a task left with no evidence that counts is counted open). Those runs were pinned to `5a9029f0` and
`e0e05f81`. This package is one journey on the current integration tip that also takes the three things the earlier journey did not
read from the page: a task closed with NO evidence, an unassigned open task, and a located task after a reload, read from stored state.

No application source was changed (`src/**` clean before, during the green run and after every expected-red run).

## What I ran

All in my own clone `C:/repos/xray-engine-w-services`, branch `feature/proof-f05-1104` from the integration tip
`428939709a10015d61464bc516c6f888e0e72f93`, dev server `vite dev` on 127.0.0.1:8121 from that clone (stopped at the end after an
identity check), installed Chrome driven headless by Playwright, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112,
real pointer events on the drawing (`page.mouse`), typing, native select choice and the photo file chooser.

1. `browser/f05-f04-photos-baseline.mjs`: an unchanged copy (byte for byte, `cmp` identical) of the newest earlier F-05 harness
   `proof/growth/2026-10-29-field-F-05/browser/f05-f04-photos.mjs`. First attempt failed before any step: `page.goto` timed out at 20 s
   on the cold dev server (Vite had not served the app yet), nothing to do with the row. Second attempt, same file, same commit: **PASS,
   6 checks at each size**, `browser/baseline.json`, captures `runs-baseline/`.
2. `browser/f05-closure.mjs`: the baseline's first two steps (a synthetic drawing registered as A-201 P1 and confirmed Current, scale
   locked, a Marker placed in Measure; a synthetic 1 x 1 PNG stored in the project through the photo picker) and its photo-removed step,
   without the F-04 daily-site-report half (not F-05's acceptance; the baseline run still covers it), plus the new journey below.
   Checks are soft (a failed check is recorded and the journey continues) and each reads page text or stored state.
3. **Green** (`node f05-closure.mjs http://127.0.0.1:8121/ green`): `browser/green.json`, captures `runs-green/`.
4. **Expected red**, four named single breaks (`--expect-red[=variant]`, default `no-evidence-closure`). The harness refuses to start if
   `git status` shows any change outside this folder, applies the break, runs both sizes, then restores each edited file from the bytes
   it read first and checks SHA-256 equality plus `git diff --stat -- src` empty. The evidence JSON keeps the diff while broken.

| Variant | The one deliberate break | Checks that must go red |
|---|---|---|
| `no-evidence-closure` (default) | the closure rule removed at all three layers: `constructionForm.ts` no longer refuses a closed task with no evidence, no longer counts it open, and `punchList.ts` accepts an empty evidence list | `closed-without-evidence-refused`, `closed-without-evidence-never-counted-closed`, `photo-removed-counted-open` (by construction: with the counted-open rule gone a task whose only photo was removed stays closed) |
| `no-evidence-refusal` | only the first layer: the form no longer refuses a closed task with no evidence (the counted-open guard stays) | `closed-without-evidence-refused` only |
| `unassigned-not-reported` | `punchList.ts` stops reporting an open task with no assignee | `unassigned-open-task-reported` |
| `mark-dropped-on-save` | `draftStorage.ts` saves each task's location mark key blank | `located-survives-reload` |

The journey (per size), worksheet as of 2026-10-22:

- Register A-201 P1, lock scale, place Mark 01 (check `defect-marked-on-a201-p1`); store the photo, its SHA-256 equal to the SHA-256 of
  the bytes the harness wrote (`photo-stored-in-project`).
- Empty (self-walk): an as-of date and no task: "Punch list: enter at least one task." (`empty-punch-list-refused`).
- Five tasks: **T9** "Fix door", assigned Sam, located on A-201 P1 by Mark 01, closed by Foreman 2026-10-20T15:00:00+10:00 with the stored
  photo as Evidence 1; **T10** unassigned, open, due 9999-12-31, title exactly 2000 characters; **T11** assigned Alex, located by the
  same mark, open, due 2026-10-20; **T12** assigned Alex, open, due 2026-10-22 (the as-of date); **T13** assigned Sam, status closed.
- (a) T13 closed with nobody named and no time: "Task 5: a closed task needs who closed it and when." (`closed-without-who-and-when-refused`).
  T13 closed by Foreman at 2026-10-21T09:30:00+10:00 but with no evidence: "Task 5: a closed task needs at least one piece of evidence.
  Add it, or set the status back to open." and no result on screen (`closed-without-evidence-refused`; and
  `closed-without-evidence-never-counted-closed`, which passes when nothing is counted or, if a result shows, when T13 is not in the
  closed count and is said to be counted open).
- T13 given a typed SHA-256 fingerprint as Evidence 2: it closes. Result: "As of 2026-10-22: 3 open, 0 in progress, 2 closed."
  (`typed-fingerprint-closure-counts`); T9's line "was closed with stored photo Synthetic-door-fixed.png (fingerprint c414cd0e204d...),
  captured 2026-10-20T14:50:00+10:00" and the location lines of T9 and T11 "is on drawing A-201 revision P1 (Synthetic-L1-Plan.svg) at
  (x, y), as marked by Mark 01" (`t9-located-and-closed-with-stored-photo`).
- (b) The issue list has exactly one "has no one assigned" sentence: "Task T10 is still open and has no one assigned."
  (`unassigned-open-task-reported`). Also exactly one overdue sentence, "Task T11 was due on 2026-10-20 and is still open, 2 days
  overdue.", with nothing for T12 (due on the as-of date) or T10 (due 9999-12-31) (`overdue-reported-and-due-on-as-of-date-not`).
- Huge (self-walk): the 2000-character title is stored whole, the worksheet is no wider than its box (`huge-input-handled`).
- Duplicate (self-walk): a sixth task named T9: "Task 6: T9 is listed more than once." (`duplicate-task-id-refused`), then removed.
- The photo is removed from the project (Checks > Evidence & exports), nothing retyped: T9 is counted open ("4 open, 0 in progress,
  1 closed"), with "Task T9's evidence photo Synthetic-door-fixed.png is no longer in the project, so it is not counted as evidence."
  and "Task T9 is marked closed, but none of its evidence counts, so it is counted as open." (`photo-removed-counted-open`).
- (c) Reload. Before: the saved worksheet draft (localStorage, read directly) holds T9 and T11 with the drawing id and the mark key.
  After: the draft is the same, the marker is still stored in the project, both "Task location mark" controls show the mark, a fresh
  Calculate gives the same two location lines, the same issue sentences and the same counts (`located-survives-reload`).
- Huge past the limit (self-walk, last step): one character more than the 2000-character field limit, then reload
  (`over-limit-input-refused-not-saved`).

### Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Source after |
|---|---|---|---|---|
| Baseline (unchanged earlier harness) | PASS 6/6 | PASS 6/6 | 0 | clean |
| **Green** `browser/green.json` | **PASS 15/15** | **PASS 15/15** | 0 | `source.changes` empty before and after |
| Red `no-evidence-closure` | 12/15 (3 red as listed above) | 12/15 (same 3) | 0 | restored, hashes equal, `git diff -- src` empty |
| Red `no-evidence-refusal` | 14/15 (1 red) | 14/15 (same 1) | 0 | same |
| Red `unassigned-not-reported` | 14/15 (1 red) | 14/15 (same 1) | 0 | same |
| Red `mark-dropped-on-save` | 14/15 (1 red) | 14/15 (same 1) | 0 | same |

Every red run is `EXPECTED-RED-CONFIRMED`: at both sizes the named checks failed and no other check did. Green evidence: `source.commit`
`428939709a10015d61464bc516c6f888e0e72f93`, `source.changes` `""` (tracked and untracked, everything outside this folder),
`source.changesAfterRun` `""`; `harness.sha256` `fbe689f4...` (the same harness file for the green and all four red runs).

## What I read myself

I opened each of these captures and read them (not just the JSON). Desktop is 1280x800, tablet 834x1112.

Green, `runs-green/<size>/`, all 10 at both sizes (20 files):

- `01-defect-marked.png`: A-201 P1 in Measure, scale locked (1 unit = 0.025 m), drawing lineage "Current", the numbered marker in the
  room. Tablet shows the same plan stacked under the tool bar.
- `02-photo-stored.png`: Checks > Evidence & exports, "Inspection photos": Synthetic-door-fixed.png, 70 B, SHA-256 c414cd0e204de974...
  wrapped inside the card at both sizes (no overflow).
- `03-empty-refused.png`: the as-of date 2026-10-22 with no task and the alert "Punch list: enter at least one task."
- `04-refused-no-closer.png`: the alert "Task 5: a closed task needs who closed it and when." Tablet shows Task 5's "Task closed at"
  field empty above it.
- `05-refused-no-evidence.png`: the alert "Task 5: a closed task needs at least one piece of evidence. Add it, or set the status back to
  open." No result block under it. Tablet shows Task 5's "Task closed at" now 2026-10-21T09:30:00+10:00.
- `06-punch-result.png`: "As of 2026-10-22: 3 open, 0 in progress, 2 closed."; T9 and T11 located at (260, 240.2) desktop and
  (260, 240) tablet, "as marked by Mark 01" (each size's own mark point, which the check compares with the stored marker); T9 closed with
  the stored photo and fingerprint c414cd0e204d...; "Task T10 is still open and has no one assigned."; "Task T11 was due on 2026-10-20 and
  is still open, 2 days overdue."; nothing for T12, T13 or the far-dated T10.
- `07-duplicate-refused.png`: Evidence 2 (T13, typed fingerprint 989a0b8b...) above the alert "Task 6: T9 is listed more than once."
- `08-photo-removed.png`: "4 open, 0 in progress, 1 closed."; both location lines still there; the photo-gone and counted-open
  sentences for T9; T10 and T11 sentences unchanged; no stored-photo line.
- `09-after-reload.png`: the same as 08 at both sizes. It is byte-identical to 08 (same SHA-256), as it should be; the reload evidence
  is the stored-state and text reads in `green.json` (`located-survives-reload`), not this picture.
- `10-over-limit-refused.png`: an alert holding raw JSON ("too_big", "maximum": 2000, path "punchTasks", 1, "title", "Too big: expected
  string to have <=2000 characters") with a "Download unsaved inputs" button, and the worksheet buttons under it greyed (locked).

Expected red, the capture at the failing step, both sizes (8 files):

- `runs-expect-red-no-evidence-closure/<size>/05-refused-no-evidence.png`: no refusal, a result "3 open, 0 in progress, 2 closed" with
  T13 counted closed and no sentence about it: the closure with no evidence was accepted.
- `runs-expect-red-no-evidence-refusal/<size>/05-refused-no-evidence.png`: no refusal, "4 open, 0 in progress, 1 closed" and "Task T13 is
  marked closed, but none of its evidence counts, so it is counted as open." (the second guard still holds).
- `runs-expect-red-unassigned-not-reported/<size>/06-punch-result.png`: the same result as green with the T10 sentence missing.
- `runs-expect-red-mark-dropped-on-save/<size>/09-after-reload.png`: after the reload the location lines of T9 and T11 are gone and the
  list says "Task T9 was located by a mark that is no longer on that drawing issue, so its plan point is not known." (and for T11).

Baseline, `runs-baseline/`: desktop `01-defect-marked.png`, `04-punch-result.png`, `07-after-reload.png`; tablet `06-photo-removed.png`.
Other red-run captures and the remaining baseline captures were produced and are listed in the evidence JSON; I did not open them and
do not rely on them.

Composition note: on the four refusal captures (03, 04, 05, 07) the alert box sits flush against the sticky "Report a problem" bar at
the bottom of the window at both sizes (the capture scrolls the alert to the bottom edge); the sentence itself is whole and readable in
each. No clipped or overlapping control of this row's work seen otherwise.

## What I relied on

- The page text and stored state the harness reads, recorded per check in `browser/green.json` (sentences, counts, the saved draft,
  the stored marker, the select values). The captures show the same things; none of the checks is a picture alone.
- The application's own rules in `punchList.ts` (closure needs who, when and at least one evidence item; unassigned open task; overdue
  with a task due on the as-of date not overdue) and `constructionForm.ts` (the refusals, the photo lookup, the located point). I read
  both files; I changed neither.
- `git status`/`git diff` for "source clean", and SHA-256 of each edited file before and after each break.
- The earlier packages (`2026-10-29-field-F-05`, `2026-10-29-field-photo-bytes`) for the photo-bytes behaviour; I re-ran the part of
  it that I could read from the page (the photo removed, T9 counted open) and did not re-prove the corrupt-bytes fault.
- Unit tests were not re-run here (`constructionPunchForm.test.ts`, `punchList.test.ts`); this package is browser proof only.

## Limits

- Headless installed Chrome driven by Playwright at two sizes only (desktop 1280x800 and tablet 834x1112). No phone, no other browser,
  no real touch hardware, no native or hardware claim.
- Synthetic data only: a synthetic SVG plan, a 1 x 1 synthetic PNG, a synthetic typed fingerprint (the SHA-256 of a sentence the harness
  holds), and made-up task names.
- Names are typed (Sam, Alex, Foreman, no sign-in). "Assigned" means a name was typed; nothing checks the person exists.
- Closure is a recorded claim. A typed fingerprint is checked for form (64 lowercase hex) only; nothing opens a file behind it. A stored
  photo is read by its SHA-256 and name; nothing checks the photo shows the defect fixed. Recorded evidence is not verified evidence.
- Located means a mark drawn on a registered drawing issue, in the drawing's page units (here 260, 240 within a fifth of a unit, which
  differs by 0.2 between the two sizes because the pointer lands on slightly different pixels); not a point on a surveyed site.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production claim.
- The harness gives `page.goto` 90 s; the baseline copy keeps its original 20 s and failed once on a cold dev server (see What I ran).

## Self-walk (empty, duplicate, huge, reload)

- **Empty**: as-of date with no task is refused in a sentence (check `empty-punch-list-refused`, capture 03). A task closed with no
  who/when and no evidence is refused in two successive sentences (04, 05).
- **Duplicate**: a second task named T9 is refused naming the row ("Task 6: T9 is listed more than once.", capture 07) and nothing is
  calculated; removing the row restores the result.
- **Huge**: a 2000-character task title (the limit) is accepted, stored whole, keeps the worksheet inside its box (overflow 0 px at
  both sizes) and survives the reload; a due date of 9999-12-31 is not overdue. One character more (2001) is refused: an alert, the
  whole worksheet locked, a "Download unsaved inputs" button, the saved title left at 2000 characters, and after a reload the last saved
  draft is back and the worksheet is editable. Observation, not a defect of F-05's acceptance: that alert shows raw validation JSON
  rather than a sentence, and it locks every worksheet section, not only the field, until a reload (capture 10).
- **Reload**: located tasks keep the drawing and mark in the saved draft, the marker stays in the project, the controls show it, and a
  fresh Calculate gives the same location lines, issues and counts (check `located-survives-reload`, capture 09). The red variant
  `mark-dropped-on-save` shows the check does catch a lost location.

## Defects found

None that makes the row's acceptance false. Two observations, both outside F-05's sentence, left unfixed: the over-limit alert is raw
JSON and locks the whole worksheet (host-level behaviour in `IndustryDraftHost.tsx`, shared by every worksheet); and the refusal
captures put the alert flush against the sticky bottom bar (a capture choice in the harness, not an app fault).

## Proposed register wording (for the chief)

All of the acceptance sentence is demonstrated, at desktop 1280x800 and tablet 834x1112, on one journey pinned to
`428939709a10015d61464bc516c6f888e0e72f93`: an assigned task located by a mark on a registered drawing issue (T9 to Sam, T11 to Alex)
closes only with who closed it, when and at least one recorded evidence item (a stored photo read by its SHA-256, or a typed
fingerprint); a task marked closed with nobody named, or with no evidence, is refused in a sentence and never counted closed; a
task whose only photo was removed is counted open and says why; an unassigned open task is reported and only that one; an overdue
open task is reported and a task due on the as-of date is not; located tasks keep their location across a reload. 15 of 15 checks at
each size, green; four expected-red runs (closure rule removed, first layer removed, unassigned report removed, mark dropped on
save) each turn exactly the named checks red at both sizes and the source was restored byte for byte.

Suggested text to append to the row after the 2026-10-29 updates (state stays the chief's call; the remaining boundary is unchanged):

> Update 2026-11-04 (wk-f05): one clean journey on the integration tip at desktop 1280x800 and tablet 834x1112, headless Chrome, real
> pointer events, 0 browser errors: a located assigned task closes only with who, when and recorded evidence (stored photo or typed
> fingerprint); a closed task with no evidence or with nobody named is refused in a sentence and never counted closed; a task whose
> photo was removed is counted open; an unassigned open task is reported and an overdue one too (a task due on the as-of date is not);
> located tasks keep their location after a reload, read from the saved draft, the stored mark and the recalculated result. 15/15
> checks at each size, and four expected-red runs (one deliberate break each, source restored and verified) fail exactly the named
> checks. Remaining: closure is a recorded claim (a typed fingerprint is checked for form only, a photo is not checked to show the
> defect fixed); names are typed (no sign-in); the location is a mark on a drawing issue, not a surveyed point; headless Chrome at two
> sizes only; no standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware
> claim. Code commit `428939709a10015d61464bc516c6f888e0e72f93`. Proof: `proof/growth/2026-11-04-f05-closure/README.md`.

The Remaining boundary of the row is therefore not a missing demonstration of the sentence but the claim limits above (recorded, not
verified evidence; typed names; two sizes in one headless browser; Jev review pending). I would not move the row beyond what the chief
decides for the other partial rows on those grounds.

## Files

- `browser/f05-f04-photos-baseline.mjs`, `browser/baseline.json`, `runs-baseline/` (14 captures): the unchanged earlier journey, green.
- `browser/f05-closure.mjs`: the extended journey, green and `--expect-red[=variant]`.
- `browser/green.json`, `runs-green/` (20 captures).
- `browser/expect-red-<variant>.json`, `runs-expect-red-<variant>/` (20 captures each) for the four variants.
- Screenshots were also filed in `C:/Users/danie/Pictures/xray/xray/F/F-05/2026-11-04/` with `shot-filer.mjs` (duplicates by SHA-256 skipped).

Pin: Code commit `428939709a10015d61464bc516c6f888e0e72f93`. Code: `src/studio/industries/construction/punchList.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/construction/constructionPunchForm.test.ts`. Re-proof: `proof/growth/2026-11-04-f05-closure/README.md`.
