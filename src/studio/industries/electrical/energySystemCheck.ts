import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const operand = z.object({
  value: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
  sourceReference: text,
}).strict();
const fraction = z.object({
  value: z.number().finite().min(0).max(1),
  sourceReference: text,
}).strict();

const stringSchema = z.object({
  stringId: text,
  inverterId: text,
  modulesInSeries: z.number().int().positive().max(1000),
  modulePowerW: operand,
  // Open-circuit voltage of one module at the coldest temperature the designer takes the site to reach.
  // Supplied, not derived here: no temperature coefficient or site climate is held by this module.
  moduleVocAtColdestV: operand,
}).strict();

const inverterSchema = z.object({
  inverterId: text,
  maxDcInputV: operand,
  maxDcInputKw: operand,
  acRatedKw: operand,
}).strict();

const batterySchema = z.object({
  batteryId: text,
  nominalCapacityKwh: operand,
  // Usable fraction of nominal capacity as the designer or manufacturer states it (0 to 1).
  usableFraction: fraction,
}).strict();

const chargerSchema = z.object({ chargerId: text, ratedKw: operand }).strict();
const checkedCalculation = (value: number, label: string, requirePositive = false): number => {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER || (requirePositive && value === 0)) {
    throw new Error(`Energy system: ${label} exceeds the supported calculation range.`);
  }
  return value;
};
const checkedProduct = (left: number, right: number, label: string, requirePositive = false): number =>
  checkedCalculation(left * right, label, requirePositive);
const checkedProductWithExplicitZeroFactor = (left: number, right: number, label: string): number =>
  checkedCalculation(left * right, label, right !== 0);

export const energySystemInputSchema = z.object({
  inverters: z.array(inverterSchema),
  strings: z.array(stringSchema),
  batteries: z.array(batterySchema),
  chargers: z.array(chargerSchema),
  // Supply capacity available for the chargers, and the share of total charger rating the designer
  // allows to run at once. Both supplied; absent means the charger load is unknown, not the full rating.
  chargerSupplyKw: operand.optional(),
  chargerSimultaneity: fraction.optional(),
}).strict();

export type EnergyIssue =
  | { kind: "duplicate-inverter-id"; inverterId: string }
  | { kind: "duplicate-string-id"; stringId: string }
  | { kind: "duplicate-battery-id"; batteryId: string }
  | { kind: "duplicate-charger-id"; chargerId: string }
  | { kind: "string-for-unknown-inverter"; stringId: string; inverterId: string }
  | { kind: "string-voltage-above-inverter-limit"; stringId: string; stringVocV: number; maxDcInputV: number }
  | { kind: "array-power-above-inverter-dc-limit"; inverterId: string; arrayKw: number; maxDcInputKw: number }
  | { kind: "inverter-has-no-strings"; inverterId: string }
  | { kind: "charger-load-above-supply"; chargerLoadKw: number; chargerSupplyKw: number };

/**
 * Compares supplied energy-system figures. A string's cold open-circuit voltage is modules in series
 * times the supplied per-module figure and must not exceed the inverter's maximum DC input voltage (equal
 * is within it); an inverter's array power (sum of module watts) is compared with its DC input limit and
 * its DC/AC ratio is reported, not judged. Battery usable energy is nominal x the supplied usable
 * fraction. Charger load is the total rating x the supplied simultaneity, compared with the supply; with
 * no simultaneity entered the load is unknown (null), never the full rating. A sourced zero fraction
 * produces zero usable energy or charger load. Positive operands whose product underflows to zero are
 * refused. Comparisons use supplied fractional values without rounding them to display units. Intermediate
 * values beyond the supported finite, safe-number range are refused. Not a design, a yield estimate or a
 * compliance statement.
 */
