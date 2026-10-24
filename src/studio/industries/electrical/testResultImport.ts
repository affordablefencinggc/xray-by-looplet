/**
 * N-14: a bounded import of test results from a plain CSV.
 *
 * The file is read as plain text with a fixed header. Every problem is reported as a sentence naming the line it is on. The import is
 * all or nothing: if any row has a problem nothing is imported, so a partly read file can never look like a complete one. Nothing is
 * guessed: a blank, "Unknown" or non-numeric value is refused (it is never turned into zero), a date must be a real YYYY-MM-DD date,
 * and the unit is taken as written, never converted. Each imported row keeps a source reference naming the file and the line.
 * No standard, no tester format and no certificate is encoded here: this reads a table the person supplies.
 */
export const IMPORT_COLUMNS = ["circuit", "test", "value", "unit", "date", "instrument id"] as const;
export const OPTIONAL_IMPORT_COLUMNS = ["tested by"] as const;
export const MAX_IMPORT_RESULTS = 2000;
export const MAX_IMPORT_CHARS = 400_000;
const MAX_REPORTED_PROBLEMS = 20;
const MAX_FIELD_CHARS = 200;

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

type CsvRecord = { line: number; fields: string[] };

/** Comma separated, double-quoted fields, doubled quotes inside quotes, CRLF or LF. A record's line is the line it starts on. */
function readRecords(text: string): { records: CsvRecord[]; problem: string | null } {
  const records: CsvRecord[] = [];
  let fields: string[] = [], field = "", quoted = false, line = 1, start = 1, started = false;
  const begin = () => { if (!started) { started = true; start = line; } };
  const flush = () => {
    if (started) { fields.push(field); records.push({ line: start, fields }); }
    fields = []; field = ""; started = false;
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line += 1; field += ch; }
      continue;
    }
    if (ch === "\r") continue;
    if (ch === "\n") { flush(); line += 1; continue; }
    begin();
    if (ch === '"' && field.length === 0) { quoted = true; continue; }
    if (ch === ",") { fields.push(field); field = ""; continue; }
    field += ch;
  }
  if (quoted) return { records, problem: `Line ${start}: a quoted field is never closed, so the file cannot be read past that point.` };
  flush();
  return { records, problem: null };
}

const explicitNumber = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
function realDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
/** A file name for display: no path, no control characters, bounded. */
export function importSourceName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const clean = [...base].filter((ch) => ch.charCodeAt(0) > 31 && ch.charCodeAt(0) !== 127).join("").trim().slice(0, 80);
  return clean || "pasted CSV";
}
const quote = (value: string) => `"${value.length > 40 ? value.slice(0, 40) + "..." : value}"`;

