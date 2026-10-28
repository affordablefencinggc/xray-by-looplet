import { z } from "zod";

const text = z.string().trim().min(1).max(1000);
const hundredthsOk = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const operand = z.object({ value: z.number().finite().positive().max(1_000_000).refine(hundredthsOk, "At most two decimals."), sourceReference: text }).strict();

/** The design basis as the designer names it. Nothing here knows any standard: it is kept with the
 * result and with any review so that a calculation can never lose the edition or jurisdiction it was
 * done to. */
export const fireBasisSchema = z.object({ standard: text, edition: text, jurisdiction: text }).strict();

/** Demand operands, every one the designer's and cited. Density is in mm/min, which is L/min per m2. */
export const fireDemandInputSchema = z.object({
  designDensityMmPerMin: operand,
  areaOfOperationM2: operand,
  hoseAllowanceLs: operand.optional(),
  availableFlowLs: operand.optional(),
}).strict();

export const fireReviewSchema = z.object({ reviewer: text, reviewedAt: text, fingerprint: z.string().regex(/^[0-9a-f]{16}$/) }).strict();

export type FireDemandIssue =
  | { kind: "basis-not-stated" }
  | { kind: "supply-below-demand"; demandLs: number; supplyLs: number }
  | { kind: "review-out-of-date"; reviewer: string; reviewedAt: string };

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}

/** A change fingerprint of the checked inputs (FNV-1a, 64 bit, over a canonical text). It tells a
 * review apart from the inputs it no longer matches; it is not a security seal. */
export function fireFingerprint(value: unknown): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(canonical(value))) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, "0");
}

// Exact arithmetic: operands carry at most two decimals, so they are whole hundredths.
const hundredths = (v: number) => BigInt(Math.round(v * 100));

/**
 * Sprinkler demand is the cited design density over the cited area of operation: mm/min x m2 is
 * L/min. The total adds the cited hose or hydrant allowance (L/s) when one is stated, and the cited
 * available flow (L/s) is compared with it exactly, in ten-thousandths of a litre per minute. No
 * density, area, allowance, pressure or supply is chosen here, and no pressure or pipe loss is
 * checked: a supply that covers the flow says nothing about the pressure at the heads.
 */
export function checkFireDemandDraft(input: { basis: unknown; demand: unknown; fingerprint: string; review: unknown }) {
  const basis = input.basis === undefined || input.basis === null ? null : fireBasisSchema.parse(input.basis);
  const demand = input.demand === undefined || input.demand === null ? null : fireDemandInputSchema.parse(input.demand);
  const review = input.review === undefined || input.review === null ? null : fireReviewSchema.parse(input.review);
  const issues: FireDemandIssue[] = [];
  if (basis === null) issues.push({ kind: "basis-not-stated" });

  // L/min in units of 1e-4 (hundredths x hundredths).
  const sprinklerLpm4 = demand ? hundredths(demand.designDensityMmPerMin.value) * hundredths(demand.areaOfOperationM2.value) : null;
  const hoseLpm4 = demand?.hoseAllowanceLs ? hundredths(demand.hoseAllowanceLs.value) * 60n * 100n : 0n;
  const totalLpm4 = sprinklerLpm4 === null ? null : sprinklerLpm4 + hoseLpm4;
  const supplyLpm4 = demand?.availableFlowLs ? hundredths(demand.availableFlowLs.value) * 60n * 100n : null;
  const supply = totalLpm4 === null || supplyLpm4 === null ? "not-stated" as const : supplyLpm4 >= totalLpm4 ? "covers" as const : "short" as const;
  const toLs = (lpm4: bigint) => Number(lpm4) / 10000 / 60;
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  if (supply === "short") issues.push({ kind: "supply-below-demand", demandLs: round3(toLs(totalLpm4!)), supplyLs: demand!.availableFlowLs!.value });

  const reviewStatus = review === null ? "not-reviewed" as const : review.fingerprint === input.fingerprint ? "reviewed" as const : "review-out-of-date" as const;
  if (reviewStatus === "review-out-of-date") issues.push({ kind: "review-out-of-date", reviewer: review!.reviewer, reviewedAt: review!.reviewedAt });

  return {
    basis,
    sprinklerDemandLpm: sprinklerLpm4 === null ? null : Number(sprinklerLpm4) / 10000,
    sprinklerDemandLs: sprinklerLpm4 === null ? null : round3(toLs(sprinklerLpm4)),
    hoseAllowanceLs: demand?.hoseAllowanceLs?.value ?? null,
    totalDemandLs: totalLpm4 === null ? null : round3(toLs(totalLpm4)),
    availableFlowLs: demand?.availableFlowLs?.value ?? null,
    supply,
    sources: demand ? { density: demand.designDensityMmPerMin.sourceReference, area: demand.areaOfOperationM2.sourceReference, hose: demand.hoseAllowanceLs?.sourceReference ?? null, supply: demand.availableFlowLs?.sourceReference ?? null } : null,
    fingerprint: input.fingerprint,
    review: review === null ? { status: reviewStatus, reviewer: null, reviewedAt: null } : { status: reviewStatus, reviewer: review.reviewer, reviewedAt: review.reviewedAt },
    issues,
    formula: "sprinkler demand (L/min) = design density (mm/min) x area of operation (m2); total (L/s) = sprinkler demand / 60 + hose allowance",
    exclusions: ["pressure at the heads and pipe friction loss", "selecting a density, area of operation or hose allowance", "water supply pressure and duration", "any standard's requirements"] as const,
  };
}
