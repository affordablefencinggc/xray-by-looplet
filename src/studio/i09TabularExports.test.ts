import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, type PriceImport, type PriceBookLibrary, pricedWorksheetTable } from "./pricing/priceBooks.ts";
import { quoteLinesTable } from "./pricing/quoteHandover.ts";
import type { QuoteDraft } from "./pricing/quotePdf.ts";
import { materialRegisterTable } from "./construction/materialRegister.ts";
import { takeoffEvidenceTable, takeoffItemsTable } from "./takeoffItems.ts";
import { tableCsv } from "./tabular.ts";
import { tableXlsx } from "./tabularXlsx.ts";
import type { TakeoffTotals } from "./takeoffItems.ts";

const columnIndex = (table: { columns: { header: string }[] }, header: string) => {
  const index = table.columns.findIndex(column => column.header === header);
  assert.notEqual(index, -1, `column ${header} is present`);
  return index;
};

function assertWorkbookKeepsStringsAndNumbers(table: Parameters<typeof tableXlsx>[0][number]["table"]): XLSX.WorkSheet {
  const bytes = tableXlsx([{ name: "Export", table }]);
  const workbook = XLSX.read(bytes, { type: "array", cellFormula: true });
  const sheet = workbook.Sheets.Export;
  const textColumn = table.columns.findIndex(column => column.type === "text");
  const numberColumn = table.columns.findIndex(column => column.type !== "text");
  assert.notEqual(textColumn, -1);
  assert.notEqual(numberColumn, -1);
  const textCell = sheet[XLSX.utils.encode_cell({ r: 1, c: textColumn })];
  const numberCell = sheet[XLSX.utils.encode_cell({ r: 1, c: numberColumn })];
  assert.equal(textCell?.t, "s");
  assert.equal(textCell?.f, undefined, "formula-like exported text remains a string, never a formula");
  assert.equal(numberCell?.t, "n");
  return sheet;
}

const takeoffTotals = {
  items: [{
    item: { id: "item-1", name: "=QA fence", kind: "length", wastePercent: 5 },
    unit: "m", bySheet: [], countedMeasurements: 1, quantity: 2.5, orderQuantity: 2.625,
    uncounted: 0, overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0,
    purchase: null,
  }],
  unassigned: [], uncounted: [], overlapPairs: [], overlapIssues: [],
} as unknown as TakeoffTotals;

const priceBookId = "00000000-0000-4000-8000-000000000001";
let nextId = 1;
const priceImport: PriceImport = {
  metadata: { supplier: "QA supplier", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: null, effectiveDate: "2026-10-01", sourceReference: "QA fixture" },
  source: { fileName: "qa-rates.csv", sizeBytes: 100, sha256: "a".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [{ sourceLine: 2, stockCode: "QA-01", description: "QA material", unit: "ea", rate: 1.25 }],
};
function pricedLibrary(): PriceBookLibrary {
  const now = "2026-10-01T00:00:00.000Z";
  const book = appendPriceBookRevision(emptyPriceBookLibrary("qa-job"), priceImport, "QA Book", null, () => priceBookId, now);
  return addPricedLine(book, priceBookId, 1, 2, "2.5", () => `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}`, now);
}

const quote: QuoteDraft = {
  from: "QA Sender", customer: "=HYPERLINK(\"x\",\"open\")", siteAddress: "1 QA Street", reference: "QA-1", validDays: 30, notes: "",
  preparedAt: "2026-10-01T00:00:00.000Z",
  lines: [{ description: "QA supply", stockCode: "QA-01", quantity: "2.5", unit: "ea", rate: "1.25", amount: "3.13", currency: "AUD", source: "QA fixture" }],
  totals: [{ currency: "AUD", amount: "3.13", taxLabel: "tax not included", taxAmount: null, totalWithTax: null }],
  provenance: ["QA fixture"],
  pricingBasis: { libraryRevision: 1, materialRegisterRevision: 0, books: [{ id: priceBookId, name: "QA Book", revision: 1, supplier: "QA supplier", effectiveDate: "2026-10-01", sourceReference: "QA fixture", fileName: "qa-rates.csv", sha256: "a".repeat(64) }] },
};

const materialLine = {
  id: "material-1", stockCode: "QA-01", description: "=HYPERLINK(\"x\",\"open\")", quantity: 2.5, unit: "each" as const,
  unitsPerPackage: 10, lengthM: 2, widthM: 1, heightM: 0.5, specifiedWeightKg: 4, weightBasis: "unit" as const, reference: "QA fixture", revision: 1,
};

test("I-09 takeoff, priced worksheet, quote and material register use typed tables for CSV and XLSX", () => {
  const takeoff = takeoffItemsTable(takeoffTotals, "QA drawing");
  const takeoffQuantity = columnIndex(takeoff, "Quantity (m or m2 or ea per Unit)");
  assert.equal(takeoff.columns[takeoffQuantity].type, "number");
  assert.equal(takeoff.rows[0][takeoffQuantity], 2.5);
  assert.match(tableCsv(takeoff), /"'=QA fence"/, "formula-like takeoff text is neutralised in CSV");
  const takeoffSheet = assertWorkbookKeepsStringsAndNumbers(takeoff);
  assert.equal(takeoffSheet.B2?.t, "s");
  assert.equal(takeoffSheet.B2?.v, "=QA fence");
  assert.equal(takeoffSheet.B2?.f, undefined);

  const evidence = takeoffEvidenceTable(takeoffTotals, { measurements: [], sourceLinks: new Map() });
  assert.equal(evidence.columns[columnIndex(evidence, "Quantity (m or m2 or ea per Unit)")].type, "number");
  assertWorkbookKeepsStringsAndNumbers(evidence);

  const priced = pricedWorksheetTable(pricedLibrary());
  assert.equal(priced.columns[columnIndex(priced, "Quantity")].type, "number");
  assertWorkbookKeepsStringsAndNumbers(priced);

  const quoteTable = quoteLinesTable(quote);
  assert.equal(quoteTable.columns[columnIndex(quoteTable, "Quantity")].type, "number");
  assert.match(tableCsv(quoteTable), /'=HYPERLINK/);
  const quoteSheet = assertWorkbookKeepsStringsAndNumbers(quoteTable);
  assert.equal(quoteSheet.A2?.v, '=HYPERLINK("x","open")');
  assert.equal(quoteSheet.A2?.f, undefined);

  const materials = materialRegisterTable([materialLine], { projectId: "qa-job", sourceSha256: "b".repeat(64) });
  assert.equal(materials.columns[columnIndex(materials, "Stock quantity")].type, "number");
  assert.match(tableCsv(materials), /'=HYPERLINK/);
  const materialSheet = assertWorkbookKeepsStringsAndNumbers(materials);
  assert.equal(materialSheet.B2?.v, '=HYPERLINK("x","open")');
  assert.equal(materialSheet.B2?.f, undefined);
});

test("I-09 CSV and XLSX keep a negative adjustment numeric", () => {
  const table = { columns: [{ header: "Adjustment", type: "number" as const, unit: "AUD" }], rows: [[-0.25]] };
  assert.equal(tableCsv(table), '"Adjustment (AUD)"\r\n-0.25\r\n');
  const sheet = assertWorkbookKeepsStringsAndNumbers({
    columns: [{ header: "Label", type: "text" }, ...table.columns], rows: [["QA", -0.25]],
  });
  assert.equal(sheet.B2?.t, "n");
  assert.equal(sheet.B2?.v, -0.25);
  assert.equal(sheet.B2?.f, undefined);
});