export function parseTestResultCsv(
  rawText: string,
  options: { fileName: string; testedBy: string; existingResultIds: readonly string[] },
): TestResultImport {
  const name = importSourceName(options.fileName);
  if (rawText.length > MAX_IMPORT_CHARS) return { ok: false, problems: [`The file is larger than ${MAX_IMPORT_CHARS.toLocaleString("en-AU")} characters, which is more than this import reads. Nothing was imported.`] };
  const text = rawText.replace(/^﻿/, "");
  const { records, problem } = readRecords(text);
  if (problem) return { ok: false, problems: [problem, "Nothing was imported."] };
  const nonBlank = records.filter((record) => record.fields.some((field) => field.trim() !== ""));
  if (nonBlank.length === 0) return { ok: false, problems: ["The file is empty. Nothing was imported."] };

  const header = nonBlank[0];
  const names = header.fields.map((field) => field.trim().toLowerCase());
  const problems: string[] = [];
  for (const column of IMPORT_COLUMNS) if (!names.includes(column)) problems.push(`Line ${header.line}: the header has no "${column}" column. The columns are ${IMPORT_COLUMNS.join(", ")}, and optionally ${OPTIONAL_IMPORT_COLUMNS.join(", ")}.`);
  names.forEach((column, index) => {
    if (!([...IMPORT_COLUMNS, ...OPTIONAL_IMPORT_COLUMNS] as string[]).includes(column)) problems.push(`Line ${header.line}: column ${index + 1} is "${column || "(blank)"}", which this import does not read. It is not skipped silently: remove it or rename it.`);
    else if (names.indexOf(column) !== index) problems.push(`Line ${header.line}: the "${column}" column appears twice.`);
  });
  if (problems.length > 0) return { ok: false, problems: [...problems, "Nothing was imported."] };

  const at = (column: string) => names.indexOf(column);
  const body = nonBlank.slice(1);
  if (body.length === 0) return { ok: false, problems: [`Line ${header.line}: the header is there but no result rows follow it. Nothing was imported.`] };
  if (options.existingResultIds.length + body.length > MAX_IMPORT_RESULTS) {
    return { ok: false, problems: [`This would make ${options.existingResultIds.length + body.length} test results, and the list holds at most ${MAX_IMPORT_RESULTS}. Nothing was imported.`] };
  }
  const testerColumn = at("tested by");
  const declared = options.testedBy.trim();
  if (testerColumn < 0 && declared === "") problems.push('There is no tester name: add a "tested by" column to the file, or type the tester in the "Tested by for rows without a tester column" box. A name is never guessed.');

  const stem = name.replace(/\.[^.]*$/, "") || name;
  const existing = new Set(options.existingResultIds);
  const rows: ImportedTestResult[] = [];
  for (const record of body) {
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    if (record.fields.length !== names.length) { fail(`the row has ${record.fields.length} field${record.fields.length === 1 ? "" : "s"} but the header has ${names.length}.`); continue; }
    const cell = (column: string) => record.fields[at(column)].trim();
    const before = problems.length;
    if (record.fields.some((field) => field.length > MAX_FIELD_CHARS)) { fail(`a field is longer than ${MAX_FIELD_CHARS} characters.`); continue; }
    for (const [column, label] of [["circuit", "circuit"], ["test", "test"], ["unit", "unit"], ["instrument id", "instrument id"]] as const) {
      if (cell(column) === "") fail(`the ${label} is blank. It is not guessed.`);
    }
    const value = cell("value");
    if (value === "") fail("the value is blank. A blank is not taken as zero, so the row was not imported.");
    else if (!explicitNumber.test(value)) fail(`the value ${quote(value)} is not a plain number, so the row was not imported. Unknown is never turned into zero.`);
    const date = cell("date");
    if (date === "") fail("the date is blank. It is not guessed.");
    else if (!realDate(date)) fail(`the date ${quote(date)} is not a real date written YYYY-MM-DD.`);
    const tester = testerColumn >= 0 ? cell("tested by") : declared;
    if (testerColumn >= 0 && tester === "") fail('the "tested by" is blank. It is not filled from anywhere else.');
    if (problems.length > before) continue;
    const resultId = `${stem}:line ${record.line}`;
    if (existing.has(resultId)) { fail(`a test result named ${quote(resultId)} is already in the list, so this file looks already imported. Remove those results first, or rename the file.`); continue; }
    rows.push({
      resultId, circuitId: cell("circuit"), testType: cell("test"), measured: value, unit: cell("unit"), testedOn: date,
      testedBy: tester, instrumentId: cell("instrument id"), sourceReference: `Imported from ${name}, line ${record.line}`,
    });
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, MAX_REPORTED_PROBLEMS);
    if (problems.length > shown.length) shown.push(`...and ${problems.length - shown.length} more problems.`);
    return { ok: false, problems: [...shown, "Nothing was imported, so a partly read file cannot be mistaken for a whole one."] };
  }
  return { ok: true, rows, sentence: `Imported ${rows.length} test result${rows.length === 1 ? "" : "s"} from ${name}. Each keeps its file and line as its source, and the handover check judges them exactly as it judges typed results.` };
}
