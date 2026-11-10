# Q-07 fix A: the Exports list and the consistency panel say when a priced worksheet is behind the takeoff (2026-11-11)

Source change plus proof. Nothing here ticks a row; Q-07 stays partial. Jev review is pending and nothing here is an approval. No production, native or hardware claim: every browser run is headless Chromium against my own DEV server on port 8127 (not the production preview), synthetic data only, at 1280x800 and 834x1112 with real mouse events, plus a 390x844 LOOK (a plain viewport, not touch, and a look is not evidence).

Chief GO (2026-11-10, after the Q-07 analysis, `../2026-11-10-q07-analysis/README.md`): candidate fix A, display only, in the new module, ExportLogPanel.tsx and ConsistencyPanel.tsx; test first; PriceBookPanel.tsx and exportLog.ts out of scope; a line that cannot be checked says so in words.

## What changed

Branch `feature/fix-q07-worksheet-stale-1110`, cut from the integration tip bcc4fc12c (wave 150), which was still the newest tip when I finished, so no merge was needed. Source: **5 files, +394 -4** (the new module and its stylesheet and suite, plus the two panels). `git diff --name-only bcc4fc12c HEAD -- scripts` is empty: the manifest is untouched; the chief registers `src/studio/worksheetTakeoffDrift.test.ts`. No package, nothing installed.

| Commit | What |
|---|---|
| 271f3170e | the new suite `src/studio/worksheetTakeoffDrift.test.ts`, RED before the module existed (1 test, `ERR_MODULE_NOT_FOUND`: `tests/drift-red-before.tap.txt`) |
| 969878a2d | the new module `worksheetTakeoffDrift.ts`, its stylesheet `worksheetTakeoffDrift.css`, the two panels; suite 17 of 17 |

`who-lists` before I edited each panel and again after the commit (`probe-who-lists-after-commit.out.txt`): ExportLogPanel.tsx names the unticked N-14 and Q-07 only; ConsistencyPanel.tsx, the new module, stylesheet and suite name nothing; **no ticked row and no package row names any file touched**. `exportLog.css` was not edited (the note's style is in the new stylesheet).

**The module** (`worksheetTakeoffDrift.ts`, pure: it reads nothing and writes nothing). `worksheetTakeoffDrift(library, offers)` over the existing `takeoffLineState` and `missingTakeoffSentence` says one of: no worksheet line is priced from the takeoff; every linked line matches; some linked lines are behind (with what each was priced at and what the takeoff says now); or the worksheet **cannot be checked**, because the takeoff cannot be read (the drawing is not open and verified) or because a line is priced from the 3D model while the model is not open. A line that cannot be checked is never counted as matching: in the unit test the sentence about it may not contain match, current or up to date. `takeoffOffersWhenReady` is the same readiness rule Studio.tsx uses for the worksheet's own offers (a pin reads Studio.tsx and goes red if its guard changes).

**The Exports list** (ExportLogPanel.tsx): under a worksheet export that is **Current** (CSV and XLSX), when the worksheet is behind or cannot be checked, one note: "The takeoff has changed since this worksheet was priced: 1 of 1 linked line is out of date. Measured wall A is priced at 5 m; the takeoff now says 4 m. Open Estimate > Priced worksheet to update it. This file holds the old quantity." The entry's own state is never touched: it stays "Current: made from price books revision N, which is still the latest." (a source pin keeps `data-export-state` equal to the export's own status).

**The consistency panel** (ConsistencyPanel.tsx): a fourth section "Priced worksheet and the takeoff" (marked differ with one finding per late line, agree, none, or unknown for cannot check); the headline counts the late lines as disagreements ("1 disagreement found between the saved records."), keeps its old sentence "Nothing found out of step between the saved records." whenever nothing is wrong, and when part of it could not be checked says so ("..., but the priced worksheet could not be checked against the takeoff."); one added sentence "It also compares the priced worksheet with the takeoff."

**One deliberate difference from the README of the analysis, said now:** the analysis said "under the newest Priced worksheet entry". I put the note under every worksheet export that is Current, not only the newest: an XLSX and a CSV made from the same price-book revision hold the same old quantity, and the newest-only rule would leave the other silent. Exports that are Out of date get no note (they are already marked). Check N6 below proves it.

## Test first: red on the tip, green on the fix

