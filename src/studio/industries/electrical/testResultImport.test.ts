import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateElectricalForm,
  createEmptyElectricalForm,
  createEmptyElectricalTestInstrument,
  createEmptyElectricalTestRequirement,
  createEmptyElectricalTestResult,
  type ElectricalForm,
} from "./electricalForm.ts";
import { MAX_IMPORT_CHARS, importSourceName, parseTestResultCsv } from "./testResultImport.ts";

const HEAD = "circuit,test,value,unit,date,instrument id";
const GOOD = [HEAD, "C1,insulation,20,MOhm,2026-10-20,I1", "C2,insulation,0.5,MOhm,2026-10-20,I1"].join("\n");
const opts = (over = {}) => ({ fileName: "synthetic-results.csv", testedBy: "Synthetic Tester", existingResultIds: [] as string[], ...over });
const problemsOf = (text: string, over = {}) => { const r = parseTestResultCsv(text, opts(over)); assert.equal(r.ok, false); return r.ok ? [] : r.problems; };

test("N-14: a well-formed file imports every row, each with its file and line as its source and the tester declared once", () => {
  const r = parseTestResultCsv(GOOD, opts());
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.rows.length, 2);
  assert.deepEqual(r.rows[0], {
    resultId: "synthetic-results:line 2", circuitId: "C1", testType: "insulation", measured: "20", unit: "MOhm",
    testedOn: "2026-10-20", testedBy: "Synthetic Tester", instrumentId: "I1", sourceReference: "Imported from synthetic-results.csv, line 2",
  });
  assert.equal(r.rows[1].sourceReference, "Imported from synthetic-results.csv, line 3");
  assert.match(r.sentence, /Imported 2 test results from synthetic-results\.csv/);
});

test("N-14: a blank, Unknown or non-numeric value is refused with its line number and is never turned into zero", () => {
  const text = [HEAD, "C1,insulation,,MOhm,2026-10-20,I1", "C2,insulation,Unknown,MOhm,2026-10-20,I1", "C3,insulation,5 MOhm,MOhm,2026-10-20,I1", "C4,insulation,-1,MOhm,2026-10-20,I1", "C5,insulation,0,MOhm,2026-10-20,I1"].join("\n");
  const problems = problemsOf(text);
  assert.match(problems[0], /^Line 2: the value is blank\. A blank is not taken as zero/);
  assert.match(problems[1], /^Line 3: the value "Unknown" is not a plain number.*Unknown is never turned into zero/);
  assert.match(problems[2], /^Line 4: the value "5 MOhm" is not a plain number/);
  assert.match(problems[3], /^Line 5: the value "-1" is not a plain number/);
  assert.ok(!problems.some((p) => p.startsWith("Line 6")), "a real zero reading on line 6 is fine");
  assert.match(problems.at(-1)!, /Nothing was imported/);
});

test("N-14: dates, blank cells and field counts are named by line, and one bad row imports nothing", () => {
  const text = [HEAD, "C1,insulation,20,MOhm,20/10/2026,I1", "C1,insulation,20,MOhm,2026-02-30,I1", ",insulation,20,MOhm,2026-10-20,I1", "C1,insulation,20,MOhm,2026-10-20", "C9,insulation,20,MOhm,2026-10-20,I1"].join("\n");
  const problems = problemsOf(text);
  assert.match(problems[0], /^Line 2: the date "20\/10\/2026" is not a real date written YYYY-MM-DD/);
  assert.match(problems[1], /^Line 3: the date "2026-02-30" is not a real date/);
  assert.match(problems[2], /^Line 4: the circuit is blank\. It is not guessed/);
  assert.match(problems[3], /^Line 5: the row has 5 fields but the header has 6/);
  assert.equal(parseTestResultCsv(text, opts()).ok, false, "the good row on line 6 is not imported on its own");
});

test("N-14: the header must carry every column once and no column this import does not read", () => {
  assert.match(problemsOf("circuit,test,value,unit,date\nC1,insulation,20,MOhm,2026-10-20")[0], /^Line 1: the header has no "instrument id" column/);
  assert.match(problemsOf(HEAD + ",notes\nC1,insulation,20,MOhm,2026-10-20,I1,fine").join(" "), /column 7 is "notes", which this import does not read/);
  assert.match(problemsOf(HEAD + ",value\nC1,insulation,20,MOhm,2026-10-20,I1,3").join(" "), /the "value" column appears twice/);
  assert.match(problemsOf(HEAD)[0], /no test result rows follow it/);
  assert.match(problemsOf("")[0], /file is empty/);
  assert.match(problemsOf("\n  \n")[0], /file is empty/);
});

