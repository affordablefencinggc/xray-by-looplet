import assert from "node:assert/strict";
import test from "node:test";
import { calculateElectricalForm, createEmptyElectricalAssignment, createEmptyElectricalBoard, createEmptyElectricalForm, createEmptyElectricalLoad, type ElectricalForm } from "./electricalForm.ts";
import { MAX_LOAD_IMPORT_CHARS, parseLoadScheduleCsv } from "./loadScheduleImport.ts";
import { nextPastedCsvName } from "./csvTable.ts";

const HEAD = "circuit,board,way,load kw,diversity";
const GOOD = [HEAD, "C1,DB-1,1,2.5,0.8", "C2,DB-1,2,4,", "C3,DB-2,1,1.2,0.5"].join("\n");
const opts = (over = {}) => ({ fileName: "synthetic-loads.csv", existingLoadSources: [] as string[], existingAssignmentCount: 0, ...over });
const problemsOf = (text: string, over = {}) => { const r = parseLoadScheduleCsv(text, opts(over)); assert.equal(r.ok, false); return r.ok ? [] : r.problems; };

test("N-02/N-07: a well-formed file becomes one load and one way per row, each value sourced to its file and line", () => {
  const r = parseLoadScheduleCsv(GOOD, opts());
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.loads[0], {
    circuitId: "C1", boardId: "DB-1", phase: "not stated",
    connectedKw: { value: "2.5", sourceReference: "Imported from synthetic-loads.csv, line 2" },
    diversityFactor: { value: "0.8", sourceReference: "Imported from synthetic-loads.csv, line 2" },
  });
  assert.deepEqual(r.ways[0], { boardId: "DB-1", circuitId: "C1", wayNumber: "1", phase: "not stated", deviceId: "", equipmentRevision: "", sourceReference: "Imported from synthetic-loads.csv, line 2" });
  assert.deepEqual(r.loads[1].diversityFactor, { value: "", sourceReference: "" }, "a blank diversity is not supplied: never 1, never zero");
  assert.equal(r.loads.length, 3);
  assert.equal(r.ways.length, 3);
});

test("N-02/N-07: a blank, Unknown, zero or non-numeric load or way is refused by line and never read as zero", () => {
  const text = [HEAD, "C1,DB-1,1,,0.8", "C2,DB-1,2,Unknown,0.8", "C3,DB-1,3,0,0.8", "C4,DB-1,,3,0.8", "C5,DB-1,two,3,0.8", "C6,DB-1,0,3,0.8", "C7,DB-1,1.5,3,0.8"].join("\n");
  const p = problemsOf(text);
  assert.match(p[0], /^Line 2: the load is blank\. A blank is not taken as zero/);
  assert.match(p[1], /^Line 3: the load "Unknown" is not a plain number greater than zero.*Unknown is never turned into zero/);
  assert.match(p[2], /^Line 4: the load "0" is not a plain number greater than zero/);
  assert.match(p[3], /^Line 5: the way is blank\. It is not guessed/);
  assert.match(p[4], /^Line 6: the way "two" is not a whole number of 1 or more/);
  assert.match(p[5], /^Line 7: the way "0" is not a whole number of 1 or more/);
  assert.match(p[6], /^Line 8: the way "1\.5" is not a whole number of 1 or more/);
  assert.match(p.at(-1)!, /Nothing was imported/);
});

test("N-02/N-07: a diversity is blank (not supplied) or a plain number above zero, never guessed", () => {
  const p = problemsOf([HEAD, "C1,DB-1,1,2,n/a", "C2,DB-1,2,2,0", "C3,DB-1,3,2,-1"].join("\n"));
  assert.match(p[0], /^Line 2: the diversity "n\/a" is neither blank nor a plain number greater than zero\. A blank means not supplied; it is never read as 1 or as zero/);
  assert.match(p[1], /^Line 3: the diversity "0"/);
  assert.match(p[2], /^Line 4: the diversity "-1"/);
  const without = parseLoadScheduleCsv(["circuit,board,way,load kw", "C1,DB-1,1,2"].join("\n"), opts());
  assert.equal(without.ok, true);
  if (without.ok) assert.deepEqual(without.loads[0].diversityFactor, { value: "", sourceReference: "" });
});

