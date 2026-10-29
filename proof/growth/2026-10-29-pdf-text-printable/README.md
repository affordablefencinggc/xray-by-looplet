# PDF text: a name, address, label or note with a character the standard font cannot draw no longer stops the sheet, issue-set or issued-sheet PDF

Rows: none of its own. The fix is in code that D-07 (title blocks), D-13 (issue sets), D-08, I-08, C-13, Q-10 and D-12 list; their wording is not changed here and no row is ticked or unticked. Jev review is pending and nothing here claims approval. No production, native or hardware claim.

Branch `feature/editor-pdf-text-printable` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 3c9f2d913. Code commits 2d557888b, d461e795a and bac010422. Gates and every number are in `tests/gates.txt`.
Origin: this is the "title-block printable()" fix that the chief approved on 2026-10-29 as its own small branch, after the D-12 review found it outside that slice. The recreated issued sheet (`issuedDrawingPdf.ts`) is the
same defect in the next file; I measured it, fixed it in its own commit (bac010422) and say so in the delivery: the first two commits stand without it.

## What was wrong (measured)

1. **The title block stopped the sheet PDF.** The drawings are written with the PDF standard Helvetica font, which draws Latin-1 and 27 extra signs of Windows code page 1252 and throws on any other character. On the integration tip a
   project name, an address, a sheet number or a design revision holding a check mark each made `exportDrawingPdf` throw `WinAnsi cannot encode "(tick)" (0x2713)` (probe: `tests/prior-code-check.json`, run B, and the red
   captures below). In the app, "Export sheet as PDF" raises the error banner and produces no file. The same for a macron, the sign over a letter in a Maori place name such as Otahuhu or Mangere: `WinAnsi cannot encode "(O macron)" (0x014c)`.
   The D-12 fix covered only the text of a callout.
