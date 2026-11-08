# U-11 Per-user preferences and units: the unchanged units harnesses re-run, then one project flipped between metric and imperial with every record hashed (wk-b12, 2026-11-08)

Requirement: **U-11 Per-user preferences and units** - "Preference changes do not reinterpret existing geometry."

Branch `feature/proof-u11-u13-1108` in my own clone `C:\repos\xray-engine-w-reprove`, started from integration `fdddc307e` (wave 103, merged first, no rebase); the chief's later tips were merged before the final runs, no rebase (`213239c91`, then `38132d620` (wave 119), then `79c416509` (wave 123)). Those merges brought only the register, the coverage pages, `src/studio/architect/` (conversion report, parameters, transforms), `src/studio/industries/electrical/` (circuit rename, single-line diagram, result panel), `src/studio/industries/construction/` (inspection test plan, hold order) and their tests: none of them is a file my harnesses read, said here because the chief asked. The final green runs were made with `38132d620` merged; the last merge (`79c416509`) came after them. Proof only: no source file is changed or committed (every expected-red break is a one-line edit in place, restored byte for byte, never committed). The register is not edited; notes and proposed wording are at the end. Synthetic fixtures only (the synthetic two-sheet PDF fixture of the earlier units packages, invented items and rates). Development server (port 8128) and headless Chromium 151 only, a fresh browser context per size and per case: desktop 1280x800 and tablet 834x1112 with real file chooser, real pointer picks on the drawing and real typing; 390x844 and 820x1180 as look-only. No production, native or hardware claim. Jev review is pending and nothing here is an approval.

## Result in one paragraph

