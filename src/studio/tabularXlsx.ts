import * as XLSX from "xlsx";
import { checkTable, headerText, type Table } from "./tabular.ts";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * I-09: the same typed tables as an XLSX workbook. Every cell is written with its type: text as a string cell (a workbook never runs a string
 * cell, so it keeps exactly the characters typed, no apostrophe), numbers as number cells (whole-number columns formatted "0"), missing values as
 * no cell at all. No cell is ever written as a formula. Characters an XLSX file cannot hold (most C0 controls) are replaced with U+FFFD.
 */
// eslint-disable-next-line no-control-regex
const NOT_IN_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
const xmlText = (text: string) => text.replace(NOT_IN_XML, "�");

/** Excel's rules: at most 31 characters, none of : \ / ? * [ ], not blank. */
export function xlsxSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*[\]]/g, "_").slice(0, 31).trim();
  return cleaned || "Sheet";
}

export function tableXlsx(sheets: { name: string; table: Table }[]): Uint8Array {
  const book = XLSX.utils.book_new(), seen = new Set<string>();
  for (const { name, table } of sheets) {
    checkTable(table);
    const sheetName = xlsxSheetName(name), key = sheetName.toLowerCase();
    if (seen.has(key)) throw Error(`Two sheets would both be called "${key}".`);
    seen.add(key);
    const sheet: XLSX.WorkSheet = {};
    table.columns.forEach((column, c) => { sheet[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: xmlText(headerText(column)) }; });
    table.rows.forEach((row, r) => row.forEach((cell, c) => {
      if (cell === null) return;
      const address = XLSX.utils.encode_cell({ r: r + 1, c }), type = table.columns[c].type;
      sheet[address] = type === "text" ? { t: "s", v: xmlText(cell as string) } : { t: "n", v: cell as number, ...(type === "integer" ? { z: "0" } : {}) };
    }));
    sheet["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: table.rows.length, c: Math.max(0, table.columns.length - 1) } });
    sheet["!cols"] = table.columns.map((column) => ({ wch: Math.min(60, Math.max(8, headerText(column).length + 2)) }));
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
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
}
