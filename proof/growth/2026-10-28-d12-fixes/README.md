# D-12 review fixes: callouts follow the independent review

Row: D-12 Cross-sheet references and hyperlinks. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval. Synthetic fixture only (the built-in
demonstration design plus sheets added in the journey). Headless Chromium at desktop 1280x800 and tablet 834x1112, typing, key presses and clicks as real keyboard and pointer events (the
exceptions are named in the journey header). No production, native or hardware claim.

Branch `feature/editor-callouts-fixes` (clone `C:\repos\xray-engine-w-editor`), based on 13f9cbe0 (none of its files differ between 13f9cbe0 and the integration tip). Code commits bad9e3e9c (the fixes) and
56442b996 (a doc comment). Gates and every number are in `tests/gates.txt`. Source of the findings: `C:\repos\xray-coordination\review-2026-10-28\w-editor.md`, findings 6, 7, 8, 29 to 39 on D-12
(the older note, `proof/growth/2026-10-27-d12-callouts-links/README.md`, has a Corrections section that points here).

## What was wrong (from the review, and re-measured here by the red runs below)

1. **An armed callout followed the person to another sheet** (finding 6). `placing` was never cleared when the active sheet changed, and the paper's click handler never asked whether the armed
   reference belongs to the sheet on screen, so a click on S-002 saved Detail 3 (made on A-101) there, said "Callout placed", and showed nothing on S-002. On an A1 sheet the place could be off A-101's A3 paper.
2. **A smaller paper stranded callouts** (finding 7). The frame and title-block rule applied only at the moment of a click. Changing the paper from A1 to A3 left a callout at 600, 400 mm off the A3 sheet
   (printed outside the PDF page) or inside the title block.
3. **A callout to a superseded revision was drawn solid** (findings 8 and 30), not dashed as the old note and the proposed register wording said. Only archived and missing targets were dashed, and no run
   ever drew a dashed bubble.
4. **A label the PDF font cannot draw stopped every export** (finding 29). A reference label, a target sheet name or a pinned revision holding a character outside the standard font's set (a check mark, a
   Chinese character) made "Export sheet as PDF" fail, and "Export issue PDF" for any issue holding that sheet, so no issue could be recorded.
5. **The preview bubble was opaque and the PDF bubble was transparent** (finding 31): walls, hatching and dimension lines ran through the text of a bubble in the PDF only.
6. **Clicking a TARGET MISSING bubble reported success and opened nothing** (finding 32). The Open button of the reference list is disabled for a missing or archived target; the bubble was not.
7. **Caption lines could print inside the title block** (finding 33): the lowest allowed place kept only the bubble above the rule, not the lines printed under it.
8. **Only the combined "reissued" rule was tested** (finding 34): either half could be deleted with every test green.
9. **The note itself** (findings 35 to 39): the register wording blurred which of the 17 breaks ran in the browser; the pdf.js check that the link lands on S-002 held for any page with text; the 05 crops and the
   saved PDFs were not in the result record; "real pointer and keyboard events" overstated the form entry; the proposed Remaining left out limits the note names, and "backed up, restored" was never run.

## What changed

- **One geometry file** `sheetCalloutGeometry.ts`: the bubble radius, the caption line positions, the frame and title-block distances. The glyph (`sheetCallouts.ts`) and the placement limit
  (`sheetCalloutPlacements.ts`) both read it, so the limit cannot drift away from what is drawn. The lowest place now allows two caption lines and a millimetre of clearance: 243 mm on A3 (it was 247), 540 mm on A1 (544).
- **`placementRefusal`**: a click for an armed reference that no longer exists, or that was made on another sheet, is refused with a reason ("That reference no longer exists, so it cannot be placed." /
  "That reference was made on another sheet. Open that sheet to place it.") and the armed state is cleared. `ArchitectSheets.tsx` also clears the armed callout whenever the active sheet or the
  inspected issue changes.