On the integration tip, with one project that holds a calibrated drawing, a traced run, a takeoff item with a pack size and a typed Estimate line, flipping the unit choice between Metric and Imperial writes exactly one record (the preference, `xray:unit-system:v1`, added when Imperial is chosen and removed when Metric is chosen) and changes no project record by a single byte: the SHA-256 of every IndexedDB and localStorage record is the same before and after each flip, after three further round trips, after a reload and and after another window of the same browser changes the stored choice and the open window follows it without a reload. What is shown follows the choice (the run reads 13' 1 1/2" and the pack 19' 8 1/4" in imperial, 4.00 m and 6 in metric; a line saved per metre reads per foot and keeps its amount), what is typed in imperial is saved in metres with exact arithmetic (a pack of 20' 6" is kept as 6.248 m, a line of 20 ft at 12.50 per ft as 6.096 m at 41.010499 per m, both read back in metric digit for digit), a refused imperial entry says why and keeps its text and writes nothing, and the Takeoff summary CSV downloaded in the two systems is byte for byte the same file. 33 checks per size pass with 0 browser errors (final green on the merged tip, source tree clean at `766bb650e`); one GAP is recorded (the Units panel forgets "holds for this visit only" when Settings is reopened). The four older units harnesses and the older preference harness were re-run unchanged first: all pass, no drift. The sentence is demonstrated for the Takeoff, Estimate and calibration surfaces and for the stored record; it is NOT demonstrated for Design, Visualise, Checks, the priced worksheet exports and sheet PDFs, which do not follow the choice at all (the register's own Remaining line), and "per-user" still means per browser profile.

## What the row's words demonstrate

| Words in the row | Demonstrated here | Not demonstrated here |
|---|---|---|
| "Preference changes" | the Units choice (metric default, imperial option) flipped more than ten times in one project, with Settings > Measurement > Units clicked for real; the display preferences (theme, widths, three drawing toggles) by the unchanged 2026-10-22 harness | any other preference; a per-account preference (there are no accounts) |
| "do not reinterpret" | the SHA-256 of every IndexedDB and localStorage record is unchanged by a flip, a round trip and a reload; the saved run, pack, item and typed line read back the same digits in both systems; the CSV export is byte for byte the same | the sheet PDFs, the priced worksheet CSV and XLSX, and the draft quote PDF in imperial (the 2026-10-29 estimate harness reads the quote PDF; I did not re-read it here) |
| "existing geometry" | a calibrated drawing (1 unit = 0.01 m), a traced run (4.00 m), items and typed lines; Design (the demonstration design, in millimetres) reads the same in both systems | a calibrated scale with an imperial known distance (the unchanged calibration harness covers it) was not re-typed in the journey |
| "Per-user" | per browser profile: the choice is in this browser's local storage; a second window of the same profile follows it; a damaged value reads as metric and is left as found; a browser that cannot save the choice says so right after the click | per person: there are no accounts |

## Unchanged harnesses first (copies `cmp` identical; nothing patched)

All four were run once on the tip. The older harnesses report the commit they ran against, `fdddc307e`, with `git status -- src` empty.

| Harness (copy in `browser/`) | Original package | Result |
|---|---|---|
| `u11-preferences-keep-geometry.mjs` | `proof/growth/2026-10-22-u11-preferences-keep-geometry` | PASS at both sizes: theme, menu widths and three measurement toggles changed; run 20 m, scale and the saved record unchanged, also after a reload |
| `units-takeoff.mjs` | `proof/growth/2026-10-29-ux-units` | PASS, 5 checks per size (metric default, imperial display, pack typed in feet, kept and export metric, back to metric) |
| `units-estimate.mjs` | `proof/growth/2026-10-29-ux-units-estimate` | PASS, 4 checks per size (fence per foot saved per metre, slab per sq ft saved per m2, quote metric, back to metric) |
| `units-calibration.mjs` | `proof/growth/2026-10-29-ux-units-calibration` | PASS, 3 checks per size (feet-and-inches known distance, printed imperial scale, back) |

Class: none drifted. Note on how they ran: the three `units-*` harnesses launch the installed Chrome (`channel: "chrome"`, headless) with a fresh on-disk profile, the older preference harness launches the bundled Chromium; my journey uses the bundled Chromium.

## The journey (`browser/u11-units-journey.mjs`, result `browser/u11-units-journey.json`)

One fresh context per size. Storage is measured with the Z-09 and I-13 technique (`browser/storage-lib.mjs`, a verbatim copy of `proof/growth/2026-11-06-i13-i14/browser/lib.mjs`); UI-memory keys (last pane and the like) are left out of every diff. Expected figures are computed in the harness with exact integer arithmetic from what was typed (feet and inches to sixteenths, rates divided by 0.3048 rounded half up to six places), not taken from the app's own units module. Checks: 33 per size, all pass; 1 GAP; 4 observations; 0 browser errors; source tree clean at `766bb650e`.

| Step | What is done | What is checked |
|---|---|---|
| M0 metric | the PDF opened by file chooser, Known distance 4 and two real picks, Lock scale, a traced Run 01, item "Boundary fence" (waste 10, pack 6) with the run assigned, a typed line "Rails 12.5 m at 18.20" | stored values as typed; screens read 4.00 m and "12.5 m x 18.20 = AUD 227.50" |
| 1 Imperial | Settings > Measurement > Units > Imperial | only `xray:unit-system:v1` was added; stored values unchanged; the run reads 13' 1 1/2", the item's pack 19' 8 1/4" (computed from 6 m), the line reads "41.01 ft x 5.54736 = AUD 227.50" |
| 2 typed in imperial | pack `13' 14"`; quantity `abc` ft; pack `20' 6"`; a line of 20 ft at 12.50 | the pack is refused ("Inches after feet must be less than 12."), the text is kept, nothing is written; `abc` is refused in words, kept, nothing written; the 20' 6" pack is kept as 6.248 m (to the nearest millimetre) and reads back `20' 6"`; the line is saved as 6.096 m at 41.010499 per m and reads "20.00 ft ... AUD 250.00"; only project records changed, never the preference |
| 3 Metric | back to Metric | only the preference was removed; stored values unchanged; the pack reads 6.248, the line "6.096 m x 41.010499 = AUD 250.00" |
| 4 round trips | Imperial then Metric, three times | after each leg every record is byte for byte as in steps 2 and 3 |
| 5 reload and export | the Takeoff summary CSV downloaded in Metric, then in Imperial; a reload in Imperial | the two CSV files have the same SHA-256; the reload keeps Imperial and every record |
| 6 second window | the first window keeps Settings > Units open on Imperial; a second page in the same profile opens (read-only: "Project is currently open in another window (Read-Only Mode)", with no Settings button) and changes the stored choice to Metric | the second window reads the same stored Imperial; the first window's radio moves to Metric without a reload; the only record that changed is the preference (removed) and no project record was written |
| 7 damaged and blocked | the stored value set to `IMPERIAL ` (a trailing space); a fresh context in which the browser refuses to save that key | the damaged value reads as metric and is left as found, nothing else changes; the blocked write says "This browser could not keep the choice, so it holds for this visit only." right after the click, and writes nothing |
| 8 other screens | Load demonstration, then Design, Visualise and Checks read in Metric and in Imperial | Design (millimetres, "ARCHITECTURAL SKETCH - MILLIMETRES") and its inspector boxes read the same in both systems |

### Gap and observations (recorded, never counted as passes)

- GAP `blocked-write-note-is-forgotten-when-settings-is-reopened`: in a browser that cannot keep the choice, the panel says "holds for this visit only" right after the click, but when Settings is opened again it says "Kept on this device." while Imperial is still in use and nothing was saved. The sentence is local state of the panel (`UnitChoice.tsx`), the fact lives in `units.ts` (`visitChoice`). Captures `runs/*/06-blocked-write-note.png` (right after the click) and `06-blocked-write-reopened.png` (opened again).
- Observation `pack-13ft-1-and-a-half-in-is-kept-as`: `13' 1 1/2"` is 157.5 in = 4.0005 m exactly; the stored pack is 4 (packs are kept to the nearest millimetre, and 4.0005 sits on the half-millimetre). I first used this pack as the typed pack, saw the stored 4, and replaced it with `20' 6"` (6.2484 m, kept as 6.248) so the check does not depend on a half-millimetre; the half-millimetre case is kept as this observation.
- Observation `design-visualise-checks-in-metric-and-in-imperial`: Design reads in millimetres in both systems; the text of Visualise ("600 mm", "400 mm") is the same in both; Checks shows no length in either. The journey's text read is coarse (see the capture), so the claim rests on the Design check and `07-design-under-imperial.png`.
- Observation `second-window-first-words`: the second window of the same profile is read-only and has no Settings button, so it can read the stored choice and change it but cannot show it; what is proved is that the open window follows a change made by another window.

## Expected-red runs

Each break is a one-line edit of the source file in place, run at both sizes, then restored byte for byte (the result JSON records restored: true; `git status --short -- src` was empty after each run). The predictions are in the `BREAKS` table of `browser/u11-units-journey.mjs` and were committed before the run they predict (`7f2e108e7` for the first runs, `bd930da09` and `766bb650e` before the re-runs).

| Break (file) | Prediction | Result |
|---|---|---|
| `pack-saved-unconverted`: a pack typed in feet and inches is saved divided by 0.3048 (TakeoffItemsView.tsx, readPackSize) | `imperial-pack-saved-in-metres`, `imperial-typed-pack-reads-as-typed`, `back-in-metric-pack-reads-in-metres` | RED AS EXPECTED, exactly those three at both sizes: the pack is stored as 20.5 (feet) instead of 6.248, the field reads 67' 3 1/16" instead of 20' 6", the metric view reads 20.5 |
| `typed-line-saved-unconverted`: a typed line in feet is saved as typed (typedRateUnits.ts) | `imperial-typed-line-saved-in-metres`, `imperial-typed-line-reads-per-foot`, `back-in-metric-typed-line-reads-per-metre` (reasoned from the display code before the run: a unit ft has no metric pair, so no conversion on display) | RED AS EXPECTED, exactly those three: the stored line is quantity 20, unit ft, rate 12.5 and both systems print "Posts 20 ft x 12.50 = AUD 250.00" |
| `damaged-value-accepted`: a stored value that only looks like imperial is read as imperial (units.ts, readUnitSystem trims and lower-cases) | `damaged-preference-reads-as-metric` | first run UNEXPECTED (kept as `...-FIRST-ATTEMPT-prediction-missed.json`): it also failed `blocked-write-says-this-visit-only`, because my harness read the unit system through a second dynamic import of units.ts, which Vite serves as a second module instance once the file has been hot-updated (it read metric in a context where the app showed Imperial); second run (same harness version, log only, its JSON was overwritten): UNEXPECTED, `second-window-step-error` (the read-only second window has no Settings button); third run RED AS EXPECTED, exactly one check at both sizes |
| `second-window-deaf`: the storage listener of units.ts is switched off | `second-window-follows-the-first` (renamed `a-change-made-in-another-window-reaches-this-one` when the step was redesigned; same substance) | first run UNEXPECTED (kept): only `blocked-write-says-this-visit-only` failed (the same second-instance fault) and the follows check did not, because `currentUnitSystem()` reads storage on every call and so cannot show a deaf listener at all; the check now reads the Settings radio the first window keeps open, which is React state fed by the listener; third run RED AS EXPECTED, exactly that check (the radio stays on Imperial) |

Net: two of the four predictions hit on the first run; the two misses were faults in how my harness read the unit system, not faults in the predictions, and both were re-run against the same predictions after the harness was fixed. Reds 1 and 2 ran at `7f2e108e7` on integration `fdddc307e`; the final runs of reds 3 and 4 and the final green ran on the merged tip.

## Look-only at 390x844 and 820x1180 (`browser/phone-look.mjs`, `browser/phone-look.json`)

Plain viewports, not the multi-view-audit device frame: that frame cannot host this app headless (the `$_TSR` error recorded in my notes), so this is said as what it is. Look-only, synthetic data, a fresh context per size, nothing asserted, 0 browser errors, no sideways scroll at either size.

- Settings > Measurement > Units with Imperial chosen: the whole Units block (both radios and the note "Saved figures and exports stay metric. ... Kept on this device.") is inside the window at 390x844 (top 442 px of 844) and at 820x1180 (top 395 px). `runs/phone-390x844/08-units-panel-imperial.png` and `runs/tablet-820x1180/08-units-panel-imperial.png` opened.
- An imperial pack of `13' 14"` refused: "Inches after feet must be less than 12." is inside the window at both sizes (top 507 px at 390x844, 673 px at 820x1180) and the typed text and the item name are kept. `09-imperial-refused-pack.png` opened at both sizes; at 820x1180 the Calibration Unit box starts on ft (imperial chosen).

## Captures

Opened and read in this session, every one cited: desktop and tablet (834x1112) `01-metric-before`, `02-imperial-after-flip`, `03-imperial-refused-pack`, `04-imperial-typed-line`, `05-metric-after-round-trip`, `06-blocked-write-note`, `06-blocked-write-reopened`, `07-design-under-imperial` (16 captures), and the `08` and `09` pairs at 390x844 and at 820x1180 listed above. What I saw: 02 the run reads 13' 1 1/2" and the pack 19' 8 1/4" with the purchase line in feet and inches; 03 the red sentence under the item name with 13' 14" kept in the pack box; 04 "Rails 41.01 ft x 5.54736 = AUD 227.50" and "Posts 20.00 ft x 12.50 = AUD 250.00", and the confirmation "Added 6.096 m of Posts at AUD 41.010499 = AUD 250.00" (the saved metric figures are said even while imperial is chosen); 05 the same lines in metric, "12.5 m x 18.20" and "6.096 m x 41.010499"; 06 note "This browser could not keep the choice, so it holds for this visit only." right after the click, and 06 reopened "Kept on this device." with Imperial still selected (the gap); 07 the demonstration design under the header "ARCHITECTURAL SKETCH - MILLIMETRES" with plan dimensions 9000 and 6000 while Imperial is chosen. (The unchanged older harnesses wrote their own captures into `runs/`; I did not open those.)

## What I relied on without opening

- The four unchanged units harnesses' own captures (their JSON and exit status only; they write into this folder's `runs/`).
- The CSV file contents: I compared the two files by SHA-256 and read the first 160 characters of the header, not the whole file.
- The 2026-10-29 harnesses' claims about the calibration (printed imperial scale, feet-and-inches known distance) and the draft quote PDF in imperial.

