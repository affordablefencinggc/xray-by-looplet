import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { strFromU8, unzipSync } from "fflate";
import { tableXlsx, takeoffWorkbookXlsx } from "./tabularXlsx.ts";
import { takeoffEvidenceTable, type TakeoffTotals } from "./takeoffItems.ts";
import { displayProjectName, DEFAULT_PROJECT_NAME } from "./projectIdentity.ts";
import { materialAiPrompt } from "./construction/aiMaterials.ts";

const sampleTotals: TakeoffTotals = {
  items: [
    {
      item: { id: "item-fence", name: "Boundary fence", kind: "length", wastePercent: 10, packSize: 6, note: "" },
      unit: "m",
      quantity: 25,
      orderQuantity: 27.5,
      purchase: { packSize: 6, packs: 5, purchasedQuantity: 30, surplusQuantity: 2.5 },
      bySheet: [
        { sheet: 0, quantity: 15, measurements: 2 },
        { sheet: 1, quantity: 10, measurements: 1 },
      ],
      measurements: 3,
      uncounted: 0,
      overlapHeld: 0,
      overlapHeldQuantity: 0,
      overlapExcluded: 0,
      overlapExcludedQuantity: 0,
      countedMeasurements: 3,
    },
  ],
  unassigned: [
    {
      entityType: "run",
      entityId: "run-extra",
      label: "Extra run",
      sheet: 1,
      kind: "length",
      unit: "m",
      quantity: 4,
      reason: null,
      itemId: null,
    },
  ],
  uncounted: [],
  overlapPairs: [],
  overlapIssues: [],
};

test("#90 tableXlsx and takeoffWorkbookXlsx inject frozen header panes into every sheetView XML", () => {
  const bytes = takeoffWorkbookXlsx(sampleTotals, "SitePlan.pdf", {
    measurements: [
      {
        entityType: "run",
        entityId: "run-1",
        label: "North",
        sheet: 0,
        kind: "length",
        unit: "m",
        quantity: 15,
        quantityOrigin: "manual",
        reason: null,
        itemId: "item-fence",
      },
    ],
  });

  const zip = unzipSync(bytes);
  const sheetXmlFiles = Object.keys(zip).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  assert.equal(sheetXmlFiles.length, 3, "Totals, Items, and Measurements sheets are present");
  for (const path of sheetXmlFiles) {
    const xml = strFromU8(zip[path]!);
    assert.match(
      xml,
      /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/,
      `${path} contains frozen header pane`,
    );
  }

  const wb = XLSX.read(bytes, { type: "array", cellFormula: true });
  assert.deepEqual(wb.SheetNames, ["Totals", "Items", "Measurements"]);

  // Items sheet has only per-sheet / unassigned rows (no "all" total rows -> no double counting)
  const itemsRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets.Items!);
  assert.equal(itemsRows.length, 3);
  assert.ok(itemsRows.every((r) => r.Sheet !== "all"), "Items sheet contains no 'all' total rows");

  // Totals sheet uses live formulas for summed quantity, order quantity, packs, purchased, surplus
  const totalsSheet = wb.Sheets.Totals!;
  assert.match(totalsSheet.G2?.f ?? "", /SUMIFS\(Items!\$H\$2:\$H\$4/);
  assert.equal(totalsSheet.I2?.f, "ROUND(G2*(1+H2/100),3)");
  assert.equal(totalsSheet.I2?.v, 27.5);
  assert.equal(totalsSheet.P2?.f, "ROUNDUP(I2/O2,0)");
  assert.equal(totalsSheet.P2?.v, 5);
  assert.equal(totalsSheet.Q2?.f, "ROUND(P2*O2,3)");
  assert.equal(totalsSheet.R2?.f, "ROUND(MAX(0,Q2-I2),3)");

  // Pure tableXlsx also gets frozen header pane while preserving non-formula text cells
  const pureBytes = tableXlsx([{
    name: "Pure",
    table: { columns: [{ header: "Text", type: "text" }, { header: "Num", type: "number" }], rows: [["=SUM(1,2)", 12]] },
  }]);
  const pureZip = unzipSync(pureBytes);
  assert.match(strFromU8(pureZip["xl/worksheets/sheet1.xml"]!), /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  const pureWb = XLSX.read(pureBytes, { type: "array", cellFormula: true });
  assert.equal(pureWb.Sheets.Pure!.A2?.f, undefined);
  assert.equal(pureWb.Sheets.Pure!.A2?.v, "=SUM(1,2)");
});

test("Minor fix: materialAiPrompt requires word-for-word door/opening schedule descriptions", () => {
  const prompt = materialAiPrompt({
    schema: "xray.ai-materials/v1",
    requestId: "00000000-0000-4000-8000-000000000001",
    projectId: "p1",
    inventoryRevision: 1,
    sourceSha256: "a".repeat(64),
    page: 1,
    sourceName: "Schedule.pdf",
    focus: "",
    images: [{ label: "Full", box: { x: 0, y: 0, width: 1, height: 1 }, sha256: "b".repeat(64), jpegBase64: "AAAA" }],
  });
  assert.match(prompt, /copy the door\/opening type and construction description word-for-word from the schedule row/i);
});

test("Minor fix: takeoffEvidenceTable Drawing column uses file name, drawing number, and short sha256 when provided", () => {
  const sha = "0123456789abcdef".repeat(4);
  const withIdentity = takeoffEvidenceTable(sampleTotals, {
    measurements: [],
    sourceLinks: new Map(),
    drawingIdentity: { name: "RP20_039_DA00.pdf", drawingNumber: "A1.4", sha256: sha },
  });
  assert.equal(withIdentity.rows[0]![1], "RP20_039_DA00.pdf · A1.4 · sha256:0123456789ab");
  assert.ok(!String(withIdentity.rows[0]![1]).includes(sha), "full 64-char sha256 is abbreviated to 12 chars");

  const fallback = takeoffEvidenceTable(sampleTotals, { measurements: [], sourceLinks: new Map() });
  assert.equal(fallback.rows[0]![1], "Active drawing");
});

test("Minor fix: displayProjectName provides one canonical label", () => {
  assert.equal(displayProjectName(DEFAULT_PROJECT_NAME), "Untitled project");
  assert.equal(displayProjectName(""), "Untitled project");
  assert.equal(displayProjectName("   "), "Untitled project");
  assert.equal(displayProjectName(null), "Untitled project");
  assert.equal(displayProjectName(undefined), "Untitled project");
  assert.equal(displayProjectName("  27 Ebden Street  "), "27 Ebden Street");
});
