# Q-07 analysis: "Edit updates all linked outputs or marks them stale" (2026-11-10)

Proof only. Nothing under src is edited; no row is ticked or changed. Jev review is pending and nothing here is an approval. No production, native or hardware claim: every browser run is headless Chromium against my own DEV server on port 8127, synthetic data only, at 1280x800 and 834x1112 (the phone, 390x844, is a plain-viewport LOOK on the worksheet journey only, not a touch proof and not run for the edit matrix).

Tip: wave 148 (0bde4c672) at the time of the runs; the delivery merges the wave 149 tip d622c1c63 (layout-neutral for this work: see Expiry). Chief order: UX lane row 4, analysis first, no fix before his GO.

## Verdict in one screen

Q-07 is better than its row text feared and has one real gap that the row does not name.

1. **Every edit I tried either marks the exports it changes, or changes nothing.** In a 22-step matrix (11 edits at each of two sizes, six export kinds, bytes of each file as the ground truth) there is **no false-current**: no case where a file's content changed and the Exports list still said Current. The three project exports go Out of date when a run is moved or an item added; the DXF, IFC and sheet PDF go Out of date when the design is renamed and stay Current when only the project or a run changes (their bytes do not change either).
2. **The list over-marks, safely.** Renaming the project or approving a run moves the job revision, so the takeoff summary CSV and the takeoff evidence CSV are marked Out of date although re-exporting gives byte-identical files (the evidence manifest does change on both, so it is rightly marked). 8 of the 66 file-verdicts (33 per size) are this noise, and 0 are false-current. It asks for a pointless re-export; it never hides a stale file.
3. **The gap: the priced worksheet export is judged only by the price-book revision, never by the takeoff it was priced from.** Priced from "Measured wall A" at 5 m, then the run shortened to 4 m: the Estimate screen says "The takeoff now says 4 m for Measured wall A; this line is priced at 5 m" with Update and Keep buttons, the summary says "1 line is out of date with the takeoff", and **Download draft quote PDF refuses** ("The takeoff changed after this line was priced ... update it to the takeoff quantity, then prepare the quote"). But **Export priced worksheet CSV downloads without a word**, the file holds 5 m, and Checks > Evidence & exports lists it as "Current: made from price books revision N, which is still the latest." Updating the line to 4 m moves the price-book revision and only then is the earlier CSV marked Out of date. The panel on the same Checks screen titled "Drawing, model and quantity check" says "Nothing found out of step between the saved records" at the same moment (it compares design, material register, issued drawings and issued quotes, and says it does not look inside exported files).
4. **Download census: 54 source files start a download; 6 of them write to the export log; 48 do not.** The quote PDF and handover ZIP are among the unlogged (the row's "Remaining" names them); so are several the row does not name (the architectural opening schedule and design-materials CSVs, the fencing cuts register, the roofing takeoff JSON, the structural calculation record, the HVAC commissioning PDF, the electrical single-line SVG, alteration issue sets, BCF). Whether each of those 48 carries a quantity was not read for every one.
5. **All three cited Q-07 journeys pass unchanged on the tip at both sizes** (details below).

## Method

- **Predictions** (`predictions.md`) were committed before any measurement (commit 0fa979881). Scored below.
- **Cited journeys, unchanged:** `q07-export-staleness.mjs`, `q07-cad-exports.mjs` and `q07.mjs` (the heading and consistency one), byte-identical copies (cmp) in `../2026-11-10-q07-analysis-cited/browser/`, run by `chains/chain-cited.sh` on the tip: **export staleness PASS, CAD exports PASS, heading 9 of 9 and consistency 7 of 7 per size, PASS** (`...-cited/browser/*.out.txt`). Their own captures were deleted from the repository after filing (18 kept: the three journeys' own).
- **Census** (`probe/census-downloads.mjs`, static, no browser; `census-downloads.out.txt` and `.json`): a download site is a line that sets an anchor's download name, calls saveDownload, downloadBlob, downloadText, downloadWorkbook or download with a file name, or URL.createObjectURL. 165 sites in 54 files; 40 sites are in the 6 files that call logExport (a logging file can also hold sites it does not log: PriceBookPanel.tsx has 12 sites and logs two kinds).
- **Edit matrix** (`browser/q07-edit-matrix.mjs`, `q07-edit-matrix-{desktop,tablet}.out.txt/.json`): exports are made by the real buttons, then an edit, then the same exports again, and the new bytes are compared with the first (after removing the manifest's `exportedAt` line; DXF and IFC without time-stamp lines; the sheet PDF by its extracted text, because two exports of one design differ in CreationDate and a font stream). The listed state of the BASELINE export (the oldest row of that kind) is read from the Exports list. Verdicts: changed bytes + Out of date = marked (right); changed bytes + Current = FALSE-CURRENT; same bytes + Out of date = false-stale; same bytes + Current = right. Edits: no edit (control: switch screens), display units to imperial and back (UI radio), rename the project and approve a run and move a run end point (the store actions the screens call, not a pointer drag) and add a takeoff item (UI), then on a design: no edit, rename the project, move a run again, rename the DESIGN (UI).
- **Worksheet link** (`browser/q07-worksheet-link.mjs`, `...-both.out.txt/.json` for desktop and tablet, `...-phone.out.txt/.json` for the 390x844 look): price a line from "Measured wall A" through the UI (Start from the takeoff, rate 20), export the worksheet CSV, shorten the run, read the screen, the list, a second export, the "Drawing, model and quantity check" panel, then press Review quote for issue and Download draft quote PDF, then Update to the takeoff quantity and export a third time.
- **who-lists** (`probe/who-lists-fix-files.out.txt`, `probe/who-lists-unlogged.out.txt`): see Files.

## The seed: said plainly

Early in this work my first run of the shared SC-10 seed (`proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs`) threw a ZodError at `appendPriceBookRevision`. **I wrongly concluded the seed was stale and cut its price-book and QS-draft part out of my own derived seed**, and I told the chief so in a progress note. That was my mistake: I had passed it the supplier id "supplier-q07"; the e08/e09 harness passes the UUID `10000000-0000-4000-8000-000000000010`. Reproduced in plain node (`probe/seed-zod-error.mjs`, `seed-zod-error.out.txt`): with the harness's UUID the seed's price-book call is accepted today; with mine it throws one issue, path `["books",0,"id"]`, code `invalid_format`, message "Invalid UUID". **No schema field moved; the shared seed is not stale and was not edited.** I corrected the claim to the chief in a second message.

Consequence for these results: the first full set of runs used the cut seed (kept in `superseded-cut-seed/`, results identical). The **final runs, reported here, use the shared seed UNMODIFIED with the harness's UUID** (`chains/chain-matrix.sh`, log `chains/chain-matrix.log`; the earlier chain log is `chain-matrix-cut-seed.log`). So the cut part is not an open question: it is not in the reported runs. For the reader who wants to check anyway, the panels the journeys read are: the Takeoff screen (Add item, Download summary CSV, Download evidence CSV), Checks > Evidence & exports (the Exports list and the Drawing, model and quantity check panel), Estimate > Priced worksheet (Start from the takeoff, Add priced line, the line's takeoff note, Export priced worksheet CSV, the summary line, Draft quote), Settings > Measurement (units), Design > Architectural workspace (Load demonstration, Export DXF, Export IFC, Drawing sheets, Export sheet as PDF, Drawing studio > Design name). None reads the QS draft; the Library tab count differs (the full seed has books in it) and nothing else.

## Edit matrix, per edit (desktop 1280x800 and tablet 834x1112 gave the same lines; `browser/q07-edit-matrix-*.out.txt`)

Project exports (takeoff summary CSV, takeoff evidence CSV, evidence manifest):

| Edit | Job revision | Summary CSV | Evidence CSV | Manifest |
|---|---|---|---|---|
| none (switch screens) | 1 to 1 | right (same bytes, Current) | right | right |
| units to imperial, then back (UI) | 1 to 1 | right | right | right |
| rename the project | 1 to 2 | false-stale (same bytes) | false-stale | marked (right) |
| approve a run | 2 to 3 | false-stale | false-stale | marked (right) |
| move a run end point | 3 to 4 | marked (right) | marked (right) | marked (right) |
| add a takeoff item (UI) | 4 to 5 | marked (right) | marked (right) | marked (right) |

Design exports (DXF, IFC, sheet PDF), after loading the demonstration design:

| Edit | DXF | IFC | Sheet PDF |
|---|---|---|---|
| none | right | right | right |
| rename the PROJECT (job revision 5 to 6) | right (unchanged, Current) | right | right |
| move a run end point (6 to 7) | right | right | right |
| rename the DESIGN (UI; design revision moves) | marked (right) | marked (right) | marked (right) |

The units switch does nothing to any export, as Settings itself says ("Saved figures and exports stay metric"); it is not a hole. Browser errors: 0 at both sizes.

What this matrix does not cover (said now so it is not read as covered): a calibration re-lock on a sheet with no runs, an edit made by the assistant, an edit made in another window, edits to photos, layers or blocks, the electrical worksheet exports, and any of the 48 unlogged files (the list cannot mark a file it never recorded).

## The worksheet link, step by step (`browser/q07-worksheet-link-*.out.txt`)

| Step | Desktop and tablet (the phone look agrees) |
|---|---|
| W1 price a line from "Measured wall A" (5 m) | "Quantity from the takeoff item Measured wall A; it still matches." |
| W2 export the worksheet CSV, read the list | listed Current, made from price books revision N |
| W3 shorten the run (4 m; job revision 2) | the line says "The takeoff now says 4 m for Measured wall A; this line is priced at 5 m." with Update to 4 m and Keep my quantity; the summary says "1 line is out of date with the takeoff"; one Update button, one Keep button |
| W4 the list now, a second export | the first export is still listed **Current**; the second export has the **same bytes** as the first (the line still holds 5 m); the Drawing, model and quantity check panel says "Nothing found out of step" |
| W6b the quote | Review quote for issue and Download draft quote PDF both show "The takeoff changed after this line was priced (Measured wall A). Open Estimate > Priced worksheet and update it to the takeoff quantity, then prepare the quote."; no PDF is downloaded |
| W5 press Update to 4 m, export again | the line says it still matches; the list now reads, newest first, Current, Out of date, Out of date; the third export differs from the first |

So the app does flag the stale line (on the worksheet, in the summary, and by refusing the quote), and the earlier worksheet CSV is marked only after the person updates the line. The quote guard is the evidence that "marks them stale" is the intended behaviour for worksheet quantities; the CSV and XLSX export and the Exports list do not follow it. I did not read what the CSV's "Quantity source" column holds for a takeoff-linked line, so I do not claim whether the file itself names the takeoff it came from.

## Files a fix would touch (`node scripts/who-lists.mjs`)

| File | Ticked rows that name it (an edit expires them) | Note |
|---|---|---|
| src/studio/ExportLogPanel.tsx | none (unticked N-14, Q-07) | free; renders the list and the statuses |
| src/studio/ConsistencyPanel.tsx | none | free; the "Drawing, model and quantity check" |
| src/studio/consistency.ts | none (unticked Q-07) | free |
| src/studio/exportLogBrowser.ts | none (unticked Q-07) | free |
| src/studio/pricing/takeoffQuantities.ts | none | free; holds `staleTakeoffLines`, `takeoffLineState` |
| src/studio/exportLog.ts | I-10 (unticked B-12, N-14, Q-07) | a change expires I-10 |
| src/studio/pricing/PriceBookPanel.tsx | E-01, E-02, E-03, E-04, E-05, E-07, E-10 to E-15 (12 ticked; package route re-proof) | where the worksheet export and the quote buttons live; do not edit without a plan |
| src/studio/pricing/quotePdf.ts | E-03, E-13 | where the quote's stale refusal lives; not needed |
| src/studio/TakeoffItemsPanel.tsx | T-06, T-10, T-13, T-15 | where the takeoff CSV exports live; not needed |

For the 16 unlogged files that carry quantities or handover content I checked (`probe/who-lists-unlogged.out.txt`): twelve are named by no ticked row (QSReportPanel, QSCostPlanPackagePanel, MaterialRegisterPanel, FencingStockPanel, FlashingFixingsPanel, StructuralCalculationRecord, ProjectPortableArchive, assistant/exportTools, AlterationPanel, AlterationIssueHistory, BcfIssuesPanel, SourceTakeoffPanel); ArchitectWorkspace (11 ticked rows), ProjectMaterialsPanel (X-06), HvacCoordinationPanel (H-01, H-02, H-14) and ProjectBackups (B-10) are named. Logging any of them is a call-site edit in that file, so the unlogged census is a batch for later, not part of the small fix below.

## Candidate fix for the gap (not built, not tried; for the chief's GO)

**A. Show the worksheet's takeoff drift in the places that judge consistency, without touching a file a ticked row lists.** A pure function in a new module (reusing `staleTakeoffLines` from takeoffQuantities.ts): given the saved price books and the takeoff offers, how many worksheet lines are behind the takeoff. Two display-only uses: (1) in ExportLogPanel.tsx, a line under the newest "Priced worksheet" entry, "The takeoff has changed since this worksheet was priced: N lines are out of date. Open Estimate > Priced worksheet." (the entry itself stays Current against the price books, which is true); (2) a fourth section in ConsistencyPanel, "Priced worksheet and the takeoff". Files: ExportLogPanel.tsx, ConsistencyPanel.tsx (+ its model), the new module and its test: **no ticked row names any of them**. Cost and unknowns: model-linked lines (priced from the 3D model) can only be checked while the model is open ("unchecked" state), so the section must say "cannot check" and not "fine"; the offers come from the takeoff totals, which Studio.tsx computes, and the panels would need to compute them from the job (not tried: this is the risk to look at first).
**B. Judge the worksheet export by two bases** (price-book revision and the job revision of the takeoff it was built from): the strict way, but it touches exportLog.ts (I-10) and the two call sites in PriceBookPanel.tsx (12 ticked rows, package re-proof). Not recommended unless A is rejected.
**C. Warn at the export button** (a sentence beside Export priced worksheet CSV, as the quote already refuses): also PriceBookPanel.tsx.
**D. Cure the over-marking** (judge the takeoff CSVs by a hash of what they contain instead of the job revision): larger, and over-marking is the safe direction; not recommended.

**First test for A** (when the chief says GO): (1) a unit suite on the new function (no worksheet: none; a current line: none; a stale line: one; an unlinked line: none; a model line with the model closed: "cannot check"); red now because the module does not exist; (2) `browser/q07-worksheet-link.mjs` as the harness, asserting in W4 that the Exports list and the consistency panel name the out-of-date worksheet: red on the tip (they say Current / "Nothing found out of step"), green with the change; (3) breaks by route override or source: the function ignoring unit changes, counting an unlinked line, saying "fine" for an unchecked model line; (4) ripple: the three cited Q-07 journeys, E journeys that open the worksheet (they are named by ticked rows only through PriceBookPanel.tsx, which A does not edit), the keyboard-only journey.

## Predictions, scored (`predictions.md`)

| | Prediction | Outcome |
|---|---|---|
| P1 | the three cited journeys pass unchanged | confirmed |
| P2 | about 40 unlogged files, 6 logging | 6 logging confirmed; **48 unlogged, more than I guessed**; the named-by-the-row group plus a further group the row does not name |
| P3 | a run edit marks the takeoff exports out of date and the worksheet line says the takeoff moved | confirmed |
| P4 | the worksheet CSV exported earlier stays Current while the line says it differs from the takeoff | **confirmed, and sharper than predicted**: the quote refuses, the CSV does not |
| P5 | an edit that changes a logged export's bytes without moving its revision exists (units 60%, rename 45%, calibration 30%) | **not found for any tested edit**; the units switch changes no bytes at all (exports stay metric, by design); a calibration re-lock was not tested |
| P6 | a design edit marks DXF, IFC and sheet PDF and leaves the project exports Current | confirmed for the design side; the "project exports stay Current after a design edit" half was not measured by me (the cited 2026-10-22 journey asserts it) |
| P7 | viewing changes no status | confirmed (the no-edit control, every run) |
| P8 | same statuses at both sizes | confirmed (identical lines at 1280x800 and 834x1112); the phone was looked at for the worksheet journey only |
| P9 | a fix needs a new basis in exportLog.ts or a stamp on the worksheet export | **changed**: candidate A needs neither, it is display-only in two free files |

## Owner questions (for Daniel; unnumbered, with my suggestion)

1. A worksheet export made while a line is behind the takeoff is a faithful copy of the worksheet, but the quantities in it are out of date against the takeoff. Should the Exports list and the consistency panel say so? Suggestion: yes, as a display-only note (candidate A), because the quote already refuses in the same situation.
2. The panel is called "Drawing, model and quantity check" and says "Nothing found out of step" while a priced line is behind the takeoff. Add the worksheet-versus-takeoff comparison to it, or rename it to say what it compares? Suggestion: add the comparison.
3. 48 downloads are not in the Exports list, and the list's own empty text names only what it tracks. Say on the list what is NOT tracked now (display only), and log the others in batches by owner area? Suggestion: yes to the sentence now, batches later.
4. Renaming the project or approving a run marks both takeoff CSVs Out of date when nothing in them changed. Accept (safe side) or refine? Suggestion: accept.

## What this does not prove

A real tablet or phone (the phone is a plain 390x844 viewport, look only); a downloaded file opened in another program; the XLSX exports (only the CSV was compared byte for byte; the XLSX uses the same revision basis by code reading, not by a run); the 48 unlogged files; edits by the assistant or from a second window; the Q-02 smoke gate; the production preview (these are logic and layout checks on the dev server; no focus-after-dialog claim is made); and whether each priced line kind (typed, price-book, BOM-mapped, model-linked) behaves like the typed takeoff-linked line I used.

## What I opened, and what I did not

Opened (final full-seed runs): `browser/q07-worksheet-link-both/desktop-1280x800-w3-worksheet-stale-note.png` (the line says "The takeoff now says 4 m ... priced at 5 m", Update and Keep, "1 line is out of date with the takeoff"), `.../tablet-834x1112-w4-list-after-edit.png` (the Exports list top: the worksheet export listed Current, made from price books revision 2, with the consistency panel's "Nothing found out of step" below it), `.../desktop-1280x800-w6b-quote-while-stale.png` (the quote's refusal sentence), `browser/q07-worksheet-link-phone/phone-390x844-w3-worksheet-stale-note.png` and `.../phone-390x844-w4-list-after-edit.png` (phone look: the header wraps to three rows, the stale note itself is below the fold in that capture, the Exports list is below the sign-off form and not on screen), `browser/q07-edit-matrix-desktop/desktop-1280x800-project-exports-after-rename-project.png` (the screen after the rename; the list entries are below the sign-off form in that capture, so the statuses come from the data attributes, not from this picture). **Not opened:** the other captures of these runs (22 more at desktop and tablet in the matrix and the worksheet journey, the other phone captures), all of the 18 captures of the three cited journeys (their pass lines and counts are what I rely on), and every capture of the superseded cut-seed runs. All captures are filed in the screenshot library under Q/Q-07 (labels q07-matrix-desktop, q07-matrix-tablet, q07-worksheet) and the unopened ones deleted from the repository.

## How the work went (said plainly)

- The seed mistake above (my supplier id, not a stale seed), a wrong belief I acted on for two journeys and reported to the chief before checking; corrected after the chief asked for the exact message and the moved field, and the final runs repeated with the full seed.
- A shell here-document lost a `\n` and two regular-expression backslashes in edits of my own scripts (the known trap); the Edit tool fixed them before the runs that used them.
- The first version of my worksheet journey searched the whole page for words about the takeoff in the quote section and read "true" (it matched other panels); the second looked inside the Draft quote section only and read "false" (the section's own text says nothing about the takeoff having moved: the refusal comes only when a button is pressed). I then pressed the real buttons, which is what W6b reports.
- My row matching in the matrix first used list positions; it now uses the oldest row of each kind, which is what makes later rounds read the baseline export.
- The worksheet journey's result files held the app's own middle-dot wording ("AUD 100.00 | tax not stated" in the app reads with a dot between the two); to keep the proof text ASCII I replaced that one character with "|" in the eight stored result files (the final and the superseded). Counts, states and verdicts are untouched. The two cited `.mjs` copies in `../2026-11-10-q07-analysis-cited/browser/` still hold the non-ASCII characters their originals hold, because byte-identical copies are the point of that folder.
- The ExportLogPanel text and PriceBookPanel's worksheet buttons were read from code; the quote guard's sentence and the list's wording are from the browser.

## Expiry

Proof-only branch; the merge of the wave 149 tip d622c1c63 and both proof-expiry checks on the committed result are in `expiry.txt`.

## Files

`predictions.md`; `probe/` (`census-downloads.mjs` with its output and JSON, `seed-zod-error.mjs` and output, `who-lists-*.out.txt`); `browser/` (`q07-edit-matrix.mjs`, `q07-worksheet-link.mjs`, the final result `.json` and `.out.txt` of each run, six captures); `chains/` (`chain-cited.sh`, `chain-matrix.sh` and their logs, `chain-matrix-cut-seed.log`); `superseded-cut-seed/` (the first full set, cut seed, same results); `../2026-11-10-q07-analysis-cited/` (the three cited journeys, unchanged, with their results). About 3 MB.
