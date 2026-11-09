# Q-10 Review and professional sign-off: "Checker identity and limitations remain attached to issued result." Analysis: drift, a new journey, a length sweep read by two PDF readers, expected-red runs (wk-r14, 2026-11-10)

PROOF AND ANALYSIS ONLY. No source, register, manifest, package.json or older harness was edited; the six temporary source breaks were restored byte for byte (blob hashes in `browser-new/q10-breaks-result.json`) and never committed.
Branch `feature/proof-q10-1110` in my clone `C:/repos/xray-engine-w-services`, from integration tip `832f37da2`, merged with `7a1a75860` (wave 131: only the wall-solids files and the manifest line changed, no sign-off file). Dev server 127.0.0.1:8121, headless Chromium, desktop 1280x800 and tablet 834x1112 (phone 390x844 a look only), real clicks and real downloads, one browser job at a time. No clone, no install.

## 1. Short answer

- The row stays **partial**. At ordinary lengths everything the row says holds, and holds again after a reload: the issue review, the issue PDF's register page, the history card, the issued sheet recreated from the saved issue, and the export list carry the checker and the limitations, each saying the name is typed, not verified (sections 2 and 3).
- **Three things the register does not say**, found by executed measurement:
  1. **A sign-off the form accepts can be cut when it is printed.** The forms take up to 120 characters of name and 500 of limitations. The register page of the issue PDF has room for four lines: a longer sign-off runs off the bottom edge of the page **silently** (no ellipsis; 46 to 111 characters of a 500 character text lie below the page edge). The recreated issued sheet prints the sign-off on ONE line of about 248 characters, in total, with the name and the fixed words in front: with a 39 character name the limitations are cut at 162 characters and end in "..."; with a 120 character name at 84. Nothing on screen warns of it: not the review, and not the app's own "What the issue PDF keeps and does not carry" lists (section 4).
  2. **The checker an issued-sheet PDF prints is not the checker the export list records for that file.** The PDF prints the sign-off typed in the ISSUE form; the export list attaches the PROJECT sign-off typed in Evidence & exports (or none). Two earlier issued-sheet downloads sit in the list as "No professional sign-off recorded for this export" although each file prints a checker and limitations; a later download of the same sheet is listed with a different checker from the one printed on it (section 5).
  3. **The checker is attached to the issue PDFs and to the export list, not to the other exported files.** DXF, IFC and the evidence manifest carry neither name nor limitations (the bytes were searched); the page says so ("it is not written inside the exported file"), and that statement is true of those three files.
- The identity limit stands as the register says: the name is typed, not authenticated (no accounts; dependency-blocked).

## 2. Drift: the older harnesses on the tip (said plainly)

| What | Result |
|---|---|
| Unit suites that mention the sign-off (10 files, `drift/unit-suites.log`) | **150 of 150** pass |
| `browser/q10-issue-sign-off.mjs`, the 2026-10-22 harness, copied unchanged (`cmp` identical) | **FAILS** at desktop at its assertion "the issue register page prints the sign-off", no tablet run (`drift/q10-issue-sign-off-unchanged.log`, `browser/q10-issue-sign-off.json`). The cause is the harness's own PDF reader: it matches `Tj` strings in inflated streams, and the issue PDFs now embed Type0 fonts (glyph ids), so it reads nothing. Not a product failure: pdfjs-dist and PyMuPDF both read the register page's text |
| the same harness with ONLY the reader replaced by pdfjs-dist (`browser/q10-issue-sign-off-pdfjs.mjs`; the diff is `drift/old-harness-to-pdfjs-copy.diff`: the reader function, its three call sites and the result file name) | **PASS at both sizes** (`drift/q10-issue-sign-off-pdfjs-copy.log`): purpose typing, a name alone refused, the review states the sign-off, the register page prints it with "not an authenticated identity", the history card keeps it, the recreated sheet prints it, an unsigned issue says so in the review and in the PDF, both issues keep their state after a reload |
| `browser/signoff.mjs`, the 2026-10-27 export sign-off harness, copied unchanged | **PASS**: 2 runs, 28 checks, 16 captures (`drift/signoff-unchanged.log`) |

The drift runs were made on `832f37da2`; the merge of `7a1a75860` afterwards touched no sign-off file.

## 3. The new journey: `browser-new/q10-sign-off-journey.mjs`

