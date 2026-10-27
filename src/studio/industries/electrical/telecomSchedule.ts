import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

export const MAX_TELECOM_PORTS = 500;
export const MAX_TELECOM_FIBRES = 500;
export const MAX_TELECOM_SPLICES = 1000;

/** Displays finite arithmetic without binary floating-point tail digits or fixed-scale rounding. */
export function formatTelecomLossNumber(value: number): string {
  return new Intl.NumberFormat("en-AU", { useGrouping: false, maximumSignificantDigits: 15 }).format(value);
}

const text = z.string().trim().max(200);
const operand = z.object({ value: z.string().max(80), sourceReference: text }).strict();
const portSchema = z.object({ portId: text, deviceId: text, sourceReference: text }).strict();
const fibreSchema = z.object({
  fibreId: text,
  fromPortId: text,
  toPortId: text,
  lengthKm: operand,
  sourceReference: text,
}).strict();
const spliceSchema = z.object({ spliceId: text, fibreId: text, sourceReference: text }).strict();

export const telecomScheduleInputSchema = z.object({
  ports: z.array(portSchema).max(MAX_TELECOM_PORTS),
  fibres: z.array(fibreSchema).max(MAX_TELECOM_FIBRES),
  splices: z.array(spliceSchema).max(MAX_TELECOM_SPLICES),
  lossDbPerKm: operand,
  lossDbPerSplice: operand,
}).strict();

export type TelecomIssue =
  | { kind: "incomplete-telecom-port"; portId: string; missingFields: string[]; sourceReference: string }
  | { kind: "duplicate-telecom-port"; portId: string; sourceReferences: string[] }
  | { kind: "incomplete-telecom-fibre"; fibreId: string; missingFields: string[]; sourceReference: string }
  | { kind: "duplicate-telecom-fibre"; fibreId: string; sourceReferences: string[] }
  | { kind: "unresolved-telecom-fibre-port"; fibreId: string; portId: string; sourceReference: string; reason: "not-listed" | "ambiguous" | "incomplete" }
  | { kind: "invalid-telecom-number"; field: string; fibreId: string; value: string; sourceReference: string; reason: "missing" | "invalid" }
  | { kind: "incomplete-telecom-splice"; spliceId: string; fibreId: string; missingFields: string[]; sourceReference: string }
  | { kind: "duplicate-telecom-splice"; spliceId: string; sourceReferences: string[] }
  | { kind: "splice-for-unknown-telecom-fibre"; spliceId: string; fibreId: string; sourceReference: string }
  | { kind: "missing-telecom-loss-source"; field: string }
  | { kind: "invalid-telecom-loss-input"; field: string; value: string; sourceReference: string; reason: "missing" | "invalid" }
  | { kind: "telecom-loss-overflow"; fibreId: string; sourceReferences: string[] };

type ParsedOperand = { value: number; sourceReference: string };

function hasText(value: string): boolean {
  return value.trim() !== "";
}

function nonBlank(fields: readonly string[]): boolean {
  return fields.some(hasText);
}

function duplicateIds<T>(rows: readonly T[], idOf: (row: T) => string, sourceOf: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = idOf(row).trim();
    if (id) grouped.set(id, [...(grouped.get(id) ?? []), row]);
  }
  const duplicates = new Map<string, T[]>();
  for (const [id, matches] of grouped) if (matches.length > 1) duplicates.set(id, matches);
  return {
    duplicates,
    sourceReferences: (id: string) => (duplicates.get(id) ?? []).map(sourceOf).filter(hasText),
  };
}

function readOperand(
  input: { value: string; sourceReference: string },
  field: string,
  recordId: string,
  allowZero: boolean,
  issues: TelecomIssue[],
): ParsedOperand | null {
  const raw = input.value.trim();
  const sourceReference = input.sourceReference.trim();
  let valid = true;
  if (!hasText(sourceReference)) {
    issues.push({ kind: "missing-telecom-loss-source", field: `${field} for ${recordId}` });
    valid = false;
  }
  if (!raw) {
    issues.push({ kind: "invalid-telecom-number", field, fibreId: recordId, value: raw, sourceReference, reason: "missing" });
    valid = false;
  } else if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw)) || (allowZero ? Number(raw) < 0 : Number(raw) <= 0)) {
    issues.push({ kind: "invalid-telecom-number", field, fibreId: recordId, value: raw, sourceReference, reason: "invalid" });
    valid = false;
  }
  return valid ? { value: Number(raw), sourceReference } : null;
}

