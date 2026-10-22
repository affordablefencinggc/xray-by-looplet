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
  material: text,
  nominalDiameterMm: operand,
  lengthM: operand,
  // The maximum spacing the pipe material's supports allow, as the designer states it.
  // An absent field means that maximum is unknown: no spacing table is consulted here
  // and no maximum is assumed, so the spacing verdict and the support count that
  // depends on it stay unknown rather than being filled in.
  maxSupportSpacingM: operand.optional(),
  // The spacing the designer will actually use, if different from the maximum. An
  // absent field means "not selected", which falls back to the material maximum and is
  // never read as zero.
  selectedSupportSpacingM: operand.optional(),
  // The bare pipe length, the insulation length and the support count the design calls
  // for. A missing optional quantity stays null and is never read as zero.
  barePipeLengthM: operand,
  insulationLengthM: operand.optional(),
  supportCount: operand.optional(),
}).strict();

export const supportSpacingInputSchema = z.object({
  runs: z.array(runSchema).min(1),
}).strict();

export type SupportSpacingIssue =
  | {
      kind: "spacing-over-material-maximum";
      runId: string;
      supportSpacingUsedM: number;
      maxSupportSpacingM: number;
    }
  | {
      kind: "support-count-disagrees";
      runId: string;
      computedSupportCount: number;
      designedSupportCount: number;
    }
  | { kind: "duplicate-run-id"; runId: string };

// The relationships this module computes, with every unit stated.
const SUPPORT_SPACING_FORMULA =
  "support spacing used (m) = selected support spacing (m) when supplied, otherwise maximum support spacing (m)";
const SUPPORT_COUNT_FORMULA =
  "support count = ceil(run length (m) / support spacing used (m))";

/**
 * Works out how many supports each run needs at the spacing the designer states, and
 * reports the three quantities of a run separately: the bare pipe length, the
 * insulation length and the support count. The spacing actually used is the one the
 * designer selected, or else the maximum the material allows. With neither supplied
 * the spacing is unknown and so is the support count, which is never reported as
 * zero. The number of supports over a run rounds UP to a whole support and never down.
 * A spacing equal to the material maximum is within it.
 * The designer's own support count is kept beside the computed count and the two are
 * compared, so a disagreement is reported rather than resolved silently.
 * Nothing here reads a support spacing table, selects a hanger type or certifies an
 * installation: the result is draft arithmetic over the operands the user supplied.
 */
export function calculateSupportSpacingDraft(input: unknown) {
  const parsed = supportSpacingInputSchema.parse(input);
  const issues: SupportSpacingIssue[] = [];

  const seen = new Set<string>();
  const runs: Array<{
    runId: string;
    material: string;
    nominalDiameterMm: number;
    lengthM: number;
    maxSupportSpacingM: number | null;
    selectedSupportSpacingM: number | null;
    supportSpacingUsedM: number | null;
    withinMaxSpacing: boolean | null;
    barePipeLengthM: number;
    insulationLengthM: number | null;
    supportCount: number | null;
    designedSupportCount: number | null;
    supportCountAgrees: boolean | null;
  }> = [];

  for (const run of parsed.runs) {
    if (seen.has(run.runId)) {
      issues.push({ kind: "duplicate-run-id", runId: run.runId });
      continue;
    }
    seen.add(run.runId);

    const maxSupportSpacingM = run.maxSupportSpacingM?.value ?? null;
    const selectedSupportSpacingM = run.selectedSupportSpacingM?.value ?? null;
    // The spacing actually used is the one the designer selected, or else the maximum
    // the material allows. With neither, the spacing is unknown and so is the count.
    const supportSpacingUsedM = selectedSupportSpacingM ?? maxSupportSpacingM;
    // The supports over a run round up to a whole support, never down.
    const supportCount = supportSpacingUsedM === null
      ? null
      : Math.ceil(run.lengthM.value / supportSpacingUsedM);

    // A spacing equal to the maximum is within it. Without a known spacing, or without
    // a known maximum, the verdict stays unknown rather than passing.
    let withinMaxSpacing: boolean | null = null;
    if (supportSpacingUsedM !== null && maxSupportSpacingM !== null) {
      withinMaxSpacing = supportSpacingUsedM <= maxSupportSpacingM;
      if (!withinMaxSpacing) {
        issues.push({
          kind: "spacing-over-material-maximum",
          runId: run.runId,
          supportSpacingUsedM,
          maxSupportSpacingM,
        });
      }
    }

    const designedSupportCount = run.supportCount?.value ?? null;
    // The designer's own count is compared with the computed count only when both are
    // known. A count that differs is reported, never replaced.
    let supportCountAgrees: boolean | null = null;
    if (designedSupportCount !== null && supportCount !== null) {
      supportCountAgrees = designedSupportCount === supportCount;
      if (!supportCountAgrees) {
        issues.push({
          kind: "support-count-disagrees",
          runId: run.runId,
          computedSupportCount: supportCount,
          designedSupportCount,
        });
      }
    }

    runs.push({
      runId: run.runId,
      material: run.material,
      nominalDiameterMm: run.nominalDiameterMm.value,
      lengthM: run.lengthM.value,
      maxSupportSpacingM,
      selectedSupportSpacingM,
      supportSpacingUsedM,
      withinMaxSpacing,
      barePipeLengthM: run.barePipeLengthM.value,
      insulationLengthM: run.insulationLengthM?.value ?? null,
      supportCount,
      designedSupportCount,
      supportCountAgrees,
    });
  }

  const sumKnown = (values: Array<number | null>) =>
    values.every((value) => value !== null) ? values.reduce<number>((sum, value) => sum + value!, 0) : null;

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-support-spacing-v1" as const,
    runs,
    totals: {
      totalBarePipeLengthM: runs.reduce((sum, run) => sum + run.barePipeLengthM, 0),
      // A single run without an insulation length leaves the total unknown, not short.
      totalInsulationLengthM: sumKnown(runs.map((run) => run.insulationLengthM)),
      totalSupportCount: sumKnown(runs.map((run) => run.supportCount)),
      totalDesignedSupportCount: sumKnown(runs.map((run) => run.designedSupportCount)),
    },
    formula: {
      spacing: SUPPORT_SPACING_FORMULA,
      supportCount: SUPPORT_COUNT_FORMULA,
    },
    issues,
    exclusions: [
      "support spacing tables for a material, pipe class or fitting",
      "pipe sizing and material selection",
      "hanger, bracket, clevis, shoe and anchor selection",
      "anchor capacity and fixing into the structure",
      "insulation thickness, specification and its effect on spacing",
      "supports added for bends, valves, expansion or equipment",
      "certification of compliance with any plumbing or installation standard",
    ] as const,
  };
}
