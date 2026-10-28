# I-09 Spreadsheet and tabular export (2026-10-28, worker w-quality)

Branch `feature/quality-i09-tabular` in `C:\repos\xray-engine-w-quality`, from integration 6bdf2f33. Code commit `18c51b24a`; evidence is committed after it.
Nothing here is ticked and the register was not edited. Jev review is pending and no approval is claimed. Development browser only.

## The named remaining boundary

"Column typing on export is not declared, and XLSX is read-only." (The row also says it was moved to the post-v1 backlog on 2026-09-24; the chief asked for it.)

## What was wrong (measured)

- **The electrical summary CSV exported runnable text.** Its cell writer quoted only commas, quotes and line breaks. A job name `+cmd|' /C calc'!A0` and a board id `=HYPERLINK("http://x")` came out as typed (unit test `the electrical summary CSV neutralises text...`, red before the fix).
- **Seven CSV writers, five different rules.** I counted separate cell functions in exchange.ts, lifecycle.ts, projectMaterials.ts, fencingStock.ts, electricalSummary.ts, QS report.ts, priceBooks.ts, quoteHandover.ts, takeoffItems.ts, wallFraming.ts and typedRate.ts. Most use `/^[\s]*[=+@'-]/`, which also puts an apostrophe in front of a negative number, turning it into text. The QS one also covers control characters. The electrical one covers nothing. None covers zero-width spaces or a byte-order mark in front of `=`.
- **The Design exports were untyped.** An unknown weight was written as the word `Unknown` in a number column, and units sat in the header text without a rule ("Width mm").
- **No XLSX was ever written.** The app reads XLSX (SheetJS is already a dependency) but wrote none.

## What changed

- `src/studio/tabular.ts` (new): a typed table where each column is text, number or whole number, with a unit in the header ("Area (m2)"). It writes CSV (RFC 4180, CRLF). Text is quoted and gets an apostrophe in front if a spreadsheet would run it; this also applies after blanks, tabs, carriage returns, C0/C1 control characters, non-breaking and zero-width spaces and a byte-order mark, and to a leading apostrophe. Numbers are plain decimals: never in exponent form, never prefixed, so a negative stays a number. A missing number is an empty cell. A value of the wrong type is refused in words.
- `src/studio/tabularXlsx.ts` (new): the same tables as a real XLSX workbook, with string and number cells (whole-number columns formatted "0") and never a formula. A string cell keeps exactly the characters typed, because a workbook never runs a string cell. Characters an XLSX cannot hold become U+FFFD. Sheet names follow Excel's rules. It is loaded only when someone asks for a workbook (a separate 329 kB chunk in the build).
- `src/studio/architect/designTables.ts` (new): the Design door and window schedule and the design quantities as typed tables.
- `ArchitectWorkspace.tsx`: Export schedule CSV and Export quantities CSV now go through the typed tables, and **Export schedule XLSX** and **Export quantities XLSX** are new.
- `industries/electrical/electricalSummary.ts`: text cells use the shared guard; numbers are unchanged.

## Evidence

- Unit: `src/studio/tabular.test.ts` (new file, **not registered**: the chief should add it to `scripts/src-test-files.json`), 8/8 (`gates/unit-tabular.log`). Hostile prefixes, CSV read back by a CSV parser and by SheetJS (numbers are number cells, the guarded text is a string, not a formula), wrong types refused, XLSX read back by SheetJS and by the app's own `readPriceWorkbook` (0 formula cells), sheet names, the Design tables, the electrical CSV, and the source sites. Break-on-purpose: `gates/mutations.json`, 11 edits to the two modules, all red.
- Browser, headless Chromium, real clicks and real downloads, both sizes: `browser/tabular.mjs` gave `browser/tabular.json` (PASS, 16 checks, 4 captures, 0 browser errors, source 18c51b24a, source.changes empty). The harness loads the demonstration, renames Wall 1 by typing `=HYPERLINK("http://example.invalid","open")` into Wall name, and downloads all four files.
  - Quantities CSV: the header reads `Design material | Net area (m2) | Material volume (m3) | Weight (kg)`. The renamed row reads as a string `'=HYPERLINK(...) / Brickwork` with no formula. B2 is the number 21.075. The unknown weight is empty and the file contains no `Unknown`.
  - Quantities XLSX: one sheet, "Design quantities". The renamed cell is exactly `=HYPERLINK("http://example.invalid","open") / Brickwork`, a string cell with no formula. B2 is the number 21.075, the same as the CSV. The app's own workbook reader finds 0 formula cells.
  - Schedule CSV and XLSX: `Width (mm) ... Head (mm)` are number cells and the host column carries the guarded name.
  - Captures (read): `runs/*/01-quantities-csv-and-xlsx-buttons.png` and `runs/*/02-schedule-csv-and-xlsx-buttons.png` show both buttons, and the tables show the renamed wall.
- Red runs (both sizes):
  - `browser/tabular-red-no-guard.json`: guard removed. SheetJS reads the CSV cell as a **formula** `HYPERLINK("http://example.invalid","open") / Brickwork`, which is what a spreadsheet would run.
  - `browser/tabular-red-numbers-as-text.json`: XLSX numbers written as text. B2 becomes the string "21.075".
  - The failures are in the downloaded files, so the `99-*` captures only show the page at that moment.
- Gates (`gates/gates.txt`).

## Limits

- Only the Design schedule and quantities and the electrical summary CSV use the shared rules. The other CSV writers keep their own: takeoffItems, priceBooks and quoteHandover are named by verified rows (T-03, T-11, T-13, E-01 to E-13), so changing them expires those rows. Each of those writers still prefixes negative numbers. Moving them over is a follow-up, with re-proof.
- XLSX is written for the two Design tables only. Takeoff, priced worksheet and material register exports are still CSV only.
- The CSV still cannot carry types to a program that ignores headers. XLSX can, and does.

## Proposed register wording

I-09, state stays **partial**. Add: "Exports now go through typed tables: each column is text, number or whole number, with units in the header. CSV text a spreadsheet would run gets an apostrophe in front (also after blanks, control, non-breaking and zero-width characters). Numbers stay numbers, negatives included, never in exponent form, and a missing number is empty. A wrong type is refused. The Design door and window schedule and quantities are also written as XLSX with string and number cells and no formulas, read back by the app's own workbook reader. The electrical summary CSV, which exported a typed `+cmd...` or `=HYPERLINK(...)` unchanged, now neutralises it." Code commit `18c51b24a`; proof `proof/growth/2026-10-28-quality-i09-tabular/README.md`. Remaining: "The takeoff, priced worksheet, quote and material register CSVs keep their own rules (they prefix negative numbers) and have no XLSX; moving them expires verified E and T rows and needs re-proof."
