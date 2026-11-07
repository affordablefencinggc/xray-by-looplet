# U-09 Useful validation and empty states: a typed-content journey across the main forms, unchanged harnesses re-run first (wk-b12, 2026-11-07)

Requirement: **U-09 Useful validation and empty states** - "User can recover from invalid input without losing edits."

Branch `feature/proof-u09-q12-1107` in my own clone `C:\repos\xray-engine-w-reprove`, started from integration `e44a114b6` (wave 100, merged first, no rebase). Proof only: no source file is changed or committed (every expected-red break is a one-line edit in place, restored byte for byte, never committed). The register is not edited; proposed wording is at the end. Synthetic fixtures only (an invented SVG, an invented five-line price sheet, two files that are not price sheets). Development server (port 8128) and headless Chromium 151 only, a fresh browser context per size and per case: desktop 1280x800 and tablet 834x1112 with real keystrokes, real clicks and the real file chooser; 390x844 and 820x1180 as look-only. No production, native or hardware claim. Jev review is pending and nothing here is an approval.

## Result in one paragraph

On the integration tip, at 1280x800 and 834x1112, the main forms I could reach recover from an invalid entry without losing what was typed: 35 checks per size pass with 0 browser errors, and 6 recorded gaps per size (gaps are deficiencies, never passes). After every refusal the journey checks that (1) the app says something in words and not schema text, (2) the sentence names the entry or says what to do, (3) every typed value is still in its box, (4) the SHA-256 of every IndexedDB and localStorage record is unchanged (a refusal wrote nothing), and (5) correcting the one bad value lets the work go on, with the expected result computed from what was typed. Four one-line breaks each fail only the checks I wrote down, at both sizes (but see the honest account of my predictions: three of the first predictions missed, and one of the corrected ones missed again). The two older U-09 harnesses were re-run unchanged first: both now fail, for reasons that are drift in the screens (not regressions of the validation), and their derived copies are kept with the exact diffs. The row's words "invalid input", "recover" and "without losing edits" are demonstrated for the forms listed below and not for every input in the app; "useful validation" is demonstrated where a sentence exists and is NOT demonstrated for three disabled buttons that give no reason, one refusal that appears far below the control, and one screen that shows a schema pattern. "Empty states" is demonstrated for five main screens and three lists and NOT for Design, which opens an empty editor with no first-step sentence.

## What the row's words demonstrate, word by word

| Words in the row | Demonstrated here | Not demonstrated here |
|---|---|---|
| "invalid input" | Takeoff Add item (pack size 0; a duplicate item name; waste 150), Estimate typed-rate line (all empty, quantity abc, rate -5), price import (a text file named .csv, a CSV with other columns, tax percent -5), project name (empty, 250 characters), backup name (empty), Scenarios quantity abc | Every other input in the app. Settings fields, calibration known distance, cost control, preliminaries and the Design inspector were only re-run through the 2026-10-27 walk (see the re-run table), not re-typed here. Waste 150 is stopped by the browser's own number-field check (the box has a maximum of 100), which draws a bubble a headless capture does not show: I read `validationMessage` from the field ("Value must be less than or equal to 100.") and say so. Negative waste and a negative pack size were not typed here (the 2026-10-22 package says the browser stops a negative pack size the same way) |
| "recover" | The corrected entry works in the same form without starting again: pack 0 then 6 adds the item and clears the form; abc then 12 and 85 adds the priced line at 1,020.00 (12 x 85, computed from what was typed); tax -5 then 10 reaches the review step with 5 rates; a long project name is limited to 200 and a corrected name is saved to the header | Recovery after a refusal that closes the form (none found) |
| "without losing edits" | Every typed value is still in its box after each refusal (values listed in the journey table); a half-typed typed-rate line survives a page reload (its draft is stored); a refusal wrote nothing (SHA-256 of every record, before and after) | Edits made in a form that was closed by something else (another window, a crash) are Q-12 and B-12 matters, not walked here |
| "Useful validation" | The sentence is in words and names the entry or what to do for each refusal above, except the gaps | Three disabled buttons give no reason (see gaps); the refused price file's sentence is below the fold; Scenarios shows a schema pattern |
| "empty states" | With nothing loaded, Drawings, Takeoff, Visualise, Estimate and Checks say what to do next; the empty Archived list, the empty Recycle bin and the empty backups list say so (the backups list also says what to do) | Design (no sentence, a gap); every empty list in the app (I walked three) |

## Unchanged harnesses first (nothing patched; results kept)

