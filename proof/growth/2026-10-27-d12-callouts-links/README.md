# D-12: callouts drawn on the sheet, and links in the issued PDF set

Row: D-12 Cross-sheet references and hyperlinks. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval.
Fixture: the built-in demonstration design plus two added sheets (synthetic). Headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer and
keyboard events. No production, native or hardware claim.

Branch `feature/editor-sheet-callouts` (clone `C:\repos\xray-engine-w-editor`), based on e6fe47a5. Code commits 431537c8, e599b609, 107e13bc, 73529502.
Gates and every number below are in `tests/gates.txt`.

## Corrections (2026-10-28, independent review)

The review found things in this note, and in the code it describes, that were wrong. Each is named here with where it is resolved. The fixes and their proof are in
`proof/growth/2026-10-28-d12-fixes/README.md` (branch `feature/editor-callouts-fixes`, code commits bad9e3e9c and 56442b996). The text below is left as it was written, except where it says
"corrected" or "replaced".

- **Superseded callouts were solid, not dashed.** "What changed" 2 says a target that cannot be trusted is drawn dashed. Only archived and missing targets were; a callout to a superseded revision had a solid
  outline and a red caption, and the green result of this package records `"dashed":false` for it. No run had ever drawn a dashed bubble. Fixed in code: superseded, archived and missing are all dashed, in the
  glyph, in the PDF (a dash pattern) and on the paper, each proved in the new package.
- **"One glyph function feeds the paper preview (SVG) and the PDF, so they cannot disagree" was true of the shapes and the text only.** The preview filled the bubble with the paper colour and the PDF did not,
  so a wall or dimension line under a bubble ran through its text in the PDF. The glyph now carries the fill.
- **"Click a bubble ... and its target opens, as the Open button does" was false for a bubble whose target cannot be opened.** A missing target reported "Opened the referenced issued revision." and opened nothing; an
  archived one raised the sheet-selection error. The Open button is disabled for both. A click now says the callout cannot be opened and why.
- **Other defects the review found in the code**, all fixed and proved in the new package: an armed callout survived a change of sheet and could be placed on the other sheet; a smaller paper left callouts off the
  sheet or in the title block; the lowest allowed place let the caption lines cross the title block; a label, target sheet name or pinned revision holding a character outside the PDF font's set stopped the sheet PDF and
  every issue-set PDF holding the sheet.
- **Only the combined "reissued" rule was tested** ("What changed" 5): deleting either half left every test green. Each half now has its own test and its own deliberate break.
- **The pdf.js link check did not check the page.** The assertion read `includes("S-002") || text.length > 0`; pdf.js returns a sheet's title block as one run ("S-002 | REV A | A3"), so the first half was always
  false and the second held for any page with text. `tests/pdfjs-links.mjs` now reads the sheet number from the title block of the page the link lands on, and `tests/pdfjs-links-red.mjs` has a second self-test that
  makes it fail. The page index was and is checked as before.
- **The 05 crops and the saved PDFs were not recorded in `browser/d12-callouts.json`** ("exports": []). The journey now records each one with its size and sha256.
- **"Real pointer and keyboard events" overstated the form entry.** Labels were typed with Playwright `fill()` and the sheet, target and revision pickers set with `selectOption()`, which set the value directly. The
  header of `browser/d12-callouts.mjs` now says so. Placing and clicking callouts, Undo and Redo, the issue checkboxes and the revision field were real events. The new journey types and uses arrow keys.
- **The "17 deliberate breaks" ran against the two unit suites only.** The browser had one deliberate break (the previous `sheets.ts`), which failed at check 18 at each viewport. The proposed register wording below blurred
  that; it is replaced by the wording in the new package. Those 17 breaks, with their target text brought up to date, are the first block of `proof/growth/2026-10-28-d12-fixes/tests/red-mutations.mjs`; this
  package's own `tests/red-mutations.mjs` no longer matches the code (four target lines changed) and is kept as the record of what ran at commits 431537c8 to 73529502.
- **The References-panel sentence** ("not links inside the exported PDF", listed under "Found outside my slice" below) is fixed in `SheetReferences.tsx`, with the doc comment of `sheetReferenceRules.ts` that said
  there is no drawn callout.
- **Limits that the proposed wording left out** ("backed up, restored" was never run, only a JSON round trip in a unit test; the unreadable-references path had no run) are in the new note. The unreadable-references path
  is now driven in the browser (scenario `unreadable`).

