# N-02 and N-07 slice: import circuit loads and board ways from a plain CSV

Requirements: **N-02 Electrical load schedules** and **N-07 Panel and switchboard schedules**. Both registers said loads, circuits and ways are typed. This slice adds a bounded import on the same reader as the N-14 test result import. Both rows stay partial and unticked.

## What it does

Under the load list in the electrical worksheet there is an Import circuit loads from a CSV box (paste or file upload). Columns: circuit, board, way, load kw, and optionally diversity. One row is one circuit: it becomes one load (circuit, board, kW, diversity) and one way assignment (board, circuit, way), exactly the rows the typed lists take. Boards and their way counts stay typed.

- Every problem is a sentence naming its line: a blank, Unknown, non-numeric or zero load ("a blank is not taken as zero ... Unknown is never turned into zero"), a blank or non-whole or zero way, a blank circuit or board, a diversity that is neither blank nor a plain number above zero, a row with the wrong number of fields, a missing, repeated or unrecognised column (there is no alias: "kw" is not read as "load kw"), an unclosed quote, a file over 100,000 characters, a list over 500 loads or 2,000 ways.
- All or nothing: one bad row imports nothing.
- A blank diversity is "not supplied": it stays blank, so demand reads Unknown downstream, never 1 and never zero.
- Each imported load and diversity keeps its file and line as its source reference ("Imported from synthetic-loads.csv, line 3"), visible in the load row's source reference field. Importing the same file again is refused rather than doubled.
- Nothing is judged at import. The load schedule, board schedule and circuit-to-board join judge imported rows exactly as typed ones: a unit test shows identical issue lists, identical per-board connected load and demand, and Unknown total demand in both.

## Evidence

Code commit `c3cbcb4df5482174d9227921e5b1403b326e2cd6`: `src/studio/industries/electrical/csvTable.ts` (the shared bounded reader, now also used by the N-14 importer), `loadScheduleImport.ts`, `LoadScheduleImportBox.tsx`, and the box added to `ElectricalDraftPanel.tsx`. Unit tests (`loadScheduleImport.test.ts`, 6 tests) and the N-14 importer's 8 tests all pass on the shared reader.

Browser (`browser/n02-n07-load-board-import.mjs`, real pointer events and a real file chooser, desktop 1280x800 and tablet 834x1112, synthetic file): a file with an Unknown load on line 3, a non-numeric way on line 4 and a bad diversity on line 5 is refused with those sentences and adds no load or way; a good file uploaded through the chooser adds 4 loads and 4 ways with their file and line as sources and a blank diversity left blank; Calculate shows DB-1 connected 6.5 kW with demand Unknown, DB-2 1.2 kW and 0.6 kW demand, "Board DB-1 way 1 is used by C1 and C2." and "Circuit C4 is placed on board DB-9, which is not in the list of boards."; the same file uploaded again is refused; the rows and their sources survive a reload. Captures at both viewports were inspected. Break on purpose: with non-numeric loads accepted again, the unit tests and the harness fail (tests/red-unknown-load-accepted.log); the file was then restored. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems; the N-14 harness was re-run on the shared reader and still passes.

## Limits (why both rows stay partial)

- A plain table the person supplies: no diagram or switchboard drawing is read, no calculation tool's export format is known, and nothing here checks that a load figure came from a checked calculation.
- Diversity is typed or supplied in the file; no diversity rule or standard is applied, and "checked" inputs are not distinguished from unchecked ones.
- Phases are not modelled (phase balance is not checked) and the equipment on a way is not recorded; one way per circuit per row.
- Boards and their way counts are still typed, so a file naming a board you have not entered is reported by the schedules, not fixed.
- All or nothing: one bad line stops a large file; there is no partial import or row-by-row fix screen.
- Verified in the live development browser at desktop 1280x800 and tablet 834x1112 only, on synthetic data. No qualified review has been done, Jev review is pending, and no production, native or hardware claim is made.
