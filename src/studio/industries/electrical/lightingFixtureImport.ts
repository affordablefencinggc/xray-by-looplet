/** A bounded CSV reader for fixture data supplied by the user. It encodes no luminaire catalogue or standard. */
import { importSourceName, quote, readCsvTable, refusal, rowCells } from "./csvTable.ts";

export const LIGHTING_FIXTURE_IMPORT_COLUMNS = ["fixture type id", "luminous flux lm"] as const;
export const MAX_LIGHTING_FIXTURE_IMPORT_ROWS = 100;
export const MAX_LIGHTING_FIXTURE_IMPORT_CHARS = 20_000;

export type LightingFixtureImport =
  | {
      ok: true;
      fixtureTypes: Array<{ fixtureTypeId: string; luminousFluxLm: { value: string; sourceReference: string } }>;
      fixtureTable: { tableId: string; revision: string; sourceReference: string };
      sentence: string;
    }
  | { ok: false; problems: string[] };

type ImportedFixtureType = { fixtureTypeId: string; luminousFluxLm: { value: string; sourceReference: string } };

const sourceFor = (name: string, line: number) => `Imported from ${name}, line ${line}`;

export function parseLightingFixtureCsv(
  rawText: string,
  options: { fileName: string; tableId: string; revision: string; sourceReference: string },
): LightingFixtureImport {
  const tableId = options.tableId.trim();
  const revision = options.revision.trim();
  const sourceReference = options.sourceReference.trim();
  const metadataProblems: string[] = [];
  if (!tableId) metadataProblems.push("Enter the supplied fixture table id before importing.");
  if (!revision) metadataProblems.push("Enter the supplied fixture table revision before importing.");
  if (!sourceReference) metadataProblems.push("Enter the source reference for the supplied fixture table before importing.");
  if (metadataProblems.length) return refusal(metadataProblems);

  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: LIGHTING_FIXTURE_IMPORT_COLUMNS,
    optional: [],
    maxChars: MAX_LIGHTING_FIXTURE_IMPORT_CHARS,
    existingCount: 0,
    maxItems: MAX_LIGHTING_FIXTURE_IMPORT_ROWS,
    noun: "fixture type",
  });
  if (!table.ok) return table;

  const problems: string[] = [];
  const ids = new Set<string>();
  const fixtureTypes: ImportedFixtureType[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    const fixtureTypeId = cells["fixture type id"];
    if (!fixtureTypeId) fail("the fixture type id is blank.");
    else if (ids.has(fixtureTypeId)) fail(`fixture type id ${quote(fixtureTypeId)} appears more than once.`);
    const lumens = cells["luminous flux lm"];
    if (!/^[0-9]+$/.test(lumens) || !Number.isSafeInteger(Number(lumens)) || Number(lumens) < 1 || Number(lumens) > 10_000_000) {
      fail("the luminous flux " + quote(lumens) + " is not a positive whole number of lumens.");
    }
    if (problems.length > before) continue;
    ids.add(fixtureTypeId);
    fixtureTypes.push({
      fixtureTypeId,
      luminousFluxLm: { value: lumens, sourceReference: `${sourceReference}; ${sourceFor(name, record.line)}` },
    });
  }
  if (problems.length) return refusal(problems);
  return {
    ok: true,
    fixtureTypes,
    fixtureTable: { tableId, revision, sourceReference },
    sentence: `Imported ${fixtureTypes.length} fixture type${fixtureTypes.length === 1 ? "" : "s"} from ${name}. Each lumen value keeps its file and line; the supplied table id, revision and source stay attached.`,
  };
}