Per size 19 checks, **38 of 38 green at desktop and tablet** (`browser-new/q10-sign-off-green.json`), 4 observations per size, 0 browser errors; phone look: 23 observations, 0 notes (`q10-sign-off-green-phone.json`). Fixtures are plain synthetic strings built in the harness (`fixture/`): a typical sign-off (39 character name, 150 character limitations, with accents, brackets and semicolons) and one exactly at the limits (120 + 500).
- S1 the issue review states the whole typical sign-off; the issue PDF is downloaded and read with pdfjs-dist: the register page prints it in full, with "name typed by the issuer; not an authenticated identity". S2 the history card keeps all of it and fits the screen (no sideways scrolling). S3 the issued sheet recreated from the saved issue prints "Checked by <name> (typed, not verified) | Limits: <text>" in full. S4 a RELOAD: the card is character-for-character the same and a sheet recreated after the reload prints it in full.
- S5 the project sign-off is typed in Checks > Evidence & exports; a DXF, an IFC and the evidence manifest are downloaded; each list entry carries the whole sign-off, each listed SHA-256 equals the hash the harness computed from the downloaded bytes, and the bytes of each file were searched for the name and the limitations: **none of the three files carries either** (observation), which the page says and which is true.
- S6 a sign-off exactly at the limits (120 + 500) is accepted; one character over the name ("Keep the checker name within 120 characters.") or over the limitations ("Keep the declared limitations within 500 characters.") is refused in words; after a reload the saved sign-off is the one at the limits.
- S7 an issue made with the sign-off at the limits: whole on the review and on the card (which still fits the screen); what the two PDFs print is measured (section 4).
- **Not run here** (read from the source only): the issue form's own textarea has `maxLength={500}` (ArchitectSheets.tsx line 527), so typing past 500 characters there is stopped by the browser with no message, while the export form's textarea allows 800 and refuses 501 to 800 in words (measured above); I did not type 520 characters into the issue form.

## 4. How much of a sign-off the two PDFs print: the sweep

`browser-new/q10-length-sweep.mjs` makes 28 real issues (14 per size) through the form (a 39 or 120 character name; limitations of 100 to 500 characters), downloads each register PDF and each recreated sheet, and reads them with pdfjs-dist; `tests/sweep-visible-pymupdf.py` measures the same files independently with PyMuPDF, judging the register page's lines by their geometry. The two readers agree within one character, and the two sizes give identical numbers (a PDF does not depend on the window). Characters of the typed limitations printed inside the page (`tests/sweep-table.md`):

| Name | Limitations typed | Register page prints (pdfjs / PyMuPDF) | Recreated sheet prints (pdfjs / PyMuPDF) |
|---|---|---|---|
| 39 | 100 | 100 / 100 | 100 / 100 |
| 39 | 150 | 150 / 150 | 150 / 150 |
| 39 | 200 | 200 / 200 | 162 / 162 (cut, ends "...") |
| 39 | 250 | 250 / 250 | 162 / 162 (cut, ends "...") |
| 39 | 300 | 300 / 300 | 162 / 162 (cut, ends "...") |
| 39 | 350 | 350 / 350 | 162 / 162 (cut, ends "...") |
| 39 | 400 | 400 / 400 | 162 / 162 (cut, ends "...") |
| 39 | 450 | 445 / 444 (cut, silently) | 162 / 162 (cut, ends "...") |
| 39 | 500 | 445 / 444 (cut, silently) | 162 / 162 (cut, ends "...") |
| 120 | 100 | 100 / 100 | 84 / 84 (cut, ends "...") |
| 120 | 200 | 200 / 200 | 84 / 84 (cut, ends "...") |
| 120 | 300 | 300 / 300 | 84 / 84 (cut, ends "...") |
| 120 | 400 | 367 / 366 (cut, silently) | 84 / 84 (cut, ends "...") |
| 120 | 500 | 367 / 366 (cut, silently) | 84 / 84 (cut, ends "...") |

