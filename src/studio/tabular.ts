/**
 * I-09: one predictable way to write a table for a spreadsheet. Each column declares its type (text, number or whole number) and, for a number,
 * its unit, which goes into the header ("Area (m2)"). Text that a spreadsheet would run as a formula is neutralised in CSV; numbers are written
 * as plain decimals (never exponent notation, never prefixed, so a negative stays a number); a missing number is an empty cell, never a word in
 * a number column; a value of the wrong type is refused in words instead of written. The XLSX writer is in tabularXlsx.ts so that pages that only
 * write CSV do not load the workbook library.
 */
export type ColumnType = "text" | "number" | "integer";
export type Column = { header: string; type: ColumnType; unit?: string };
export type Cell = string | number | null;
export type Table = { columns: Column[]; rows: Cell[][] };

/**
 * A spreadsheet runs a cell as a formula when it starts with = + - @, also after leading blanks, tabs, carriage returns, control characters,
 * non-breaking or zero-width spaces and a byte-order mark; a leading apostrophe is swallowed. Such text gets an apostrophe in front, so it shows
 * as typed and never runs.
 */
// Built from a string: Node's TypeScript stripper breaks on the line-separator escape inside a regex literal.
const RUNS = new RegExp("^[\\s\\u0000-\\u001f\\u007f-\\u009f\\u00a0\\u200b-\\u200f\\u2028\\u2029\\u2060\\ufeff]*[=+\\-@']", "u");
export function spreadsheetSafeText(text: string): string {
  return RUNS.test(text) ? "'" + text : text;
}

/** A finite number as a plain decimal: 1e-7 is 0.0000001 and 1e21 is 1000000000000000000000. */
export function plainNumber(value: number): string {
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign, whole, fraction = "", exp] = match, digits = whole + fraction, point = whole.length + Number(exp);
  const out = point <= 0 ? "0." + "0".repeat(-point) + digits : point >= digits.length ? digits + "0".repeat(point - digits.length) : digits.slice(0, point) + "." + digits.slice(point);
  return sign + out;
}

export const headerText = (column: Column) => (column.unit ? `${column.header} (${column.unit})` : column.header);

/** Checks every cell against its column and returns the rows unchanged; throws in words on the first cell that does not fit. */
export function checkTable(table: Table): Table {
  table.rows.forEach((row, r) => {
    if (row.length !== table.columns.length) throw Error(`Row ${r + 1} has ${row.length} cells for ${table.columns.length} column${table.columns.length === 1 ? "" : "s"}.`);
    row.forEach((cell, c) => {
      const column = table.columns[c];
      if (cell === null) return;
      if (column.type === "text") { if (typeof cell !== "string") throw Error(`Row ${r + 1}, column "${column.header}" must be text.`); return; }
      if (typeof cell !== "number") throw Error(`Row ${r + 1}, column "${column.header}" must be a number, not ${JSON.stringify(cell)}.`);
      if (!Number.isFinite(cell)) throw Error(`Row ${r + 1}, column "${column.header}" must be a finite number.`);
      if (column.type === "integer" && !Number.isInteger(cell)) throw Error(`Row ${r + 1}, column "${column.header}" must be a whole number.`);
    });
  });
  return table;
}

const quoted = (text: string) => '"' + text.replace(/"/g, '""') + '"';
/** RFC 4180 CSV with CRLF line ends: a header row (units declared), text quoted and neutralised, numbers plain and unquoted, missing values empty. */
export function tableCsv(table: Table): string {
  checkTable(table);
  const lines = [table.columns.map((c) => quoted(spreadsheetSafeText(headerText(c)))).join(",")];
  for (const row of table.rows)
    lines.push(row.map((cell, c) => (cell === null ? "" : table.columns[c].type === "text" ? quoted(spreadsheetSafeText(cell as string)) : plainNumber(cell as number))).join(","));
  return lines.join("\r\n") + "\r\n";
}
