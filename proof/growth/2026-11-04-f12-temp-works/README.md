# F-12 Temporary works and lift planning: the rules and the calculation-package states in a browser, pinned to the tip (wk-f12, 2026-11-04)

Requirement: **F-12 Temporary works and lift planning** - "Reviewed configuration links to checked calculation package."

Earlier proof this builds on: `proof/growth/2026-10-29-field-F-12/README.md`. Its browser journey (6 checks, `f12-calc-package.mjs`) showed one item going
from "needs review" to "confirmed current". It was pinned to `f5e41961`, before many construction commits (file read-back, punch list, daily
reports and others). This package runs that harness again unchanged on the current tip, then adds what it did not read from a page: the rules in
`temporaryWorksAndLifts.ts` (checker equal to the designer, approval after first use, a lift over capacity, one beyond the load chart) and the
package states (older evidence, changed file, removed entry, no package), a reload that keeps every link, and a self-walk.

No application source was changed (`src/**` clean before, during the green run and after every expected-red run; blob hashes of the four edited
files compared with `HEAD` after the last run: identical).

## What I ran

All in my own clone `C:/repos/xray-engine-w-services`, branch `feature/proof-f12-1104` from the integration tip
`e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`, dev server `vite dev` on 127.0.0.1:8121 from that clone (started and stopped by me, identity checked by
PID and creation time before stopping), installed Chrome driven headless by Playwright, a fresh on-disk profile per run, desktop 1280x800 and
tablet 834x1112, locator clicks (trusted mouse events), typing and native select choice. Nothing was installed.

1. `browser/f12-calc-package-baseline.mjs`: an unchanged copy (`cmp` identical) of `proof/growth/2026-10-29-field-F-12/browser/f12-calc-package.mjs`.
   Run on the tip: **PASS, 6 checks at each size**, 0 browser errors, `source.srcChanges` empty, `source.commit` `e2de7e43...` (`browser/baseline.json`,
   captures `runs-baseline/`, 12 files). So the older journey still holds after the later construction commits.
2. `browser/f12-temp-works.mjs`: the extended journey (29 checks per size), green and `--expect-red=<variant>`. Checks are soft (a failed check is
   recorded and the journey goes on) and each reads page text or stored state. Both sizes run in parallel in separate browser contexts.
3. **Green** (`node f12-temp-works.mjs http://127.0.0.1:8121/ green`): `browser/green.json`, captures `runs-green/` (30 files).
4. **Expected red**, fourteen named breaks, each applied to the source for one run of both sizes and then restored. The harness refuses to start if
   `git status` shows any change outside this folder, applies the break (each target text must occur exactly once, `--check-breaks` verifies this
   without changing anything), runs both sizes, restores each edited file from the bytes it read first and compares SHA-256 plus
   `git diff --stat -- src` empty. Each evidence JSON keeps the diff while broken.

Two false starts, both mine, recorded here: the first extended run failed `huge-values-handled` because my assertion expected "None linked" for an
item I had linked to TW-1's package (harness fixed, nothing in the app); and the first pass of the fourteen red runs left three variants
"not confirmed" (`over-capacity-silent`, `load-chart-ignored`, `link-dropped-on-save`) because my predicted lists of red checks missed checks that go red
by construction (see the table). I corrected the lists, changed one capture's framing (05) and then re-ran the green run and all fourteen red runs on the
final harness file. Everything reported below is from that final pass; `harness.sha256` is `6b1b4022fb6b...` in all fifteen evidence files.

### The journey (per size)

