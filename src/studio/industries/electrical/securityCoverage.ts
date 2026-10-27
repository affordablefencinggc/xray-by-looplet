import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

export const MAX_SECURITY_COVERAGE_ENTRIES = 500;
const text = z.string().trim().max(200);
export const securityCoverageEntrySchema = z.object({
  deviceId: text,
  deviceType: text,
  area: text,
  coverageDescription: text,
  sourceReference: text,
}).strict();
const inputSchema = z.object({
  entries: z.array(securityCoverageEntrySchema).max(MAX_SECURITY_COVERAGE_ENTRIES),
  restrictedCredentialRecordExistsElsewhere: z.boolean(),
}).strict();

export type ElectricalSecurityCoverageEntry = z.infer<typeof securityCoverageEntrySchema>;
export type ElectricalSecurityCoverageIssue =
  | { kind: "incomplete-security-coverage"; deviceId: string; missingFields: Array<"deviceId" | "deviceType" | "area" | "coverageDescription" | "sourceReference">; sourceReference: string }
  | { kind: "duplicate-security-device-id"; deviceId: string; sourceReferences: string[] };

/** Checks sourced schedule identity only. Coverage descriptions are supplied notes, not a visibility calculation. */
export function checkSecurityCoverage(input: unknown) {
  const parsed = inputSchema.parse(input);
  const entries = parsed.entries.filter((entry) => [entry.deviceId, entry.deviceType, entry.area, entry.coverageDescription, entry.sourceReference].some(Boolean));
  const issues: ElectricalSecurityCoverageIssue[] = [];
  const byDeviceId = new Map<string, ElectricalSecurityCoverageEntry[]>();

  for (const entry of entries) {
    const missingFields = (Object.keys(entry) as Array<keyof ElectricalSecurityCoverageEntry>).filter((field) => entry[field] === "");
    if (missingFields.length > 0) issues.push({ kind: "incomplete-security-coverage", deviceId: entry.deviceId, missingFields, sourceReference: entry.sourceReference });
    if (entry.deviceId !== "") byDeviceId.set(entry.deviceId, [...(byDeviceId.get(entry.deviceId) ?? []), entry]);
  }
  for (const [deviceId, rows] of byDeviceId) {
    if (rows.length > 1) issues.push({ kind: "duplicate-security-device-id", deviceId, sourceReferences: rows.map((entry) => entry.sourceReference) });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-security-coverage-v1" as const,
    entries,
    restrictedCredentialRecordExistsElsewhere: parsed.restrictedCredentialRecordExistsElsewhere,
    consistent: issues.length === 0,
    issues,
  };
}