The arithmetic, from the source and the page geometry:
- **Register page** (`sheets.ts` lines 361 to 365, A4 portrait, 595.3 x 841.9 pt): the text is wrapped to 525 pt at 7 pt and drawn one line at a time starting 34 pt above the bottom edge and moving down 9 pt for each line: baselines at 34, 25, 16 and 7 pt are inside the page; the fifth, at -2 pt, is below the bottom edge. `tests/register-page-lines.out.json` (PyMuPDF, the at-the-limits register page): four lines inside the page (147, 160, 165 and 144 characters) and a fifth, 79 characters, whose bottom is 844.0 pt on a page 841.9 pt high. A plain text extractor that does not clip to the page (PyMuPDF `get_text()`) still finds all 500 characters in the file (`tests/independent-read-pymupdf.out.json`); the visible page, and pdfjs-dist's text layer, stop at 406 in that run.
- **Recreated issued sheet** (`issuedDrawingPdf.ts` lines 29 to 33): one line, fitted with an ellipsis to the page width minus 135 mm at 6.5 pt. On the A3 landscape sheet (1190.6 pt wide) the line is 248 characters: 248 - 3 ("...") = 245 = "Checked by " (11) + the 39 character name + " (typed, not verified) | Limits: " (33) + **162** characters of limitations; with the 120 character name 245 - 164 leaves about 84. Other sheet sizes were not measured.
- The issue form's own note (seen in the captured form) says the name "is recorded with the issue and printed on the issue register and on each recreated issued sheet". The review states the whole sign-off and does not mention that anything will be cut; **"What the issue PDF keeps and does not carry"** (750 characters) does not mention the sign-off at all, and the recreated sheet's list (1210 characters) says the file "adds ... the issue's declared typed sign-off" without saying it can be cut (S7 observation; texts in `browser-new/q10-sign-off-green.json`). Their loss lists (`issuedConversionReport.ts`) record only characters a font cannot print.

## 5. Two records: the issue's sign-off and the export list's (observation S6b)

The issue carries the checker typed in the Drawing sheets issue form. The export list carries the PROJECT sign-off typed in Evidence & exports. In the journey the project sign-off is typed after the first issued-sheet downloads (S3 and S4), so those two list entries read "No professional sign-off recorded for this export" although each PDF prints a checker and limitations. After the project sign-off is changed to a different name (S6), a new download of the SAME typical issue's sheet prints the issue's checker ("... Brien, MEng CEng (synthetic)", 39 characters) while its list entry names the project's ("... Brien-Synth...tique, MEng CEng MIStructE ...", 120 characters). Both at desktop and tablet. The list's hash and revisions are right; the question is which checker the list should name for a file whose own text names another (owner question 3).

## 6. Expected-red runs (predictions committed before any run: `browser-new/predictions-q10-breaks.json`)

`browser-new/run-breaks.mjs` applies one exact-string change at a time, runs the whole journey at desktop and tablet, restores the file from a backup and compares git blob hashes (`browser-new/q10-breaks-result.json`, `q10-breaks-result.txt`). Predicted = the checks I wrote down as red at each size.

| Break | Predicted red per size | Found |
|---|---|---|
| A1 `issuedDrawingPdf.ts`: the recreated sheet prints "Limits: see register" | S3 sheet whole, S4 sheet after the reload (2) | the same 2 at both sizes |
| A2 `sheets.ts`: the register page no longer says "not an authenticated identity" | S1 register whole, S1 says-not-authenticated (2) | the same 2 at both sizes |
| A3 `exportSignOff.ts`: the limitations limit is 600 | S6 one-over-refused (1) | the same 1 at both sizes |
| A4 `exportLog.ts`: an export entry does not freeze the sign-off | S5 each-entry-carries-the-sign-off (1) | the same 1 at both sizes (`runs/break-A4-entry-not-frozen/`: five entries all reading "No professional sign-off recorded") |
| A5 `ArchitectSheets.tsx`: the history card drops the limitations | S2 card, S7 card at the limits (2) | the same 2 at both sizes (`runs/break-A5-card-drops-limitations/`: the card ends after the date) |
| A6 `sheets.ts`: the register block starts at y = 4 instead of 34 | S1 register whole, S1 says-not-authenticated (2) | **1**: S1 register whole is red; **S1 says-not-authenticated stayed green at both sizes, my prediction was wrong**: I worked from the at-the-limits geometry, where a 120 character name pushes "not an authenticated identity" onto the second line; the typical 39 character name leaves it on the first line, which at y = 4 is still on the page |

Five of six exactly as predicted, one prediction half wrong. Blob hashes: `issuedDrawingPdf.ts` `4faf4b53...`, `sheets.ts` `e8ed6e42...`, `exportSignOff.ts` `6fa13465...`, `exportLog.ts` `60af85b4...`, `ArchitectSheets.tsx` `ddc14ffe...`, each equal before and after its break; `git status -- src` empty after the last. The journey was extended once after the predictions were committed: observations only (S6b and the report texts), no check was added or changed. The captures of the other four breaks, and every break's downloads, were deleted to keep this folder small; the failing checks are in the result files.

