/**
 * The shared, bounded CSV reader behind the electrical imports (test results, loads and board ways).
 *
 * It reads a plain comma-separated table with a fixed header. It never guesses: an unknown or repeated column, a missing column, a
 * row with the wrong number of fields, an unclosed quote and an over-long field are all reported as sentences naming their line.
 * It knows nothing about what the columns mean; each importer checks its own cells and decides whether to import. No standard,
 * no alias for a column name, and no tester or vendor format is encoded here.
 */
export const MAX_FIELD_CHARS = 200;
const MAX_REPORTED_PROBLEMS = 20;

export type CsvRecord = { line: number; fields: string[] };

/** Comma separated, double-quoted fields, doubled quotes inside quotes, CRLF or LF. A record's line is the line it starts on. */
export function readRecords(text: string): { records: CsvRecord[]; problem: string | null } {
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

/** An explicit decimal: digits with an optional point, no sign, no exponent, no thousands separator. */
export const explicitNumber = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
export function realDate(value: string): boolean {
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
/** Give each pasted load-schedule batch a distinct source name while keeping older pasted rows readable. */
export function nextPastedCsvName(sourceReferences: readonly string[]): string {
  const used = new Set<string>();
  for (const reference of sourceReferences) {
    const match = /^Imported from (pasted CSV(?: [1-9]\d*)?), line \d+$/i.exec(reference);
    if (match) used.add(match[1].toLowerCase());
  }
  let index = 1;
  while (used.has("pasted csv " + index)) index += 1;
  return "pasted CSV " + index;
}

export const quote = (value: string) => `"${value.length > 40 ? value.slice(0, 40) + "..." : value}"`;

export type CsvSpec = {
  required: readonly string[];
  optional: readonly string[];
  maxChars: number;
  /** The list the rows will join, for the size limit: how many are in it now and the most it holds. */
  existingCount: number;
  maxItems: number;
  /** What one row is, in the sentences: "test result", "load". */
  noun: string;
};
export type CsvTable =
  | { ok: true; names: string[]; headerLine: number; rows: CsvRecord[] }
  | { ok: false; problems: string[] };

export function readCsvTable(rawText: string, spec: CsvSpec): CsvTable {
  if (rawText.length > spec.maxChars) return { ok: false, problems: [`The file is larger than ${spec.maxChars.toLocaleString("en-AU")} characters, which is more than this import reads. Nothing was imported.`] };
  const { records, problem } = readRecords(rawText.replace(/^﻿/, ""));
  if (problem) return { ok: false, problems: [problem, "Nothing was imported."] };
  const nonBlank = records.filter((record) => record.fields.some((field) => field.trim() !== ""));
  if (nonBlank.length === 0) return { ok: false, problems: ["The file is empty. Nothing was imported."] };
  const header = nonBlank[0];
  const names = header.fields.map((field) => field.trim().toLowerCase());
  const problems: string[] = [];
  for (const column of spec.required) if (!names.includes(column)) problems.push(`Line ${header.line}: the header has no "${column}" column. The columns are ${spec.required.join(", ")}, and optionally ${spec.optional.join(", ")}.`);
  names.forEach((column, index) => {
    if (!([...spec.required, ...spec.optional] as string[]).includes(column)) problems.push(`Line ${header.line}: column ${index + 1} is "${column || "(blank)"}", which this import does not read. It is not skipped silently: remove it or rename it.`);
    else if (names.indexOf(column) !== index) problems.push(`Line ${header.line}: the "${column}" column appears twice.`);
  });
  if (problems.length > 0) return { ok: false, problems: [...problems, "Nothing was imported."] };
  const rows = nonBlank.slice(1);
  if (rows.length === 0) return { ok: false, problems: [`Line ${header.line}: the header is there but no ${spec.noun} rows follow it. Nothing was imported.`] };
  if (spec.existingCount + rows.length > spec.maxItems) {
    return { ok: false, problems: [`This would make ${spec.existingCount + rows.length} ${spec.noun}s, and the list holds at most ${spec.maxItems}. Nothing was imported.`] };
  }
  return { ok: true, names, headerLine: header.line, rows };
}

/** The row-level checks every importer shares: the field count and the field length. Returns the cells by column name, or null after reporting. */
export function rowCells(record: CsvRecord, names: readonly string[], fail: (message: string) => void): Record<string, string> | null {
  if (record.fields.length !== names.length) { fail(`the row has ${record.fields.length} field${record.fields.length === 1 ? "" : "s"} but the header has ${names.length}.`); return null; }
  if (record.fields.some((field) => field.length > MAX_FIELD_CHARS)) { fail(`a field is longer than ${MAX_FIELD_CHARS} characters.`); return null; }
  return Object.fromEntries(names.map((name, index) => [name, record.fields[index].trim()]));
}

/** Cap the reported problems and say plainly that nothing was imported. */
export function refusal(problems: string[]): { ok: false; problems: string[] } {
  const shown = problems.slice(0, MAX_REPORTED_PROBLEMS);
  if (problems.length > shown.length) shown.push(`...and ${problems.length - shown.length} more problems.`);
  return { ok: false, problems: [...shown, "Nothing was imported, so a partly read file cannot be mistaken for a whole one."] };
}
