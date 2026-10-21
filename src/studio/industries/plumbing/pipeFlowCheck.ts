import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from. Nothing is inferred from a default.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const runSchema = z.object({
  runId: text,
  flowLps: operand,
  internalDiameterMm: operand,
  lengthM: operand,
  // Loss per metre is a value the designer read from a table and cites. This function
  // never looks a value up and never derives one from a friction factor.
  lossPerMetreKpa: operand,
  // The designer's own velocity ceiling. There is no default limit and no standard
  // value encoded here.
  maxVelocityMs: operand,
  // Fittings are entered as an equivalent length. An absent field means the fittings
  // loss is unknown, which stays null and is never read as zero.
  fittingEquivalentLengthM: operand.optional(),
  // The designer's own loss ceiling. Absent means the loss verdict stays unknown.
  maxPressureLossKpa: operand.optional(),
}).strict();

export const pipeFlowCheckInputSchema = z.object({
  runs: z.array(runSchema).min(1),
}).strict();

export type PipeFlowCheckIssue =
  | { kind: "duplicate-run-id"; runId: string };

/**
 * Checks each supplied run for velocity and pressure loss against the limits the
 * designer supplied. Velocity is the flow over the pipe's own internal area. The loss
 * per metre is a table value the designer cited, applied over the run length and any
 * supplied fitting equivalent length. There is no friction-factor solver and no table
 * here: nothing is inferred and no limit is defaulted. A run without a supplied
 * fitting equivalent length has an unknown total loss, so it reports no loss verdict
 * rather than a zero loss. A value equal to a supplied limit is within it.
 */
export function calculatePipeFlowCheckDraft(input: unknown) {
  const parsed = pipeFlowCheckInputSchema.parse(input);
  const issues: PipeFlowCheckIssue[] = [];

  const seen = new Set<string>();
  const runs: Array<{
    runId: string;
    velocityMs: number;
    withinVelocityLimit: boolean;
    straightRunLossKpa: number;
    totalLossKpa: number | null;
    withinLossLimit: boolean | null;
    formula: string;
    lossFormula: string;
  }> = [];
  for (const run of parsed.runs) {
    if (seen.has(run.runId)) {
      issues.push({ kind: "duplicate-run-id", runId: run.runId });
      continue;
    }
    seen.add(run.runId);

    const internalDiameterM = run.internalDiameterMm.value / 1000;
    const areaM2 = (Math.PI * internalDiameterM ** 2) / 4;
    const velocityMs = (run.flowLps.value / 1000) / areaM2;
    const straightRunLossKpa = run.lossPerMetreKpa.value * run.lengthM.value;
    // Fittings extend the length the loss per metre applies to. Without a supplied
    // equivalent length the fittings loss is unknown, so the total loss stays null.
    const totalLossKpa = run.fittingEquivalentLengthM === undefined
      ? null
      : run.lossPerMetreKpa.value * (run.lengthM.value + run.fittingEquivalentLengthM.value);
    const withinVelocityLimit = velocityMs <= run.maxVelocityMs.value;
    // No supplied limit, or an unknown total loss, leaves the loss verdict unknown.
    const withinLossLimit = totalLossKpa === null || run.maxPressureLossKpa === undefined
      ? null
      : totalLossKpa <= run.maxPressureLossKpa.value;

    runs.push({
      runId: run.runId,
      velocityMs,
      withinVelocityLimit,
      straightRunLossKpa,
      totalLossKpa,
      withinLossLimit,
      formula: "velocity (m/s) = (flow L/s / 1000) / (pi * (internal diameter mm / 1000)^2 / 4)",
      lossFormula: "total loss (kPa) = loss per metre (kPa/m) * (length (m) + fitting equivalent length (m))",
    });
  }

  // One failing run fails the whole check. An unknown loss verdict leaves the overall
  // result unknown rather than passing it.
  const anyFailed = runs.some((run) => !run.withinVelocityLimit || run.withinLossLimit === false);
  const anyUnknown = runs.some((run) => run.withinLossLimit === null);
  const withinLimits: boolean | null = anyFailed ? false : anyUnknown ? null : true;

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-pipe-flow-check-v1" as const,
    runs,
    withinLimits,
    issues,
    exclusions: [
      "pipe sizing and material selection",
      "friction factor derivation and hydraulic modelling",
      "standard or code velocity and pressure limits",
      "fitting, valve and bend losses beyond the supplied equivalent length",
      "pressure at a fixture, outlet or appliance",
      "water hammer, surge and transient behaviour",
      "network balancing and branch hydraulic analysis",
      "certification of compliance with any plumbing or drainage standard",
    ] as const,
  };
}