- **`clampCalloutPlacements`**: changing the paper brings that sheet's callouts inside the new frame in the same undo step, and says how many it moved ("2 callouts were moved inside the frame of the new
  paper size."); Undo and Redo name that step "change sheet layout and callouts". `calloutsForSheet` takes the sheet's paper and prints a place beyond it at the nearest place inside, so a design saved earlier
  (or edited outside the app) still prints every callout on the page, in the sheet PDF and for each sheet of an issue-set PDF on that sheet's own paper. The placer lists the place that is drawn, not the saved one.
  A place saved under the earlier rule in the lowest 4 mm band prints up to 4 mm higher; its saved value stays until the person moves it.
- **Dashed means "do not trust it"**: superseded, archived and missing are all dashed (outline and divider in the warning colour, a dash pattern in the PDF).
- **Filled bubble**: the glyph carries the fill (`#fffefa`, the paper colour) and the preview and the PDF both draw it.
- **`printable()`**: every text the glyph prints (label, target sheet number or name, pinned revision) is passed through the set the PDF's standard font can draw (Basic Latin, Latin-1, the 27 extra signs of Windows
  code page 1252); anything else prints as one question mark. A test checks the rule against the font itself, for all 65,000 characters of the basic plane. The preview shows the same text the PDF prints.
- **An unavailable bubble says why** when clicked ("Detail 3 cannot be opened. The sheet Drawing sheet 2 is archived. Recover it from Archived drawing sheets to open it.") instead of reporting success, and
  `openReference` no longer keeps an issue id the history does not have.
- `SheetReferences.tsx`: the panel says "Place a reference on the sheet (Callouts on this sheet) to print it as a callout. In an issued PDF set, a callout to another sheet of that issue is a link." The doc
  comment of `sheetReferenceRules.ts`, which said there is no drawn callout, is corrected.
