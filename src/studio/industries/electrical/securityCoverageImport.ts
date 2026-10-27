import { importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { MAX_SECURITY_COVERAGE_ENTRIES } from "./securityCoverage.ts";

export const SECURITY_COVERAGE_IMPORT_COLUMNS = ["deviceid", "devicetype", "area", "coverage"] as const;
export const MAX_SECURITY_COVERAGE_IMPORT_ROWS = 100;
export const MAX_SECURITY_COVERAGE_IMPORT_CHARS = 20_000;

export type ImportedSecurityCoverageEntry = {
  deviceId: string;
  deviceType: string;
  area: string;
  coverageDescription: string;
  sourceReference: string;
};
export type SecurityCoverageImport =
  | { ok: true; entries: ImportedSecurityCoverageEntry[]; sentence: string }
  | { ok: false; problems: string[] };

/** Imports supplied identifiers and descriptions only; it makes no security or coverage assessment. */
export function parseSecurityCoverageCsv(
  rawText: string,
  options: { fileName: string; existingSources: readonly string[] },
): SecurityCoverageImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: SECURITY_COVERAGE_IMPORT_COLUMNS,
    optional: [],
    maxChars: MAX_SECURITY_COVERAGE_IMPORT_CHARS,
    existingCount: options.existingSources.length,
    maxItems: MAX_SECURITY_COVERAGE_ENTRIES,
    noun: "security device row",
  });
  if (!table.ok) return table;
  if (table.rows.length > MAX_SECURITY_COVERAGE_IMPORT_ROWS) {
    return refusal([`This file contains ${table.rows.length} security device rows, and one import holds at most ${MAX_SECURITY_COVERAGE_IMPORT_ROWS}.`]);
  }

  const existing = new Set(options.existingSources);
  const problems: string[] = [];
  const entries: ImportedSecurityCoverageEntry[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    const sourceReference = `Imported from ${name}, line ${record.line}`;
    if (existing.has(sourceReference)) {
      fail(`a device row from "${sourceReference}" is already in the list, so this file looks already imported. Remove those rows first, or rename the file.`);
      continue;
    }
    if (problems.length > before) continue;
    existing.add(sourceReference);
    entries.push({
      deviceId: cells["deviceid"],
      deviceType: cells["devicetype"],
      area: cells["area"],
      coverageDescription: cells["coverage"],
      sourceReference,
    });
  }
  if (problems.length > 0) return refusal(problems);
  return {
    ok: true,
    entries,
    sentence: `Imported ${entries.length} security device row${entries.length === 1 ? "" : "s"} from ${name}. Each row keeps its file and line as the source; incomplete rows stay visible in the draft check. The supplied descriptions are not assessed for security effectiveness.`,
  };
}
