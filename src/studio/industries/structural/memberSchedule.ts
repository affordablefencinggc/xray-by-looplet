import { z } from "zod";
import { STRUCTURAL_ESTIMATE_LABEL, STRUCTURAL_SCOPE_RULE } from "./structuralPolicy.ts";

const text = z.string().trim().min(1);
// Lengths carry at most three decimals (whole millimetres) and mass per metre at most three decimals (whole grams).
const lengthM = z.object({
  value: z.number().finite().positive().max(100_000).refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "At most three decimals."),
  sourceReference: text,
}).strict();
const massPerMetre = z.object({
  value: z.number().finite().positive().max(100_000).refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "At most three decimals."),
  sourceReference: text,
}).strict();

const sectionSchema = z.object({
  sectionId: text,
  description: text,
  // Mass per metre in kg/m from the supplier's or manufacturer's table as supplied. Absent means unknown.
  massKgPerM: massPerMetre.optional(),
}).strict();

const memberSchema = z.object({ memberId: text, sectionId: text, length: lengthM }).strict();

export const memberScheduleInputSchema = z.object({
  sections: z.array(sectionSchema).min(1),
  members: z.array(memberSchema).min(1),
}).strict();

export type MemberScheduleIssue =
  | { kind: "duplicate-section-id"; sectionId: string }
  | { kind: "duplicate-member-id"; memberId: string }
  | { kind: "member-uses-unknown-section"; memberId: string; sectionId: string };

const mm = (metres: number) => BigInt(Math.round(metres * 1000));
const g = (kgPerM: number) => BigInt(Math.round(kgPerM * 1000));

/**
 * Totals members by section: count, total length in exact millimetres, an order length rounded UP to a
 * whole metre per section (never down), and mass only where the section has a supplied mass per metre.
 * A section without one has unknown mass (null), never zero, and a later member cannot make it known. No
 * section is chosen, sized or checked, and no density or table is held here. Stock-length cut lists and
 * offcuts are out of scope: the order length is a plain rounded total per section.
 */
export function calculateMemberScheduleDraft(input: unknown) {
  const parsed = memberScheduleInputSchema.parse(input);
  const issues: MemberScheduleIssue[] = [];

  const sections = new Map<string, (typeof parsed.sections)[number]>();
  for (const section of parsed.sections) {
    if (sections.has(section.sectionId)) issues.push({ kind: "duplicate-section-id", sectionId: section.sectionId });
    else sections.set(section.sectionId, section);
  }

  const memberIds = new Set<string>();
  const totals = new Map<string, { count: number; lengthMm: bigint; massNumerator: bigint }>();
  for (const member of parsed.members) {
    if (memberIds.has(member.memberId)) {
      issues.push({ kind: "duplicate-member-id", memberId: member.memberId });
      continue;
    }
    memberIds.add(member.memberId);
    const section = sections.get(member.sectionId);
    if (!section) {
      issues.push({ kind: "member-uses-unknown-section", memberId: member.memberId, sectionId: member.sectionId });
      continue;
    }
    const entry = totals.get(section.sectionId) ?? { count: 0, lengthMm: 0n, massNumerator: 0n };
    const lengthMm = mm(member.length.value);
    entry.count += 1;
    entry.lengthMm += lengthMm;
    // mass (kg) = length (mm) x mass per metre (g/m) / 1,000,000; only summed where a mass per metre exists.
    if (section.massKgPerM) entry.massNumerator += lengthMm * g(section.massKgPerM.value);
    totals.set(section.sectionId, entry);
  }

  const bySection = [...totals.entries()].map(([sectionId, entry]) => {
    const section = sections.get(sectionId)!;
    return {
      sectionId,
      description: section.description,
      memberCount: entry.count,
      totalLengthM: Number(entry.lengthMm) / 1000,
      orderLengthM: Number((entry.lengthMm + 999n) / 1000n),
      massKg: section.massKgPerM ? Number(entry.massNumerator) / 1_000_000 : null,
    };
  });

  return {
    status: "draft-unverified" as const,
    estimateLabel: STRUCTURAL_ESTIMATE_LABEL,
    scopeRule: STRUCTURAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "structural-member-schedule-v1" as const,
    bySection,
    // A total mass is given only when every section used has a known mass; otherwise it is unknown.
    totalMassKg: bySection.length > 0 && bySection.every((row) => row.massKg !== null)
      ? bySection.reduce((sum, row) => sum + row.massKg!, 0)
      : null,
    consistent: issues.length === 0,
    issues,
    exclusions: ["section selection and checking", "stock-length cutting and offcuts", "connections and fixings", "coatings", "waste beyond the order rounding"] as const,
  };
}
