/**
 * N-02 and N-07: a bounded import of circuit loads and board ways from a plain CSV, reusing the same reader as the test result import.
 *
 * One file carries both lists: each row names a circuit, the board it is on, the way it sits on, its connected load in kW and,
 * optionally, diversity, circuit phase, way phase and equipment details. Older headers remain valid; any phase they omit becomes
 * "not stated", never guessed. All or nothing, line-numbered sentences, no alias for a column, no standard, and no judgement here:
 * the load schedule, board schedule and circuit-to-board join judge the imported rows exactly as typed ones. Each imported row keeps
 * its file and line as a source reference.
 */
import { explicitNumber, importSourceName, quote, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { CIRCUIT_PHASES, WAY_PHASES, type CircuitPhase, type WayPhase } from "./boardSchedule.ts";

export { importSourceName } from "./csvTable.ts";
export const LOAD_IMPORT_COLUMNS = ["circuit", "board", "way", "load kw"] as const;
export const OPTIONAL_LOAD_IMPORT_COLUMNS = ["diversity", "circuit phase", "way phase", "device", "rating a", "rating source", "revision"] as const;
export const MAX_LOAD_IMPORT_ROWS = 500;
export const MAX_LOAD_IMPORT_ASSIGNMENTS = 2000;
export const MAX_LOAD_IMPORT_CHARS = 100_000;

export type ImportedLoad = {
  circuitId: string;
  boardId: string;
  phase: CircuitPhase;
  connectedKw: { value: string; sourceReference: string };
  diversityFactor: { value: string; sourceReference: string };
};
export type ImportedWay = {
  boardId: string;
  circuitId: string;
  wayNumber: string;
  phase: WayPhase;
  deviceId: string;
  equipmentRatingA?: { value: string; sourceReference: string };
  equipmentRevision: string;
  sourceReference: string;
};

export type LoadScheduleImport =
  | { ok: true; loads: ImportedLoad[]; ways: ImportedWay[]; sentence: string }
  | { ok: false; problems: string[] };

const sourceFor = (name: string, line: number) => "Imported from " + name + ", line " + line;

const circuitPhaseFrom = (value: string): CircuitPhase | null => {
  const phase = value.trim().toLowerCase();
  if (phase === "") return "not stated";
  if (phase === "l1") return "L1";
  if (phase === "l2") return "L2";
  if (phase === "l3") return "L3";
  if (phase === "3-phase") return "3-phase";
  if (phase === "not stated") return "not stated";
  return null;
};

const wayPhaseFrom = (value: string): WayPhase | null => {
  const phase = value.trim().toLowerCase();
  if (phase === "") return "not stated";
  if (phase === "l1") return "L1";
  if (phase === "l2") return "L2";
  if (phase === "l3") return "L3";
  if (phase === "not stated") return "not stated";
  return null;
};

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
    return { ok: false, problems: ["This would make " + (options.existingAssignmentCount + table.rows.length) + " way assignments, and the list holds at most " + MAX_LOAD_IMPORT_ASSIGNMENTS + ". Nothing was imported."] };
  }
  const existing = new Set(options.existingLoadSources);
  const hasDiversity = table.names.includes("diversity");
  const problems: string[] = [];
  const loads: ImportedLoad[] = [];
  const ways: ImportedWay[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push("Line " + record.line + ": " + message);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    for (const [column, label] of [["circuit", "circuit"], ["board", "board"]] as const) {
      if (cells[column] === "") fail("the " + label + " is blank. It is not guessed.");
    }
    const way = cells["way"];
    if (way === "") fail("the way is blank. It is not guessed, so the row was not imported.");
    else if (!/^[0-9]+$/.test(way) || !Number.isSafeInteger(Number(way)) || Number(way) < 1) fail("the way " + quote(way) + " is not a whole number of 1 or more.");
    const kw = cells["load kw"];
    if (kw === "") fail("the load is blank. A blank is not taken as zero, so the row was not imported.");
    else if (!explicitNumber.test(kw) || !(Number(kw) > 0) || !Number.isFinite(Number(kw))) fail("the load " + quote(kw) + " is not a plain number greater than zero, so the row was not imported. Unknown is never turned into zero.");
    const diversity = hasDiversity ? cells["diversity"] : "";
    if (diversity !== "" && (!explicitNumber.test(diversity) || !(Number(diversity) > 0) || !Number.isFinite(Number(diversity)))) fail("the diversity " + quote(diversity) + " is neither blank nor a plain number greater than zero. A blank means not supplied; it is never read as 1 or as zero.");

    const circuitPhaseCell = cells["circuit phase"] ?? "";
    const wayPhaseCell = cells["way phase"] ?? "";
    const circuitPhase = circuitPhaseFrom(circuitPhaseCell);
    const wayPhase = wayPhaseFrom(wayPhaseCell);
    if (circuitPhase === null) fail("the circuit phase " + quote(circuitPhaseCell) + " is not one of " + CIRCUIT_PHASES.join(", ") + ".");
    if (wayPhase === null) fail("the way phase " + quote(wayPhaseCell) + " is not one of " + WAY_PHASES.join(", ") + ".");

    const deviceId = (cells["device"] ?? "").trim();
    const rating = (cells["rating a"] ?? "").trim();
    const ratingSource = (cells["rating source"] ?? "").trim();
    const revision = (cells["revision"] ?? "").trim();
    const equipmentCells = [deviceId, rating, ratingSource, revision];
    const hasEquipment = equipmentCells.some((cell) => cell !== "");
    if (hasEquipment && equipmentCells.some((cell) => cell === "")) {
      fail("the device, rating, rating source and revision must either all be filled or all be blank.");
    }
    if (rating !== "" && (!explicitNumber.test(rating) || !(Number(rating) > 0) || !Number.isFinite(Number(rating)))) {
      fail("the equipment rating " + quote(rating) + " is not a plain number greater than zero.");
    }
    if (problems.length > before) continue;

    const source = sourceFor(name, record.line);
    if (existing.has(source)) { fail("a load from \"" + source + "\" is already in the list, so this file looks already imported. Remove those loads first, or rename the file."); continue; }
    const importedLoad: ImportedLoad = {
      circuitId: cells["circuit"], boardId: cells["board"], phase: circuitPhase!,
      connectedKw: { value: kw, sourceReference: source },
      diversityFactor: diversity === "" ? { value: "", sourceReference: "" } : { value: diversity, sourceReference: source },
    };
    const importedWay: ImportedWay = {
      boardId: cells["board"], circuitId: cells["circuit"], wayNumber: way,
      phase: wayPhase!, deviceId,
      ...(rating === "" ? {} : { equipmentRatingA: { value: rating, sourceReference: ratingSource + "; " + source } }),
      equipmentRevision: revision,
      sourceReference: source,
    };
    loads.push(importedLoad);
    ways.push(importedWay);
  }
  if (problems.length > 0) return refusal(problems);
  return {
    ok: true,
    loads,
    ways,
    sentence: "Imported " + loads.length + " circuit load" + (loads.length === 1 ? "" : "s") + " and way" + (loads.length === 1 ? "" : "s") + " from " + name + ". Missing phase columns are marked not stated, never guessed. Each imported row keeps its file and line as its source; the load schedule, board schedule and join judge these rows exactly as typed ones.",
  };
}
