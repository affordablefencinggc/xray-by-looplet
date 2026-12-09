import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { spreadsheetSafeText, tableCsv, type Table } from "./tabular.ts";
import { tableXlsx, xlsxSheetName } from "./tabularXlsx.ts";
import { parseCsv } from "./construction/takeoffTransfer.ts";
import { readPriceWorkbook } from "./pricing/priceWorkbook.ts";
import { buildElectricalSummary, ELECTRICAL_SUMMARY_CSV_COLUMNS, electricalSummaryCsv } from "./industries/electrical/electricalSummary.ts";
import { calculateElectricalForm, createEmptyElectricalBoard, createEmptyElectricalForm } from "./industries/electrical/electricalForm.ts";
import { demonstration } from "./architect/model.ts";
import { designQuantitiesTable, openingScheduleTable } from "./architect/designTables.ts";

// I-09: column types, escaping and formulas are handled predictably, in CSV and in XLSX.
const HOSTILE = ['=HYPERLINK("http://x","y")', "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1", "  =1", "\u0001=1", " =1", "​=1", "﻿=1", "'=1"];

function parseExportCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  const endCell = () => { row.push(cell); cell = ""; closed = false; };
  const endRow = () => { endCell(); if (row.some((value) => value !== "")) rows.push(row); row = []; };
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') { cell += '"'; index++; }
        else { quoted = false; closed = true; }
      } else cell += character;
    } else if (character === ",") endCell();
    else if (character === "\r" || character === "\n") { if (character === "\r" && text[index + 1] === "\n") index++; endRow(); }
    else if (closed) throw new Error("Unexpected text after a closing CSV quote.");
    else if (character === '"') { if (cell !== "") throw new Error("Quotes must enclose the entire CSV field."); quoted = true; }
    else cell += character;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  if (cell !== "" || row.length || closed) endRow();
  return rows;
}

test("text that a spreadsheet would run is neutralised, ordinary text is untouched", () => {
  for (const text of HOSTILE) assert.equal(spreadsheetSafeText(text), "'" + text, JSON.stringify(text));
  for (const text of ["Wall 1 / Brickwork", "90x45 MGP10", "1-2 days", "e-mail", ""]) assert.equal(spreadsheetSafeText(text), text);
});

const table: Table = {
  columns: [{ header: "Name", type: "text" }, { header: "Area", type: "number", unit: "m2" }, { header: "Count", type: "integer" }],
  rows: [["=1+1", 13.5, 2], ["Plain", -650, 0], ["Unknown weight", null, null], ['Quote "x", y', 1e-7, 3]],
};

test("CSV: the header declares units, numbers stay numbers (negatives are not prefixed), a missing number is empty, text is quoted and neutralised", () => {
  const csv = tableCsv(table);
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], ["Name", "Area (m2)", "Count"]);
  assert.deepEqual(rows[1], ["'=1+1", "13.5", "2"]);
  assert.deepEqual(rows[2], ["Plain", "-650", "0"]);
  assert.deepEqual(rows[3], ["Unknown weight", "", ""]);
  assert.deepEqual(rows[4], ['Quote "x", y', "0.0000001", "3"], "no exponent notation");
  assert.ok(csv.endsWith("\r\n"));
  // Read by a spreadsheet engine: numbers are numeric cells and the formula-looking text is a string, not a formula.
  const sheet = XLSX.read(csv, { type: "string" }).Sheets.Sheet1;
  assert.equal(sheet.B2.t, "n"); assert.equal(sheet.B2.v, 13.5);
  assert.equal(sheet.B3.t, "n"); assert.equal(sheet.B3.v, -650);
  assert.equal(sheet.A2.t, "s"); assert.equal(sheet.A2.f, undefined);
});

test("a value of the wrong type in a typed column is refused in words, not written", () => {
  assert.throws(() => tableCsv({ columns: [{ header: "Area", type: "number" }], rows: [["13.5"]] }), /Row 1, column "Area" must be a number/);
  assert.throws(() => tableCsv({ columns: [{ header: "Area", type: "number" }], rows: [[Number.NaN]] }), /Row 1, column "Area" must be a finite number/);
  assert.throws(() => tableCsv({ columns: [{ header: "Count", type: "integer" }], rows: [[2.5]] }), /Row 1, column "Count" must be a whole number/);
  assert.throws(() => tableCsv({ columns: [{ header: "A", type: "text" }], rows: [["a", "b"]] }), /Row 1 has 2 cells for 1 column/);
});