## The boundary this works on

The register says (Remaining): "there is no drawn callout symbol on the sheet and no hyperlink inside the exported PDF; the register's 'detail callout' is
delivered as a record in the sheet register that the person follows with Open. Someone holding only the printed or PDF sheet cannot follow it. A reference
points at a whole sheet, not at a detail or a place on it, and is not created by clicking on the drawing. The Section tool still stores no target."

## What was wrong, measured (at e6fe47a5)

- `sheets.ts` and `issueSet.ts` contain no code that draws a callout or writes a link annotation (`git grep` for Annots, Subtype, Link and Dest finds nothing).
- Red run: with the old `sheets.ts` under the new screen, both viewports reach the exported sheet PDF and it holds none of the text "Detail 3" or "S-002"
  (the text found is `[]`, in `browser/d12-callouts.red.json`).
- The References panel says of itself: "These are records in the sheet register, not links inside the exported PDF." That is visible in both
  `runs-red/*/red-state.png`.

## What changed

1. **Place.** Design > Architectural workspace > Drawing sheets > "Callouts on this sheet" lists the references made on the active sheet. "Place <label> on
   the sheet" arms the paper (crosshair, and a line saying where to click); one click puts the bubble there, to 0.1 mm. "Move" and "Remove from sheet" work
   the same way. A click outside the frame or in the title block is refused with a reason ("Place the callout inside the sheet's frame, above the title block.")
   and nothing changes. A reference has one place; placing it again moves it. At most 200 per design.
2. **The symbol.** A 12 mm bubble split by a divider: the reference's label above (shortened to 9 characters, with ".." when cut), the printed number of the
   sheet it points to below (8 characters). A pinned reference adds a caption "Rev A". A target that cannot be trusted draws the bubble dashed and says so in red:
   SUPERSEDED, TARGET ARCHIVED or TARGET MISSING. One glyph function feeds the paper preview (SVG) and the PDF, so they cannot disagree.
