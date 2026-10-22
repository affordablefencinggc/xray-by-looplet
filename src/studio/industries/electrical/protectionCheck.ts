import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();

const deviceSchema = z.object({
  deviceId: text,
  // The circuit the device protects, and the device upstream of it (absent for the first device in a chain).
  circuitId: text,
  upstreamDeviceId: text.optional(),
  ratingA: operand,
  // Breaking capacity in kA, from the device's data sheet as supplied.
  breakingCapacityKa: operand,
}).strict();

const circuitSchema = z.object({
  circuitId: text,
  designCurrentA: operand,
  // The cable's current-carrying capacity as the designer states it for the installed conditions.
  cableCapacityA: operand,
  // Prospective fault level at the device's point of installation, as the designer states it.
  prospectiveFaultKa: operand,
}).strict();

export const protectionInputSchema = z.object({
  circuits: z.array(circuitSchema).min(1),
  devices: z.array(deviceSchema).min(1),
}).strict();

export type ProtectionIssue =
  | { kind: "duplicate-circuit-id"; circuitId: string }
  | { kind: "duplicate-device-id"; deviceId: string }
  | { kind: "device-for-unknown-circuit"; deviceId: string; circuitId: string }
  | { kind: "circuit-has-no-device"; circuitId: string }
  | { kind: "unknown-upstream-device"; deviceId: string; upstreamDeviceId: string }
  | { kind: "device-is-its-own-upstream"; deviceId: string }
  | { kind: "upstream-chain-loops"; deviceId: string }
  | { kind: "rating-below-design-current"; deviceId: string; ratingA: number; designCurrentA: number }
  | { kind: "rating-above-cable-capacity"; deviceId: string; ratingA: number; cableCapacityA: number }
  | { kind: "breaking-capacity-below-fault-level"; deviceId: string; breakingCapacityKa: number; prospectiveFaultKa: number }
  | { kind: "downstream-rating-not-below-upstream"; deviceId: string; ratingA: number; upstreamDeviceId: string; upstreamRatingA: number };

/**
 * Compares supplied figures only: design current <= device rating <= cable capacity, device breaking
 * capacity >= the stated prospective fault level (equal is adequate), and each downstream device's
 * rating strictly below its upstream device's. It does not read time-current curves, prove
 * discrimination or back-up protection, check earth fault loop impedance, or select any device; passing
 * these comparisons is not a coordination study and not compliance with any standard.
 */
export function checkProtectionDraft(input: unknown) {
  const parsed = protectionInputSchema.parse(input);
  const issues: ProtectionIssue[] = [];

  const circuits = new Map<string, (typeof parsed.circuits)[number]>();
  for (const circuit of parsed.circuits) {
    if (circuits.has(circuit.circuitId)) issues.push({ kind: "duplicate-circuit-id", circuitId: circuit.circuitId });
    else circuits.set(circuit.circuitId, circuit);
  }
  const devices = new Map<string, (typeof parsed.devices)[number]>();
  for (const device of parsed.devices) {
    if (devices.has(device.deviceId)) issues.push({ kind: "duplicate-device-id", deviceId: device.deviceId });
    else devices.set(device.deviceId, device);
  }

  const protectedCircuits = new Set<string>();
  for (const device of devices.values()) {
    const circuit = circuits.get(device.circuitId);
    if (!circuit) {
      issues.push({ kind: "device-for-unknown-circuit", deviceId: device.deviceId, circuitId: device.circuitId });
    } else {
      protectedCircuits.add(device.circuitId);
      if (device.ratingA.value < circuit.designCurrentA.value) {
        issues.push({ kind: "rating-below-design-current", deviceId: device.deviceId, ratingA: device.ratingA.value, designCurrentA: circuit.designCurrentA.value });
      }
      if (device.ratingA.value > circuit.cableCapacityA.value) {
        issues.push({ kind: "rating-above-cable-capacity", deviceId: device.deviceId, ratingA: device.ratingA.value, cableCapacityA: circuit.cableCapacityA.value });
      }
      if (device.breakingCapacityKa.value < circuit.prospectiveFaultKa.value) {
        issues.push({ kind: "breaking-capacity-below-fault-level", deviceId: device.deviceId, breakingCapacityKa: device.breakingCapacityKa.value, prospectiveFaultKa: circuit.prospectiveFaultKa.value });
      }
    }
    if (device.upstreamDeviceId !== undefined) {
      if (device.upstreamDeviceId === device.deviceId) {
        issues.push({ kind: "device-is-its-own-upstream", deviceId: device.deviceId });
      } else {
        const upstream = devices.get(device.upstreamDeviceId);
        if (!upstream) issues.push({ kind: "unknown-upstream-device", deviceId: device.deviceId, upstreamDeviceId: device.upstreamDeviceId });
        else if (device.ratingA.value >= upstream.ratingA.value) {
          issues.push({ kind: "downstream-rating-not-below-upstream", deviceId: device.deviceId, ratingA: device.ratingA.value, upstreamDeviceId: upstream.deviceId, upstreamRatingA: upstream.ratingA.value });
        }
      }
    }
  }
  for (const device of devices.values()) {
    const walked = new Set<string>([device.deviceId]);
    let next = device.upstreamDeviceId;
    while (next !== undefined && next !== device.deviceId && devices.has(next) && !walked.has(next)) {
      walked.add(next);
      next = devices.get(next)!.upstreamDeviceId;
    }
    if (next === device.deviceId && device.upstreamDeviceId !== device.deviceId) issues.push({ kind: "upstream-chain-loops", deviceId: device.deviceId });
  }
  for (const circuitId of circuits.keys()) {
    if (!protectedCircuits.has(circuitId)) issues.push({ kind: "circuit-has-no-device", circuitId });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-protection-comparison-v1" as const,
    consistent: issues.length === 0,
    issues,
    exclusions: ["time-current curves", "discrimination and back-up proof", "earth fault loop impedance", "device selection", "let-through energy"] as const,
  };
}