- Five synthetic calculation packages (SVG files written by the harness, imported through the app's own import function) are added under Project >
  Supporting documents as Engineering reports and set to: TW-1 Confirmed current, TW-2 Needs review, TW-3 Operator-marked older evidence, TW-4
  Confirmed current, TW-5 Confirmed current. The register's SHA-256 for each equals the SHA-256 of the bytes written (`synthetic-packages-registered`).
- Construction worksheet, seven temporary works items, each linked by choosing its package from the list (`items-linked-by-choice`: the list reads
  "Not linked" and the five "title - file (state)" options, the note says "among the 5 documents"):

  | Item | Designer / checker | Approved / first used | Package |
  |---|---|---|---|
  | TW-1 | Designer / Checker | 2026-10-18 / 2026-10-20 | TW-1 (confirmed) |
  | TW-2 | Designer / Designer | 2026-10-18 / 2026-10-20 | TW-2 (needs review) |
  | TW-3 | Designer / Checker | 2026-10-25 / 2026-10-20 | TW-3 (older evidence) |
  | TW-4 | Designer / Checker | 2026-10-20 / 2026-10-20 | TW-4 (confirmed; its file is altered later) |
  | TW-5 | Designer / Checker | 2026-10-18 / 2026-10-20 | TW-5 (confirmed; its entry is removed later) |
  | TW-6 | Designer / Checker | approver Engineer, no date / 2026-10-20 | not linked |
  | TW-7 | Designer / none | none / 2026-10-20 | not linked |

  One crane C-1 with a three-point chart (10 m 8000 kg, 15 m 5000 kg, 20 m 3000 kg) and four lifts: L1 at 15 m with load 4999.8 + rigging 0.1 + hook block
  0.1 (exactly 5000 kg in grams; as floating-point numbers it is 5000.000000000001), L2 at 20 m 2800 + 150.5 + 100 = 3050.5 kg, L3 at 12 m 4000 + 100 + 50 =
  4150 kg (12 m lies between 10 m and 15 m), L4 at 25 m 500 kg (beyond the last radius).
- **Calculate.** Words the app printed, read from the page (the harness compares each exactly):
  - Package table: TW-1 "Confirmed current / Checked: confirmed current, file unchanged"; TW-2 "Needs review / Not yet confirmed"; TW-3 "Older evidence /
    Older evidence"; TW-6 and TW-7 "None linked / - / Not linked".
  - Package findings: "Temporary works item TW-2 relies on TW-2 formwork calculations, which is not yet confirmed as current in the project's supporting documents."
    "... TW-3 relies on TW-3 scaffold calculations, which is marked as older evidence in the project's supporting documents." "... TW-6 has no calculation package
    linked from the project's supporting documents." (and TW-7). Nothing is reported for TW-1.
  - Rule findings: "Temporary works item TW-2 has no checker, or the checker is the same person as the designer." (also TW-7, which has no checker); "...TW-3 was
    approved on 2026-10-25, after it was first relied on (2026-10-20)."; "...TW-6 has an approval with the approver or the date missing."; "...TW-7 has no
    approval recorded." TW-4, approved on the very day of first use, is not reported; nor are TW-1 and TW-5 (approved before use).
  - Lifts: L1 "5000 / 5000 / 100% / Yes" and nothing reported (exact grams: at capacity is within); L2 "3050.5 / 3000 / 101.7% / No" and "Lift L2 has a hook load
    of 3050.5 kg, over the 3000 kg the chart gives."; L3 "4150 / 5000 / 83% / Yes" (read at the 15 m figure: not 8000 at 10 m, not an interpolated 6800); L4
    "500 / Unknown / Unknown / Unknown" and "Lift L4 is at 25 m, beyond the last radius on the crane's load chart. No capacity is assumed."
  - The note under the result says "Nothing here reads or checks the calculations themselves." and that a package counts as checked "only when the operator has
    confirmed it current there and the file still has the fingerprint it was registered with". The register state behind TW-1's Checked is read from the store.
- The operator confirms TW-2's package in the register (Project > Supporting documents > Review state > Save). Nothing retyped, the file is the same file
  (its fingerprint unchanged). Calculate: TW-2 "Confirmed current / Checked: confirmed current, file unchanged", the not-yet-confirmed finding gone, TW-1 and
  TW-3 unchanged (`confirming-flips-status-only`); and TW-2 is still reported for a checker who is the designer (`confirming-does-not-clear-checker-finding`):
  a checked package does not make the item independently checked.
- **File changed.** The last byte of TW-4's stored file is flipped in the browser's own IndexedDB (`xray-plan-content-v1`); the register's fingerprint and the
  project's own metadata keep the original (`stored-file-changed-register-unchanged`: stored SHA-256 before `1471f0f447035b00...` equals the registered one, after
  `6d34ff776adef499...`). Reload, open the worksheet, Calculate: TW-4 "Confirmed current / File changed" and "Temporary works item TW-4 relies on TW-4 shoring
  calculations, but the file in the project no longer matches the fingerprint recorded when it was registered."; TW-1 still Checked (`changed-file-reported`).