## What I could not verify

- Anything on a real phone or a native build, the multi-view-audit device frame (cannot host this app headless, said above), a screen reader.
- The sheet PDFs and the priced worksheet exports in imperial; Visualise measurements in imperial (the preference does not reach them, and I did not measure what they print).
- A per-person preference (there are no accounts).

## Register notes for the chief (not edited here)

- The U-11 row text in `PROFESSIONAL-A-Z-CHECKLIST.md` ends in the middle of a sentence ("... 13' 1 1/2", line 465, 5,222 characters): the Calibration delivery's text, its Code and its Proof tail are missing. Because the row has no complete `Code:` list, a lookup of the ticked rows that list `src/studio/units.ts`, `UnitChoice.tsx` or `units.test.ts` finds none; that is the lookup's blind spot, not a statement that no row depends on them.
- Proposed wording, U-11 stays partial: "Re-assessed 2026-11-08 (Jev review pending). One project (calibrated drawing, traced run, item with a pack, typed lines) flipped between metric and imperial at 1280x800 and 834x1112 with the SHA-256 of every record around each step (33 checks per size): a flip writes only the preference and changes no project record, three more round trips and a reload leave every record byte for byte, what is typed in imperial is saved in metres exactly and reads back digit for digit, refused imperial entries say why and keep their text, the Takeoff summary CSV is the same file in both systems, a second window follows the choice, a damaged stored value reads as metric. Remaining: the Units panel forgets 'holds for this visit only' when Settings is reopened; Design, Visualise, Checks, the priced worksheet exports and sheet PDFs do not follow the choice; per-user means per browser profile."

