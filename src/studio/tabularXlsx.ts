import * as XLSX from "xlsx";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { checkTable, headerText, type Table } from "./tabular.ts";
import type { TakeoffCsvClassification, TakeoffMeasurement, TakeoffTotals } from "./takeoffItems.ts";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * I-09: the same typed tables as an XLSX workbook. Every cell is written with its type: text as a string cell (a workbook never runs a string
 * cell, so it keeps exactly the characters typed, no apostrophe), numbers as number cells (whole-number columns formatted "0"), missing values as
 * no cell at all. No cell is ever written as a formula. Characters an XLSX file cannot hold (most C0 controls) are replaced with U+FFFD.
 */
// eslint-disable-next-line no-control-regex
const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
const xmlText = (text: string) => text.replace(NOT_IN_XML, "�");

const FROZEN_HEADER_PANE_XML = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';

/**
 * SheetJS CE omits `sheet["!views"]` when writing `.xlsx` XML. Post-process every worksheet XML
 * inside the ZIP archive via `fflate` so row 1 stays frozen in Excel/LibreOffice/Numbers.
 */
export function injectFrozenHeaderPanes(xlsxBytes: Uint8Array): Uint8Array {
  const entries = unzipSync(xlsxBytes);
  let changed = false;
  for (const [path, bytes] of Object.entries(entries)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/i.test(path)) continue;
    const xml = strFromU8(bytes);
    if (xml.includes("<pane ")) continue;
    let next = xml.replace(/<sheetView\b([^>]*)\/>/g, `<sheetView$1>${FROZEN_HEADER_PANE_XML}</sheetView>`);
    if (next === xml) {
      next = xml.replace(/<sheetView\b([^>]*)>/g, `<sheetView$1>${FROZEN_HEADER_PANE_XML}`);
    }
    if (next === xml) {
      next = xml.replace(
        /<worksheet\b([^>]*)>/,
        `<worksheet$1><sheetViews><sheetView workbookViewId="0">${FROZEN_HEADER_PANE_XML}</sheetView></sheetViews>`,
      );
    }
    if (next !== xml) {
      entries[path] = strToU8(next);
      changed = true;
    }
  }
  return changed ? zipSync(entries, { level: 6 }) : xlsxBytes;
}

/** Excel's rules: at most 31 characters, none of : \ / ? * [ ], not blank. */
export function xlsxSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*[\]]/g, "_").slice(0, 31).trim();
  return cleaned || "Sheet";
}

function fitColumnWidths(headers: readonly string[], rows: readonly (readonly unknown[])[]): { wch: number }[] {
  return headers.map((header, c) => {
    let maxLen = header.length;
    for (const row of rows) {
      const cell = row[c];
      if (cell === null || cell === undefined) continue;
      const text =
        typeof cell === "object" && cell !== null && "value" in cell
          ? String((cell as { value: unknown }).value ?? "")
          : String(cell);
      if (text.length > maxLen) maxLen = text.length;
    }
    return { wch: Math.min(60, Math.max(8, maxLen + 3)) };
  });
}