test("N-02/N-07: blank names, field counts and header problems are named by line, and there is no alias for a column", () => {
  const p = problemsOf([HEAD, ",DB-1,1,2,", "C2,,2,2,", "C3,DB-1,3,2"].join("\n"));
  assert.match(p[0], /^Line 2: the circuit is blank\. It is not guessed/);
  assert.match(p[1], /^Line 3: the board is blank\. It is not guessed/);
  assert.match(p[2], /^Line 4: the row has 4 fields but the header has 5/);
  assert.match(problemsOf("circuit,board,way,kw\nC1,DB-1,1,2").join(" "), /the header has no "load kw" column/);
  assert.match(problemsOf("circuit,board,way,kw\nC1,DB-1,1,2").join(" "), /column 4 is "kw", which this import does not read/);
  assert.match(problemsOf(HEAD + "\n")[0], /no load rows follow it/);
  assert.match(problemsOf("")[0], /file is empty/);
});

test("N-02/N-07: the same file again is refused, and the list and size limits hold", () => {
  const first = parseLoadScheduleCsv(GOOD, opts());
  assert.equal(first.ok, true);
  const sources = first.ok ? first.loads.map((l) => l.connectedKw.sourceReference) : [];
  assert.match(problemsOf(GOOD, { existingLoadSources: sources })[0], /already in the list, so this file looks already imported/);
  assert.match(problemsOf(GOOD, { existingLoadSources: Array.from({ length: 499 }, (_, i) => "x" + i) })[0], /would make 502 loads/);
  assert.match(problemsOf(GOOD, { existingAssignmentCount: 1999 })[0], /would make 2002 way assignments/);
  assert.match(problemsOf(HEAD + "\n" + "C".repeat(MAX_LOAD_IMPORT_CHARS))[0], /larger than/);
});

test("N-02/N-07: imported rows are judged by the same schedules and join as typed rows, with identical issue lists", () => {
  const imported = parseLoadScheduleCsv([HEAD, "C1,DB-1,1,2.5,0.8", "C2,DB-1,1,4,", "C3,DB-2,1,1.2,0.5", "C4,DB-9,2,3,0.7"].join("\n"), opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  const boards = () => [
    { ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: "Synthetic board schedule" },
    { ...createEmptyElectricalBoard(), boardId: "DB-2", totalWays: "1", sourceReference: "Synthetic board schedule" },
  ];
  const base = (): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], boards: boards() });
  const withImport = base();
  withImport.loads = imported.loads.map((row) => ({ ...createEmptyElectricalLoad(), ...row }));
  withImport.assignments = imported.ways.map((row) => ({ ...createEmptyElectricalAssignment(), ...row }));
  const typed = base();
  typed.loads = imported.loads.map((row) => ({ ...createEmptyElectricalLoad(), circuitId: row.circuitId, boardId: row.boardId,
    connectedKw: { value: row.connectedKw.value, sourceReference: "Typed by hand" },
    diversityFactor: row.diversityFactor.value === "" ? { value: "", sourceReference: "" } : { value: row.diversityFactor.value, sourceReference: "Typed by hand" } }));
  typed.assignments = imported.ways.map((row) => ({ ...createEmptyElectricalAssignment(), ...row }));
  const a = calculateElectricalForm(withImport), b = calculateElectricalForm(typed);
  assert.deepEqual(a.loadSchedule!.issues, b.loadSchedule!.issues, "load schedule issues identical");
  assert.deepEqual(a.boardSchedule!.issues, b.boardSchedule!.issues, "board schedule issues identical");
  assert.deepEqual(a.circuitBoardJoin!.issues, b.circuitBoardJoin!.issues, "join issues identical");
  assert.ok(a.boardSchedule!.issues.length > 0 || a.circuitBoardJoin!.issues.length > 0 || a.loadSchedule!.issues.length > 0, "the fixture really produces findings: DB-1 way 1 is used twice and DB-9 is not a listed board");
  assert.deepEqual(a.loadSchedule!.boards, b.loadSchedule!.boards, "per-board connected load and demand identical");
  assert.equal(a.loadSchedule!.demandKw, null, "C2 has no diversity, so total demand is Unknown for imported rows, exactly as for typed ones");
  assert.equal(b.loadSchedule!.demandKw, null);
});