2. **Every other free-text string that reaches the font had the same hazard:** a room label, a level name (it is in each viewport's caption), the issue register page (project name, purpose, sheet names), the sign-off note, the material
   snapshot (a wall's name, a slab's key) and, found by a probe, the stamp of a recreated issued sheet (revision, the revision that replaced it, the checker and the limitations: an issue whose sign-off held a tick was recorded and its
   issue-set PDF made, but "Export issued PDF" for it stopped).

## What changed

- `src/studio/architect/pdfText.ts` (new): `printable` moves here from `sheetCallouts.ts` (which re-exports it, so its importers are unchanged). It keeps the characters the font draws and prints a question mark for any other. One new rule:
  text is composed first (NFC), so a letter typed as a base letter and a combining accent (what some keyboards and pasted text produce) is the one letter the font has, and a sign that composes to a letter the font has (the angstrom sign) is that
  letter. 72 letters of the Indic and Tibetan scripts (counted over the basic plane with this machine's Unicode tables; U+0958 is one) compose to two characters and so print two question marks.
- `sheets.ts`: every free-text string passes through it: the text helper (title block, caption), the text items of the drawing (room labels, tags, level names), the title block fit (measured after the replacement, so a long name with a tick still gets
  its ellipsis inside its column), the issue register lines, the sign-off note, the material snapshot rows and keys, and the callout text. The scale legend is left alone: it is derived (a ratio and a paper size), not typed.
- `issuedDrawingPdf.ts`: the three stamp strings.
- Tests: the D-12 test that checks `printable` against the font itself now judges what a character composes to; 9 new tests ("PDF text:" in `sheetExport.test.ts`, one in `issuedDrawingPdf.test.ts`).

## What a person sees

On screen nothing changes: the inputs and the paper preview show a tick or a macron as typed. The PDF prints a question mark in its place. The fix stops the PDF being lost; it does not make the PDF show the character. Showing it would need an embedded
Unicode font (a font file and a change to how the PDFs are written), which is a decision for Daniel and not part of this.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `sheetExport.test.ts`, `issuedDrawingPdf.test.ts` | 53 of 53 pass in the four suites that touch the PDF writers; 9 new tests and one changed, all red on the previous code |
| The previous code, measured | `tests/prior-code-check.mjs` / `.json` | previous code with the previous tests 26/26; previous code with these tests 25/35 (10 red: the ones that throw say WinAnsi cannot encode, the others fail an assertion about composing or the shared function) |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 17 of 17 turn at least one test red; restored 35/35 |
| Browser, green | `browser/pdf-text.mjs` / `pdf-text.json` | desktop-1280x800 title 10 checks, desktop-1280x800 issue 7 checks, tablet-834x1112 title 10 checks, tablet-834x1112 issue 7 checks; 0 browser errors; commit bac010422 |
| Browser, red | `browser/pdf-text.red.json` | previous `sheets.ts` and `sheetCallouts.ts`: 4 of 4 fail at the export check |
| Expiry | `tests/newly-expired.mjs` / `.txt` | none (expired at the branch tip: 14 rows; already expired at 3c9f2d913: 14; newly expired by this branch: 0). |

### Captures (every one opened and described)

- `runs/desktop-1280x800/01-title-block-as-typed.png`: the foot of the A3 paper, scrolled into view, after a design name, address, sheet number, drawing revision and level name were typed with the keyboard. Title block: "Harbour Studio (tick)" and the
  address "12 (O macron)t(a macron)huhu Road, Auckland" (both legible), "DESIGN REVIEW / not for construction", and at the right "A(tick)1 / REV B(tick) / A3" and "Model revision 7 / print at 100%"; above the rule the viewport caption
  "PLAN / Ground (tick) / 1:50". The sheet inspector at the top right shows the level "Ground (tick)". The screen draws what was typed.
- `runs/tablet-834x1112/01-title-block-as-typed.png`: the same at tablet size, where the paper is small: the name "Harbour Studio (tick)", the sheet number line "A(tick)1 / REV B(tick) / A3" and the caption are legible; the address line is too small
  to read in the capture (its text is checked in the page). The inspector shows "A(tick)1" in Sheet number and "B(tick)" in Drawing revision, the latter selected, and "Ground (tick)" in the viewport picker.
- `runs/desktop-1280x800/02-issue-review-as-typed.png` and `runs/tablet-834x1112/02-issue-review-as-typed.png`: the Issue a drawing set panel with the purpose "Tender (tick)", "Checked by Dana (tick)" and "Declared limitations Plans only (tick)" typed,
  and the review under it: "Purpose: Tender (tick). Design revision A, model revision 5", "Checked by Dana (tick) (typed, not verified). Declared limitations: Plans only (tick)", the sheets "A-101 . Ground (tick) plan" and "S-002 . Drawing sheet 2". On
  tablet both sheet checkboxes are ticked and "Issue a drawing set (2 of 2 selected)" is open above them.
- `runs-red/desktop-1280x800/red-state-title.png` and `runs-red/tablet-834x1112/red-state-title.png` (previous `sheets.ts` and `sheetCallouts.ts` put back): after "Export sheet as PDF" the workspace shows a red banner "Error: WinAnsi cannot encode "(tick)" (0x2713)"
  under the header "Design: Harbour Studio (tick) ...", with the sheet picker reading "A(tick)1 . A-101" and the level picker "Ground (tick) . FFL 0.000". No file was made.
- `runs-red/desktop-1280x800/red-state-issue.png` and `runs-red/tablet-834x1112/red-state-issue.png`: the same banner, "WinAnsi cannot encode "(tick)" (0x2713)", after "Export issue PDF" with a purpose, checker and limitations holding a tick; the picker reads
  "A-101 . Ground (tick) plan". The two `01` and `02` files in `runs-red/` are the same bytes as the green ones (the screen is unchanged; only the export differs).
- The four PDFs the green run kept (`runs/<viewport>/sheet-with-odd-characters.pdf`, `issue-set-with-odd-characters.pdf`) were read back with pdf-lib, not opened as pictures.

## Limits (what this does not show)

- A character the font has not got is replaced, not kept: a name in another script prints as question marks. Keeping it needs an embedded Unicode font (see above).
- Not driven in a browser: a room label, the material snapshot (reached from Sync design materials) and the recreated issued sheet (Export issued PDF on a saved issue). They are proved by unit tests and deliberate breaks.
- The PDFs were read as text with pdf-lib; no PDF was rendered to a picture.
- Typing: a character that is not on a US keyboard is inserted the way an input method inserts it (Playwright's keyboard.type), the rest are key presses.
- Other PDF writers that use a standard font were not examined: `hvacSchedules.ts`, `qsPackageExport.ts`, `pricing/quotePdf.ts`. The alteration exports (`alterationExport.ts`, `alterationIssueExport.ts`) escape such characters as `\u{...}` already and are not affected.
- The sign-off text cannot hold a line break (`normaliseSignOff` collapses all white space), so the note needs no line handling.

## Expiry

none (expired at the branch tip: 14 rows; already expired at 3c9f2d913: 14; newly expired by this branch: 0).
D-07 and D-08 are already expired at 3c9f2d913 (the D-12 merge changed ArchitectSheets.tsx, sheets.ts and sheetExport.test.ts after their pin at 6bdf2f33), so this change does not add to the list; the 14 rows expired at the tip are in `tests/newly-expired.txt`. Their proof needs re-running at the merge tip; I did not re-run any.

## Proposed register wording (not applied)

For D-07 and D-13 (both verified; their proof needs re-running at the merge tip), one sentence under their limits, and for Q-10 the same for the recreated issued sheet: "A character the PDF's standard font does not have (a check mark, a macron in a Maori place name, any letter
outside Latin-1 and the Windows 1252 signs) prints as a question mark in the exported sheet, issue-set and recreated issued PDF, where the paper preview shows it as typed; before 2026-10-29 it stopped the export. A new embedded font would be needed to print it."
Code commits 2d557888b, d461e795a and bac010422 (replace with your merge commit). Proof: `proof/growth/2026-10-29-pdf-text-printable/README.md`.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/architect/sheetExport.test.ts src/studio/architect/issuedDrawingPdf.test.ts
    node proof/growth/2026-10-29-pdf-text-printable/tests/prior-code-check.mjs 3c9f2d913 [out.json]
    node proof/growth/2026-10-29-pdf-text-printable/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-pdf-text-printable/tests/newly-expired.mjs 3c9f2d913
    node proof/growth/2026-10-29-pdf-text-printable/browser/pdf-text.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-29-pdf-text-printable/browser/pdf-text.mjs http://127.0.0.1:8127/ --expect-red    (with the previous sheets.ts and sheetCallouts.ts put back: git show 3c9f2d913:<path>; restore with git show HEAD:<path>)
