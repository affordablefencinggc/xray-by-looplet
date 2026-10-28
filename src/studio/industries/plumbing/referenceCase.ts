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

export const referenceCaseInputSchema = z.object({
  caseId: text,
  description: text,
  // The conditions the case was worked out at. The fluid density and the local
  // gravity are the ones the designer used: neither is looked up and neither is
  // assumed here.
  conditions: z.object({
    fluidDensityKgM3: operand,
    gravityMPerS2: operand,
  }).strict(),
  // What the engine computed for this case.
  computed: z.object({
    flowLps: operand,
    pressureDropKpa: operand,
  }).strict(),
  // What the reference publishes. The reference is required, so there is no missing
  // case to report: a case that was not supplied is rejected, never invented.
  reference: z.object({
    flowLps: operand,
    headLossM: operand,
    operatingPointLps: operand,
  }).strict(),
  // The agreement the designer will accept. Both tolerances are required operands, so
  // the verdicts are always decided and never left unknown.
  tolerance: z.object({
    flowLpsPercent: operand,
    headLossMPercent: operand,
  }).strict(),
}).strict();

type ReferenceCaseIssue =
  | { kind: "flow-differs-from-reference"; flowDifferencePercent: number; flowTolerancePercent: number }
  | { kind: "head-differs-from-reference"; headDifferencePercent: number; headTolerancePercent: number };

/**
 * Checks the figures the engine computed for a reference case against the figures the
 * reference publishes, and reports whether they agree inside the tolerance the
 * designer stated.
 * The computed head loss is the computed pressure drop, in pascals, divided by the
 * fluid density times gravity, both of them supplied and cited: no density, no gravity and no
 * tolerance is assumed here. The flow is compared against the reference operating
 * point and the head loss against the reference head loss; the flow the case itself
 * states is reported beside them so all three figures are visible at once. Every
 * difference is a magnitude, so a computed figure below the reference is as far out
 * as one above it, and a percentage difference equal to the tolerance is within it.
 * The reference case is always the user's, with its source: nothing here fetches a
 * case or holds one. This is draft arithmetic, not a validation of anyone's work.
 */
// A kilopascal is 1000 pascals; a pascal over newtons per cubic metre is metres.
const PASCALS_PER_KILOPASCAL = 1000;

export function checkReferenceCaseDraft(input: unknown) {
  const parsed = referenceCaseInputSchema.parse(input);
  const issues: ReferenceCaseIssue[] = [];

  const densityKgM3 = parsed.conditions.fluidDensityKgM3.value;
  const gravityMPerS2 = parsed.conditions.gravityMPerS2.value;
  // The computed pressure drop becomes a head loss in metres of the fluid: the
  // pressure in pascals (kilopascals x 1000) divided by the specific weight of the
  // fluid in newtons per cubic metre (density x gravity).
  const computedHeadLossM = (parsed.computed.pressureDropKpa.value * PASCALS_PER_KILOPASCAL) / (densityKgM3 * gravityMPerS2);

  // The flow is compared against the reference operating point, the head loss against
  // the reference head loss. Both differences are magnitudes.
  const flowDifferenceLps = Math.abs(parsed.computed.flowLps.value - parsed.reference.operatingPointLps.value);
  const headDifferenceM = Math.abs(computedHeadLossM - parsed.reference.headLossM.value);
  const flowDifferencePercent = (flowDifferenceLps / parsed.reference.operatingPointLps.value) * 100;
  const headDifferencePercent = (headDifferenceM / parsed.reference.headLossM.value) * 100;

  // A percentage difference equal to the tolerance is within it.
  const withinFlowTolerance = flowDifferencePercent <= parsed.tolerance.flowLpsPercent.value;
  const withinHeadTolerance = headDifferencePercent <= parsed.tolerance.headLossMPercent.value;

  if (!withinFlowTolerance) {
    issues.push({
      kind: "flow-differs-from-reference",
      flowDifferencePercent,
      flowTolerancePercent: parsed.tolerance.flowLpsPercent.value,
    });
  }
  if (!withinHeadTolerance) {
    issues.push({
      kind: "head-differs-from-reference",
      headDifferencePercent,
      headTolerancePercent: parsed.tolerance.headLossMPercent.value,
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-reference-case-v1" as const,
    caseId: parsed.caseId,
    description: parsed.description,
    conditions: {
      fluidDensityKgM3: densityKgM3,
      gravityMPerS2: gravityMPerS2,
    },
    computed: {
      flowLps: parsed.computed.flowLps.value,
      pressureDropKpa: parsed.computed.pressureDropKpa.value,
      headLossM: computedHeadLossM,
    },
    reference: {
      flowLps: parsed.reference.flowLps.value,
      headLossM: parsed.reference.headLossM.value,
      operatingPointLps: parsed.reference.operatingPointLps.value,
      // The case's own sources, kept with the published figures they came from.
      sourceReferences: {
        flowLps: parsed.reference.flowLps.sourceReference,
        headLossM: parsed.reference.headLossM.sourceReference,
        operatingPointLps: parsed.reference.operatingPointLps.sourceReference,
      },
    },
    differences: {
      flowDifferenceLps,
      headDifferenceM,
      flowDifferencePercent,
      headDifferencePercent,
    },
    tolerance: {
      flowLpsPercent: parsed.tolerance.flowLpsPercent.value,
      headLossMPercent: parsed.tolerance.headLossMPercent.value,
    },
    withinFlowTolerance,
    withinHeadTolerance,
    // Both tolerances are required operands, so the match is always decided.
    matches: withinFlowTolerance && withinHeadTolerance,
    formula: {
      headLossM: "head loss (m of fluid) = pressure drop (kPa) x 1000 / (fluid density (kg/m3) * gravity (m/s2))",
      differencePercent: "difference percent = |difference| / reference figure * 100",
    },
    issues,
    exclusions: [
      "supplying or selecting a reference case: the case, its figures and its source are always the user's",
      "a default fluid density, gravity value, tolerance or reference case",
      "an exact-match tolerance: the tolerance is a positive percentage, so zero cannot be entered; use a very small positive percentage for an exact match",
      "pump curves, duty points, affinity laws and NPSH work",
      "network hydraulic modelling, balancing, air in the main and transients",
      "certification of compliance with any plumbing, drainage or stormwater standard",
    ] as const,
  };
}
