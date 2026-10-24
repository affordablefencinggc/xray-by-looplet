# N-14 slice: import test results from a plain CSV

Requirement: **N-14 Testing and electrical handover** - Test results link to installed circuit and equipment revision. The register said measured values were typed, not imported from a tester. This slice adds a bounded import. The row stays partial and unticked.

## What it does

In the electrical worksheet's test records section there is an Import test results from a CSV box: a paste area, a file upload and a Tested by box. The file has a fixed header (circuit, test, value, unit, date, instrument id, and optionally tested by) and one row per result.

- Every problem is a sentence naming its line: a blank value ("not taken as zero"), Unknown or any non-numeric value ("Unknown is never turned into zero"), a date that is not a real YYYY-MM-DD date, a blank circuit, test, unit or instrument, a row with the wrong number of fields, a missing, duplicated or unrecognised column, an unclosed quote, a file over 400,000 characters, a list that would pass 2,000 results.
- It is all or nothing: if any row is wrong, nothing is imported, so a partly read file cannot look whole.
- Nothing is guessed: the tester comes from the file's column or from one name typed in the box, never from anywhere else; units are kept as written and never converted.
- Imported rows land in the same list as typed ones. Each keeps its file and line as its source ("Imported from synthetic-results.csv, line 3"), shown under the handover result, and its id is the file and line, so importing the same file again is refused rather than doubled.
- The handover check is unchanged: imported values are judged exactly as typed ones (a unit test shows the issue list is identical with and without the source reference).

## Evidence

Code commit `cbd6733a2901a7d27f8ca380a51cd221ee4ef70c`: `src/studio/industries/electrical/testResultImport.ts`, `TestResultImportBox.tsx`, and small changes to `testHandover.ts`, `electricalForm.ts`, `ElectricalDraftPanel.tsx`, `ElectricalDraftResult.tsx`. Unit tests (`testResultImport.test.ts`, 8 tests): a good file, blank and Unknown values, dates and field counts by line, header problems, tester rules, quotes and BOM and multi-line fields, same-file and size limits, and identical handover verdicts for imported and typed results.

Browser (`browser/n14-test-result-import.mjs`, real pointer events and a real file chooser, desktop 1280x800 and tablet 834x1112, synthetic file): a file with an Unknown value on line 3 and a bad date on line 4 is refused with those two sentences and adds no row; a good file uploaded through the chooser imports two results; Calculate fails the 0.5 MOhm result against the 1 MOhm limit and names the file and line of each imported result; the same file uploaded again is refused; the rows and their sources survive a reload. Captures at both viewports were inspected. Break on purpose: with non-numeric values accepted again, the unit tests and the harness fail (tests/red-unknown-value-accepted.log); the file was then restored. tsc clean, full src suite 0 failures, smoke 90 screens with 0 problems, and the older electrical worksheet journey still passes.

## Limits (why it stays partial)

- No tester-specific format: it reads a plain comma-separated table with the named header. A tester's own export would need converting to that header first; nothing here knows any instrument's format, and nothing connects to an instrument.
- A circuit is still matched by exact text, not linked to an installed equipment revision; the instrument is matched by exact id.
- The import trusts the file's values as supplied; it cannot tell whether a number came from a real test. Source references name the file and line, not a certificate.
- No pass limit and no standard is encoded; the limits are still typed by the project.
- All or nothing means one bad line stops a large file; there is no partial import and no row-by-row fix screen.
- The tester name typed in the box applies to every row without a tester column in that import.
- Verified in the live development browser at desktop 1280x800 and tablet 834x1112 only, on synthetic data. No qualified review has been done, Jev review is pending, and no production, native or hardware claim is made.