- Tests: 11 new in `sheetExport.test.ts` (names start "D-12:"), listed in `tests/gates.txt`. The proof scripts: `browser/d12-fixes.mjs` (this package's journey), `tests/red-mutations.mjs`, and in the older package
  `tests/pdfjs-links.mjs` (a real page-identity check, with a self-test that makes it fail) and `browser/d12-callouts.mjs` (records its PDFs and crops; header says what is not real input).

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/architect/sheetExport.test.ts` (23), `issueSet.test.ts` (24) | 47 pass; 11 are new, all in `sheetExport.test.ts`, names start "D-12:" (18 D-12 tests in all) |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 40 of 40 turn at least one test red (17 are the original D-12 breaks with current target text, 23 are new); restored 47/47 |
| Browser journey, green | `browser/d12-fixes.mjs` / `d12-fixes.json` | 10 scenarios, 84 checks pass at each viewport, 0 browser errors, commit 56442b996, no uncommitted change in the source paths; 15 captures and 11 exported files per viewport are in the record with their sha256 |
| Red, previous `ArchitectSheets.tsx` and `editingFeedback.ts` | `browser/d12-fixes.red-app.json` | `armed`, `paper`, `archived`, `missing` each fail at the check that names the fix, at both viewports (8 of 8) |
| Red, previous callout and placement code, hook, placer, `sheets.ts` and `ArchitectSheets.tsx` | `browser/d12-fixes.red-callouts.json` | `limit`, `superseded`, `winansi`, `legacy` each fail at both viewports (8 of 8) |
| Red, previous `sheets.ts` only | `browser/d12-fixes.red-pdf.json` | `superseded` fails at "fills both bubbles with the paper colour" at both viewports: the dash pattern still comes from the glyph, the fill does not |
| Red, previous `SheetReferences.tsx` | `browser/d12-fixes.red-refs.json` | `sentence` fails at both viewports |
| Older journey, re-run on the fixed code | `proof/growth/2026-10-27-d12-callouts-links/browser/d12-callouts.mjs` / `.json` | 34 checks pass at each viewport on the fixed tree (56442b996), 0 browser errors, no uncommitted change in the source paths; the four PDFs and the 05 crop of each viewport are now recorded in the result with their sha256 |
| PDFs read by pdf.js | `proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links.mjs` / `.json` | both viewports: the Rev A set has one link, on the first sheet, to page 3, whose title block reads S-002 (checked); the Rev B set has one link to the same page; the single-sheet PDF has none. The PDFs read are the re-run's |
| pdf.js reader self-tests | `.../tests/pdfjs-links-red.mjs` / `.json` | a copy with the Rev A link pointed at the sheet's own page is rejected; the reader told to expect S-003 on the page the link lands on is rejected on the page identity |

The review-fix journey, scenario by scenario (each in its own browser context from a freshly loaded demonstration; the numbers are checks, the last of each is "no browser errors"):

- `armed` (8): arm Detail 3 on A-101, change to S-002: no placing cursor and no "Click on the paper" line; a click on S-002's paper places nothing and says nothing was placed; back on A-101 Detail 3 is still not
  placed and the saved design holds no placement; arm it again, remove the reference with its Remove button, click the paper: refused with "That reference no longer exists, so it cannot be placed." and nothing saved.
- `paper` (14): on A1 place Detail 3 at 600, 400 and Section A at 300, 530; change the paper to A3: "2 callouts were moved inside the frame of the new paper size."; both bubbles, with their text, lie inside the
  frame and above the title block rule in the preview; the placer reads 406 across, 243 down for Detail 3; the exported A3 PDF prints both on the page; Undo is named "Undo: change sheet layout and callouts" and gives
  back A1 and the places 600, 400; Redo is named alike and puts the A3 paper and the moved callouts back.
- `archived` (6) and `missing` (8): a callout to an archived sheet, and one to a pinned issue that Undo took out of the history, read TARGET ARCHIVED / TARGET MISSING in the warning colour, dashed; clicking them says
  "<label> cannot be opened. <why>" and opens nothing (no banner, no way back to the live design, no "Opened" report).
- `limit` (10): Rev A issued, a reference pinned to it placed 2 mm above the lowest place the rules give (243 mm on A3); a place lower than that (246) is refused with the frame message; after Rev B the callout is superseded with two
  caption lines and both end above the 255 mm rule on the paper, and in the exported PDF the last line is above the title block rule.
- `superseded` (12): the bare sheet is exported first; after Rev A the pinned callout is solid; after Rev B it is dashed in the warning colour with the red SUPERSEDED line and the live callout beside it is still solid;
  both bubbles are filled with the paper colour on the preview; the issue-set PDF strokes exactly one bubble with a `[2 2] 0 d` dash pattern; the sheet PDF has 12 shapes filled with `#fffefa` and stroked in one
  operation against 10 on the bare sheet (the drawing's own marks include 10 such shapes; the check is on the difference, and its name still says "the bare sheet had none", which is wrong); the PDF is opened in
  the app's own viewer and the bubbles cropped.
- `winansi` (6): a label with a check mark: the sheet PDF and the issue-set PDF are made, both print "Det ? 3", and the preview shows the same text.
- `legacy` (7): a design saved with a place at 600, 400 on an A3 sheet: the preview draws it at 406, 243 inside the frame, the placer reads where it is drawn, and the PDF prints it on the page there.
- `unreadable` (10): the saved references overwritten with text that is not JSON: the placer says they cannot be read, no callout is drawn, nothing can be placed; the sheet PDF and the issue-set PDF are still made and each
  says it was made without callouts; with the record put back the callout is on the paper again.
- `sentence` (3): the References panel reads the new sentence and no longer the old one.

### Captures, opened and what I saw (`runs/<viewport>/`, one set per viewport; red runs keep `red-state-<scenario>.png` in `runs-red-<variant>/`)

- `01a-s002-click-placed-nothing.png`: S-002's paper (title block "S-002 / REV A / A3") with the plan and no bubble on it, after a click that came while Detail 3 (made on A-101) had been armed before the sheet changed.
  On the tablet the whole small paper, with the Drawing sheet panel beside it.
- `01b-a101-detail-3-not-placed.png`: back on A-101, "Callouts on this sheet" lists Detail 3 as "Not placed: it is not printed on the sheet", an enabled "Place Detail 3 on the sheet" and a greyed "Remove from sheet",
  with "Active drawing sheet saved." below. The paper is at the foot of the frame (tablet: the plan is visible and has no bubble).
- `01c-removed-reference-refused.png`: the framed alert "That reference no longer exists, so it cannot be placed." above the collapsed lists and the paper (no bubble).
- `02a-paper-shrunk-notice.png`: "2 callouts were moved inside the frame of the new paper size." at the top, the Paper size box showing A3 with the focus ring, the top of the paper below.
- `02-paper-shrunk-callouts-kept.png`: the A3 paper with two small bubbles just above the title block rule, one at the right frame edge (Detail 3) and one near 300 mm across (Section A). At 1:1 their text cannot be read.
- `03a-archived-target-reason.png`: the alert "Detail 3 cannot be opened. The sheet Drawing sheet 2 is archived. Recover it from Archived drawing sheets to open it." with "Archived drawing sheets (1)" below.
- `03-archived-target-bubble.png`: a dashed red bubble outside the left wall of the plan with a red caption under it that reads TARGET ARCHIVED (small at 1:1).
- `03b-missing-target-bubble.png` and `03c-missing-target-reason.png`: the same for a missing issue (TARGET MISSING), and the alert "Gone ref cannot be opened. The issued revision this points to is no longer in the project's
  issue history." above "Drawing revisions & history: No issues yet".
- `04-lowest-callout-captions-above-title-block.png`: after Rev B, a dashed red bubble just above the title block rule with two caption lines under it, "Rev A" and "SUPERSEDED", both above the rule; revision B, title block
  "A-101 / REV B / A3". (Tablet: the panel is scrolled so that a table shows above the paper.)
- `05-superseded-callout-dashed.png`: "Detail 3" solid beside the dashed red "Rev ref" with its red caption; revision B.
- `06-sheet-pdf-bubbles-3x.png`: the exported sheet PDF as the app's own viewer (pdf.js) draws it, cropped at 3x: "Detail 3 / S-002" with a solid outline and "Rev ref / S-002" with a dashed red outline and "Rev A" and a red
  "SUPERSEDED" under it. No line passes behind a bubble in this crop, so it does not show the fill.
- `07-label-with-a-check-mark.png`: a small bubble left of the plan; on the desktop its text reads "Det ? 3 / S-002" at the size the screen gives it, on the tablet it is a small circle whose text cannot be read. The DOM check and
  the PDF text run carry the proof.
- `08-callout-beyond-the-paper.png`: one bubble at the bottom right of the frame, just above the title block, for the design that holds a place at 600, 400 mm.
- `09-references-panel-sentence.png`: "Cross-sheet references": "References from A-101 to another sheet or to one of its issued revisions. Opening one shows that sheet at that revision. Place a reference on the sheet (Callouts on
  this sheet) to print it as a callout. In an issued PDF set, a callout to another sheet of that issue is a link.", then "No references from this sheet yet." and the form.
- `10-references-unreadable.png`: "Saved sheet references could not be read. They are preserved; adding or removing references is blocked." with no rows to place, and under it the earlier status "Callout placed. It prints on this
  sheet's PDF." still showing; the paper below has no bubble.
- The PDFs themselves are in `runs/<viewport>/` (`sheet-A-101-bare.pdf`, `sheet-A-101-rev-B.pdf`, `issue-set-rev-B.pdf`, `sheet-A3-after-shrink.pdf`, `sheet-A-101-lowest-callout.pdf`, `sheet-A-101-label.pdf`,
  `issue-set-label.pdf`, `sheet-A-101-beyond-paper.pdf`, `sheet-A-101-unreadable.pdf`, `issue-set-unreadable.pdf`), each with its size and sha256 in `browser/d12-fixes.json`.

## Limits (what this does not show)

- One synthetic design (the demonstration plus sheets added in the journey), two window sizes, headless Chromium. No paper print. No PDF reader window followed a link; pdf.js, a second reader,
  resolves each destination from the saved file (older package, `tests/pdfjs-links.mjs`).
- Links exist only in the issue-set PDF and only to live sheets of that issue. A single-sheet PDF prints the target's number and has no link; re-created issued PDFs carry no callouts; the assistant's
  drawing-pdf export prints none (see below).
- A reference still points at a whole sheet, not at a detail or a place on it. It is made in the form and then placed, not made by clicking on drawing content. The Section tool still stores no target.
- The references record is still browser-local and not part of the design. A backup carries the places (they are in the design) but not the references, so a backup restored in another browser profile
  prints no callouts. No backup or restore was run, here or in the older package; what a unit test shows is that the places survive a JSON round trip of the design.
- A bubble opens by click only. The keyboard route to the same target is the Open button of the reference list, and the placer's rows and buttons are the keyboard route to placing. The paper is one `role=img`.
- `printable()` prints a question mark for anything outside the PDF font's set, so a label typed in another script (Chinese, Greek, a Maori macron) reads with question marks on paper, in the PDF and in the
  preview. Embedding a Unicode font would need a font file and is a larger change; it is not made here. The title block is not covered (below).
- The lowest place moved up by 4 mm (A3 247 to 243, A1 544 to 540). A place saved in that band prints up to 4 mm higher until it is moved; the saved value is not rewritten.
- A smaller paper moves a place to the nearest place inside the frame. Two places can end up on top of each other, and a bubble can sit over drawing content: there is still no collision avoidance.
- The fill is proved by a content-stream count (12 shapes filled with `#fffefa` and stroked in one operation against 10 on the bare sheet, the difference being the two bubbles), not by a picture: capture 06
  shows no line passing behind a bubble.
- At 1:1 the bubble text is about 2 px tall. The legible evidence of the symbol is capture 06, the exported PDF drawn by the app's own viewer at 3x.
- The `legacy` scenario writes a saved design that holds an out-of-frame place before the page loads, and the `unreadable` scenario overwrites the saved references with text that is not JSON; no screen
  can produce either. `unreadable` has no red variant because it proves a path that already existed (no code change). Its status line still shows "Callout placed" from the earlier placing (capture 10).

## Found outside my slice

- **The title block of the sheet PDF stops the export on any character outside the PDF font's set.** It draws the project name, the address, the sheet number and the design revision with the standard
  font. Measured at 56442b996 with a check mark in each of the four: `exportDrawingPdf` throws `WinAnsi cannot encode "..." (0x2713)` every time. U+0101 (a with a macron), which Maori place names use, is
  not in the font's set (the character-by-character test lists all 218 it has), so a project address in Otahuhu or Mangere written properly would stop "Export sheet as PDF" the same way. D-07 (title
  block) is a verified row, so I did not change it here. The same `printable()` could be applied where the title block is drawn and fitted, and in the issue register page; I can do it on its own
  branch if the chief wants it.