## 7. What I opened and what I relied on

Opened (images, from the run of the same shots before the S6b and report observations were added; the committed captures are the re-run): `runs/green/tablet-834x1112-S7-history-card-at-the-limits.png` (both issues' cards, the at-the-limits card showing the whole 120 + 500 characters, fitting the tablet), `runs/green/desktop-1280x800-S1-review-states-the-sign-off.png` (the review states the checker, "typed, not verified", the limitations; the "What the issue PDF keeps and does not carry" disclosure closed), `runs/green/tablet-834x1112-S5-export-list.png` (the project sign-off form, the manifest, IFC and DXF entries carrying the sign-off in full and two "Drawing sheet (PDF)" entries reading "No professional sign-off recorded for this export"), `runs/break-A5-card-drops-limitations/tablet-834x1112-S2-history-card.png` (the card without the limitations; the issue form above it says the name "is recorded with the issue and printed on the issue register and on each recreated issued sheet"), `runs/break-A4-entry-not-frozen/desktop-1280x800-S5-export-list.png` (five entries all unsigned). PDFs: the at-the-limits register PDF and sheet (page geometry and text by PyMuPDF and pdfjs-dist), and the sweep files by the two readers; I did not view the PDF pages as rendered images.
Not opened: the other captures (phone, desktop S2, the older harnesses' captures); they rest on the checks, which read the page text. Captures are filed in the screenshot library under Q/Q-10/2026-11-10 (labels `q10-sign-off`, `q10-sign-off-red-<break>`).

## 8. Source changes that would help (NOT built; each needs the chief's GO; `scripts/who-lists.mjs` for the cost)

| Change | Files | Expires (ticked rows) |
|---|---|---|
| Warn at review time that part of the sign-off will not print (the review knows both texts and both widths) and say how much will | `ArchitectSheets.tsx` plus a new pure module for the measure | I-08, I-10, D-03, D-07, D-08, D-12, D-13, D-15 (the package row D-12 needs its re-proof) |
| Register page: wrap the sign-off into the room that exists, or print "continues in the issue record" at the cut | `sheets.ts` | I-08, D-08, D-12 (+ package route for D-12) |
| Issued sheet: when the line does not fit, end it with "see issue register" instead of cutting mid-text, or use two lines | `issuedDrawingPdf.ts` | I-08, D-13 |
| Make the form limits match what prints (for example 60 characters of name and about 150 of limitations on one sheet line) | `exportSignOff.ts` (constants), `ArchitectSheets.tsx` (maxLength) | the ArchitectSheets row list above |
| Name the issue's own sign-off on the list entry of an issued-sheet PDF | `ExportLogPanel.tsx` (named by no ticked row) and `exportLog.ts` | I-10 (for `exportLog.ts`) |

## 9. Owner questions (unnumbered, for the chief to number)

1. "Limitations remain attached to the issued result": must the WHOLE declared text print on every issued page, or is a cut with "..." and a pointer to the issue record acceptable? Today the register page cuts silently and the sheet cuts with an ellipsis.
2. Should the review warn when the sign-off will not print in full (how many characters will, per page), or should the form refuse what the page cannot hold (a limit that matches the page)?
3. For an issued-sheet PDF, which checker does the export list record: the issue's own, the project sign-off, or both? Today it records the project sign-off, which can differ from the name printed on the file.
4. Should the DXF, IFC and manifest carry the sign-off inside the file (DXF and IFC have header comments; the manifest edit is in `Studio.tsx`, which expires T-01, T-09, D-02 and R-08, and could carry Q-11's build object in the same edit)? Today it is in the list only.
5. (Standing) the name stays typed, not verified, until an account service is chosen.

## 10. Limits

Development server, headless Chromium, desktop and tablet (phone look only), synthetic strings and the demonstration design; one sheet (A-101, A3 landscape) measured; no quote PDFs or handover packages examined (the 2026-10-27 package says they are outside the export list and I did not re-open that). The reader for the older harness was changed only in a copy. No production, native or hardware claim. Jev review is pending and this is not an approval. The proof folder holds the downloaded PDFs of the sweep and the journey (about 4.5 MB in all) so both readers can be re-run.

Pin: Code commit `045e15700d1a92b7095e4a0db46daa0385017c92`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/sheets.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/issueSignOff.test.ts`. Re-proof: proof/growth/2026-11-10-q10-sign-off-analysis/README.md.
