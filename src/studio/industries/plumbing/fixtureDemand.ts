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

const fixtureSchema = z.object({
  fixtureId: text,
  branchId: text,
  riserId: text,
  loadingUnits: operand,
  // Simultaneous-demand factor for the fixture, entered by the designer from a cited
  // basis. An absent field means "not supplied", which stays null and is never read as 1.
  demandFactor: operand.optional(),
}).strict();

const declaredBranchTotalSchema = z.object({
  branchId: text,
  loadingUnits: operand,
}).strict();

export const fixtureDemandInputSchema = z.object({
  fixtures: z.array(fixtureSchema).min(1),
  declaredBranchTotals: z.array(declaredBranchTotalSchema).default([]),
}).strict();

export type FixtureDemandIssue =
  | { kind: "duplicate-fixture-id"; fixtureId: string }
  | { kind: "declared-total-mismatch"; branchId: string; declaredLoadingUnits: number; computedLoadingUnits: number }
  | { kind: "declared-total-unknown-branch"; branchId: string }
  | { kind: "duplicate-declared-total"; branchId: string };

const TOLERANCE_UNITS = 1e-9;

type BranchAccumulator = {
  fixtureIds: string[];
  riserIds: string[];
  totalLoadingUnits: number;
  demandUnits: number | null;
};

type RiserAccumulator = {
  branchIds: string[];
  fixtureIds: string[];
  totalLoadingUnits: number;
  demandUnits: number | null;
};

/**
 * Sums fixture loading units per branch and per riser and compares the branch totals
 * with totals declared on a schedule. Demand is loading units times the supplied
 * simultaneous-demand factor, and it is reported only where every fixture on the branch
 * carries a factor; otherwise it stays null, so a missing factor never reads as zero
 * demand and a later factor never restores a number. No loading unit, factor or table
 * is derived here: the designer supplies and cites them.
 */
export function calculateFixtureDemandDraft(input: unknown) {
  const parsed = fixtureDemandInputSchema.parse(input);
  const issues: FixtureDemandIssue[] = [];

  const seen = new Set<string>();
  const branches = new Map<string, BranchAccumulator>();
  const risers = new Map<string, RiserAccumulator>();
  for (const fixture of parsed.fixtures) {
    if (seen.has(fixture.fixtureId)) {
      issues.push({ kind: "duplicate-fixture-id", fixtureId: fixture.fixtureId });
      continue;
    }
    seen.add(fixture.fixtureId);

    const branch: BranchAccumulator = branches.get(fixture.branchId) ?? {
      fixtureIds: [], riserIds: [], totalLoadingUnits: 0, demandUnits: 0,
    };
    branch.fixtureIds.push(fixture.fixtureId);
    if (!branch.riserIds.includes(fixture.riserId)) branch.riserIds.push(fixture.riserId);
    branch.totalLoadingUnits += fixture.loadingUnits.value;
    // A fixture without a factor leaves the branch demand unknown, not short. The null
    // guard is what stops a later fixture with a factor from restoring the number.
    branch.demandUnits = branch.demandUnits !== null && fixture.demandFactor
      ? branch.demandUnits + fixture.loadingUnits.value * fixture.demandFactor.value
      : null;
    branches.set(fixture.branchId, branch);

    const riser: RiserAccumulator = risers.get(fixture.riserId) ?? {
      branchIds: [], fixtureIds: [], totalLoadingUnits: 0, demandUnits: 0,
    };
    riser.fixtureIds.push(fixture.fixtureId);
    if (!riser.branchIds.includes(fixture.branchId)) riser.branchIds.push(fixture.branchId);
    riser.totalLoadingUnits += fixture.loadingUnits.value;
    riser.demandUnits = riser.demandUnits !== null && fixture.demandFactor
      ? riser.demandUnits + fixture.loadingUnits.value * fixture.demandFactor.value
      : null;
    risers.set(fixture.riserId, riser);
  }

  const declared = new Set<string>();
  for (const total of parsed.declaredBranchTotals) {
    if (declared.has(total.branchId)) {
      issues.push({ kind: "duplicate-declared-total", branchId: total.branchId });
      continue;
    }
    declared.add(total.branchId);
    const branch = branches.get(total.branchId);
    if (!branch) {
      issues.push({ kind: "declared-total-unknown-branch", branchId: total.branchId });
    } else if (Math.abs(branch.totalLoadingUnits - total.loadingUnits.value) > TOLERANCE_UNITS) {
      issues.push({ kind: "declared-total-mismatch", branchId: total.branchId, declaredLoadingUnits: total.loadingUnits.value, computedLoadingUnits: branch.totalLoadingUnits });
    }
  }

  const branchList = [...branches.entries()].map(([branchId, branch]) => ({ branchId, ...branch }));
  const riserList = [...risers.entries()].map(([riserId, riser]) => ({ riserId, ...riser }));

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-fixture-demand-v1" as const,
    branches: branchList,
    risers: riserList,
    totalLoadingUnits: branchList.reduce((sum, branch) => sum + branch.totalLoadingUnits, 0),
    // Demand across the installation is only known when every branch demand is known.
    totalDemandUnits: branchList.every((branch) => branch.demandUnits !== null)
      ? branchList.reduce((sum, branch) => sum + branch.demandUnits!, 0)
      : null,
    reconciled: issues.length === 0,
    issues,
    exclusions: [
      "fixture unit values derived from a fixture schedule or standard table",
      "simultaneous demand factors derived from a diversity or demand table",
      "pipe sizing and water supply design",
      "sanitary drainage, stack and vent design",
      "certification of any loading unit or demand figure",
      "compliance assessment against any plumbing or drainage standard",
    ] as const,
  };
}