test("an old load CSV imports phases as not stated and never guesses them", () => {
  const old = parseLoadScheduleCsv("circuit,board,way,load kw\nC1,DB-1,1,7.1", opts());
  assert.equal(old.ok, true);
  if (!old.ok) return;
  assert.equal(old.loads[0].phase, "not stated");
  assert.equal(old.ways[0].phase, "not stated");
  assert.equal(old.ways[0].deviceId, "");
  assert.equal(old.ways[0].equipmentRatingA, undefined);
  assert.equal(old.ways[0].equipmentRevision, "");
  assert.equal(old.ways[0].sourceReference, "Imported from synthetic-loads.csv, line 2");
});

test("new load CSV columns retain the circuit phase, way phase, equipment revision and both source references", () => {
  const csv = [
    "circuit,board,way,load kw,circuit phase,way phase,device,rating a,rating source,revision",
    "C1,DB-1,4,7.1,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard - revision A,SYNTH-REV-A",
  ].join("\n");
  const imported = parseLoadScheduleCsv(csv, opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  assert.equal(imported.loads[0].phase, "L1");
  assert.deepEqual(imported.ways[0], {
    boardId: "DB-1", circuitId: "C1", wayNumber: "4",
    phase: "L1", deviceId: "CB-SYN-1",
    equipmentRatingA: {
      value: "37",
      sourceReference: "SYNTHETIC TEST TABLE - not a standard - revision A; Imported from synthetic-loads.csv, line 2",
    },
    equipmentRevision: "SYNTH-REV-A",
    sourceReference: "Imported from synthetic-loads.csv, line 2",
  });
});

test("invalid phase and incomplete equipment rows are refused all or nothing with their line", () => {
  const head = "circuit,board,way,load kw,circuit phase,way phase,device,rating a,rating source,revision";
  const badPhase = parseLoadScheduleCsv([head, "C1,DB-1,1,2,L4,L1,CB-1,37,SYNTHETIC,REV-A"].join("\n"), opts());
  assert.equal(badPhase.ok, false);
  if (!badPhase.ok) assert.match(badPhase.problems[0], /^Line 2: the circuit phase "L4" is not one of L1, L2, L3, 3-phase, not stated/);
  const incomplete = parseLoadScheduleCsv([head, "C1,DB-1,1,2,L1,L1,CB-1,,,"].join("\n"), opts());
  assert.equal(incomplete.ok, false);
  if (!incomplete.ok) assert.match(incomplete.problems[0], /^Line 2: the device, rating, rating source and revision must either all be filled or all be blank/);
});

test("two distinct pasted load CSVs receive different source names and both import", () => {
  const firstName = nextPastedCsvName([]);
  assert.equal(firstName, "pasted CSV 1");
  const first = parseLoadScheduleCsv(GOOD, opts({ fileName: firstName }));
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const firstSources = first.loads.map((load) => load.connectedKw.sourceReference);
  const secondName = nextPastedCsvName(firstSources);
  assert.equal(secondName, "pasted CSV 2");
  const second = parseLoadScheduleCsv([HEAD, "C9,DB-1,7,3.5,0.7"].join("\n"), opts({
    fileName: secondName,
    existingLoadSources: firstSources,
    existingAssignmentCount: first.ways.length,
  }));
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.loads[0].connectedKw.sourceReference, "Imported from pasted CSV 2, line 2");
});

test("pasted CSV batches skip names already present in imported source references", () => {
  assert.equal(nextPastedCsvName([]), "pasted CSV 1");
  assert.equal(nextPastedCsvName(["Imported from pasted CSV 1, line 2"]), "pasted CSV 2");
  assert.equal(nextPastedCsvName(["Imported from PASTED CSV 1, line 2", "Imported from pasted CSV 3, line 4"]), "pasted CSV 2");
  assert.equal(nextPastedCsvName(["Imported from pasted CSV, line 2"]), "pasted CSV 1", "a prior default name remains distinct from the numbered generated name");
});
