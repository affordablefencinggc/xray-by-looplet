import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = (max = Number.MAX_SAFE_INTEGER) => z.object({
  value: z.number().finite().positive().max(max),
  sourceReference: text,
}).strict();
const nonnegativeOperand = () => z.object({
  value: z.number().finite().min(0),
  sourceReference: text,
}).strict();

const supplyPathSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("not-stated") }).strict(),
  z.object({
    status: z.literal("stated"),
    boardIds: z.array(text).min(1).max(100),
    submains: z.array(z.object({ boardId: text, dropV: nonnegativeOperand().optional() }).strict()).max(100),
  }).strict(),
]);

const runSchema = z.object({
  circuitId: text,
  nominalVoltageV: operand(),
  loadCurrentA: operand(),
  routeLengthM: operand(),
  // Manufacturer or standard table value for the chosen cable, entered with its source.
  cableMvPerAmpM: operand(),
  // The designer's allowed drop as a percentage of nominal voltage, from a cited basis.
  maxDropPercent: operand(100),
  // Optional so old saved runs still open. The form supplies this explicitly, including not-stated.
  supplyPath: supplyPathSchema.optional(),
}).strict();

export const voltageDropInputSchema = z.object({
  runs: z.array(runSchema).min(1),
}).strict().superRefine((input, context) => {
  const ids = new Set<string>();
  input.runs.forEach((run, index) => {
    if (ids.has(run.circuitId)) context.addIssue({ code: "custom", path: ["runs", index, "circuitId"], message: "Circuit IDs must be unique." });
    ids.add(run.circuitId);
  });
});

/**
 * Voltage drop = mV/A·m × current × route length ÷ 1000, using only the supplied
 * operands. The route length is the one-way cable run as entered; this function does
 * not add allowances. "withinSuppliedLimit" compares with the limit the user entered
 * and is not a statement of compliance with any wiring standard. Exact comparison:
 * a drop equal to the limit is within it, anything above is not.
 */
export function calculateVoltageDropDraft(input: unknown) {
  const parsed = voltageDropInputSchema.parse(input);
  const runs = parsed.runs.map((run) => {
    const dropV = (run.cableMvPerAmpM.value * run.loadCurrentA.value * run.routeLengthM.value) / 1000;
    const dropPercent = (dropV / run.nominalVoltageV.value) * 100;
    const statedSupplyPath = run.supplyPath?.status === "stated" ? run.supplyPath : null;
    const pathStated = statedSupplyPath !== null;
    const submainsComplete = statedSupplyPath !== null && statedSupplyPath.submains.every((submain) => submain.dropV !== undefined);
    const upstreamSubmainDropV = submainsComplete
      ? statedSupplyPath.submains.reduce((sum, submain) => sum + (submain.dropV?.value ?? 0), 0)
      : null;
    const totalDropV = run.supplyPath === undefined
      ? dropV
      : pathStated && submainsComplete
        ? dropV + upstreamSubmainDropV!
        : null;
    const totalDropPercent = totalDropV === null ? null : (totalDropV / run.nominalVoltageV.value) * 100;
    const totalWithinSuppliedLimit = totalDropPercent === null ? null : totalDropPercent <= run.maxDropPercent.value;
    return {
      circuitId: run.circuitId,
      inputs: run,
      supplyPath: run.supplyPath ?? { status: "not-stated" as const },
      dropV,
      dropPercent,
      upstreamSubmainDropV,
      totalDropV,
      totalDropPercent,
      totalWithinSuppliedLimit,
      withinSuppliedLimit: pathStated ? totalWithinSuppliedLimit : dropPercent <= run.maxDropPercent.value,
      formula: "cableMvPerAmpM × loadCurrentA × routeLengthM ÷ 1000",
      totalFormula: "circuit-run drop + each supplied upstream submain drop",
    };
  });
  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-voltage-drop-v1" as const,
    runs,
    allWithinSuppliedLimit: runs.every((run) => run.withinSuppliedLimit),
    exclusions: ["cable selection", "current-carrying capacity", "temperature correction", "grouping", "fault loop impedance", "start-up current"] as const,
  };
}