- **Entry removed.** TW-5's entry is removed in Project > Supporting documents (Remove document), nothing retyped. The register holds four entries; the saved
  draft still names the removed entry; TW-5's select shows "A package no longer in the project"; the note says "among the 4 documents"; the table says
  "None linked / - / No longer in the project" and the finding reads "Temporary works item TW-5 was linked to a calculation package that is no longer in the
  project's supporting documents." (`removed-entry-reported`).
- **Reload.** The saved draft (localStorage, read directly) holds every item's package link before and after; the seven selects show the same values and
  labels; a fresh Calculate gives the same package rows, findings and lifts (`link-survives-reload`).

## Results

| Run | desktop 1280x800 | tablet 834x1112 | Browser errors | Source after |
|---|---|---|---|---|
| Baseline (unchanged earlier harness) | PASS 6/6 | PASS 6/6 | 0 | clean |
| **Green** `browser/green.json` | **PASS 29/29** | **PASS 29/29** | 0 | `source.changes` and `changesAfterRun` empty |

`source.commit` of the green run: `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`. `observedWarnings` has four entries (two per size), all in the duplicate step: see
Observations.

Expected-red runs (`browser/expect-red-<variant>.json`), one deliberate break each, both sizes. "Red" is the number of checks that failed out of 29; the
failed set equals the listed set at both sizes, no other check failed, every run reports `EXPECTED-RED-CONFIRMED`, restored byte for byte, 0 browser errors:

| Variant | The one deliberate break | Checks that went red (both sizes) |
|---|---|---|
| `checker-equals-designer` | `temporaryWorksAndLifts.ts`: the rule reports only a blank checker, not a checker who is the designer | `checker-equal-to-designer-reported`, `confirming-does-not-clear-checker-finding` (2) |
| `approval-after-use-allowed` | `temporaryWorksAndLifts.ts`: an approval dated after first use is never reported | `approval-after-first-use-reported` (1) |
| `approval-on-day-of-use-reported` | same line, `>` becomes `>=`: an approval on the day of first use is reported | `approval-on-day-of-use-not-reported` (1) |
| `older-package-as-unconfirmed` | `constructionForm.ts`: the "older evidence" status line is skipped, so it falls through to "not yet confirmed" | `package-older-reported` (1) |
| `unconfirmed-counts-as-checked` | `constructionForm.ts`: the review-state test is removed (the original F-12 expected-red) | `package-not-yet-confirmed-reported` (1) |
| `changed-file-ignored-by-form` | `constructionForm.ts` (layer 1): the form no longer looks at whether the file still matches | `changed-file-reported` (1) |
| `changed-file-not-read-back` | `projectRecords.ts` (layer 2): the bytes read back are hashed but never compared with the registered fingerprint | `changed-file-reported` (1) |
| `removed-entry-counts-as-checked` | `constructionForm.ts`: an item linked to a removed entry is shown as checked with no finding | `removed-entry-reported` (1) |
| `over-capacity-silent` | `temporaryWorksAndLifts.ts`: the over-capacity finding is never raised (the table's Within capacity column is computed on another line and is left alone) | `lift-over-capacity-sentence`, `huge-values-handled` (2; the second asserts the 3,000,000,000 kg lift's sentence) |
| `load-chart-ignored` | `temporaryWorksAndLifts.ts`: the chart capacity is multiplied by 1000 before the comparison (finding, flag and percentage all follow) | `lift-at-capacity-is-within`, `lift-over-capacity-sentence`, `lift-over-capacity-table-row`, `lift-capacity-read-at-next-tabulated-radius`, `huge-values-handled` (5) |
| `capacity-read-at-or-below` | `temporaryWorksAndLifts.ts`: capacity read at the last tabulated radius at or below the lift instead of the first at or beyond it | `lift-capacity-read-at-next-tabulated-radius`, `lift-beyond-chart-reported` (2) |
| `beyond-chart-uses-last-point` | `temporaryWorksAndLifts.ts`: a lift beyond the chart gets the last tabulated capacity | `lift-beyond-chart-reported` (1) |
| `hook-load-float-sum` | `temporaryWorksAndLifts.ts`: the hook load is added as floating-point numbers, at all three places it is used (shown hook load, comparison, Within capacity flag) | `lift-at-capacity-is-within` (1) |
| `link-dropped-on-save` | `draftStorage.ts`: the saved worksheet draft drops each item's package link | `changed-file-reported`, `removed-entry-reported`, `link-survives-reload`, `huge-values-survive-reload` (4; see below) |

