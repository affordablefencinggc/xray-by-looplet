# N-07 slice: import boards and their total ways from a plain CSV

Requirement: **N-07 Panel and switchboard schedules**. The earlier slice imported circuit loads and the ways they sit on; boards and their way counts were still typed. This slice imports them, so no list in the N-07 board section has to be typed. The row stays partial and unticked.

## What it does

Under the board list there is an Import boards and their ways from a CSV box (paste or file upload). Columns: board, total ways. Each row becomes one board with its way count sourced to the file and the line ("Imported from synthetic-boards.csv, line 2"), visible in the board's source reference field.

- Every problem is a sentence naming its line: a blank board, a blank, Unknown, zero, decimal or non-numeric way count, a row with the wrong number of fields, a missing, repeated or unrecognised column (no alias: "ways" is not read as "total ways"), an unclosed quote, a file over 20,000 characters, a list over 100 boards.
- All or nothing; the same file again is refused rather than doubled.
- Nothing is judged at import: the board schedule and the circuit-to-board join judge imported boards exactly as typed ones (a unit test shows identical issue lists and per-board numbers, including a way out of range).

## Evidence

Code commit `be27e7334071ef8d448df2cb9e496a51f1229f10`: `src/studio/industries/electrical/boardImport.ts`, `CsvImportBox.tsx` (a thin shared paste-or-upload box), and the box added to `ElectricalDraftPanel.tsx`; unit tests `boardImport.test.ts` (4). Browser (`browser/n07-boards-import.mjs`, real pointer events and a real file chooser, 1280x800 and 834x1112, synthetic file): a file with a blank way count, an Unknown one and a blank board is refused naming lines 2, 3 and 4 and adds nothing; a good file adds two boards with file-and-line sources; Calculate reports "Circuit C1 is on way 3, but board DB-1 only has 2 ways."; the same file again is refused; the boards survive a reload. Captures at both viewports were inspected. Break on purpose: with non-whole way counts accepted again the unit tests and the harness fail (tests/red-unknown-ways-accepted.log); the file was then restored. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems.

## Limits (why the row stays partial)

Phases are not modelled and the equipment on a way is not recorded; boards come from a plain table, not a switchboard drawing; the way count is taken as supplied and no standard is applied; one bad line stops the whole file; verified in the live development browser at the two viewports only, on synthetic data; no qualified review, Jev review pending, no production, native or hardware claim.