3. **The sheet PDF** prints each bubble where it was placed. With none placed the sheet is drawn as before (a test compares).
4. **The issue-set PDF** makes each callout whose target is a live sheet in the same issue a link annotation (Subtype Link, Rect = the 12 mm bubble box,
   Border 0, Dest = the target's page, Fit). A callout to a sheet outside the issue, pinned to an earlier revision, or whose target is archived or missing is
   printed and is not a link: there is no page in that file to go to.
5. **The issue being made.** A callout pinned to Rev A of a sheet that the issue being made re-issues (here S-002, issued again as Rev B) prints SUPERSEDED in
   the Rev B PDF. The flag mirrors what `recordDrawingIssue` records after the export, so the PDF does not wait for it.
6. **Click a bubble** on the paper preview and its target opens, as the Open button does (unless a placement is armed). For a pinned reference that is the issued
   revision with its banner.
7. **Where a place is kept.** In the design: `calloutPlacements` in the architect project (optional, so earlier designs stay valid; unique per reference; positions
   0 to 2000 mm). It is saved, backed up, restored and undone with the design. My first version kept it in a new browser record `xray:sheet-callouts`; the
   existing guard "every persisted data store has an adversarial adapter" failed on it (the adapter file is held by w-storage) and I moved it into the design
   rather than around the guard. Undo and Redo read "change callouts" (they said "change design settings").

Files: new `sheetCalloutPlacements.ts`, `sheetCallouts.ts`, `useSheetCallouts.ts`, `SheetCalloutPlacer.tsx`, `sheetCallouts.css`; changed `model.ts`, `sheets.ts`,
`ArchitectSheets.tsx`, `editingFeedback.ts`; tests appended to the registered `sheetExport.test.ts` and `issueSet.test.ts` (7 new, names start "D-12:").

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/architect/sheetExport.test.ts`, `issueSet.test.ts` | 36 pass (29 before, 7 new) |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 17 of 17 turn at least one D-12 test red; restored 36/36 |
| Browser journey, green | `browser/d12-callouts.mjs` / `d12-callouts.json` | 34 checks pass at each viewport, 0 browser errors. First run at commit 73529502; re-run 2026-10-28 on the fixed tree (56442b996) with the same 34 checks, and the saved PDFs and the 05 crop are now recorded in the result (8 files, 4 a viewport, with their sha256) |
| Browser journey, red | `browser/d12-callouts.red.json` | previous `sheets.ts`: 17 pass, then both fail "the sheet PDF prints Detail 3 and S-002" |
| PDFs read by pdf.js | `tests/pdfjs-links.mjs` / `.json` | link resolves to page 3, the page whose title block reads S-002 (checked from 2026-10-28; before that only the page index was), 12 x 12 mm, both viewports; the PDFs read are the re-run's |
| pdf.js reader self-tests | `tests/pdfjs-links-red.mjs` / `.json` | a copy with the link pointed at the wrong page is rejected; the reader told to expect S-003 on the page the link lands on is rejected on the page identity (second case added 2026-10-28) |

The browser journey, in order: add two sheets (S-002, S-003) and two references through the form; both listed as not placed and none on the paper; arm one and
see the cursor and the line; click: the bubble is on the paper, trusted (not dashed, no warning), within a screen pixel of the click; the list says where; a
click in the title block is refused and places nothing; place the second; Undo takes the second off and leaves the first (the button is named "Undo: change
callouts"), Redo puts it back; reload: both still there; export the sheet PDF: "Detail 3" above the divider and "S-002" below, near where it was placed, and
the same for Section A; the single-sheet PDF has no link; issue A-101 and S-002 as Rev A: one link, on the first sheet, to the second sheet's page, covering
the bubble to a hundredth of a millimetre; the callout to S-003 (not in the issue) is printed and not linked; click the Detail 3 bubble on the paper and S-002
opens; pin a reference to Rev A and click it: the issued revision opens with its banner; issue Rev B: its PDF prints that callout as Rev A / SUPERSEDED with no
link while the live ones still link; once Rev B is recorded the paper shows the same callout superseded; open the exported sheet PDF in the app's own viewer
and crop the bubbles.

### Captures, opened and what I saw (`runs/<viewport>/`, one set per viewport)

- `01-references-not-placed.png`: the "Callouts on this sheet" section: a sentence, then two rows, Detail 3 and Section A, each "Not placed: it is not printed on
  the sheet", with an enabled "Place ... on the sheet" button and a greyed "Remove from sheet". Below: "Active drawing sheet saved", "Archived drawing sheets (0)",
  "Issue a drawing set (0 of 3 selected)". On desktop the paper is below the fold, so "nothing on the paper" rests on the DOM check, not on this picture; on
  tablet the top of the paper is at the foot of the picture and shows no bubble.
- `02-callouts-on-the-paper.png`: the A3 paper preview with the plan (STUDIO, WORKSHOP). Two bubbles: "Detail 3 / S-002" outside the left wall, "Section A /
  S-003" inside the studio. At 1:1 the text is tiny; the tablet bubbles are small circles at the same paper positions and their text is not legible at that size.
- `03-pinned-callout-rev-a.png`: a third bubble to the right, "Rev ref / S-002" with the caption "Rev A" under it. The form says revision A.
- `04-pinned-callout-superseded.png`: the same third bubble after Rev B is recorded. Re-run 2026-10-28 on the fixed code: its outline is now dashed in the warning colour, with "Rev A" and a red
  "SUPERSEDED" under it (tiny); in the first run of this note the outline was solid. The form says revision B and the title block reads REV B.
- `05-sheet-pdf-bubbles-3x.png`: the exported sheet PDF drawn by the app's viewer at 3x and cropped: two circles, each split by a horizontal divider, "Detail 3"
  over "S-002" and "Section A" over "S-003", crisp vector lines, text centred in each half. This is the legible evidence of the symbol.
- `runs-red/*/01-...png` and `02-...png`: the red run, with the previous `sheets.ts` under the current screen. They look like the green ones (the screen is at the
  tip): the placer rows, then the preview with both bubbles. So on screen the callouts are there while the old export prints none of them.
- `runs-red/*/red-state.png`: where the page was when the red run stopped: the top of the Drawing sheets panel (desktop) and the references list with Open and
  Remove for both references (tablet). They do not show the failure; the empty PDF text is in `d12-callouts.red.json`.
- The PDFs themselves: `runs/<viewport>/sheet-A-101.pdf`, `issue-set-rev-A.pdf`, `issue-set-rev-B.pdf`.

## Limits (what this does not show)

- Links exist only in the issue-set PDF. A single-sheet PDF prints the target's number (so someone with the paper can find the sheet) but has no link.
- A link needs the target to be a live sheet in the same issue. A callout pinned to an earlier revision, to a sheet outside the issue, or to an archived or
  missing sheet is printed and is not a link.
- Re-created issued PDFs (the frozen earlier issues) carry no callouts.
- A reference still points at a whole sheet, not at a detail or a place on it. It is still made in the form (label and target) and placed afterwards, not made by
  clicking on drawing content. The Section tool still stores no target.
- The references themselves are still in their browser-local record. `SheetReferences.tsx` is held by w-storage, so `useSheetCallouts` polls that record every
  400 ms instead of subscribing to it. A design restored on another device brings the places but not the references; a place whose reference is missing is not
  drawn and is dropped the next time a callout is placed.
- A bubble opens by click only. The keyboard route to the same target is the Open button in Cross-sheet references, and the placer's rows and buttons are the
  keyboard route to placing. The paper itself is one `role=img`, so the bubbles are not separate stops for assistive technology.
- The "references unreadable" path (the placer shows the problem and disables placing; an issue is made without callouts and says so) was in the code with no unit test or browser run driving it.
  (Corrected 2026-10-28: the new journey's scenario `unreadable` drives it at both viewports.)
- No PDF reader window followed a link. pdf.js, a second reader, resolves the destination from the file; that is not a click in Acrobat, Preview or Edge.
- One synthetic design, two window sizes, headless Chromium. No paper print.
- My choices, not a drafting standard: 6 mm radius, label 9 and number 8 characters, bubbles at least 14 mm from the paper edge and above the title block. The
  bubble has no collision avoidance: it can sit over drawing content or another bubble.

## Found outside my slice

- `SheetReferences.tsx` line 37 still says "These are records in the sheet register, not links inside the exported PDF." After this change that is only half true.
  Suggested wording once w-storage releases the file: "Place a reference on the sheet (Callouts on this sheet) to print it as a callout. In an issued PDF set, a callout to
  another sheet of that issue is a link." (Done 2026-10-28 with that wording, once the file was released; the screen shows it in capture `09-references-panel-sentence.png` of the new package.)
- A reader that finds PDF content with a pattern over the raw bytes ("stream" to "endstream") drops a stream whose last compressed byte is a carriage return
  (the byte is taken for part of the delimiter). My first reader did this and reported the Rev B page as having no text. The existing `contentOperators` in
  `pdfStyleParity.test.ts` and the C-13 `pdf-marks.mjs` read bytes that way and can have the same hole; the D-12 readers go through pdf-lib instead.
- This branch and C-13 both edit `sheets.ts`, `ArchitectSheets.tsx`, `model.ts` and `editingFeedback.ts`. A `git merge-tree` trial shows one conflict, the import
  block in `ArchitectSheets.tsx` (keep both sides); T-08 is clean against both. The combined tree was not built.
- On this branch the proof pins of C-13, Q-07 and Q-10 (and D-12 itself) show stale because of `ArchitectSheets.tsx` and `sheets.ts`. All four are partial, so no
  verified row moves.

## Proposed register wording (replaced 2026-10-28)

The wording that stood here said that a superseded target is drawn with a dashed outline (it was not), that the place is "backed up, restored" (no backup or restore was run), and that "17 deliberate breaks
each turn a test red" in the browser and in 36 unit tests (the 17 ran against the two unit suites only; the browser had one break). Do not apply it. The corrected wording is in
`proof/growth/2026-10-28-d12-fixes/README.md`, section "Proposed register wording".

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`):

    node --experimental-strip-types --test src/studio/architect/sheetExport.test.ts src/studio/architect/issueSet.test.ts
    node proof/growth/2026-10-27-d12-callouts-links/browser/d12-callouts.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links.mjs
    node proof/growth/2026-10-27-d12-callouts-links/tests/pdfjs-links-red.mjs
    node proof/growth/2026-10-27-d12-callouts-links/tests/red-mutations.mjs      (historical: four of its 17 target lines no longer exist; run proof/growth/2026-10-28-d12-fixes/tests/red-mutations.mjs instead, which holds all 17 with current text)

The red browser run is `--expect-red` with the previous `sheets.ts` put back (`git show e6fe47a5:src/studio/architect/sheets.ts`) and restored afterwards.