The two harnesses that already exist for this row were copied byte for byte (`cmp` identical) into `browser/` and run once on the tip.

| Harness | Result | What happened | Class |
|---|---|---|---|
| `browser/u09-validation-empty-states.mjs` (the 2026-10-22 harness, 10 captures) | FAIL at its first loop, `browser/u09-original-run1-FAIL-design-empty-state-moved.json` | "Design empty state says: Import a PDF, DXF or SVG plan to view its source here." The Design tab now opens the Architectural workspace (an empty editor), so the sentence the harness reads no longer exists there | drift in the screen, not a regression of validation |
| the same, derived copy with the Design line removed (`proof/growth/2026-11-07-u09-derived/browser/`, diff `DIFF-u09-original-from-unchanged.txt`) | FAIL at Estimate: "Estimate empty state says: Import a supplier sheet, check its columns and source, then save a named revision." | the Estimate screen now opens on the typed-rate form ("No priced lines yet", "Type a quantity and your own rate above"); the harness's price-import steps are not reached. I stopped: it is not repaired here because the typed journey re-covers every step (empty screens with today's wording, price import with tax -5, quantity, refused add) | drift, kept loud as "not unchanged" |
| `browser/validation-walk.mjs` (the 2026-10-27 harness, six areas, 86 checks, 12 captures) run once with all areas | FAIL at the preliminaries area: `validation-walk-run1-all-areas-FAIL-at-preliminaries.json` ("waiting for locator ... Preliminary tax percent") | the preliminaries form no longer preselects the tax basis (commit 9abca7a11), so the tax-percent box is not shown until a basis is chosen | drift (a deliberate form change) |
| the same, each area alone (`validation-walk-only-*.json`) | known distance PASS (26 checks), architect PASS (14), settings PASS (12), cost control PASS (14); preliminaries FAIL as above | 66 of the 86 checks re-pass unchanged on the tip | |
| the same, derived copy with two `selectOption("exclusive")` lines (`DIFF-validation-walk-from-unchanged.txt`) | PASS, 86 checks, 12 captures, `proof/growth/2026-11-07-u09-derived/browser/validation-walk.json` | same 86 checks as the 2026-10-27 green run | derived, not unchanged: the diff is two lines |

So the 2026-10-27 fixes (known distance naming the bad value, preliminaries and cost control sentences under the pressed button, Settings price sheet naming the line, the architect inspector sentence) all still work on the tip.

## The typed journey (`browser/u09-typed-journey.mjs`, result `browser/u09-typed-journey.json`)

Statuses: check = must hold; GAP = a deficiency this journey records and does not fix. Storage is measured with the Z-09 and I-13 technique (`browser/storage-lib.mjs` is a verbatim copy of `proof/growth/2026-11-06-i13-i14/browser/lib.mjs`): SHA-256 of every IndexedDB and localStorage record, UI-memory keys excluded. 35 checks per size, all pass, 0 browser errors, 8 captures per size.

| Area | Typed | Refusal sentence the person reads | Still typed | Wrote nothing | Corrected entry |
|---|---|---|---|---|---|
| Takeoff Add item | name "Keep this item name", pack 0 | "A length must be more than zero." (red text under the name, left of Add item) | name and pack kept | yes (empty diff) | pack 6 adds the item, form clears |
| Takeoff Add item, duplicate | the same name again | 'There is already an item called "Keep this item name".' (a "Not changed" notice with Dismiss; the path `accepted === false` guards) | name and pack kept | yes | a distinct name is added |
| Takeoff Add item, waste | waste 150 | the browser's own bubble, "Value must be less than or equal to 100." (read from the field, not captured) | everything kept, nothing added | n/a | waste 5 |
| Estimate typed-rate line | all empty | "Type what the line is, for example Walls." | (nothing typed) | | |
| Estimate typed-rate line | Posts, quantity abc, m, 85 | "The quantity must be a plain number such as 22.13 (up to 6 decimal places)." | all four kept; survive a reload | yes (no price-book or worksheet record) | 12 and 85 adds one line, 1,020.00 |
| Estimate typed-rate line | rate -5 | "The rate must be a plain number such as 85.50, with no thousands separator or letters." | kept | | |
| Price import, file | a text file named .csv | "Import blocked until these lines are corrected - Line 2: Column count does not match the header. - No rates have been saved." | | yes | |
| Price import, file | a CSV with the columns Name, Colour, Size | "Import blocked ... Line 2: Rate needs a non-negative decimal (up to 6 decimal places), with no currency symbol or thousands separators. No rates have been saved." | | yes | |
| Price import, fields | name, supplier, currency, source reference, tax percent -5 | "Tax percent must be a decimal from 0 to 100." | all five kept | | tax 10 reaches the review card "Create Typed price book - 5 rates" with the supplier and "(10%)" (the harness reads the middle dot as a bar) |
| Project name | empty; 250 characters | Save project name is disabled when empty (no reason, a gap); 250 characters are limited to 200 | 200 kept | | a corrected name is saved to the header |
| Backup name | empty | Save project backup is disabled (no reason, a gap) | | | a typed name enables Save and is kept |
| Empty screens | nothing loaded | Drawings, Takeoff, Visualise, Estimate, Checks each say what to do (phrases checked verbatim) | | | "Go to Drawings to open one" goes to Drawings |
| Empty lists | nothing stored | "No archived projects.", "The recycle bin is empty.", "No active backups yet. Save the current project or import a package." | | | |
| Scenarios | name, reason, source, a rate, quantity abc | see gap 4 | name and reason kept | | |