## Source fix I would ask a GO for (not made)

1. The visit-only sentence: `src/studio/UnitChoice.tsx` and `src/studio/units.ts`. Ticked rows that list them in a complete `Code:` list: none found (but see the register note above). The test I would write first: in `units.test.ts`, `chooseUnitSystem("imperial")` with storage that throws, then a new exported reader (for example `choiceIsHeldForThisVisitOnly()`) is true and stays true until a write succeeds; and a render test of `UnitChoice` mounted twice showing the same sentence both times.

## Owner questions (numbered by the chief on relay; I decide none)

1. Design, Visualise, Checks, the priced worksheet exports and the sheet PDFs ignore the unit choice (Design says "MILLIMETRES" in its header and nothing else says a length is not in the chosen units). Should those screens follow the choice, or should a one-line note on each say the screen stays metric?
2. Packs are kept to the nearest millimetre, so `13' 1 1/2"` (157.5 in) is kept as 4 m, 0.5 mm short. Is a millimetre the right precision for a stock length typed in feet and inches?

## Expiry

`node scripts/proof-expiry.mjs --register` and `node scripts/proof-expiry.mjs` on the committed tip `78a8b38c6` (the integration tip `79c416509` merged in; `git diff --name-only 79c416509 HEAD` lists only my three proof folders, never a src file): both report "25 verified rows: 25 current, 0 expired, 0 unpinned. 33 partial rows with a pinned proof: 2 fresh, 31 stale"; `--register` also reports "75 ticked rows outside the pricing-rows package: 75 current, 0 expired". Full output: `proof/growth/2026-11-08-u11-units-preferences/logs/proof-expiry-register-after.log` and `proof-expiry-default-after.log`. Expiring rows: NONE.

Pin: Code commit `fdddc307e44bab8ec019219dc195118fd1c72e81`. Code: `src/studio/units.ts`; `src/studio/UnitChoice.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/pricing/typedRateUnits.ts`; `src/studio/pricing/TypedRateForm.tsx`; `src/studio/CalibrationPanel.tsx`; `src/studio/SettingsRail.tsx`. Re-proof: proof/growth/2026-11-08-u11-units-preferences/README.md.