Why one break was not enough in some rows (the F-05 worker's lesson):

- **Lifts.** The finding sentence, the table row and the within-capacity flag come from different statements. `over-capacity-silent` leaves the table
  saying "No" (the table-row check stays green, which proves the two are read separately); `load-chart-ignored` and `hook-load-float-sum` change the shared
  figure, and the latter had to be broken at three places (the shown hook load, the comparison and the flag) to show a coherent wrong answer
  (5000.000000000001 kg, "over the 5000 kg", "No"). In the two variants that silence or ignore the over-capacity comparison, `huge-values-handled` is red as well, by
  construction, because it also asserts the huge lift's over-capacity sentence.
- **Changed file.** Two layers decide it: `projectRecords.ts` reads the file back and compares its hash, `constructionForm.ts` acts on the result. Breaking either
  alone makes TW-4 read "Checked" with no finding; neither masks the other, because the form sees only `fileMatches`.
- **Link kept across a reload.** The file-change step has to reload the page (the read-back runs when the worksheet opens), so with the link dropped on save
  every check that needs a link after that first reload goes red (`changed-file-reported`, `removed-entry-reported`, `huge-values-survive-reload`), together
  with `link-survives-reload`. They are real consequences of one lost link, not four faults.

## What I read myself

I opened each of these captures and read them (not just the JSON). Desktop is 1280x800, tablet 834x1112. Each capture is at both sizes.

Green, `runs-green/<size>/`, all 15 at both sizes (30 files):

- `01-register.png`: Project > Supporting documents. TW-2 "Needs review" (pill and Review state select), the next entry TW-3 "Operator-marked older evidence";
  "Source hash matches this register entry" under each. Tablet shows both entries stacked in the dialog.
- `02-items-linked.png`: Temporary works item 3 (TW-3, Designer, Checker, Engineer, approval date 2026-10-25, first used 2026-10-20) and its package chosen
  from the list (desktop select text is cut off at the right edge of the select: "TW-3 scaffold calculations - Synth"; tablet shows the whole option "... (older evidence)").
- `03-rules-and-lifts.png`: the lifts table (L1 5000/5000/100%/Yes, L2 3050.5/3000/101.7%/No, L3 4150/5000/83%/Yes, L4 500/Unknown x3), the seven findings
  (TW-2 checker, TW-3 after first use, TW-6 approval, TW-7 checker, TW-7 no approval, L2 over, L4 beyond) and the top of the package table. Tablet shows the
  whole result on one screen.
- `04-package-states.png`: the package table (TW-1 Checked, TW-2 Not yet confirmed, TW-3 Older evidence, TW-4 and TW-5 Checked, TW-6 and TW-7 Not linked) and the
  four package findings. The "Item" column is narrow and wraps ids ("TW-" over "1") at both sizes.
- `05-tw2-confirmed.png`: starts at the findings list: TW-2's checker sentence is still there, and the table row for TW-2 now reads Confirmed current / Checked.
- `06-file-changed.png`: TW-4 "Confirmed current / File changed", and the sentence "...but the file in the project no longer matches the fingerprint recorded when it was registered."
- `07-entry-removed-link.png`: Temporary works item 5 with the select showing "A package no longer in the project".
- `08-entry-removed.png`: TW-5 "None linked / - / No longer in the project" and its sentence; TW-4 still File changed.
- `09-after-reload.png`: the same table and findings as 08. It is byte-identical to 08 at both sizes (same SHA-256), as it should be; the reload evidence is the
  stored-draft and control reads in `green.json` (`link-survives-reload`), not this picture.
- `10-empty-refused.png`: the alert "Temporary works item 8 id: enter the identifier." under the Calculate button; no result block.
- `11-duplicate.png`: the findings list now includes "Temporary works item TW-1 is listed more than once. Only the first entry is counted."
- `12-duplicate-package-rows.png`: the package table lists TW-1 twice (the second row is the eighth item), see Observations.
- `13-huge.png`: lift L5 "3000000000 / 8000 / 37500000% / No"; the 2000-character item id printed in the findings, wrapped inside the box at both sizes.
- `14-limits-refused.png`: the alert "Lift 5 load: enter an explicit decimal value." (the last of three refusals; the other two are read from the page by the harness).
- `15-over-limit-refused.png`: an alert holding raw JSON ("too_big", "maximum": 2000, path "twItems", 7, "description") with a "Download unsaved inputs" button.

Expected red, the capture at the failing step, both sizes (30 files, one folder per variant, `runs-expect-red-<variant>/<size>/`), each read:

- `checker-equals-designer`: `03` and `05`: the findings list has no TW-2 checker sentence (TW-7's is still there), before and after TW-2's package is confirmed.
- `approval-after-use-allowed` `03`: no TW-3 "approved on 2026-10-25, after it was first relied on" sentence.
- `approval-on-day-of-use-reported` `03`: a new sentence "TW-4 was approved on 2026-10-20, after it was first relied on (2026-10-20)".
- `older-package-as-unconfirmed` `04`: TW-3 reads "Older evidence / Not yet confirmed" and the finding says "not yet confirmed" instead of "older evidence".
- `unconfirmed-counts-as-checked` `04`: TW-2 reads "Needs review / Checked: confirmed current, file unchanged" and its finding is gone.
- `changed-file-ignored-by-form` `06` and `changed-file-not-read-back` `06` (the two look the same): TW-4 reads "Checked: confirmed current, file unchanged" although its stored file was altered, and its sentence is missing.
- `removed-entry-counts-as-checked` `08`: TW-5 reads "None linked / - / Checked: confirmed current, file unchanged" and its removed-entry sentence is missing.
- `over-capacity-silent` `03`: L2 still says "No" in the table, but its "hook load of 3050.5 kg, over the 3000 kg" sentence is missing.
- `load-chart-ignored` `03`: Used "0.1%" and Within capacity "Yes" for L1, L2 and L3, no L2 sentence.
- `capacity-read-at-or-below` `03`: L3 reads capacity 8000 and 51.9%; L4 reads capacity 3000, 16.7% and "Yes", and the beyond-the-chart sentence is missing.
- `beyond-chart-uses-last-point` `03`: L4 reads capacity 3000, 16.7% and "Yes", no beyond-the-chart sentence (L3 still 83%).
- `hook-load-float-sum` `03`: L1 reads "5000.000000000001 / 5000 / 100% / No" and "Lift L1 has a hook load of 5000.000000000001 kg, over the 5000 kg the chart gives."
- `link-dropped-on-save` `09`: after the reload all seven rows read "None linked / - / Not linked" with seven "has no calculation package linked" sentences.

Not opened, and not relied on: the 12 baseline captures in `runs-baseline/` (the green run repeats that journey's first-to-last steps at both sizes and its checks
read the same text), and the red-run captures I removed from the folder after the runs (390 of them: every other step of each variant's journey, which matches the
green journey up to the failing step). Their names and SHA-256 are still listed under `runs[].screenshots` in each `expect-red-<variant>.json`.

## What I relied on

- The page text and stored state the harness reads, recorded per check in `browser/green.json` (table cells, sentences, the select values and labels, the saved
  draft, the register entries with their fingerprints, the stored file hashes). The captures show the same things; no check is a picture alone.
- The application's own rules in `temporaryWorksAndLifts.ts` and the construction form, which I read and did not change. `constructionIssueText.ts` for the exact
  sentences.
- `git status`/`git diff`, SHA-256 of each edited file before and after each break, and `git hash-object` against `HEAD` for the four files at the end.
- Unit tests as a side check, not part of the harness: `node --experimental-strip-types --test` on `constructionTempWorksForm.test.ts` and
  `temporaryWorksAndLifts.test.ts`: 23 tests, 23 pass, 0 fail (on the clean tree, after the last red run).

## Limits

- "Checked" is an operator's register state plus an unchanged stored file. Nothing reads, parses or checks the calculation in the package (the fixtures are
  two lines of text in an SVG), and nothing proves who confirmed it (no sign-in). The result says so itself.
- The configuration is the typed item (names, dates) and the typed chart; it is not drawn or modelled. Lifts compare typed chart figures; this is not a lift plan or
  an engineering check. No standard is encoded.
- The file states exercised are "changed" (bytes altered in this browser's storage, register and metadata unchanged). The states "missing" (bytes gone: the sentence
  "whose file is not in this device's storage"), "unchecked" (not yet read back), and a metadata fingerprint that differs from the register's are code paths in
  `projectRecords.ts` and `constructionIssueText.ts` that this journey did not drive. The row's own words ask for "a changed file".
- Headless installed Chrome driven by Playwright at two sizes only (desktop 1280x800 and tablet 834x1112). No phone, no other browser, no real touch hardware, no
  native or hardware claim.
- Synthetic data only: five synthetic SVG packages, made-up names (Designer, Checker, Engineer), a synthetic crane and chart. Proof text is ASCII.
- The file alteration is made by writing to this browser's IndexedDB, as an earlier package did (`proof/growth/2026-10-29-field-review-fixes`); it stands for another
  program or a failing disk changing the stored bytes, not for a user action in the app.
- Jev review is pending and no qualified review has been done; no production claim.

## Self-walk (empty, duplicate, huge, reload)

- **Empty.** A new item with only a package chosen is refused one blank at a time, in words: "Temporary works item 8 id: enter the identifier.", then
  "...description: enter the identifier.", "...designed by: enter the identifier.", "...first use date: enter the date as YYYY-MM-DD." (`empty-item-refused-in-words`); no result
  block is shown with any of the four (read from the page). Items TW-6 and TW-7 in the main journey are the half-filled cases (approval without a date, nothing at all).
- **Duplicate.** An eighth item named TW-1: "Temporary works item TW-1 is listed more than once. Only the first entry is counted." exactly once (`duplicate-item-reported`).
- **Huge.** An item id and a description of 2000 characters (the field limit), saved whole, and a lift of three masses of 1,000,000,000 kg: "3000000000 / 8000 /
  37500000% / No" and its sentence; the page is no wider than the window (1280 and 834 px) and the package table scrolls inside its own box (17155 px of content in a
  496 px or 726 px box) (`huge-values-handled`). Past the limits: 1000000000.001 "value is outside the supported numeric range.", 5000.0001 "enter at most 3 decimal
  places." and "abc" "enter an explicit decimal value.", each as "Lift 5 load: ...", and putting the figure back restores the same result (`values-past-the-limits-refused`).
  One character more than the 2000-character field limit (2001): the host alert (raw JSON, see Observations) with "Download unsaved inputs", the worksheet locked,
  the saved description left at 2000 characters; after a reload the last saved draft is back, whole and editable (`over-limit-text-refused-not-saved`).
