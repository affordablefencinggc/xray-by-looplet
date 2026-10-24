/**
 * N-07: a bounded import of boards and their total ways from a plain CSV, on the shared reader.
 *
 * Columns: board, total ways. Each row becomes one board in the list the person would otherwise type, with the number of ways
 * sourced to the file and the line. All or nothing, line-numbered sentences, no alias for a column, no standard. A blank or non-whole
 * way count is refused, never read as zero. Nothing is judged here: the board schedule and the circuit-to-board join judge imported
 * boards exactly as typed ones.
 */
import { importSourceName, quote, readCsvTable, refusal, rowCells } from "./csvTable.ts";

export const BOARD_IMPORT_COLUMNS = ["board", "total ways"] as const;
export const MAX_BOARD_IMPORT_ROWS = 100;
export const MAX_BOARD_IMPORT_CHARS = 20_000;

export type ImportedBoard = { boardId: string; totalWays: string; sourceReference: string };
export type BoardImport = { ok: true; boards: ImportedBoard[]; sentence: string } | { ok: false; problems: string[] };

export function parseBoardCsv(rawText: string, options: { fileName: string; existingSources: readonly string[] }): BoardImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, { required: BOARD_IMPORT_COLUMNS, optional: [], maxChars: MAX_BOARD_IMPORT_CHARS, existingCount: options.existingSources.length, maxItems: MAX_BOARD_IMPORT_ROWS, noun: "board" });
  if (!table.ok) return table;
  const existing = new Set(options.existingSources);
  const problems: string[] = [];
  const boards: ImportedBoard[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    if (cells["board"] === "") fail("the board is blank. It is not guessed.");
    const ways = cells["total ways"];
    if (ways === "") fail("the number of ways is blank. It is not guessed, so the row was not imported.");
    else if (!/^[0-9]+$/.test(ways) || !Number.isSafeInteger(Number(ways)) || Number(ways) < 1) fail(`the number of ways ${quote(ways)} is not a whole number of 1 or more.`);
    if (problems.length > before) continue;
    const source = `Imported from ${name}, line ${record.line}`;
    if (existing.has(source)) { fail(`a board from ${quote(source)} is already in the list, so this file looks already imported. Remove those boards first, or rename the file.`); continue; }
    boards.push({ boardId: cells["board"], totalWays: ways, sourceReference: source });
  }
  if (problems.length > 0) return refusal(problems);
  return { ok: true, boards, sentence: `Imported ${boards.length} board${boards.length === 1 ? "" : "s"} from ${name}. Each way count keeps its file and line as its source, and the board schedule and the circuit-to-board join judge them exactly as they judge typed boards.` };
}