export function checkEnergySystemDraft(input: unknown) {
  const parsed = energySystemInputSchema.parse(input);
  const issues: EnergyIssue[] = [];

  const inverters = new Map<string, (typeof parsed.inverters)[number]>();
  for (const inverter of parsed.inverters) {
    if (inverters.has(inverter.inverterId)) issues.push({ kind: "duplicate-inverter-id", inverterId: inverter.inverterId });
    else inverters.set(inverter.inverterId, inverter);
  }

  const stringIds = new Set<string>();
  const arrayWattsByInverter = new Map<string, number>();
  for (const string of parsed.strings) {
    if (stringIds.has(string.stringId)) {
      issues.push({ kind: "duplicate-string-id", stringId: string.stringId });
      continue;
    }
    stringIds.add(string.stringId);
    const inverter = inverters.get(string.inverterId);
    if (!inverter) {
      issues.push({ kind: "string-for-unknown-inverter", stringId: string.stringId, inverterId: string.inverterId });
      continue;
    }
    const stringVocV = checkedProduct(string.modulesInSeries, string.moduleVocAtColdestV.value, `String ${string.stringId} cold string voltage`, true);
    if (stringVocV > inverter.maxDcInputV.value) {
      issues.push({ kind: "string-voltage-above-inverter-limit", stringId: string.stringId, stringVocV, maxDcInputV: inverter.maxDcInputV.value });
    }
    const stringArrayWatts = checkedProduct(string.modulesInSeries, string.modulePowerW.value, `String ${string.stringId} array power`, true);
    const summedArrayWatts = checkedCalculation((arrayWattsByInverter.get(inverter.inverterId) ?? 0) + stringArrayWatts, `Inverter ${inverter.inverterId} array power`, true);
    arrayWattsByInverter.set(inverter.inverterId, summedArrayWatts);
  }

  const inverterSummary = [...inverters.values()].map((inverter) => {
    const arrayWatts = arrayWattsByInverter.get(inverter.inverterId);
    if (arrayWatts === undefined) {
      issues.push({ kind: "inverter-has-no-strings", inverterId: inverter.inverterId });
      return { inverterId: inverter.inverterId, arrayKw: null, dcToAcRatio: null };
    }
    const arrayKw = arrayWatts / 1000;
    const maxDcInputW = checkedProduct(inverter.maxDcInputKw.value, 1000, `Inverter ${inverter.inverterId} maximum DC power`, true);
    if (arrayWatts > maxDcInputW) {
      issues.push({ kind: "array-power-above-inverter-dc-limit", inverterId: inverter.inverterId, arrayKw, maxDcInputKw: inverter.maxDcInputKw.value });
    }
    const dcToAcRatio = checkedCalculation(arrayKw / inverter.acRatedKw.value, `Inverter ${inverter.inverterId} DC/AC ratio`, true);
    return { inverterId: inverter.inverterId, arrayKw, dcToAcRatio };
  });

  const batteryIds = new Set<string>();
  const batteries = parsed.batteries.flatMap((battery) => {
    if (batteryIds.has(battery.batteryId)) {
      issues.push({ kind: "duplicate-battery-id", batteryId: battery.batteryId });
      return [];
    }
    batteryIds.add(battery.batteryId);
    const usableKwh = checkedProductWithExplicitZeroFactor(battery.nominalCapacityKwh.value, battery.usableFraction.value, `Battery ${battery.batteryId} usable energy`);
    return [{ batteryId: battery.batteryId, usableKwh }];
  });

  const chargerIds = new Set<string>();
  let chargerRatedKwTotal = 0;
  for (const charger of parsed.chargers) {
    if (chargerIds.has(charger.chargerId)) {
      issues.push({ kind: "duplicate-charger-id", chargerId: charger.chargerId });
      continue;
    }
    chargerIds.add(charger.chargerId);
    chargerRatedKwTotal = checkedCalculation(chargerRatedKwTotal + charger.ratedKw.value, "total charger rating", true);
  }
  const chargerRatedKw = chargerIds.size === 0 ? null : chargerRatedKwTotal;
  const chargerLoadKw = chargerRatedKw !== null && parsed.chargerSimultaneity
    ? checkedProductWithExplicitZeroFactor(chargerRatedKw, parsed.chargerSimultaneity.value, "charger load")
    : null;
  if (chargerLoadKw !== null && parsed.chargerSupplyKw && chargerLoadKw > parsed.chargerSupplyKw.value) {
    issues.push({ kind: "charger-load-above-supply", chargerLoadKw, chargerSupplyKw: parsed.chargerSupplyKw.value });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-energy-system-comparison-v1" as const,
    inverters: inverterSummary,
    batteries,
    chargerRatedKw,
    chargerLoadKw,
    consistent: issues.length === 0,
    issues,
    exclusions: ["energy yield", "shading and orientation", "temperature derating", "battery cycle life", "grid connection requirements", "protection and earthing"] as const,
  };
}