### Gaps recorded (GAP, never passes), the same 6 at both sizes

1. `backup-empty-name-gives-no-reason`: with an empty name Save project backup is disabled and nothing beside it says why.
2. `project-name-empty-gives-no-reason`: the same for Save project name.
3. `takeoff-empty-name-gives-no-reason`: the same for Add item with no item name.
4. `scenarios-bad-quantity-shows-schema-text-or-nothing`: abc is accepted into the scenario's draft line ("Adds abc x Typed rate: Posts ..."), and Add scenario then prints "Invalid string: must match pattern /^\d{1,10}(?:\.\d{1,6})?$/ Invalid input" (tablet capture `08-scenarios-bad-quantity.png`). This is the gap the 2026-10-27 package recorded and left (it expires E-11); it is unchanged.
5. `price-import-text-refusal-is-below-the-fold`: choosing a refused file prints the refusal with its top edge 1,519 px from the top of an 800 px window on desktop (1,574 px of 1,112 on tablet), measured right after the file is chosen, so the person sees an unchanged-looking screen and must scroll to learn why. Look-only: 2,359 px of 844 at 390x844 and 1,558 px of 1,180 at 820x1180.
6. `empty-design-has-no-first-step-sentence`: with nothing drawn, the visible paragraphs, notes and status text on Design are the header ("Design: Untitled architectural design", "0 walls, 0 openings, 1 levels"), "Active tool: Select" and filter notes; none starts with an instruction. The closest is the inspector hint "Select a wall, opening, roof or room to edit its dimensions." which presupposes objects. The evidence lists the sentences it read (`observed.sentencesRead`). Capture `02-empty-design.png`. **This check was a false pass twice before it worked**: the first version searched the whole page text for "Draw ... wall" and matched the tool buttons; the second read paragraphs only and matched "Add a wall, opening, slab or roof to begin the alteration schedule." inside a collapsed alteration schedule panel that nobody sees (found by `browser/probe/design-sentences.mjs`). It now counts visible text only. Every earlier green run therefore showed 5 gaps; the final run shows 6.

## Expected-red runs: predictions, what happened, and the honest account

Each break is one line edited in place, run at both sizes, then the file restored byte for byte (the result JSON records `restored: true`, and `git status --short -- src` was empty after each run). Predictions were committed before each run in `u09-typed-journey.mjs` (commits f7574511f, f758d991a and 7a4091822). After the four red runs I changed only the Design empty-state check of the harness (gap 6 above), which is on none of the red paths; the final green run (`u09-typed-journey.json`, source commit `43fd9ac5a`, source tree clean) used that version, the red JSONs record the commits they ran at.

