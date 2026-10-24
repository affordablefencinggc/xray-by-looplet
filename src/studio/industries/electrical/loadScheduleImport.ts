/**
 * N-02 and N-07: a bounded import of circuit loads and board ways from a plain CSV, reusing the same reader as the test result import.
 *
 * One file carries both lists: each row names a circuit, the board it is on, the way it sits on, its connected load in kW and,
 * optionally, a diversity factor. A row becomes one load (circuit, board, kW, diversity) and one way assignment (board, circuit, way),
 * exactly the rows the typed lists take. The boards themselves and their way counts stay typed. All or nothing, line-numbered
 * sentences, no alias for a column, no standard, and no judgement here: the load schedule, board schedule and circuit-to-board join
 * judge the imported rows exactly as they judge typed ones. A blank diversity is "not supplied", which makes demand Unknown downstream,
 * never 1 and never zero. A blank or Unknown kW or way is refused. Each imported value keeps its file and line as its source reference.
 */
import { explicitNumber, importSourceName, quote, readCsvTable, refusal, rowCells } from "./csvTable.ts";

export { importSourceName } from "./csvTable.ts";
export const LOAD_IMPORT_COLUMNS = ["circuit", "board", "way", "load kw"] as const;
export const OPTIONAL_LOAD_IMPORT_COLUMNS = ["diversity"] as const;
export const MAX_LOAD_IMPORT_ROWS = 500;
export const MAX_LOAD_IMPORT_ASSIGNMENTS = 2000;
export const MAX_LOAD_IMPORT_CHARS = 100_000;

export type ImportedLoad = {
  circuitId: string;
  boardId: string;
  connectedKw: { value: string; sourceReference: string };
  diversityFactor: { value: string; sourceReference: string };
};
export type ImportedWay = { boardId: string; circuitId: string; wayNumber: string };

export type LoadScheduleImport =
  | { ok: true; loads: ImportedLoad[]; ways: ImportedWay[]; sentence: string }
  | { ok: false; problems: string[] };

const sourceFor = (name: string, line: number) => `Imported from ${name}, line ${line}`;

export function parseLoadScheduleCsv(
  rawText: string,
  options: { fileName: string; existingLoadSources: readonly string[]; existingAssignmentCount: number },
): LoadScheduleImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: LOAD_IMPORT_COLUMNS, optional: OPTIONAL_LOAD_IMPORT_COLUMNS, maxChars: MAX_LOAD_IMPORT_CHARS,
    existingCount: options.existingLoadSources.length, maxItems: MAX_LOAD_IMPORT_ROWS, noun: "load",
  });
  if (!table.ok) return table;
  if (options.existingAssignmentCount + table.rows.length > MAX_LOAD_IMPORT_ASSIGNMENTS) {
    return { ok: false, problems: [`This would make ${options.existingAssignmentCount + table.rows.length} way assignments, and the list holds at most ${MAX_LOAD_IMPORT_ASSIGNMENTS}. Nothing was imported.`] };
  }
  const existing = new Set(options.existingLoadSources);
  const hasDiversity = table.names.includes("diversity");
  const problems: string[] = [];
  const loads: ImportedLoad[] = [];
  const ways: ImportedWay[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    for (const [column, label] of [["circuit", "circuit"], ["board", "board"]] as const) {
      if (cells[column] === "") fail(`the ${label} is blank. It is not guessed.`);
    }
    const way = cells["way"];
    if (way === "") fail("the way is blank. It is not guessed, so the row was not imported.");
    else if (!/^[0-9]+$/.test(way) || !Number.isSafeInteger(Number(way)) || Number(way) < 1) fail(`the way ${quote(way)} is not a whole number of 1 or more.`);
    const kw = cells["load kw"];
    if (kw === "") fail("the load is blank. A blank is not taken as zero, so the row was not imported.");
    else if (!explicitNumber.test(kw) || !(Number(kw) > 0)) fail(`the load ${quote(kw)} is not a plain number greater than zero, so the row was not imported. Unknown is never turned into zero.`);
    const diversity = hasDiversity ? cells["diversity"] : "";
    if (diversity !== "" && (!explicitNumber.test(diversity) || !(Number(diversity) > 0))) fail(`the diversity ${quote(diversity)} is neither blank nor a plain number greater than zero. A blank means not supplied; it is never read as 1 or as zero.`);
    if (problems.length > before) continue;
    const source = sourceFor(name, record.line);
    if (existing.has(source)) { fail(`a load from ${quote(source)} is already in the list, so this file looks already imported. Remove those loads first, or rename the file.`); continue; }
    loads.push({
      circuitId: cells["circuit"], boardId: cells["board"],
      connectedKw: { value: kw, sourceReference: source },
      diversityFactor: diversity === "" ? { value: "", sourceReference: "" } : { value: diversity, sourceReference: source },
    });
    ways.push({ boardId: cells["board"], circuitId: cells["circuit"], wayNumber: way });
  }
  if (problems.length > 0) return refusal(problems);
  return { ok: true, loads, ways, sentence: `Imported ${loads.length} circuit load${loads.length === 1 ? "" : "s"} and way${loads.length === 1 ? "" : "s"} from ${name}. Each load keeps its file and line as its source, boards and their way counts are still yours to enter, and the load schedule, board schedule and join judge them exactly as they judge typed rows.` };
}
