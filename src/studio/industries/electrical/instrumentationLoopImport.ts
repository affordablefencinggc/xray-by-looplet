import { importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { MAX_INSTRUMENTATION_TAGS } from "./instrumentationLoopSchedule.ts";

export const INSTRUMENTATION_TAG_IMPORT_COLUMNS = ["tag", "device", "area"] as const;
export const MAX_INSTRUMENTATION_TAG_IMPORT_ROWS = 100;
export const MAX_INSTRUMENTATION_TAG_IMPORT_CHARS = 20_000;

export type ImportedInstrumentationTag = {
  tagId: string;
  device: string;
  area: string;
  sourceReference: string;
};
export type InstrumentationTagImport =
  | { ok: true; entries: ImportedInstrumentationTag[]; sentence: string }
  | { ok: false; problems: string[] };

export function parseInstrumentationTagCsv(
  rawText: string,
  options: { fileName: string; existingSources: readonly string[] },
): InstrumentationTagImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: INSTRUMENTATION_TAG_IMPORT_COLUMNS,
    optional: [],
    maxChars: MAX_INSTRUMENTATION_TAG_IMPORT_CHARS,
    existingCount: options.existingSources.length,
    maxItems: MAX_INSTRUMENTATION_TAGS,
    noun: "instrument tag",
  });
  if (!table.ok) return table;
  if (table.rows.length > MAX_INSTRUMENTATION_TAG_IMPORT_ROWS) {
    return refusal(["This file contains " + table.rows.length + " instrument tags, and one import holds at most " + MAX_INSTRUMENTATION_TAG_IMPORT_ROWS + "."]);
  }

  const existing = new Set(options.existingSources);
  const problems: string[] = [];
  const entries: ImportedInstrumentationTag[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push("Line " + record.line + ": " + message);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    for (const [column, label] of [["tag", "tag id"], ["device", "device"], ["area", "area"]] as const) {
      if (cells[column] === "") fail("the " + label + " is blank. It is not guessed, so the row was not imported.");
    }
    if (cells["tag"] && !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(cells["tag"])) {
      fail("the tag id contains unsupported characters. Use letters, numbers, dot, underscore, colon or hyphen.");
    }
    if (problems.length > before) continue;
    const sourceReference = "Imported from " + name + ", line " + record.line;
    if (existing.has(sourceReference)) {
      fail("a tag from " + sourceReference + " is already in the list, so this file looks already imported. Remove those tags first, or rename the file.");
      continue;
    }
    entries.push({ tagId: cells["tag"], device: cells["device"], area: cells["area"], sourceReference });
  }
  if (problems.length > 0) return refusal(problems);
  return {
    ok: true,
    entries,
    sentence: "Imported " + entries.length + " instrument tag" + (entries.length === 1 ? "" : "s") + " from " + name
      + ". Each keeps its file and line as the source; loop and document references remain separate and are checked against supplied tag ids.",
  };
}
