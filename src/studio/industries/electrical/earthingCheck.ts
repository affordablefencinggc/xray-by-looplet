import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();

const circuitSchema = z.object({
  circuitId: text,
  // Cross-section of the circuit's protective conductor in mm2, as installed or designed. Absent means none recorded.
  protectiveConductorMm2: operand.optional(),
  // The minimum the designer requires for this circuit, from the designer's own cited basis.
  requiredMinimumMm2: operand,
}).strict();

const electrodeSchema = z.object({
  electrodeId: text,
  // Earth resistance in ohms: a design value or a measured one, with its source. The limit is the designer's.
  resistanceOhm: operand,
  limitOhm: operand,
}).strict();

export const earthingInputSchema = z.object({
  circuits: z.array(circuitSchema),
  electrodes: z.array(electrodeSchema),
  // Items the designer says must be bonded, and the items recorded as bonded.
  requiredBonds: z.array(text),
  recordedBonds: z.array(text),
}).strict();

export type EarthingIssue =
  | { kind: "duplicate-circuit-id"; circuitId: string }
  | { kind: "duplicate-electrode-id"; electrodeId: string }
  | { kind: "no-protective-conductor-recorded"; circuitId: string }
  | { kind: "protective-conductor-below-minimum"; circuitId: string; mm2: number; requiredMinimumMm2: number }
  | { kind: "electrode-resistance-above-limit"; electrodeId: string; resistanceOhm: number; limitOhm: number }
  | { kind: "required-bond-not-recorded"; item: string }
  | { kind: "recorded-bond-not-required"; item: string }
  | { kind: "duplicate-required-bond"; item: string }
  | { kind: "duplicate-recorded-bond"; item: string };

/**
 * Compares supplied earthing figures with the limits the designer supplies: protective conductor
 * cross-section against the stated minimum (equal is adequate; none recorded is reported, never taken as
 * zero or as adequate), electrode resistance against the stated limit (equal is within it), and the list of
 * bonded items against the list the designer says must be bonded. Bond names match as exact text. It
 * selects no conductor, calculates no fault current or soil resistivity, and designs no lightning
 * protection; passing is not compliance with any standard.
 */
export function checkEarthingDraft(input: unknown) {
  const parsed = earthingInputSchema.parse(input);
  const issues: EarthingIssue[] = [];

  const circuitIds = new Set<string>();
  for (const circuit of parsed.circuits) {
    if (circuitIds.has(circuit.circuitId)) {
      issues.push({ kind: "duplicate-circuit-id", circuitId: circuit.circuitId });
      continue;
    }
    circuitIds.add(circuit.circuitId);
    if (!circuit.protectiveConductorMm2) {
      issues.push({ kind: "no-protective-conductor-recorded", circuitId: circuit.circuitId });
    } else if (circuit.protectiveConductorMm2.value < circuit.requiredMinimumMm2.value) {
      issues.push({ kind: "protective-conductor-below-minimum", circuitId: circuit.circuitId, mm2: circuit.protectiveConductorMm2.value, requiredMinimumMm2: circuit.requiredMinimumMm2.value });
    }
  }

  const electrodeIds = new Set<string>();
  for (const electrode of parsed.electrodes) {
    if (electrodeIds.has(electrode.electrodeId)) {
      issues.push({ kind: "duplicate-electrode-id", electrodeId: electrode.electrodeId });
      continue;
    }
    electrodeIds.add(electrode.electrodeId);
    if (electrode.resistanceOhm.value > electrode.limitOhm.value) {
      issues.push({ kind: "electrode-resistance-above-limit", electrodeId: electrode.electrodeId, resistanceOhm: electrode.resistanceOhm.value, limitOhm: electrode.limitOhm.value });
    }
  }

  const required = new Set<string>();
  for (const item of parsed.requiredBonds) {
    if (required.has(item)) issues.push({ kind: "duplicate-required-bond", item });
    required.add(item);
  }
  const recorded = new Set<string>();
  for (const item of parsed.recordedBonds) {
    if (recorded.has(item)) issues.push({ kind: "duplicate-recorded-bond", item });
    recorded.add(item);
  }
  for (const item of required) if (!recorded.has(item)) issues.push({ kind: "required-bond-not-recorded", item });
  for (const item of recorded) if (!required.has(item)) issues.push({ kind: "recorded-bond-not-required", item });

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-earthing-comparison-v1" as const,
    consistent: issues.length === 0,
    issues,
    exclusions: ["conductor selection", "fault current and touch voltage", "soil resistivity", "lightning protection design", "earth fault loop impedance"] as const,
  };
}
