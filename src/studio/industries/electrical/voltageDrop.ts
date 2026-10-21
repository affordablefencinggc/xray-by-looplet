import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = (max = Number.MAX_SAFE_INTEGER) => z.object({
  value: z.number().finite().positive().max(max),
  sourceReference: text,
}).strict();

const runSchema = z.object({
  circuitId: text,
  nominalVoltageV: operand(),
  loadCurrentA: operand(),
  routeLengthM: operand(),
  // Manufacturer or standard table value for the chosen cable, entered with its source.
  cableMvPerAmpM: operand(),
  // The designer's allowed drop as a percentage of nominal voltage, from a cited basis.
  maxDropPercent: operand(100),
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
    return {
      circuitId: run.circuitId,
      inputs: run,
      dropV,
      dropPercent,
      withinSuppliedLimit: dropPercent <= run.maxDropPercent.value,
      formula: "cableMvPerAmpM × loadCurrentA × routeLengthM ÷ 1000",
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