test("N-14: the tester comes from the file's column or from one declared name, and is never guessed", () => {
  const none = problemsOf(GOOD, { testedBy: "  " });
  assert.match(none[0], /There is no tester name/);
  const withColumn = [HEAD + ",tested by", "C1,insulation,20,MOhm,2026-10-20,I1,A. Tester", "C2,insulation,1,MOhm,2026-10-20,I1,B. Tester"].join("\n");
  const r = parseTestResultCsv(withColumn, opts({ testedBy: "" }));
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.rows.map((row) => row.testedBy), ["A. Tester", "B. Tester"]);
  assert.match(problemsOf([HEAD + ",tested by", "C1,insulation,20,MOhm,2026-10-20,I1,"].join("\n"), { testedBy: "Declared" })[0], /^Line 2: the "tested by" is blank/);
});

test("N-14: quotes, commas inside quotes, a BOM, CRLF and a multi-line field keep their line numbers", () => {
  const text = "\uFEFF" + [HEAD, '"C1, east wing","insulation ""IR""",20,MOhm,2026-10-20,I1', '"C2\nsplit",insulation,abc,MOhm,2026-10-20,I1'].join("\r\n");
  const problems = problemsOf(text);
  assert.match(problems[0], /^Line 3: the value "abc"/);
  const ok = parseTestResultCsv(text.replace("abc", "7"), opts());
  assert.equal(ok.ok, true);
  if (ok.ok) { assert.equal(ok.rows[0].circuitId, "C1, east wing"); assert.equal(ok.rows[0].testType, 'insulation "IR"'); assert.equal(ok.rows[1].circuitId, "C2\nsplit"); }
  assert.match(problemsOf(HEAD + '\n"C1,insulation,20,MOhm,2026-10-20,I1')[0], /^Line 2: a quoted field is never closed/);
});

test("N-14: importing the same file twice is refused, and the list limit and the size limit hold", () => {
  const first = parseTestResultCsv(GOOD, opts());
  assert.equal(first.ok, true);
  const ids = first.ok ? first.rows.map((row) => row.resultId) : [];
  assert.match(problemsOf(GOOD, { existingResultIds: ids })[0], /already in the list, so this file looks already imported/);
  assert.match(problemsOf(GOOD, { existingResultIds: Array.from({ length: 1999 }, (_, i) => "x" + i) })[0], /would make 2001 test results/);
  assert.match(problemsOf(HEAD + "\n" + "C".repeat(MAX_IMPORT_CHARS))[0], /larger than/);
  assert.equal(importSourceName("C:\\tester\\exports\\run 4.csv"), "run 4.csv");
  assert.equal(importSourceName("  "), "pasted CSV");
});

test("N-14: imported results are judged by the same handover check as typed ones, and keep their source", () => {
  const op = (value: string) => ({ value, sourceReference: "Synthetic project test schedule" });
  const base = (): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [],
    testRequirements: [
      { ...createEmptyElectricalTestRequirement(), circuitId: "C1", testType: "insulation", direction: "at-least", limit: op("1"), unit: "MOhm" },
      { ...createEmptyElectricalTestRequirement(), circuitId: "C2", testType: "insulation", direction: "at-least", limit: op("1"), unit: "MOhm" },
    ],
    testInstruments: [{ ...createEmptyElectricalTestInstrument(), instrumentId: "I1", calibrationDueOn: "2026-12-31" }] });
  const imported = parseTestResultCsv(GOOD, opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  const withImport = base();
  withImport.testResults = imported.rows.map((row) => ({ ...createEmptyElectricalTestResult(), ...row }));
  const typed = base();
  typed.testResults = imported.rows.map(({ sourceReference: _ignored, ...row }) => ({ ...createEmptyElectricalTestResult(), ...row }));
  const a = calculateElectricalForm(withImport).testHandover!, b = calculateElectricalForm(typed).testHandover!;
  assert.deepEqual(a.issues, b.issues, "the verdict is identical to typing the same values");
  assert.deepEqual(a.issues.map((issue) => issue.kind), ["result-fails-limit"], "C2 at 0.5 MOhm fails a 1 MOhm limit, imported or typed");
  assert.equal(a.handoverComplete, false);
  assert.deepEqual(a.resultSources.map((s) => s.sourceReference), ["Imported from synthetic-results.csv, line 2", "Imported from synthetic-results.csv, line 3"]);
  assert.deepEqual(b.resultSources, [], "typed results have no source reference");
});