function readLossInput(
  input: { value: string; sourceReference: string },
  field: string,
  issues: TelecomIssue[],
): ParsedOperand | null {
  const raw = input.value.trim();
  const sourceReference = input.sourceReference.trim();
  let valid = true;
  if (!raw) {
    issues.push({ kind: "invalid-telecom-loss-input", field, value: raw, sourceReference, reason: "missing" });
    valid = false;
  } else if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw)) || Number(raw) < 0) {
    issues.push({ kind: "invalid-telecom-loss-input", field, value: raw, sourceReference, reason: "invalid" });
    valid = false;
  }
  if (!hasText(sourceReference)) {
    issues.push({ kind: "missing-telecom-loss-source", field });
    valid = false;
  }
  return valid ? { value: Number(raw), sourceReference } : null;
}

/** Compares supplied identities and calculates only from sourced values entered by the user. */
export function checkTelecomSchedule(input: unknown) {
  const parsed = telecomScheduleInputSchema.parse(input);
  const ports = parsed.ports.filter((row) => nonBlank([row.portId, row.deviceId, row.sourceReference]));
  const fibres = parsed.fibres.filter((row) => nonBlank([
    row.fibreId, row.fromPortId, row.toPortId, row.lengthKm.value, row.lengthKm.sourceReference, row.sourceReference,
  ]));
  const splices = parsed.splices.filter((row) => nonBlank([row.spliceId, row.fibreId, row.sourceReference]));
  const issues: TelecomIssue[] = [];
  const portDuplicates = duplicateIds(ports, (row) => row.portId, (row) => row.sourceReference);
  const fibreDuplicates = duplicateIds(fibres, (row) => row.fibreId, (row) => row.sourceReference);
  const spliceDuplicates = duplicateIds(splices, (row) => row.spliceId, (row) => row.sourceReference);

  for (const port of ports) {
    const missingFields = [
      !hasText(port.portId) && "portId",
      !hasText(port.deviceId) && "deviceId",
      !hasText(port.sourceReference) && "sourceReference",
    ].filter((field): field is string => Boolean(field));
    if (missingFields.length) issues.push({ kind: "incomplete-telecom-port", portId: port.portId, missingFields, sourceReference: port.sourceReference });
  }
  for (const [portId] of portDuplicates.duplicates) {
    issues.push({ kind: "duplicate-telecom-port", portId, sourceReferences: portDuplicates.sourceReferences(portId) });
  }

  const portGroups = new Map<string, typeof ports>();
  for (const port of ports) if (hasText(port.portId)) portGroups.set(port.portId, [...(portGroups.get(port.portId) ?? []), port]);

  for (const fibre of fibres) {
    const missingFields = [
      !hasText(fibre.fibreId) && "fibreId",
      !hasText(fibre.fromPortId) && "fromPortId",
      !hasText(fibre.toPortId) && "toPortId",
      !hasText(fibre.sourceReference) && "sourceReference",
    ].filter((field): field is string => Boolean(field));
    if (missingFields.length) issues.push({ kind: "incomplete-telecom-fibre", fibreId: fibre.fibreId, missingFields, sourceReference: fibre.sourceReference });
  }
  for (const [fibreId] of fibreDuplicates.duplicates) {
    issues.push({ kind: "duplicate-telecom-fibre", fibreId, sourceReferences: fibreDuplicates.sourceReferences(fibreId) });
  }

  const knownFibreIds = new Set(fibres.map((row) => row.fibreId).filter(hasText));
  const fibreSplices = new Map<string, typeof splices>();
  for (const splice of splices) {
    const missingFields = [
      !hasText(splice.spliceId) && "spliceId",
      !hasText(splice.fibreId) && "fibreId",
      !hasText(splice.sourceReference) && "sourceReference",
    ].filter((field): field is string => Boolean(field));
    if (missingFields.length) issues.push({ kind: "incomplete-telecom-splice", spliceId: splice.spliceId, fibreId: splice.fibreId, missingFields, sourceReference: splice.sourceReference });
    if (hasText(splice.fibreId)) fibreSplices.set(splice.fibreId, [...(fibreSplices.get(splice.fibreId) ?? []), splice]);
    if (hasText(splice.fibreId) && !knownFibreIds.has(splice.fibreId)) {
      issues.push({ kind: "splice-for-unknown-telecom-fibre", spliceId: splice.spliceId, fibreId: splice.fibreId, sourceReference: splice.sourceReference });
    }
  }
  for (const [spliceId] of spliceDuplicates.duplicates) {
    issues.push({ kind: "duplicate-telecom-splice", spliceId, sourceReferences: spliceDuplicates.sourceReferences(spliceId) });
  }

  const lossDbPerKm = readLossInput(parsed.lossDbPerKm, "loss per km", issues);
  const lossDbPerSplice = readLossInput(parsed.lossDbPerSplice, "loss per splice", issues);
  const lossBudgets: Array<{
    fibreId: string;
    fromPortId: string;
    toPortId: string;
    lengthKm: number;
    lengthSourceReference: string;
    spliceCount: number;
    spliceSourceReferences: string[];
    lossDbPerKm: number;
    lossDbPerKmSourceReference: string;
    lossDbPerSplice: number;
    lossDbPerSpliceSourceReference: string;
    distanceLossDb: number;
    spliceLossDb: number;
    totalLossDb: number;
  }> = [];

  for (const fibre of fibres) {
    const fibreId = fibre.fibreId.trim();
    const fromPortId = fibre.fromPortId.trim();
    const toPortId = fibre.toPortId.trim();
    const fibreSource = fibre.sourceReference.trim();
    let traceable = true;
    const resolvePort = (portId: string) => {
      if (!portId) return false;
      const matches = portGroups.get(portId) ?? [];
      if (matches.length !== 1) {
        issues.push({
          kind: "unresolved-telecom-fibre-port",
          fibreId,
          portId,
          sourceReference: fibreSource,
          reason: matches.length === 0 ? "not-listed" : "ambiguous",
        });
        return false;
      }
      if (!hasText(matches[0].deviceId) || !hasText(matches[0].sourceReference)) {
        issues.push({ kind: "unresolved-telecom-fibre-port", fibreId, portId, sourceReference: fibreSource, reason: "incomplete" });
        return false;
      }
      return true;
    };
    if (!resolvePort(fromPortId)) traceable = false;
    if (!resolvePort(toPortId)) traceable = false;
    if (!fibreId || !hasText(fibreSource) || fibreDuplicates.duplicates.has(fibreId)) traceable = false;

    const lengthKm = readOperand(fibre.lengthKm, "length in km", fibreId || "(blank fibre id)", false, issues);
    const rowsForFibre = fibreSplices.get(fibreId) ?? [];
    let validSplices = true;
    for (const splice of rowsForFibre) {
      if (!hasText(splice.spliceId) || !hasText(splice.sourceReference) || spliceDuplicates.duplicates.has(splice.spliceId)) validSplices = false;
    }
    if (rowsForFibre.some((splice) => !hasText(splice.spliceId) || !hasText(splice.sourceReference))) validSplices = false;

    if (!traceable || !validSplices || !lengthKm || !lossDbPerKm || !lossDbPerSplice) continue;
    const distanceLossDb = lengthKm.value * lossDbPerKm.value;
    const spliceLossDb = rowsForFibre.length * lossDbPerSplice.value;
    const totalLossDb = distanceLossDb + spliceLossDb;
    if (![distanceLossDb, spliceLossDb, totalLossDb].every(Number.isFinite)) {
      issues.push({
        kind: "telecom-loss-overflow",
        fibreId,
        sourceReferences: [fibre.lengthKm.sourceReference, lossDbPerKm.sourceReference, lossDbPerSplice.sourceReference, ...rowsForFibre.map((row) => row.sourceReference)].filter(hasText),
      });
      continue;
    }
    lossBudgets.push({
      fibreId,
      fromPortId,
      toPortId,
      lengthKm: lengthKm.value,
      lengthSourceReference: lengthKm.sourceReference,
      spliceCount: rowsForFibre.length,
      spliceSourceReferences: rowsForFibre.map((row) => row.sourceReference),
      lossDbPerKm: lossDbPerKm.value,
      lossDbPerKmSourceReference: lossDbPerKm.sourceReference,
      lossDbPerSplice: lossDbPerSplice.value,
      lossDbPerSpliceSourceReference: lossDbPerSplice.sourceReference,
      distanceLossDb,
      spliceLossDb,
      totalLossDb,
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-telecom-loss-budget-v1" as const,
    ports,
    fibres,
    splices,
    lossBudgets,
    issues,
    consistent: issues.length === 0,
  };
}
