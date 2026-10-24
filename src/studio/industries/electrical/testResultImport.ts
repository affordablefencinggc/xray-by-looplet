/**
 * N-14: a bounded import of test results from a plain CSV.
 *
 * The file is read as plain text with a fixed header (see csvTable.ts). Every problem is reported as a sentence naming the line it is
 * on. The import is all or nothing: if any row has a problem nothing is imported, so a partly read file can never look like a complete
 * one. Nothing is guessed: a blank, "Unknown" or non-numeric value is refused (it is never turned into zero), a date must be a real
 * YYYY-MM-DD date, and the unit is taken as written, never converted. Each imported row keeps a source reference naming the file and
 * the line. No standard, no tester format and no certificate is encoded here: this reads a table the person supplies.
 */
import { explicitNumber, importSourceName, quote, readCsvTable, realDate, refusal, rowCells } from "./csvTable.ts";

export { importSourceName } from "./csvTable.ts";
export const IMPORT_COLUMNS = ["circuit", "test", "value", "unit", "date", "instrument id"] as const;
export const OPTIONAL_IMPORT_COLUMNS = ["tested by"] as const;
export const MAX_IMPORT_RESULTS = 2000;
export const MAX_IMPORT_CHARS = 400_000;

export type ImportedTestResult = {
  resultId: string;
  circuitId: string;
  testType: string;
  measured: string;
  unit: string;
  testedOn: string;
  testedBy: string;
  instrumentId: string;
  sourceReference: string;
};

export type TestResultImport =
  | { ok: true; rows: ImportedTestResult[]; sentence: string }
  | { ok: false; problems: string[] };

export function parseTestResultCsv(
  rawText: string,
  options: { fileName: string; testedBy: string; existingResultIds: readonly string[] },
): TestResultImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: IMPORT_COLUMNS, optional: OPTIONAL_IMPORT_COLUMNS, maxChars: MAX_IMPORT_CHARS,
    existingCount: options.existingResultIds.length, maxItems: MAX_IMPORT_RESULTS, noun: "test result",
  });
  if (!table.ok) return table;
  const problems: string[] = [];
  const hasTesterColumn = table.names.includes("tested by");
  const declared = options.testedBy.trim();
  if (!hasTesterColumn && declared === "") problems.push('There is no tester name: add a "tested by" column to the file, or type the tester in the "Tested by for rows without a tester column" box. A name is never guessed.');

  const stem = name.replace(/\.[^.]*$/, "") || name;
  const existing = new Set(options.existingResultIds);
  const rows: ImportedTestResult[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    for (const [column, label] of [["circuit", "circuit"], ["test", "test"], ["unit", "unit"], ["instrument id", "instrument id"]] as const) {
      if (cells[column] === "") fail(`the ${label} is blank. It is not guessed.`);
    }
    const value = cells["value"];
    if (value === "") fail("the value is blank. A blank is not taken as zero, so the row was not imported.");
    else if (!explicitNumber.test(value)) fail(`the value ${quote(value)} is not a plain number, so the row was not imported. Unknown is never turned into zero.`);
    const date = cells["date"];
    if (date === "") fail("the date is blank. It is not guessed.");
    else if (!realDate(date)) fail(`the date ${quote(date)} is not a real date written YYYY-MM-DD.`);
    const tester = hasTesterColumn ? cells["tested by"] : declared;
    if (hasTesterColumn && tester === "") fail('the "tested by" is blank. It is not filled from anywhere else.');
    if (problems.length > before) continue;
    const resultId = `${stem}:line ${record.line}`;
    if (existing.has(resultId)) { fail(`a test result named ${quote(resultId)} is already in the list, so this file looks already imported. Remove those results first, or rename the file.`); continue; }
    rows.push({
      resultId, circuitId: cells["circuit"], testType: cells["test"], measured: value, unit: cells["unit"], testedOn: date,
      testedBy: tester, instrumentId: cells["instrument id"], sourceReference: `Imported from ${name}, line ${record.line}`,
    });
  }
  if (problems.length > 0) return refusal(problems);
  return { ok: true, rows, sentence: `Imported ${rows.length} test result${rows.length === 1 ? "" : "s"} from ${name}. Each keeps its file and line as its source, and the handover check judges them exactly as it judges typed results.` };
}
