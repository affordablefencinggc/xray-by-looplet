import { importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { MAX_CONTROLS_IO_ENTRIES } from "./controlsIoSchedule.ts";

export const CONTROLS_IO_IMPORT_COLUMNS = ["tag", "device", "terminal", "channel"] as const;
export const MAX_CONTROLS_IO_IMPORT_ROWS = 100;
export const MAX_CONTROLS_IO_IMPORT_CHARS = 20_000;

export type ImportedControlsIoEntry = { tag: string; device: string; terminal: string; channel: string; sourceReference: string };
export type ControlsIoImport = { ok: true; entries: ImportedControlsIoEntry[]; sentence: string } | { ok: false; problems: string[] };

/** Reads the supplied identifiers as rows; semantic gaps remain for the schedule check to report. */
export function parseControlsIoCsv(rawText: string, options: { fileName: string; existingSources: readonly string[] }): ControlsIoImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: CONTROLS_IO_IMPORT_COLUMNS,
    optional: [],
    maxChars: MAX_CONTROLS_IO_IMPORT_CHARS,
    existingCount: options.existingSources.length,
    maxItems: MAX_CONTROLS_IO_ENTRIES,
    noun: "controls I/O row",
  });
  if (!table.ok) return table;
  if (table.rows.length > MAX_CONTROLS_IO_IMPORT_ROWS) return refusal([`This file contains ${table.rows.length} controls I/O rows, and one import holds at most ${MAX_CONTROLS_IO_IMPORT_ROWS}.`]);

  const existing = new Set(options.existingSources);
  const problems: string[] = [];
  const entries: ImportedControlsIoEntry[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    const sourceReference = `Imported from ${name}, line ${record.line}`;
    if (existing.has(sourceReference)) {
      fail(`a controls I/O row from "${sourceReference}" is already in the list, so this file looks already imported. Remove those rows first, or rename the file.`);
      continue;
    }
    if (problems.length > before) continue;
    entries.push({ tag: cells["tag"], device: cells["device"], terminal: cells["terminal"], channel: cells["channel"], sourceReference });
  }
  if (problems.length > 0) return refusal(problems);
  return {
    ok: true,
    entries,
    sentence: `Imported ${entries.length} controls I/O row${entries.length === 1 ? "" : "s"} from ${name}. Each row keeps its file and line as its source; unmapped and incomplete rows stay visible in the controls check.`,
  };
}
