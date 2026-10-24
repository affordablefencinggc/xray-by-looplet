/**
 * N-08: a bounded import of containment route segments from a plain CSV, on the shared reader.
 *
 * Columns: route, segment, length m, circuits, and optionally allowance m. One row is one straight segment. A route's circuits and
 * allowance are repeated on each of its rows and must agree: a route whose rows disagree is refused rather than resolved by guessing.
 * A row becomes a segment (its length sourced to the file and line) and the first row of each route becomes the route, with its
 * circuits and, when given, its allowance sourced to the file and line. All or nothing, line-numbered sentences, no alias for a column,
 * no standard. A blank or Unknown length is refused, never read as zero; a blank allowance means none supplied. Nothing is judged here:
 * the containment check judges imported routes exactly as typed ones.
 */
import { explicitNumber, importSourceName, quote, readCsvTable, refusal, rowCells } from "./csvTable.ts";

export const CONTAINMENT_IMPORT_COLUMNS = ["route", "segment", "length m", "circuits"] as const;
export const OPTIONAL_CONTAINMENT_IMPORT_COLUMNS = ["allowance m"] as const;
export const MAX_CONTAINMENT_IMPORT_ROUTES = 500;
export const MAX_CONTAINMENT_IMPORT_SEGMENTS = 5000;
export const MAX_CONTAINMENT_IMPORT_CHARS = 200_000;

type Operand = { value: string; sourceReference: string };
export type ImportedRoute = { routeId: string; circuitIds: string; allowanceM: Operand };
export type ImportedSegment = { routeId: string; segmentId: string; lengthM: Operand };
export type ContainmentImport =
  | { ok: true; routes: ImportedRoute[]; segments: ImportedSegment[]; sentence: string }
  | { ok: false; problems: string[] };

export function parseContainmentCsv(
  rawText: string,
  options: { fileName: string; existingRouteIds: readonly string[]; existingSegmentSources: readonly string[] },
): ContainmentImport {
  const name = importSourceName(options.fileName);
  const table = readCsvTable(rawText, {
    required: CONTAINMENT_IMPORT_COLUMNS, optional: OPTIONAL_CONTAINMENT_IMPORT_COLUMNS, maxChars: MAX_CONTAINMENT_IMPORT_CHARS,
    existingCount: options.existingSegmentSources.length, maxItems: MAX_CONTAINMENT_IMPORT_SEGMENTS, noun: "segment",
  });
  if (!table.ok) return table;
  const hasAllowance = table.names.includes("allowance m");
  const existingRoutes = new Set(options.existingRouteIds);
  const existingSources = new Set(options.existingSegmentSources);
  const problems: string[] = [];
  const routes = new Map<string, { circuits: string[]; circuitText: string; allowance: string; line: number }>();
  const segments: ImportedSegment[] = [];
  for (const record of table.rows) {
    const before = problems.length;
    const fail = (message: string) => problems.push(`Line ${record.line}: ${message}`);
    const cells = rowCells(record, table.names, fail);
    if (!cells) continue;
    const route = cells["route"], segment = cells["segment"];
    if (route === "") fail("the route is blank. It is not guessed.");
    if (segment === "") fail("the segment is blank. It is not guessed.");
    const length = cells["length m"];
    if (length === "") fail("the length is blank. A blank is not taken as zero, so the row was not imported.");
    else if (!explicitNumber.test(length) || !(Number(length) > 0)) fail(`the length ${quote(length)} is not a plain number greater than zero, so the row was not imported. Unknown is never turned into zero.`);
    const circuits = cells["circuits"].split(",").map((entry) => entry.trim());
    if (cells["circuits"] === "" || circuits.some((entry) => entry === "")) fail("the circuits are blank or have an empty entry. List the circuits on this route separated by commas.");
    else if (new Set(circuits).size !== circuits.length) fail(`the circuits ${quote(cells["circuits"])} list a circuit more than once.`);
    const allowance = hasAllowance ? cells["allowance m"] : "";
    if (allowance !== "" && (!explicitNumber.test(allowance) || !(Number(allowance) > 0))) fail(`the allowance ${quote(allowance)} is neither blank nor a plain number greater than zero. A blank means none supplied.`);
    if (problems.length > before) continue;
    if (existingRoutes.has(route)) { fail(`route ${quote(route)} is already in the list, so it is not added again. Remove it first, or rename the route.`); continue; }
    const circuitText = circuits.join(", ");
    const known = routes.get(route);
    if (!known) routes.set(route, { circuits, circuitText, allowance, line: record.line });
    else if (known.circuitText !== circuitText) { fail(`route ${quote(route)} carries ${quote(circuitText)} here but ${quote(known.circuitText)} on line ${known.line}. A route's rows must agree.`); continue; }
    else if (known.allowance !== allowance) { fail(`route ${quote(route)} has allowance ${allowance === "" ? "blank" : quote(allowance)} here but ${known.allowance === "" ? "blank" : quote(known.allowance)} on line ${known.line}. A route's rows must agree.`); continue; }
    const source = `Imported from ${name}, line ${record.line}`;
    if (existingSources.has(source)) { fail(`a segment from "${source}" is already in the list, so this file looks already imported. Remove those segments first, or rename the file.`); continue; }
    segments.push({ routeId: route, segmentId: segment, lengthM: { value: length, sourceReference: source } });
  }
  if (routes.size + existingRoutes.size > MAX_CONTAINMENT_IMPORT_ROUTES) problems.push(`This would make ${routes.size + existingRoutes.size} routes, and the list holds at most ${MAX_CONTAINMENT_IMPORT_ROUTES}.`);
  if (problems.length > 0) return refusal(problems);
  const out: ImportedRoute[] = [...routes.entries()].map(([routeId, route]) => ({
    routeId, circuitIds: route.circuitText,
    allowanceM: route.allowance === "" ? { value: "", sourceReference: "" } : { value: route.allowance, sourceReference: `Imported from ${name}, line ${route.line}` },
  }));
  return { ok: true, routes: out, segments, sentence: `Imported ${out.length} route${out.length === 1 ? "" : "s"} and ${segments.length} segment${segments.length === 1 ? "" : "s"} from ${name}. Each length keeps its file and line as its source, and the containment check judges them exactly as it judges typed routes.` };
}
