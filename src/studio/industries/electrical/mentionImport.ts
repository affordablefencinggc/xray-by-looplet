/**
 * N-01: a bounded import of drawing and schedule circuit mentions from a plain CSV, on the shared reader.
 *
 * Columns: document, circuit, board. One row is one mention: this drawing or schedule names this circuit on this board. Each row
 * becomes one mention in the list the person would otherwise type, with its source reference naming the file and the line. The
 * circuits and the drawings and schedules themselves (with their kind and revision) stay typed; a mention of a document that is not
 * listed is reported by the same rules as a typed one. All or nothing, line-numbered sentences, no alias for a column, no standard.
 * Nothing is judged here: the circuit identity check judges imported mentions exactly as typed ones.
 */
import { importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";

export const MENTION_IMPORT_COLUMNS = ["document", "circuit", "board"] as const;
export const MAX_MENTION_IMPORT_ROWS = 10_000;
export const MAX_MENTION_IMPORT_CHARS = 400_000;

export type ImportedMention = { documentId: string; circuitId: string; boardId: string; sourceReference: string };
export type MentionImport = { ok: true; mentions: ImportedMention[]; sentence: string } | { ok: false; problems: string[] };

export function parseMentionCsv(rawText: string, options: { fileName: string; existingSources: readonly string[] }): MentionImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, { required: MENTION_IMPORT_COLUMNS, optional: [], maxChars: MAX_MENTION_IMPORT_CHARS, existingCount: options.existingSources.length, maxItems: MAX_MENTION_IMPORT_ROWS, noun: "mention" });
  if (!table.ok) return table;
  const existing = new Set(options.existingSources);
  const problems: string[] = [];
  const mentions: ImportedMention[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    for (const [column, label] of [["document", "document"], ["circuit", "circuit"], ["board", "board"]] as const) {
      if (cells[column] === "") fail(`the ${label} is blank. It is not guessed, so the row was not imported.`);
    }
    if (problems.length > before) continue;
    const source = `Imported from ${name}, line ${record.line}`;
    if (existing.has(source)) { fail(`a mention from "${source}" is already in the list, so this file looks already imported. Remove those mentions first, or rename the file.`); continue; }
    mentions.push({ documentId: cells["document"], circuitId: cells["circuit"], boardId: cells["board"], sourceReference: source });
  }
  if (problems.length > 0) return refusal(problems);
  return { ok: true, mentions, sentence: `Imported ${mentions.length} mention${mentions.length === 1 ? "" : "s"} from ${name}. Each keeps its file and line as its source, drawings and schedules are still listed by you, and the circuit identity check judges the mentions exactly as it judges typed ones.` };
}