export function tableXlsx(sheets: { name: string; table: Table }[]): Uint8Array {
  const book = XLSX.utils.book_new(), seen = new Set<string>();
  for (const { name, table } of sheets) {
    checkTable(table);
    const sheetName = xlsxSheetName(name), key = sheetName.toLowerCase();
    if (seen.has(key)) throw Error(`Two sheets would both be called "${key}".`);
    seen.add(key);
    const sheet: XLSX.WorkSheet = {};
    const headers = table.columns.map((column) => xmlText(headerText(column)));
    headers.forEach((header, c) => { sheet[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: header }; });
    table.rows.forEach((row, r) => row.forEach((cell, c) => {
      if (cell === null) return;
      const address = XLSX.utils.encode_cell({ r: r + 1, c }), type = table.columns[c].type;
      sheet[address] = type === "text" ? { t: "s", v: xmlText(cell as string) } : { t: "n", v: cell as number, ...(type === "integer" ? { z: "0" } : {}) };
    }));
    sheet["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: table.rows.length, c: Math.max(0, table.columns.length - 1) } });
    sheet["!cols"] = fitColumnWidths(headers, table.rows);
    if (table.columns.length > 0) {
      sheet["!autofilter"] = { ref: sheet["!ref"] };
      (sheet as Record<string, unknown>)["!views"] = [{ state: "frozen", ySplit: 1 }];
    }
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
  }
  book.Props = {
    Title: sheets[0]?.name ?? "X-Ray Export",
    Author: "X-Ray by Looplet",
    CreatedDate: new Date(),
  };
  const raw = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
  return injectFrozenHeaderPanes(raw);
}

export type RichXlsxFormulaCell = {
  value: number;
  formula?: string;
  numFmt?: string;
};

export type RichXlsxCell = string | number | RichXlsxFormulaCell | null;

export type RichXlsxSheet = {
  name: string;
  headers: string[];
  rows: RichXlsxCell[][];
};

export function richWorkbookXlsx(sheets: readonly RichXlsxSheet[], title = "X-Ray Export"): Uint8Array {
  const book = XLSX.utils.book_new();
  const seen = new Set<string>();
  for (const spec of sheets) {
    const sheetName = xlsxSheetName(spec.name);
    const key = sheetName.toLowerCase();
    if (seen.has(key)) throw Error(`Two sheets would both be called "${key}".`);
    seen.add(key);
    const sheet: XLSX.WorkSheet = {};
    const headers = spec.headers.map((h) => xmlText(h));
    headers.forEach((header, c) => {
      sheet[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: header };
    });
    spec.rows.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === null || cell === undefined) return;
        const address = XLSX.utils.encode_cell({ r: r + 1, c });
        if (typeof cell === "string") {
          sheet[address] = { t: "s", v: xmlText(cell) };
        } else if (typeof cell === "number") {
          sheet[address] = { t: "n", v: cell };
        } else {
          sheet[address] = {
            t: "n",
            v: cell.value,
            ...(cell.formula ? { f: cell.formula.replace(/^=/, "") } : {}),
            ...(cell.numFmt ? { z: cell.numFmt } : {}),
          };
        }
      });
    });
    sheet["!ref"] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: spec.rows.length, c: Math.max(0, headers.length - 1) },
    });
    sheet["!cols"] = fitColumnWidths(headers, spec.rows);
    if (headers.length > 0) {
      sheet["!autofilter"] = { ref: sheet["!ref"] };
      (sheet as Record<string, unknown>)["!views"] = [{ state: "frozen", ySplit: 1 }];
    }
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
  }
  book.Props = {
    Title: title,
    Author: "X-Ray by Looplet",
    CreatedDate: new Date(),
  };
  const raw = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
  return injectFrozenHeaderPanes(raw);
}

/**
 * Rich Takeoff XLSX workbook (#90):
 * - Separates per-sheet "Items" rows from the "Totals" summary sheet so =SUM(...) never double-counts.
 * - Writes live Excel formulas for Totals (=SUMIFS) and OrderQuantity / Packs / Surplus.
 * - Injects frozen header panes into every sheetView via fflate XML post-processing.
 */