| Break (file) | Prediction | Result | Notes |
|---|---|---|---|
| `refused-add-clears-the-form`: remove `if (accepted === false) return;` (TakeoffItemsView.tsx) | `takeoff-duplicate-name-refused-keeps-name` | RED AS EXPECTED, exactly that check, both sizes | `browser/u09-typed-journey-red-refused-add-clears-the-form.json`. First attempt named `takeoff-refused-add-keeps-name`, which the break does not touch (pack 0 is refused inside the form, never asking the store): 0 checks failed, UNEXPECTED, kept as `...-FIRST-ATTEMPT-prediction-missed.json` |
| `price-import-refusal-silent`: `{false && ...Import blocked` (PriceBookPanel.tsx) | `price-import-columns-says-why`, `price-import-text-says-why` | RED AS EXPECTED, exactly those two, both sizes | First attempt named `price-import-bad-file-says-why`, a check that does not exist: kept as FIRST-ATTEMPT |
| `typed-rate-refusal-silent`: `if (found) { return; }` (TypedRateForm.tsx) | `typed-rate-all-empty-says-what-is-missing`, `typed-rate-bad-quantity-says-what-to-do`, `typed-rate-negative-rate-names-the-rate` | RED AS EXPECTED, exactly those three, both sizes | the one break whose prediction was written blind and hit on its first run |
| `typed-rate-refusal-clears-quantity`: wipe the quantity on a refusal (TypedRateForm.tsx) | first: `typed-rate-bad-quantity-keeps-everything`; second (same list, after reading nothing new): the same | first: 0 failed, UNEXPECTED; second: UNEXPECTED, 5 checks failed per size | kept as `...-FIRST-ATTEMPT-...` and `...-SECOND-ATTEMPT-prediction-missed.json`. Cause: the form clears its own sentence whenever the draft changes (`useEffect` on the draft calls `setProblem("")`), so wiping the quantity also removes the sentence, and the wiped quantity carries into the reload, negative-rate and corrected-entry steps. The third prediction (five checks) was written AFTER reading that effect and AFTER seeing the second run: it is a description of the run, not a blind prediction. It matched: `browser/u09-typed-journey-red-typed-rate-refusal-clears-quantity.json` |

Net: 3 of 3 first predictions missed, 2 of the 3 second predictions hit, 1 missed again, and the blind prediction for the new break hit. I would not rely on "four breaks pass" as four independent confirmations; the typed-rate form's keeps-everything check is shown capable of failing only by a prediction written after the fact.

## Look-only at 390x844 and 820x1180 (`browser/phone-look.mjs`, `browser/phone-look.json`)

Plain viewports, not the multi-view-audit device frame: that frame cannot host this app headless (the `$_TSR` error recorded in my notes), so this is said as what it is. Look-only, synthetic data, fresh context per size, nothing asserted. First attempt left a dialog open and could not reach three screens: kept as `browser/phone-look-attempt1-dialog-left-open.json`.

- No sideways scroll at either size on any screen visited (`scrollWidth` equals `innerWidth`: 390 and 820).
- Takeoff refused add (pack 0): the sentence is inside the window at both sizes; the name and the pack 0 are kept. Capture `runs/phone-390x844/10-takeoff-refused-add.png` opened: the name box is partly under the sticky "Measurement tools" bar but readable.
- Typed-rate quantity abc: the sentence is inside the window and the quantity abc is kept; Add priced line is visible under it. `11-typed-rate-bad-quantity.png` opened.
- Price import refused file: the sentence is below the fold when the file is chosen (top 2,359 px at 390x844); the capture is scrolled to it. `12-price-import-refused-file.png` opened.
- Empty Recycle bin in the Project library: at 390x844 "The recycle bin is empty." is below the window (top 900 px, window 844 px) because the portable archive card and the New project row sit above it; the capture `09-empty-recycle-bin.png` shows the Recycle bin tab pressed and no sentence in view. At 820x1180 the sentence is in view.

## Captures

Opened and read in this session (every one cited; the final green run re-wrote desktop 04 and 07 and tablet 07, and those three were opened again): desktop `01-empty-takeoff`, `02-empty-design`, `03-empty-recycle-bin`, `04-takeoff-refused-add`, `05-typed-rate-bad-quantity`, `06-price-import-refused-file`, `07-price-import-review`, `08-scenarios-bad-quantity`; tablet 834x1112 `01`, `02`, `03`, `04`, `05`, `06`, `07`, `08`; phone and 820 as listed above (`phone-390x844` 09 to 12, `tablet-820x1180` 09 and 12). What I saw: 04 shows the red sentence beside the Add item button with the name and the pack kept; 05 shows the bold red sentence under the quantity with "Posts", "abc", "m" and "85" still in the boxes; 06 shows "Import blocked until these lines are corrected" as an alert card above a greyed Review import button; 07 (tablet) shows the review card "Create Typed price book | 5 rates" with the typed supplier and "tax excluded (10%)" (desktop 07 shows the 5 valid rates table and the Import price sheet tab; the review card is below that capture); 08 (tablet) shows the raw pattern text under Add scenario and the Quantity box empty while the draft line reads "Adds abc x ...". Desktop 08 does not show the sentence because it is below the capture. 02 shows the Design screen with an empty editor and no sentence.

## What I relied on without opening