- **Reload.** Four reloads in the journey: after the file alteration (read-back), after the entry removal (`link-survives-reload`: saved links, controls and result
  the same), after the huge values (`huge-values-survive-reload`: the same result, huge item and lift saved) and after the over-limit text. The red variant
  `link-dropped-on-save` shows the reload check does catch a lost link.

## Defects and observations (none fixed; none makes the row's acceptance false)

1. **Duplicate item id: the package table repeats the id and React warns.** With two items named TW-1 the engine finding says only the first entry is counted, yet the
   "Each temporary works item and the calculation package it relies on" table lists the second item as its own row (capture 12), and the browser console shows
   React's "Encountered two children with the same key ... TW-1" error twice per size (dev build). `ConstructionDraftResult.tsx` line 162, `<tr key={row.itemId} ...>`.
   React says behaviour with duplicate keys is unsupported (rows can be duplicated or omitted on an update). The harness records these under `observedWarnings` only
   while the duplicate is on screen; any other console error fails the run (none occurred).
2. **Over-limit text alert is raw JSON and locks the whole worksheet until a reload** (capture 15): the same host-level behaviour F-05's package recorded
   (`IndustryDraftHost.tsx`).
3. **"Checked" sits beside items that are not independently checked.** TW-2, whose checker is its designer, reads "Checked: confirmed current, file unchanged" in the
   package table, with the checker finding in a different list above it. The rows are separate by design (this is the point of `confirming-does-not-clear-checker-finding`),
   but a reader could take "Checked" for the item.
