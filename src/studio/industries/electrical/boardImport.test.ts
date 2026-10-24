import assert from "node:assert/strict";
import test from "node:test";
import { calculateElectricalForm, createEmptyElectricalAssignment, createEmptyElectricalBoard, createEmptyElectricalForm, createEmptyElectricalLoad, type ElectricalForm } from "./electricalForm.ts";
import { MAX_BOARD_IMPORT_CHARS, parseBoardCsv } from "./boardImport.ts";

const GOOD = ["board,total ways", "DB-1,6", "DB-2,1"].join("\n");
const opts = (over = {}) => ({ fileName: "synthetic-boards.csv", existingSources: [] as string[], ...over });
const problemsOf = (text: string, over = {}) => { const r = parseBoardCsv(text, opts(over)); assert.equal(r.ok, false); return r.ok ? [] : r.problems; };

test("N-07: a well-formed file becomes one board per row, each way count sourced to its file and line", () => {
  const r = parseBoardCsv(GOOD, opts());
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.boards[0], { boardId: "DB-1", totalWays: "6", sourceReference: "Imported from synthetic-boards.csv, line 2" });
  assert.equal(r.boards[1].sourceReference, "Imported from synthetic-boards.csv, line 3");
  assert.match(r.sentence, /Imported 2 boards from synthetic-boards\.csv/);
});

test("N-07: a blank, non-whole or zero way count and a blank board are refused by line, never read as zero", () => {
  const p = problemsOf(["board,total ways", "DB-1,", "DB-2,Unknown", "DB-3,0", "DB-4,2.5", ",4", "DB-6"].join("\n"));
  assert.match(p[0], /^Line 2: the number of ways is blank\. It is not guessed/);
  assert.match(p[1], /^Line 3: the number of ways "Unknown" is not a whole number of 1 or more/);
  assert.match(p[2], /^Line 4: the number of ways "0" is not a whole number of 1 or more/);
  assert.match(p[3], /^Line 5: the number of ways "2\.5" is not a whole number of 1 or more/);
  assert.match(p[4], /^Line 6: the board is blank\. It is not guessed/);
  assert.match(p[5], /^Line 7: the row has 1 field but the header has 2/);
  assert.match(p.at(-1)!, /Nothing was imported/);
});

test("N-07: header problems are named, there is no alias, and the same file again is refused", () => {
  assert.match(problemsOf("board,ways\nDB-1,6").join(" "), /the header has no "total ways" column/);
  assert.match(problemsOf("board,ways\nDB-1,6").join(" "), /column 2 is "ways", which this import does not read/);
  assert.match(problemsOf("board,total ways\n")[0], /no board rows follow it/);
  const first = parseBoardCsv(GOOD, opts());
  const sources = first.ok ? first.boards.map((b) => b.sourceReference) : [];
  assert.match(problemsOf(GOOD, { existingSources: sources })[0], /already in the list, so this file looks already imported/);
  assert.match(problemsOf(GOOD, { existingSources: Array.from({ length: 99 }, (_, i) => "x" + i) })[0], /would make 101 boards/);
  assert.match(problemsOf("board,total ways\n" + "D".repeat(MAX_BOARD_IMPORT_CHARS))[0], /larger than/);
});

test("N-07: imported boards are judged by the same schedules and join as typed boards, with identical issue lists", () => {
  const imported = parseBoardCsv(["board,total ways", "DB-1,2", "DB-2,1"].join("\n"), opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  const rest = (form: ElectricalForm) => {
    form.loads = [
      { ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: { value: "2", sourceReference: "Typed" } },
      { ...createEmptyElectricalLoad(), circuitId: "C2", boardId: "DB-2", connectedKw: { value: "1", sourceReference: "Typed" } },
    ];
    form.assignments = [
      { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "3" },
      { ...createEmptyElectricalAssignment(), boardId: "DB-2", circuitId: "C2", wayNumber: "1" },
      { ...createEmptyElectricalAssignment(), boardId: "DB-2", circuitId: "C9", wayNumber: "1" },
    ];
    return form;
  };
  const withImport = rest({ ...createEmptyElectricalForm(), voltageRuns: [] });
  withImport.boards = imported.boards.map((row) => ({ ...createEmptyElectricalBoard(), ...row }));
  const typed = rest({ ...createEmptyElectricalForm(), voltageRuns: [] });
  typed.boards = imported.boards.map((row) => ({ ...createEmptyElectricalBoard(), boardId: row.boardId, totalWays: row.totalWays, sourceReference: "Typed by hand" }));
  const a = calculateElectricalForm(withImport), b = calculateElectricalForm(typed);
  assert.deepEqual(a.boardSchedule!.issues, b.boardSchedule!.issues);
  assert.deepEqual(a.circuitBoardJoin!.issues, b.circuitBoardJoin!.issues);
  assert.deepEqual(a.boardSchedule!.boards, b.boardSchedule!.boards);
  assert.ok(a.boardSchedule!.issues.some((issue) => issue.kind === "way-out-of-range"), "way 3 on a two-way board is reported, imported or typed");
});