test("XLSX: a real workbook with typed cells; formula-looking text is stored as text, exactly as typed, and the app's own reader reads it", () => {
  const bytes = tableXlsx([{ name: "Design quantities", table }]);
  const book = XLSX.read(bytes, { type: "array", cellFormula: true });
  assert.deepEqual(book.SheetNames, ["Design quantities"]);
  const s = book.Sheets["Design quantities"];
  assert.equal(s.A1.v, "Name"); assert.equal(s.B1.v, "Area (m2)");
  assert.equal(s.A2.t, "s"); assert.equal(s.A2.v, "=1+1", "XLSX text is never a formula, so it keeps its own characters"); assert.equal(s.A2.f, undefined);
  assert.equal(s.B2.t, "n"); assert.equal(s.B2.v, 13.5);
  assert.equal(s.B3.v, -650);
  assert.equal(s.B4, undefined, "a missing number is an empty cell");
  assert.equal(s.C3.t, "n"); assert.equal(s.C3.v, 0);
  const read = readPriceWorkbook(bytes);
  assert.equal(read.sheets[0].formulaCells, 0);
  assert.equal(read.sheets[0].rows[1].numericValues?.[1], "13.5");
});

test("XLSX: control characters a workbook cannot hold are replaced, not dropped silently, and sheet names follow the 31-character rule", () => {
  const s = XLSX.read(tableXlsx([{ name: "x", table: { columns: [{ header: "T", type: "text" }], rows: [["a\u0001b"]] } }]), { type: "array" }).Sheets.x;
  assert.equal(s.A2.v, "a�b");
  assert.equal(xlsxSheetName("Quantities: [all] / 2026?*"), "Quantities_ _all_ _ 2026__");
  assert.equal(xlsxSheetName("x".repeat(40)).length, 31);
  assert.equal(xlsxSheetName(""), "Sheet");
  assert.throws(() => tableXlsx([{ name: "A", table }, { name: "a", table }]), /Two sheets would both be called "a"/);
});

test("the design opening schedule and quantities are typed tables: dimensions are numbers, an unknown weight is empty, not the word Unknown", () => {
  const p = demonstration("job-i09");
  const openings = openingScheduleTable(p);
  assert.deepEqual(openings.columns.map((c) => c.type), ["text", "text", "text", "text", "text", "text", "number", "number", "number", "number", "number", "text"]);
  assert.deepEqual(openings.rows[0].slice(7, 11), [1800, 2400, 0, 2400]);
  const q = designQuantitiesTable(p);
  const weight = q.columns.findIndex((c) => c.header === "Weight");
  assert.equal(q.columns[weight].type, "number");
  assert.ok(q.rows.every((r) => r[weight] === null), "the demonstration has no densities, so every weight is unknown");
  assert.doesNotMatch(tableCsv(q), /Unknown/);
});

test("the electrical summary CSV neutralises text a spreadsheet would run (it did not)", () => {
  const form = createEmptyElectricalForm();
  form.boards = [{ ...createEmptyElectricalBoard(), boardId: "=HYPERLINK(\"http://x\")", totalWays: "12", sourceReference: "@SUM(A1:A9)", feedType: "supply" }];
  form.calculated = true;
  const summary = buildElectricalSummary({ jobName: "+cmd|' /C calc'!A0", date: "2026-10-28", generatedAt: "2026-10-28T00:00:00.000Z", draftRevision: 1, form, result: calculateElectricalForm(form) });
  const rows = parseExportCsv(electricalSummaryCsv(summary));
  assert.equal(rows[0].length, ELECTRICAL_SUMMARY_CSV_COLUMNS.length);
  assert.ok(rows.every((row) => row.length === ELECTRICAL_SUMMARY_CSV_COLUMNS.length), "every exported record matches the declared summary columns");
  const cells = rows.flat();
  for (const cell of cells) assert.doesNotMatch(cell, /^[\s\u0000-\u001f]*[=+@]/, JSON.stringify(cell));
  assert.ok(cells.includes("'+cmd|' /C calc'!A0"), "the job name is kept, with the guard in front");
  assert.ok(cells.includes("'=HYPERLINK(\"http://x\")"), "the board id is kept, with the guard in front");
  assert.ok(cells.some((cell) => cell.startsWith("{") && cell.includes("@SUM(A1:A9)")), "a source reference inside the sources object is kept as typed");
});

test("the Design workspace writes both schedules through the typed tables, as CSV and as XLSX", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("./architect/ArchitectWorkspace.tsx", import.meta.url), "utf8");
  for (const wanted of ["tableCsv(openingScheduleTable(p))", "tableCsv(designQuantitiesTable(p, quantities))", '"opening-schedule.xlsx"', '"design-materials.xlsx"', 'import("../tabularXlsx")'])
    assert.ok(source.includes(wanted), wanted);
  assert.doesNotMatch(source, /\bcsv\(\[/, "the untyped writer is no longer used for these exports");
});
