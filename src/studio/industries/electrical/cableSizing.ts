import { z } from "zod";
import { explicitNumber, importSourceName, readCsvTable, refusal, rowCells } from "./csvTable.ts";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";

export const CABLE_TABLE_COLUMNS = ["size_mm2", "installation_method", "capacity_a", "mv_per_a_m", "source", "edition"] as const;
export const MAX_CABLE_TABLE_CHARS = 100_000;
export const MAX_CABLE_TABLE_ROWS = 1000;

const cableOperandForm = z.object({ value: z.string().max(80), sourceReference: z.string().max(1000) }).strict();
export const cableSizingFormSchema = z.object({
  csvText: z.string().max(MAX_CABLE_TABLE_CHARS),
  fileName: z.string().max(80),
  installationMethod: z.string().max(200),
  designCurrentA: cableOperandForm,
  routeLengthM: cableOperandForm,
  supplyVoltageV: cableOperandForm,
  phaseCount: z.enum(["", "1", "3"]),
  phaseCountSourceReference: z.string().max(1000),
  maxDropPercent: cableOperandForm,
  deratingFactor: cableOperandForm,
  calculationRequested: z.boolean(),
}).strict();

export type CableSizingFormState = z.infer<typeof cableSizingFormSchema>;
export type CableSizingInputs = Pick<CableSizingFormState,
  "installationMethod" | "designCurrentA" | "routeLengthM" | "supplyVoltageV" | "phaseCount" |
  "phaseCountSourceReference" | "maxDropPercent" | "deratingFactor">;

export type CableTableRow = {
  line: number;
  sizeMm2: number;
  installationMethod: string;
  capacityA: number;
  mvPerAmpM: number;
  source: string;
  edition: string;
};

export type CableTableParseResult =
  | { ok: true; fileName: string; rows: CableTableRow[]; methods: string[] }
  | { ok: false; problems: string[] };

export type CableSizingCandidate = {
  row: CableTableRow;
  deratedCapacityA: number;
  currentMarginA: number;
  dropV: number;
  dropPercent: number;
  dropMarginPercentPoints: number;
  passesCurrent: boolean;
  passesVoltageDrop: boolean;
};

export type CableSizingCalculation =
  | { status: "incomplete"; missing: string[] }
  | { status: "invalid"; problems: string[] }
  | {
      status: "selected";
      wording: "reproduces a calculation made with the table you supplied";
      formula: "mv_per_a_m x current x route length / 1000; drop V / supply V x 100";
      phaseCount: 1 | 3;
      phaseNote: string;
      selected: CableSizingCandidate;
      candidates: CableSizingCandidate[];
    }
  | {
      status: "no-match";
      sentence: "no cable in your table satisfies both";
      reason: string;
      nearestCurrent: CableSizingCandidate | null;
      nearestDrop: CableSizingCandidate | null;
      candidates: CableSizingCandidate[];
    };

export const createEmptyCableSizingForm = (): CableSizingFormState => ({
  csvText: "",
  fileName: "",
  installationMethod: "",
  designCurrentA: { value: "", sourceReference: "" },
  routeLengthM: { value: "", sourceReference: "" },
  supplyVoltageV: { value: "", sourceReference: "" },
  phaseCount: "",
  phaseCountSourceReference: "",
  maxDropPercent: { value: "", sourceReference: "" },
  deratingFactor: { value: "", sourceReference: "" },
  calculationRequested: false,
});

function positiveCell(value: string, name: string, line: number, problems: string[]): number | null {
  if (!explicitNumber.test(value)) {
    problems.push(`Line ${line}: ${name} must be a positive explicit decimal.`);
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    problems.push(`Line ${line}: ${name} must be finite.`);
    return null;
  }
  if (number <= 0) {
    problems.push(`Line ${line}: ${name} must be greater than zero.`);
    return null;
  }
  return number;
}

