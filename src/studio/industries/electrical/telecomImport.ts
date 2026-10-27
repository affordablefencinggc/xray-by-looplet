import { importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { MAX_TELECOM_FIBRES, MAX_TELECOM_PORTS, MAX_TELECOM_SPLICES } from "./telecomSchedule.ts";

export const TELECOM_IMPORT_COLUMNS = ["recordtype", "recordid"] as const;
export const TELECOM_IMPORT_OPTIONAL_COLUMNS = ["deviceid", "fromportid", "toportid", "fibreid", "lengthkm"] as const;
export const MAX_TELECOM_IMPORT_ROWS = 500;
export const MAX_TELECOM_IMPORT_CHARS = 50_000;

export type TelecomExistingCounts = { ports: number; fibres: number; splices: number };
export type ImportedTelecomPort = { portId: string; deviceId: string; sourceReference: string };
export type ImportedTelecomFibre = {
  fibreId: string;
  fromPortId: string;
  toPortId: string;
  lengthKm: { value: string; sourceReference: string };
  sourceReference: string;
};
export type ImportedTelecomSplice = { spliceId: string; fibreId: string; sourceReference: string };
export type TelecomImport =
  | { ok: true; ports: ImportedTelecomPort[]; fibres: ImportedTelecomFibre[]; splices: ImportedTelecomSplice[]; sentence: string }
  | { ok: false; problems: string[] };

const LIMITS: TelecomExistingCounts = {
  ports: MAX_TELECOM_PORTS,
  fibres: MAX_TELECOM_FIBRES,
  splices: MAX_TELECOM_SPLICES,
};

/** Imports a fixed record table. Structural mistakes refuse the whole batch; blank cells remain source-linked findings. */
export function parseTelecomCsv(
  rawText: string,
  options: { fileName: string; existingSources: readonly string[]; existingCounts: TelecomExistingCounts },
): TelecomImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: TELECOM_IMPORT_COLUMNS,
    optional: TELECOM_IMPORT_OPTIONAL_COLUMNS,
    maxChars: MAX_TELECOM_IMPORT_CHARS,
    existingCount: 0,
    maxItems: MAX_TELECOM_IMPORT_ROWS,
    noun: "telecommunications record",
  });
  if (!table.ok) return table;
  if (table.rows.length > MAX_TELECOM_IMPORT_ROWS) {
    return refusal([`This file contains ${table.rows.length} telecommunications records, and one import holds at most ${MAX_TELECOM_IMPORT_ROWS}.`]);
  }

  const sourceNames = new Set(options.existingSources);
  const nextCounts = { ...options.existingCounts };
  const problems: string[] = [];
  const ports: ImportedTelecomPort[] = [];
  const fibres: ImportedTelecomFibre[] = [];
  const splices: ImportedTelecomSplice[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    const recordType = cells["recordtype"];
    const recordId = cells["recordid"];
    const values = {
      deviceId: cells["deviceid"] ?? "",
      fromPortId: cells["fromportid"] ?? "",
      toPortId: cells["toportid"] ?? "",
      fibreId: cells["fibreid"] ?? "",
      lengthKm: cells["lengthkm"] ?? "",
    };
    const sourceReference = `Imported from ${name}, line ${record.line}`;
    if (sourceNames.has(sourceReference)) {
      fail(`a record from "${sourceReference}" is already in the list, so this file looks already imported. Remove those rows first, or rename the file.`);
      continue;
    }
    if (recordType !== "port" && recordType !== "fibre" && recordType !== "splice") {
      fail(`recordType must be "port", "fibre" or "splice", not ${recordType ? `"${recordType}"` : "blank"}.`);
      continue;
    }
    const unused = recordType === "port"
      ? ["fromPortId", "toPortId", "fibreId", "lengthKm"] as const
      : recordType === "fibre"
        ? ["deviceId", "fibreId"] as const
        : ["deviceId", "fromPortId", "toPortId", "lengthKm"] as const;
    for (const field of unused) if (values[field].trim()) fail(`${field} is not used on a ${recordType} row; move that value to a matching record.`);
    const countKey = recordType === "port" ? "ports" : recordType === "fibre" ? "fibres" : "splices";
    nextCounts[countKey] += 1;
    if (nextCounts[countKey] > LIMITS[countKey]) {
      fail(`this import would make ${nextCounts[countKey]} ${countKey}, and that list holds at most ${LIMITS[countKey]}.`);
    }
    if (problems.length > before) continue;
    sourceNames.add(sourceReference);
    if (recordType === "port") ports.push({ portId: recordId, deviceId: values.deviceId, sourceReference });
    if (recordType === "fibre") fibres.push({
      fibreId: recordId,
      fromPortId: values.fromPortId,
      toPortId: values.toPortId,
      lengthKm: { value: values.lengthKm, sourceReference },
      sourceReference,
    });
    if (recordType === "splice") splices.push({ spliceId: recordId, fibreId: values.fibreId, sourceReference });
  }
  if (problems.length > 0) return refusal(problems);
  const count = ports.length + fibres.length + splices.length;
  return {
    ok: true,
    ports,
    fibres,
    splices,
    sentence: `Imported ${count} telecommunications record${count === 1 ? "" : "s"} from ${name}. Every record keeps its file and line as its source; incomplete and unresolved records stay visible in the schedule check.`,
  };
}