export function takeoffWorkbookXlsx(
  totals: TakeoffTotals,
  drawingName: string,
  options?: {
    classification?: TakeoffCsvClassification;
    measurements?: readonly TakeoffMeasurement[];
  },
): Uint8Array {
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const hasTrades = totals.items.some((t) => t.item.trade !== undefined || t.item.workPackage !== undefined);
  const hasClassification = Boolean(options?.classification);
  const extraHeaders = [
    ...(hasClassification ? ["ClassificationCode", "ClassificationPath"] : []),
    ...(hasTrades ? ["Trade", "WorkPackage"] : []),
  ];
  const extraCells = (itemId: string | null): RichXlsxCell[] => {
    const out: RichXlsxCell[] = [];
    if (options?.classification) out.push(...options.classification(itemId));
    if (hasTrades) {
      const found = itemId ? totals.items.find((t) => t.item.id === itemId)?.item : null;
      out.push(found?.trade ?? "", found?.workPackage ?? "");
    }
    return out;
  };

  // 1. Items sheet: per-sheet rows + unassigned measurements only (no "all" total rows).
  const itemHeaders = [
    "Row type",
    "Drawing",
    "Item",
    "Measures",
    "Unit",
    "Sheet",
    "Measurements",
    "Quantity (m or m2 or ea per Unit)",
    ...extraHeaders,
  ];
  const itemRows: RichXlsxCell[][] = [];
  for (const total of totals.items) {
    for (const row of total.bySheet) {
      itemRows.push([
        "item-sheet",
        drawingName,
        total.item.name,
        total.item.kind,
        total.unit,
        String(row.sheet + 1),
        { value: row.measurements, numFmt: "#,##0" },
        { value: round(row.quantity), numFmt: "#,##0.000" },
        ...extraCells(total.item.id),
      ]);
    }
  }
  for (const measurement of totals.unassigned) {
    itemRows.push([
      "unassigned",
      drawingName,
      "(unassigned)",
      measurement.kind,
      measurement.unit,
      String(measurement.sheet + 1),
      { value: 1, numFmt: "#,##0" },
      measurement.quantity === null ? null : { value: round(measurement.quantity), numFmt: "#,##0.000" },
      ...extraCells(null),
    ]);
  }
  const lastItemsRow = itemRows.length + 1; // 1-based Excel row index

  // 2. Totals sheet: one row per takeoff item with live Excel formulas.
  const totalHeaders = [
    "Row type",
    "Drawing",
    "Item",
    "Measures",
    "Unit",
    "Measurements",
    "Quantity (m or m2 or ea per Unit)",
    "WastePercent",
    "OrderQuantity (m or m2 or ea per Unit)",
    "Uncounted",
    "OverlapHeldMeasurements",
    "OverlapHeldQuantity (m or m2 or ea per Unit)",
    "OverlapExcludedMeasurements",
    "OverlapExcludedQuantity (m or m2 or ea per Unit)",
    "PackSize (m or m2 or ea per Unit)",
    "PacksToBuy",
    "PurchasedQuantity (m or m2 or ea per Unit)",
    "SurplusQuantity (m or m2 or ea per Unit)",
    ...extraHeaders,
  ];
  const totalRows: RichXlsxCell[][] = totals.items.map((total, idx) => {
    const r = idx + 2; // 1-based Excel row on Totals sheet
    const hasSheetRows = itemRows.some((row) => row[0] === "item-sheet" && row[2] === total.item.name);
    const measurementsCell: RichXlsxCell = hasSheetRows && lastItemsRow >= 2
      ? {
          value: total.countedMeasurements,
          formula: `SUMIFS(Items!$G$2:$G$${lastItemsRow},Items!$C$2:$C$${lastItemsRow},C${r},Items!$A$2:$A$${lastItemsRow},"item-sheet")`,
          numFmt: "#,##0",
        }
      : { value: total.countedMeasurements, numFmt: "#,##0" };
    const quantityCell: RichXlsxCell = hasSheetRows && lastItemsRow >= 2
      ? {
          value: round(total.quantity),
          formula: `ROUND(SUMIFS(Items!$H$2:$H$${lastItemsRow},Items!$C$2:$C$${lastItemsRow},C${r},Items!$A$2:$A$${lastItemsRow},"item-sheet"),3)`,
          numFmt: "#,##0.000",
        }
      : { value: round(total.quantity), numFmt: "#,##0.000" };
    const orderFormula =
      total.item.kind === "count"
        ? `ROUNDUP(G${r}*(1+H${r}/100),0)`
        : `ROUND(G${r}*(1+H${r}/100),3)`;
    const purchase = total.purchase;
    return [
      "item-total",
      drawingName,
      total.item.name,
      total.item.kind,
      total.unit,
      measurementsCell,
      quantityCell,
      { value: total.item.wastePercent, numFmt: "0.00" },
      {
        value: round(total.orderQuantity),
        formula: orderFormula,
        numFmt: total.item.kind === "count" ? "#,##0" : "#,##0.000",
      },
      { value: total.uncounted, numFmt: "#,##0" },
      { value: total.overlapHeld, numFmt: "#,##0" },
      { value: round(total.overlapHeldQuantity), numFmt: "#,##0.000" },
      { value: total.overlapExcluded, numFmt: "#,##0" },
      { value: round(total.overlapExcludedQuantity), numFmt: "#,##0.000" },
      purchase ? { value: purchase.packSize, numFmt: "#,##0.000" } : null,
      purchase ? { value: purchase.packs, formula: `ROUNDUP(I${r}/O${r},0)`, numFmt: "#,##0" } : null,
      purchase ? { value: round(purchase.purchasedQuantity), formula: `ROUND(P${r}*O${r},3)`, numFmt: "#,##0.000" } : null,
      purchase ? { value: round(purchase.surplusQuantity), formula: `ROUND(MAX(0,Q${r}-I${r}),3)`, numFmt: "#,##0.000" } : null,
      ...extraCells(total.item.id),
    ];
  });

  if (totals.items.length > 0) {
    const lastTotalRow = totals.items.length + 1;
    totalRows.push([
      "summary",
      drawingName,
      "All items summary",
      "",
      "",
      { value: totals.items.reduce((s, t) => s + t.countedMeasurements, 0), formula: `SUM(F2:F${lastTotalRow})`, numFmt: "#,##0" },
      null,
      null,
      null,
      { value: totals.items.reduce((s, t) => s + t.uncounted, 0), formula: `SUM(J2:J${lastTotalRow})`, numFmt: "#,##0" },
      { value: totals.items.reduce((s, t) => s + t.overlapHeld, 0), formula: `SUM(K2:K${lastTotalRow})`, numFmt: "#,##0" },
      null,
      { value: totals.items.reduce((s, t) => s + t.overlapExcluded, 0), formula: `SUM(M2:M${lastTotalRow})`, numFmt: "#,##0" },
      null,
      null,
      { value: totals.items.reduce((s, t) => s + (t.purchase?.packs ?? 0), 0), formula: `SUM(P2:P${lastTotalRow})`, numFmt: "#,##0" },
      null,
      null,
      ...extraCells(null),
    ]);
  }

  const sheets: RichXlsxSheet[] = [
    { name: "Totals", headers: totalHeaders, rows: totalRows },
    { name: "Items", headers: itemHeaders, rows: itemRows },
  ];

  if (options?.measurements) {
    const itemNames = new Map(totals.items.map((t) => [t.item.id, t.item.name]));
    const measHeaders = [
      "Row type",
      "Drawing",
      "Item",
      "Measurement",
      "Entity type",
      "Entity ID",
      "Unit",
      "Sheet",
      "Quantity (m or m2 or ea per Unit)",
      "Quantity origin",
      "Review reason",
    ];
    const measRows: RichXlsxCell[][] = options.measurements.map((m) => [
      "measurement",
      drawingName,
      m.itemId ? itemNames.get(m.itemId) ?? "(unassigned)" : "(unassigned)",
      m.label,
      m.entityType,
      m.entityId,
      m.unit,
      String(m.sheet + 1),
      m.quantity === null ? null : { value: m.quantity, numFmt: "#,##0.000" },
      m.quantityOrigin ?? "unrecorded",
      m.reason ?? "",
    ]);
    sheets.push({ name: "Measurements", headers: measHeaders, rows: measRows });
  }

  return richWorkbookXlsx(sheets, `Takeoff - ${drawingName}`);
}