export function parseCableSizingTableCsv(rawText: string, fileName = ""): CableTableParseResult {
  const parsed = readCsvTable(rawText, {
    required: CABLE_TABLE_COLUMNS,
    optional: [],
    maxChars: MAX_CABLE_TABLE_CHARS,
    existingCount: 0,
    maxItems: MAX_CABLE_TABLE_ROWS,
    noun: "cable",
  });
  if (!parsed.ok) return { ok: false, problems: parsed.problems };

  const rows: CableTableRow[] = [];
  const problems: string[] = [];
  const firstLineBySizeAndMethod = new Map<string, number>();
  for (const record of parsed.rows) {
    const rowProblems: string[] = [];
    const cells = rowCells(record, parsed.names, (message) => rowProblems.push(`Line ${record.line}: ${message}`));
    if (!cells) {
      problems.push(...rowProblems);
      continue;
    }
    const sizeMm2 = positiveCell(cells.size_mm2, "size_mm2", record.line, rowProblems);
    const capacityA = positiveCell(cells.capacity_a, "capacity_a", record.line, rowProblems);
    const mvPerAmpM = positiveCell(cells.mv_per_a_m, "mv_per_a_m", record.line, rowProblems);
    const installationMethod = cells.installation_method;
    const source = cells.source;
    const edition = cells.edition;
    if (installationMethod === "") rowProblems.push(`Line ${record.line}: installation_method cannot be empty.`);
    if (source === "") rowProblems.push(`Line ${record.line}: source cannot be empty.`);
    if (edition === "") rowProblems.push(`Line ${record.line}: edition cannot be empty.`);

    if (sizeMm2 !== null && installationMethod !== "") {
      const key = `${sizeMm2}|${installationMethod.toLocaleLowerCase("en-AU")}`;
      const firstLine = firstLineBySizeAndMethod.get(key);
      if (firstLine !== undefined) rowProblems.push(`Line ${record.line}: size ${sizeMm2} mm2 and installation method ${installationMethod} duplicate line ${firstLine}.`);
      else firstLineBySizeAndMethod.set(key, record.line);
    }
    if (rowProblems.length > 0) {
      problems.push(...rowProblems);
      continue;
    }
    rows.push({ line: record.line, sizeMm2: sizeMm2!, installationMethod, capacityA: capacityA!, mvPerAmpM: mvPerAmpM!, source, edition });
  }
  if (problems.length > 0) return { ok: false, problems: refusal(problems).problems };

  const methodByKey = new Map<string, string>();
  for (const row of rows) {
    const key = row.installationMethod.toLocaleLowerCase("en-AU");
    if (!methodByKey.has(key)) methodByKey.set(key, row.installationMethod);
  }
  const methods = [...methodByKey.values()].sort((left, right) => left.localeCompare(right, "en-AU", { sensitivity: "base" }));
  return { ok: true, fileName: importSourceName(fileName), rows, methods };
}

function readPositiveOperand(
  operand: { value: string; sourceReference: string },
  label: string,
  problems: string[],
  maximum?: number,
): number | null {
  const raw = operand.value.trim();
  if (raw === "") return null;
  if (!explicitNumber.test(raw)) {
    problems.push(`${label} must be a positive explicit decimal.`);
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    problems.push(`${label} must be finite.`);
    return null;
  }
  if (value <= 0) {
    problems.push(`${label} must be greater than zero.`);
    return null;
  }
  if (maximum !== undefined && value > maximum) {
    problems.push(`${label} must be greater than zero and at most ${maximum} percent.`);
    return null;
  }
  if (operand.sourceReference.trim() === "") {
    problems.push(`${label} needs source text.`);
    return null;
  }
  return value;
}

function nearest(candidates: readonly CableSizingCandidate[], margin: (candidate: CableSizingCandidate) => number): CableSizingCandidate | null {
  return [...candidates].sort((left, right) =>
    Math.abs(margin(left)) - Math.abs(margin(right)) || left.row.sizeMm2 - right.row.sizeMm2 || left.row.line - right.row.line,
  )[0] ?? null;
}