4. **The "Item" column wraps ids** ("TW-" over "1") at both sizes (captures 03, 04), and the desktop select for the package is cut off at its right edge. Cosmetic.

## Proposed register wording (for the chief)

The whole acceptance sentence is demonstrated in a browser at desktop 1280x800 and tablet 834x1112 on one journey pinned to
`e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`: an item links to its calculation package by choosing it from the project's supporting documents; the package counts as checked
only when confirmed current there and its file still has the registered fingerprint; no package, one not yet confirmed, one marked older, a changed file and a removed entry
are each reported in a sentence and in the table; a checker equal to the designer (or none), an approval after first use (but not on the day), a half-recorded and a missing
approval are reported; a hook load exactly at the chart capacity is within it (exact grams), one over it is reported, one between two tabulated radii is read at the next radius (never
interpolated) and one beyond the last radius is given no capacity; every link survives a reload. 29 of 29 checks at each size, green; fourteen expected-red runs (one deliberate
break each) fail exactly the named checks at both sizes and the source was restored byte for byte.

Suggested text to append to the row after the 2026-10-29 update (state stays the chief's call):

> Update 2026-11-04 (wk-f12): the 2026-10-29 journey re-run unchanged on the integration tip (PASS, 6 checks per size), then one extended journey at desktop 1280x800 and
> tablet 834x1112, headless Chrome, real events, 0 browser errors, 29/29 checks per size: seven items linked by choice to five synthetic packages; checked, not yet
> confirmed, older evidence, not linked, file changed (stored bytes altered, register unchanged) and entry removed each reported in words; the operator confirming a package
> flips only its status and leaves the item's checker finding; checker equal to the designer or missing, approval after first use (not on the day), half or no approval reported;
> lifts: at capacity within (exact grams), over capacity, read at the next tabulated radius (not interpolated), beyond the chart given no capacity; links kept across reloads; empty,
> duplicate, huge and over-limit inputs handled in words. Fourteen expected-red runs (one deliberate break each) turn exactly the named checks red at both sizes. Remaining:
> "Checked" is an operator's register state plus an unchanged stored file (nothing reads the calculation, no sign-in); the configuration is typed, not drawn; the file states
> missing and unchecked were not driven; two sizes in headless Chrome only; no standard is encoded, no qualified review has been done and Jev review is pending; no production,
> native or hardware claim. Observation, not fixed: a duplicate item id repeats its row in the package table and React warns about the repeated key (dev build). Code commit
> `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`. Proof: `proof/growth/2026-11-04-f12-temp-works/README.md`.

The remaining boundary is therefore not a missing demonstration of the sentence but the claim limits above (an operator's register state, typed configuration, two sizes in one
headless browser, Jev review pending). I would not move the row beyond what the chief decides for the other partial rows on those grounds.

## Files

- `browser/f12-calc-package-baseline.mjs`, `browser/baseline.json`, `runs-baseline/` (12 captures): the unchanged earlier journey, green on the tip.
- `browser/f12-temp-works.mjs`: the extended journey, green and `--expect-red=<variant>` (`--check-breaks` lists and verifies the fourteen break targets).
- `browser/green.json`, `runs-green/` (30 captures). After the runs I re-wrote the evidence JSON files once so the proof text is ASCII: the only non-ASCII character in
  them was an em dash inside React's warning text under `observedWarnings`, now the escape `—`; the data is otherwise untouched (parsed and re-checked, `result` and the check lists unchanged).
- `browser/expect-red-<variant>.json` (14) and `runs-expect-red-<variant>/` (the failing-step captures only, 30 files in all).
- Screenshots were also filed in `C:/Users/danie/Pictures/xray/xray/F/F-12/2026-11-04/` with `shot-filer.mjs` (duplicates by SHA-256 skipped). Red-run files carry the variant
  in the name (`temp-works-<variant>-<size>-red-...`); the first filing pass used one label for all fourteen and the names collided, so the few red files named without a variant
  there hold whichever variant was filed last and are not the reference copies.

Pin: Code commit `e2de7e4386cdd7f14cbc4d70ecb681ff556b5a80`. Code: `src/studio/industries/construction/temporaryWorksAndLifts.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/draftStorage.ts`; `src/studio/industries/construction/constructionTempWorksForm.test.ts`. Re-proof: proof/growth/2026-11-04-f12-temp-works/README.md.