- The Design inspector and the five other areas of the 2026-10-27 walk: I relied on the JSON (66 of 86 checks re-pass unchanged, 86 of 86 in the derived copy) and did not open the walk's 12 captures again.
- `typed-rate-corrected-entry-adds-the-line-with-the-computed-amount` relies on the page's own text containing "1,020.00" (computed in the harness from 12 x 85) and "Priced worksheet (1)"; I did not open a capture of the worksheet.
- The file-chooser based steps rely on Playwright's `setInputFiles` on the app's real input.

## What I could not verify

- The native number-field bubble (waste 150): a headless capture draws none. I read `validationMessage`. Negative waste and a negative pack size were not typed.
- Every input in the app. I walked the forms above plus the 2026-10-27 areas by re-run.
- Anything on a real phone or a native build, the multi-view-audit device frame, and any screen reader.
- Design-view empty text for a design that has been started and cleared.

## Register notes for the chief (not edited here)

- The U-09 row text lacks the 2026-10-27 update (commit `817da98f1`, `proof/growth/2026-10-27-ux-validation/README.md`): its "Known distance gap" sentence is outdated (the box now names the bad value), and the row does not mention Settings price sheets, cost control, preliminaries or the Design inspector sentences that package fixed.
- Proposed wording, U-09 stays partial: "Re-assessed 2026-11-07 (Jev review pending). Typed-content journey at 1280x800 and 834x1112, 35 checks per size: a refused number, an empty required field, an empty list and a refused import keep what was typed, say in words what to do and write nothing (SHA-256 of every record); the 2026-10-27 walk re-passes (66 of 86 unchanged, 86 of 86 with a two-line derived copy after the preliminaries tax basis change). Remaining: three disabled buttons give no reason, a refused price file's sentence is below the fold, Scenarios shows a schema pattern for quantity abc, Design with nothing drawn has no first-step sentence; not every input in the app has been walked."

## Owner questions (for the ROAD file; I do not decide them)

1. Disabled buttons with no reason: Save project backup (empty name), Save project name (empty), Add item (no item name). Should a one-line reason sit beside a disabled button, or is a disabled button enough? Files: `src/studio/ProjectBackups.tsx`, `src/studio/ProjectDetails.tsx`, `src/studio/TakeoffItemsView.tsx`. Ticked rows that list them in their last Code list (my lookup at e44a114b6, not `proof-expiry.mjs`): ProjectBackups.tsx B-10; ProjectDetails.tsx none; TakeoffItemsView.tsx T-03, T-06, T-10, T-11, T-13, T-15. I would send the exact command output with a GO request.
2. Price import: the refusal sentence appears far below the control when a refused file is chosen (1,519 px from the top on desktop). May the card scroll the sentence into view, or move it above the field list? `src/studio/pricing/PriceBookPanel.tsx` is listed by twelve ticked rows (E-01, E-02, E-03, E-04, E-05, E-07, E-10, E-11, E-12, E-13, E-14, E-15), so this is expensive; I have not checked whether a route that avoids that file exists.
3. Scenarios quantity abc shows a schema pattern (carried over from 2026-10-27). May `ScenariosSection.tsx` change (it expires E-11)? The test I would write first: abc, -3 and 1e9 refused at Add line to scenario with a sentence naming the Quantity box, the draft untouched.
4. Design with nothing drawn opens an empty editor with no sentence about what to do first (the Drawings screen points to Design). Do you want one first-step sentence on Design when it is empty?

## Expiry

`node scripts/proof-expiry.mjs --register` on the committed tip `23255c663` (proof folders only differ from integration `e44a114b6`; `git diff --name-only e44a114b6 HEAD` lists nothing outside `proof/growth/2026-11-07-u09-*`, `-q12-*` and the derived folder): "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale" and "75 ticked rows outside the pricing-rows package: 75 current, 0 expired". Full output: `proof/growth/2026-11-07-u09-validation-empty-states/logs/proof-expiry-register-at-23255c663.log`. Expiring rows: NONE.

Pin: Code commit `e44a114b697a298a1af701c48a3e2aaae7a2e85f`. Code: `src/studio/TakeoffItemsView.tsx`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/pricing/TypedRateForm.tsx`; `src/studio/pricing/PriceBookPanel.tsx`; `src/studio/pricing/ScenariosSection.tsx`; `src/studio/ProjectDetails.tsx`; `src/studio/ProjectBackups.tsx`; `src/studio/CalibrationPanel.tsx`. Re-proof: proof/growth/2026-11-07-u09-validation-empty-states/README.md.