export function calculateCableSizingSelection(rows: readonly CableTableRow[], input: CableSizingInputs): CableSizingCalculation {
  const missing: string[] = [];
  if (input.installationMethod.trim() === "") missing.push("installation method");
  const operands = [
    [input.designCurrentA, "design current"],
    [input.routeLengthM, "route length"],
    [input.supplyVoltageV, "supply voltage"],
    [input.maxDropPercent, "allowed voltage drop"],
    [input.deratingFactor, "installation derating factor"],
  ] as const;
  for (const [operand, label] of operands) if (operand.value.trim() === "") missing.push(label);
  if (input.phaseCount === "") missing.push("number of phases");
  const phaseReferenceMissing = input.phaseCount !== "" && input.phaseCountSourceReference.trim() === "";
  const problems: string[] = phaseReferenceMissing ? ["Number of phases needs source text."] : [];
  if (input.phaseCount !== "" && input.phaseCount !== "1" && input.phaseCount !== "3") problems.push("Phase count must be 1 or 3.");

  const designCurrentA = readPositiveOperand(input.designCurrentA, "Design current", problems);
  const routeLengthM = readPositiveOperand(input.routeLengthM, "Route length", problems);
  const supplyVoltageV = readPositiveOperand(input.supplyVoltageV, "Supply voltage", problems);
  const maxDropPercent = readPositiveOperand(input.maxDropPercent, "Allowed voltage drop", problems, 100);
  const deratingFactor = readPositiveOperand(input.deratingFactor, "Installation derating factor", problems);
  if (missing.length > 0) return { status: "incomplete", missing };
  if (problems.length > 0) return { status: "invalid", problems };
  if (designCurrentA === null || routeLengthM === null || supplyVoltageV === null || maxDropPercent === null || deratingFactor === null) {
    return { status: "invalid", problems: ["Enter every sizing figure and its source text."] };
  }

  const methodKey = input.installationMethod.trim().toLocaleLowerCase("en-AU");
  const matchingRows = rows.filter((row) => row.installationMethod.toLocaleLowerCase("en-AU") === methodKey);
  if (matchingRows.length === 0) {
    return {
      status: "no-match",
      sentence: "no cable in your table satisfies both",
      reason: `No rows in your table match installation method ${input.installationMethod.trim()}.`,
      nearestCurrent: null,
      nearestDrop: null,
      candidates: [],
    };
  }

  const candidates: CableSizingCandidate[] = [];
  for (const row of matchingRows) {
    const deratedCapacityA = row.capacityA * deratingFactor;
    if (!Number.isFinite(deratedCapacityA)) return { status: "invalid", problems: ["The derated capacity is too large to calculate as a finite value."] };
    const voltage = calculateVoltageDropDraft({ runs: [{
      circuitId: `N-03-${row.line}`,
      nominalVoltageV: { value: supplyVoltageV, sourceReference: input.supplyVoltageV.sourceReference.trim() },
      loadCurrentA: { value: designCurrentA, sourceReference: input.designCurrentA.sourceReference.trim() },
      routeLengthM: { value: routeLengthM, sourceReference: input.routeLengthM.sourceReference.trim() },
      cableMvPerAmpM: { value: row.mvPerAmpM, sourceReference: `${row.source}; edition ${row.edition}` },
      maxDropPercent: { value: maxDropPercent, sourceReference: input.maxDropPercent.sourceReference.trim() },
    }] }).runs[0];
    if (!Number.isFinite(voltage.dropV) || !Number.isFinite(voltage.dropPercent)) {
      return { status: "invalid", problems: ["The voltage-drop calculation is too large to calculate as a finite value."] };
    }
    const currentMarginA = deratedCapacityA - designCurrentA;
    const dropMarginPercentPoints = maxDropPercent - voltage.dropPercent;
    candidates.push({
      row,
      deratedCapacityA,
      currentMarginA,
      dropV: voltage.dropV,
      dropPercent: voltage.dropPercent,
      dropMarginPercentPoints,
      passesCurrent: currentMarginA >= 0,
      passesVoltageDrop: voltage.withinSuppliedLimit === true,
    });
  }

  candidates.sort((left, right) => left.row.sizeMm2 - right.row.sizeMm2 || left.row.line - right.row.line);
  const selected = candidates.find((candidate) => candidate.passesCurrent && candidate.passesVoltageDrop);
  if (selected) {
    return {
      status: "selected",
      wording: "reproduces a calculation made with the table you supplied",
      formula: "mv_per_a_m x current x route length / 1000; drop V / supply V x 100",
      phaseCount: Number(input.phaseCount) as 1 | 3,
      phaseNote: `Phase count ${input.phaseCount} is recorded; no extra phase multiplier is applied, and the supplied table coefficient is used as provided.`,
      selected,
      candidates,
    };
  }
  return {
    status: "no-match",
    sentence: "no cable in your table satisfies both",
    reason: "Every matching row misses the supplied current limit, the supplied voltage-drop limit, or both.",
    nearestCurrent: nearest(candidates, (candidate) => candidate.currentMarginA),
    nearestDrop: nearest(candidates, (candidate) => candidate.dropMarginPercentPoints),
    candidates,
  };
}