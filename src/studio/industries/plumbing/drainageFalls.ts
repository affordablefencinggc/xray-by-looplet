import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from. Both invert levels are heights
// above the project datum, so both are positive; a fall is the DIFFERENCE of two
// positive levels and may come out negative.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const runSchema = z.object({
  runId: text,
  upstreamInvertM: operand,
  downstreamInvertM: operand,
  lengthM: operand,
  // The designer's own minimum gradient, entered as "1 in N" (60 means 1 in 60).
  // No standard gradient is encoded here and none is ever assumed.
  minimumGradientOneIn: operand,
  // The run this one connects downstream of, when it is connected to another run.
  upstreamRunId: text.optional(),
}).strict();

export const drainageFallsInputSchema = z.object({
  runs: z.array(runSchema).min(1),
}).strict();

export type DrainageFallsIssue =
  | { kind: "duplicate-run-id"; runId: string }
  | { kind: "uphill-run"; runId: string; fallM: number }
  | { kind: "no-fall"; runId: string }
  | { kind: "below-minimum-gradient"; runId: string; gradientOneIn: number; minimumGradientOneIn: number }
  | { kind: "junction-rise"; runId: string; upstreamRunId: string; riseM: number }
  | { kind: "unknown-upstream-run"; runId: string; upstreamRunId: string };

type RunInput = z.infer<typeof runSchema>;

type DrainageRunResult = {
  runId: string;
  fallM: number;
  gradientOneIn: number | null;
  gradientText: string | null;
  withinMinimumGradient: boolean;
  minimumGradientOneIn: number;
  upstreamRunId: string | null;
  junctionDropM: number | null;
};

// The gradient is shown as "1 in N". Only the label is rounded; the comparison
// against the supplied minimum always uses the exact quotient.
const gradientLabel = (gradientOneIn: number) => {
  const rounded = Math.round(gradientOneIn * 10) / 10;
  return `1 in ${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}`;
};

/**
 * Checks supplied drainage runs for fall, gradient and junction levels. Fall is the
 * upstream invert less the downstream invert, and the gradient is the length divided
 * by that fall, reported as "1 in N". A negative fall is an uphill run and a fall of
 * exactly zero is a run with no fall; in both cases the gradient is unknown, so it
 * stays null and is never read as zero. The comparison is against the minimum
 * gradient the user supplied, and a run exactly at that minimum is within it.
 * A connected run must not start above the level the upstream run ends at; the drop
 * at each junction is reported. Nothing here is a compliance statement.
 */
export function checkDrainageFallsDraft(input: unknown) {
  const parsed = drainageFallsInputSchema.parse(input);
  const issues: DrainageFallsIssue[] = [];

  // A duplicated run id is reported and the run is counted once; the first entry wins.
  const seen = new Set<string>();
  const schedule = new Map<string, RunInput>();
  const order: RunInput[] = [];
  for (const run of parsed.runs) {
    if (seen.has(run.runId)) {
      issues.push({ kind: "duplicate-run-id", runId: run.runId });
      continue;
    }
    seen.add(run.runId);
    schedule.set(run.runId, run);
    order.push(run);
  }

  const runs: DrainageRunResult[] = [];
  for (const run of order) {
    const fallM = run.upstreamInvertM.value - run.downstreamInvertM.value;
    // The gradient is the run length divided by its fall: 30 m of run falling 0.5 m
    // is 1 in 60. Without a fall there is no gradient to report.
    const gradientOneIn = fallM > 0 ? run.lengthM.value / fallM : null;
    const withinMinimumGradient = gradientOneIn !== null && gradientOneIn <= run.minimumGradientOneIn.value;

    if (fallM < 0) issues.push({ kind: "uphill-run", runId: run.runId, fallM });
    else if (fallM === 0) issues.push({ kind: "no-fall", runId: run.runId });
    else if (!withinMinimumGradient) {
      issues.push({
        kind: "below-minimum-gradient",
        runId: run.runId,
        gradientOneIn: gradientOneIn!,
        minimumGradientOneIn: run.minimumGradientOneIn.value,
      });
    }

    // A connected run starts at or below the level the upstream run ends at.
    let junctionDropM: number | null = null;
    if (run.upstreamRunId !== undefined) {
      const upstream = schedule.get(run.upstreamRunId);
      if (!upstream) {
        issues.push({ kind: "unknown-upstream-run", runId: run.runId, upstreamRunId: run.upstreamRunId });
      } else {
        junctionDropM = upstream.downstreamInvertM.value - run.upstreamInvertM.value;
        if (junctionDropM < 0) {
          issues.push({
            kind: "junction-rise",
            runId: run.runId,
            upstreamRunId: run.upstreamRunId,
            riseM: -junctionDropM,
          });
        }
      }
    }

    runs.push({
      runId: run.runId,
      fallM,
      gradientOneIn,
      gradientText: gradientOneIn === null ? null : gradientLabel(gradientOneIn),
      withinMinimumGradient,
      minimumGradientOneIn: run.minimumGradientOneIn.value,
      upstreamRunId: run.upstreamRunId ?? null,
      junctionDropM,
    });
  }

  // A duplicate run id is reported but the retained run is still checked in full, so
  // it does not by itself change withinLimits. Every fall, gradient and junction
  // issue does, including a junction that could not be checked at all.
  const withinLimits = !issues.some((issue) => issue.kind !== "duplicate-run-id");

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-drainage-falls-v1" as const,
    formula: "fall = upstreamInvertM - downstreamInvertM (metres); gradientOneIn = lengthM / fall (metres / metres)",
    runs,
    withinLimits,
    issues,
    exclusions: [
      "pipe diameter selection and sizing",
      "flow capacity, self-cleansing velocity and discharge",
      "rainfall intensity and stormwater design",
      "trap, vent and inspection chamber layout",
      "levels authenticated against a drawing, survey or model",
      "compliance with any plumbing, drainage or stormwater standard",
    ] as const,
  };
}