- **The assistant's drawing-pdf export prints no callouts** (`src/studio/assistant/exportTools.ts` line 79 calls `exportDrawingPdf(view)` with no options; w-assistant holds that folder). Nor do
  `alterationExport.ts` and `issuedDrawingPdf.ts`, which is by design for an issued drawing re-created from a snapshot.
- `src/studio/architect/issueSignOff.test.ts` reads PDF streams with a byte pattern that can drop a stream ending in a carriage return (already reported with the C-13 fixes).
- The proof-expiry tool reports at this tip (my base 13f9cbe0 plus these commits): 15 verified rows current, 0 expired; 43 partial rows with a pinned proof, 23 fresh and 20 stale (E-14, E-15, Q-12,
  U-09, U-13, U-05, U-02, U-11, U-01, Z-09, Q-07, Q-04, C-13, D-12, C-12, Q-10, T-05, T-08, R-08, R-07). I took no baseline at 13f9cbe0, so I do not say which of these this branch makes stale; D-12
  itself, C-13 (`sheets.ts`), Q-07 and Q-10 (`ArchitectSheets.tsx`) name files this branch changes. No verified row moves and I re-proved nothing.

## Proposed register wording (D-12, replaces the one in the 2026-10-27 note; not applied; the row stays partial)

State: partial (D-12 callouts, 2026-10-27, review fixes 2026-10-28; Jev review pending). Design > Architectural workspace > Drawing sheets > Callouts on this sheet lists each cross-sheet
reference made on the active sheet. Place <label> on the sheet, then a click on the paper puts a 12 mm detail bubble there, filled with the paper colour: the tag above a divider, the target's printed
sheet number below, a pinned reference's revision beneath. A target that cannot be trusted (superseded, archived or missing) draws the outline dashed and says SUPERSEDED, TARGET ARCHIVED or TARGET
MISSING in red; clicking such a callout says why it cannot be opened. A place is refused, with a reason, in the title block or lower than its caption lines allow, for a reference that has been removed or
was made on another sheet; an armed callout is cleared when the sheet changes. A smaller paper brings that sheet's callouts inside its frame and says how many it moved (one Undo takes it back); a place
saved beyond a sheet's paper prints at the nearest place inside it. Text the PDF's standard font cannot draw (a label, a target sheet name, a pinned revision) prints as a question mark. The place is
part of the design: saved, undone and redone with it. The exported sheet PDF prints each bubble where it was placed. In the issued PDF set a callout to a live sheet in the same issue is a link annotation
over its bubble that pdf.js resolves to that sheet's page (its sheet number read from the page); a callout to a sheet outside the issue, or pinned to an earlier revision, is printed and is not a link;
a callout pinned to a revision that the issue being made supersedes is printed SUPERSEDED. Clicking a bubble on the paper opens its target. Evidence: 18 D-12 unit tests in the two registered suites
(11 added by the review fixes), 40 deliberate breaks each turn a test red; headless Chromium at both viewports: the original journey (34 checks each, re-run on the fixed code) and the
review-fix journey (84 checks each, ten scenarios) pass, and with the previous files put back each scenario that covers a fix fails at the check that names it. Code commits bad9e3e9c and 56442b996
(replace with the merge commit). Code: `src/studio/architect/sheetCallouts.ts`, `sheetCalloutPlacements.ts`, `sheetCalloutGeometry.ts`, `useSheetCallouts.ts`, `SheetCalloutPlacer.tsx`, `ArchitectSheets.tsx`,
`SheetReferences.tsx`, `sheets.ts`, `editingFeedback.ts`. Proof: `proof/growth/2026-10-27-d12-callouts-links/README.md` and `proof/growth/2026-10-28-d12-fixes/README.md`.
Remaining: Partial: a reference points at a whole sheet, not at a detail or a place on it, and is made in the form and then placed, not made by clicking on drawing content; the Section tool still
stores no target; links exist only in the issued PDF set and only to live sheets of that issue (not in a single-sheet PDF, not in re-created earlier issues, not in the assistant's drawing export); no PDF
reader window followed a link; a bubble opens by click only; the references record is browser-local, so a backup restored in another browser profile carries the places but prints no callouts (no backup
or restore was run); text outside the PDF font's set prints as a question mark; callouts have no collision avoidance; no paper print; one synthetic design in headless Chromium at two sizes; and the
title block of the sheet PDF (project name, address, sheet number, revision) still stops the export on a character the PDF font cannot draw (outside D-12).

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`):

    node --experimental-strip-types --test src/studio/architect/sheetExport.test.ts src/studio/architect/issueSet.test.ts
    node proof/growth/2026-10-28-d12-fixes/browser/d12-fixes.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-28-d12-fixes/tests/red-mutations.mjs
    node proof/growth/2026-10-27-d12-callouts-links/browser/d12-callouts.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links.mjs
    node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links-red.mjs

The four red browser runs are `--expect-red=app`, `--expect-red=callouts`, `--expect-red=pdf` and `--expect-red=refs` with the previous files put back (`git show 13f9cbe0:<path>`, the files named
in the journey header) and the committed ones restored afterwards (`git show HEAD:<path>`); `git status` under `src` was empty after each. `--scenario=<name>` and `--only=<viewport>` run part of the
journey while developing; the committed evidence is always a full run.