`browser/q07-fix-w4.mjs` (one file, run unchanged on both trees; the tip run used a byte-identical copy in an untracked folder, `cmp` clean, because the tip checkout does not hold my branch's files). Real mouse events throughout: the takeoff edit at desktop and tablet is a real drag of a run's end point on the plan canvas (click the run, press Move vertex, mouse down at the end point, move, up; the run then measured 3.997 m at desktop and 3.996 m at tablet, which the takeoff shows as 4 m), at the phone look the store action the drag calls. Checks A are behaviour that exists on the tip; N are the new ones.

| | Check | Tip (bcc4fc12c checked out, detached) | Fix |
|---|---|---|---|
| A1 | a line priced from the takeoff says it still matches | pass | pass |
| A2 | its CSV is listed Current with no drift note (nothing is behind) | pass | pass |
| A3 | the drag shortens the run | pass | pass |
| A4 | the worksheet says "The takeoff now says 4 m for Measured wall A; this line is priced at 5 m." | pass | pass |
| N1 | the Current export carries the note, and is still listed Current | **FAIL** (note null) | pass |
| N2 | the consistency panel has a worksheet section marked differ with one finding, and the headline counts one disagreement | **FAIL** (no section; headline "Nothing found out of step") | pass |
| A5 | Review quote for issue refuses | pass | pass |
| A6 | a second export has the same bytes as the first | pass | pass |
| N6 | an Out of date export gets no note while the worksheet is behind (newest Current with the note, the two before it Out of date with none) | **FAIL** | pass |
| N3 | after Update: new export Current with no note, the three earlier Out of date with no note, the section reads agree, the headline is the old sentence | **FAIL** | pass |
| N4 | with the takeoff unreadable: "Cannot check this worksheet against the takeoff ..." and never match or current | **FAIL** | pass |
| N5 | a line linked to the 3D model while the model is closed: "Cannot check 1 line priced from the 3D model while the model is not open: open Visualise to check it." | **FAIL** | pass |
| | no browser errors | pass | pass |

Tip: 12 checks failed (the six N checks at both sizes), every A check passed (`../2026-11-10-q07-fix-tip/browser/q07-fix-w4-tip.out.txt`). Fix: **ALL CHECKS PASSED at 1280x800 and 834x1112 (13 of 13 each), and 13 of 13 at the 390x844 look** (`browser/q07-fix-w4-fix.out.txt`, `...-fix-phone.out.txt`). The first fix run (before I added scroll-into-view to two captures) passed the same way and is kept in `browser/first-run/`.

N4 and N5 use seeded states, not natural flows, and I say so: N4 sets the app's plan file to null in the store (the takeoff is then unreadable, as it is for a moment after a reload while the drawing file loads); N5 edits the saved worksheet line's takeoff link in local storage to point at the 3D model while the model is closed. The case with the 3D model OPEN is covered by unit tests only, not by a browser run.

## Breaks on purpose, watched red

**Browser, one per new check** (route-served rewrite of the served module, counted, refused if nothing was rewritten; `browser/q07-fix-w4-break-*.out.txt`; desktop only): b2 the note also given to Out of date exports: exactly N6 red; b3 the headline ignores the worksheet's lines: exactly N2 red; b4 a matching worksheet not reported as agree: exactly N3 red; b5 the takeoff read even when the drawing is not verified: exactly N4 red; b6 a line that cannot be checked counted as current: exactly N5 red. **b1 (no note for a late worksheet) turned N1 AND N6 red; my first expectation was N1 alone and the first run said NOT AS EXPECTED**, because N6 also asserts the note on the newest export; the expectation is corrected in the harness (with a comment) and break-b1-rerun reports exactly N1 and N6; the first run's file is kept.

**Source** (`breaks/run-breaks.mjs`, a mirror of the whole `src/` in a hidden folder inside the repository, the working tree untouched, hashes the same at start and end): **27 runs, all as expected**, control 17 of 17: a line that cannot be checked counted as current, an unreadable takeoff reported as current, a missing item not counted as behind, the note given to non-Current exports, the XLSX dropped, the names uncapped, the "holds the old quantity" and "Open Estimate > Priced worksheet" words removed, the headline ignoring the worksheet or not naming an unchecked part, the matching section not agree, the section saying agree for an unchecked line, each of three readiness conditions removed, Studio.tsx's own guard changed, the panel's marker attribute removed, the entry's state overridden by the note, the model's offers dropped, the stylesheet not imported, the panel's section and headline wiring and its old sentence removed, a new colour in the stylesheet; a reworded comment stays green. **My expectations needed correction after the first run** (three breaks also turned another test red or fewer than I had listed: an unreadable takeoff also turns the headline test red, dropping the XLSX also turns the unreadable-takeoff test red, the Current-only test checks that a note exists and not its words) and the first run stopped at my own non-unique CSS target; every break was caught; the corrected lists carry comments saying why, and the second run is the one in `breaks/breaks.out.txt`.

## Ripple

| Journey | Result |
|---|---|
| The Q-07 edit matrix, byte-identical copy of the analysis's, desktop and tablet | **verdict lines identical to the analysis's (diff clean), 0 FALSE-CURRENT**, browser errors 0 (`../2026-11-10-q07-fix-ripple/browser/q07-edit-matrix-fix-*.out.txt`) |
| The three cited Q-07 journeys (export staleness, CAD exports, heading and consistency), unchanged copies | all PASS at both sizes (heading 9 of 9 and consistency 7 of 7 per size) |
| The older consistency journey (2026-10-27, asserts the headline's opening words) | Consistency PASS: 2 runs, 24 checks |

The fix changes no export's state and no file the exports are made from, so the matrix could not change; it did not.

## Costs, said plainly

- The Checks screen now reads the takeoff (computeTakeoffTotals) and the saved price books to judge the worksheet; both are memoised on their inputs (the saved text, the job), not timed on a large takeoff.
- After a reload, while the drawing file is still loading, the worksheet export's note reads "Cannot check ..." for a moment (N4's state); how long that moment is was not measured.
- The consistency panel always shows a fourth section; with no linked line it reads "No worksheet line is priced from the takeoff, so there is nothing to compare." (status none).
- The consistency panel's wording is longer by one sentence; the headline's old sentence is unchanged when nothing is wrong (a unit test and the older journey pin it).

## Still open (as the chief listed, and what I did not cover)

Candidate B (a second basis in exportLog.ts) and C (a warning at the export button) are not built, as ordered. Not covered: the 3D model OPEN in a browser run (unit tests only); an XLSX export in a browser (the note's kind rule is unit-tested for both); imperial display in a browser (unit-tested with a unit formatter); lines priced from a supplier price book or mapped from the material register (only the takeoff link is read); a second window; the 48 downloads that never reach the Exports list; the production preview; a real device.

## Gates (on the committed fix tip; the integration tip underneath is bcc4fc12c)

`gates.txt`, from `chains/chain-q07fix-gates.sh` on commit 62c6b58ac (src identical to the delivered source; integration tip bcc4fc12c underneath, which was still the newest): **tsc exit 0; the whole source suite 6497 tests, 6496 pass, 0 fail, 1 skipped (6480 on the wave 150 tip plus my 17), all 17 new test names found passing by name; planning suites 70 of 70; build exit 0**; `git status` of src and scripts clean afterwards, `.vercel` removed. The new suite was added to `scripts/src-test-files.json` for that run only (from a saved copy); the manifest was restored and is identical to HEAD, so **the chief registers `src/studio/worksheetTakeoffDrift.test.ts`**. Both proof-expiry checks on the committed result are in `expiry.txt`. Not run: the Q-02 smoke gate (90 screens).

## What I opened, and what I did not

Opened (final-run files): `browser/q07-fix-w4-fix/desktop-1280x800-n1-list-note.png` (the Current CSV entry with the red note and the panel's headline "1 disagreement found ... It also compares the priced worksheet with the takeoff."), `.../tablet-834x1112-n2-consistency-section.png` (the new section marked in red with the finding), `.../tablet-834x1112-n6-out-of-date-without-note.png` (newest Current with the note, the two Out of date without one), `browser/q07-fix-w4-fix-phone/phone-390x844-n1-list-note.png` and `.../phone-390x844-n2-consistency-section.png` (the 390x844 look: the note wraps and reads, the section reads; a look only), and the tip's `../2026-11-10-q07-fix-tip/browser/q07-fix-w4-tip/desktop-1280x800-n1-list-note.png` (the same screen on the tip: Current, no note, "Nothing found out of step"). I also opened the cannot-check captures (desktop N5 and tablet N4) and the desktop N3 capture from the re-run; they are not kept in the repository (the N3 capture shows the top of the page and I do not rely on it). **Not opened:** the other captures of the final runs, all break-run captures, and all ripple captures; they are filed in the screenshot library under Q/Q-07 (labels q07fix-fix, q07fix-phone, q07fix-tip, q07fix-break, q07fix-ripple) and deleted from the repository; for them I rely on the result files.

## How the work went (said plainly)

- Several of my own script edits lost regular-expression backslashes in shell here-documents (the known trap, three times in this work); each was caught by a run or by looking at the generated line and fixed with the Edit tool.
- My first N4 check anchored a sentence on the end of the headline paragraph, but the paragraph continues; the app's text was right and my check was wrong (fixed). My first N3 step clicked Update on the wrong screen; the first N5 capture showed the top of the page, not the note; both fixed, and the fix run repeated.
- The "no note for Out of date exports" rule was not visible in the first version of N3, because after Update the worksheet matches and no note appears at all; N6 (add an unlinked typed line so two earlier exports go Out of date, then export again while the worksheet is still behind) was added for that reason.
- The red run on the tip needed the whole clone on the tip: I committed everything, copied the harness (cmp identical) into an untracked folder, checked the tip out detached, started my own server, ran, stopped it by identity check and switched back. Nothing tracked was ever left dirty.
- The chief's trailer note: commits here use my session's own "Claude Sonnet 5.5" trailer, as agreed.

## Files

`README.md`, `tests/drift-red-before.tap.txt`, `browser/` (`q07-fix-w4.mjs`, the result `.json` and `.out.txt` of every run, `first-run/`, five captures), `breaks/` (runner, `breaks.out.txt`, `breaks.result.json`), `chains/` (`chain-fix.sh`, `chain-q07fix-gates.sh` and the fix chain's log), `probe-who-lists-after-commit.out.txt`, `gates.txt`, `expiry.txt`; `../2026-11-10-q07-fix-ripple/browser/` (the unchanged edit matrix and cited journeys with their results); `../2026-11-10-q07-fix-tip/browser/` (the tip run: identical harness copy, results, one capture). About 1.1 MB in all.
