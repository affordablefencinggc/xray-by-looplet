import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from. Nothing about any gas is assumed
// here: no density, no calorific value, no pressure, no capacity, no table.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const serviceSchema = z.object({
  // The gas type the service is declared as, in the utility's or the designer's words.
  gasType: text,
  // Design conditions, each supplied and cited by the user.
  supplyPressureKpa: operand,
  gasDensityKgM3: operand,
  referenceCalorificValueMjKg: operand,
  referenceTemperatureC: operand,
  // The service capacity the utility declares, where one is declared.
  declaredCapacityKw: operand.optional(),
}).strict();

const branchSchema = z.object({
  branchId: text,
  nominalDiameterMm: operand,
  lengthM: operand,
  // A pressure drop per metre the designer read from a cited table.
  pressureDropPerMetreKpa: operand,
  // The fitting equivalent length, expressed as an equivalent length.
  fittingEquivalentLengthM: operand.optional(),
  // The designer's own velocity ceiling for this branch.
  maxVelocityMs: operand,
}).strict();

const applianceSchema = z.object({
  applianceId: text,
  branchId: text,
  // The gas type the appliance is rated for, from its data sheet.
  gasType: text,
  ratedInputKw: operand,
  // The minimum inlet pressure the appliance data sheet states.
  minimumSupplyPressureKpa: operand,
}).strict();

export const gasSupplyInputSchema = z.object({
  service: serviceSchema,
  branches: z.array(branchSchema).min(1),
  appliances: z.array(applianceSchema).min(1),
}).strict();

export type GasSupplyIssue =
  | { kind: "gas-type-mismatch"; applianceId: string; serviceGasType: string; applianceGasType: string }
  | { kind: "unknown-branch"; applianceId: string; branchId: string }
  | { kind: "duplicate-appliance-id"; applianceId: string }
  | { kind: "duplicate-branch-id"; branchId: string }
  | { kind: "service-capacity-exceeded"; demandedKw: number; declaredCapacityKw: number }
  | { kind: "branch-velocity-over-limit"; branchId: string; velocityMs: number; maxVelocityMs: number }
  | { kind: "appliance-pressure-insufficient"; applianceId: string; pressureAtApplianceKpa: number; minimumSupplyPressureKpa: number };

const GAS_DEMAND_FORMULA =
  "mass flow (kg/h) = rated input (kW) x 3.6 / reference calorific value (MJ/kg)";
const GAS_VOLUME_FORMULA = "volume flow (m3/h) = mass flow (kg/h) / gas density (kg/m3)";
const GAS_VELOCITY_FORMULA =
  "velocity (m/s) = (volume flow (m3/h) / 3600) / (pi * (nominal diameter (mm) / 1000)^2 / 4)";
const GAS_PRESSURE_FORMULA =
  "pressure drop (kPa) = pressure drop per metre (kPa/m) * (length (m) + fitting equivalent length (m)); pressure at branch end (kPa) = supply pressure (kPa) - pressure drop (kPa)";

/**
 * Checks a gas service against the design conditions the user supplied. The service
 * carries its gas type and its design conditions; each branch carries the pipe the
 * gas runs in; each appliance carries its rating and the minimum inlet pressure its
 * data sheet states. Demand is derived from the rated input and the cited calorific
 * value and density, so no loading value, demand factor or gas property is assumed.
 * A branch without a supplied fitting equivalent length has an unknown fittings loss,
 * so its pressure is unknown and never read as zero. The gas type declared at an
 * appliance is compared with the gas type declared at the service, and a mismatch is
 * reported. Nothing here certifies a gas installation.
 */
export function calculateGasSupplyDraft(input: unknown) {
  const parsed = gasSupplyInputSchema.parse(input);
  const issues: GasSupplyIssue[] = [];

  const service = parsed.service;
  const density = service.gasDensityKgM3.value;
  const calorificValue = service.referenceCalorificValueMjKg.value;
  const supplyPressureKpa = service.supplyPressureKpa.value;

  const seenBranches = new Set<string>();
  const branches = new Map<string, typeof parsed.branches[number]>();
  for (const branch of parsed.branches) {
    if (seenBranches.has(branch.branchId)) {
      issues.push({ kind: "duplicate-branch-id", branchId: branch.branchId });
      continue;
    }
    seenBranches.add(branch.branchId);
    branches.set(branch.branchId, branch);
  }

  const seenAppliances = new Set<string>();
  const appliances: Array<{
    applianceId: string;
    branchId: string;
    gasType: string;
    gasTypeMatchesService: boolean;
    ratedInputKw: number;
    massFlowKgPerHour: number;
    volumeFlowM3PerHour: number;
    volumeFlowM3PerSecond: number;
    pressureAtApplianceKpa: number | null;
    withinAppliancePressureLimit: boolean | null;
  }> = [];
  const branchAppliances = new Map<string, string[]>();
  const branchRatedInputKw = new Map<string, number>();

  for (const appliance of parsed.appliances) {
    if (seenAppliances.has(appliance.applianceId)) {
      issues.push({ kind: "duplicate-appliance-id", applianceId: appliance.applianceId });
      continue;
    }
    seenAppliances.add(appliance.applianceId);

    const matches = appliance.gasType === service.gasType;
    if (!matches) {
      issues.push({
        kind: "gas-type-mismatch",
        applianceId: appliance.applianceId,
        serviceGasType: service.gasType,
        applianceGasType: appliance.gasType,
      });
    }

    const branch = branches.get(appliance.branchId);
    if (!branch) {
      issues.push({ kind: "unknown-branch", applianceId: appliance.applianceId, branchId: appliance.branchId });
    }

    const massFlowKgPerHour = (appliance.ratedInputKw.value * 3.6) / calorificValue;
    const volumeFlowM3PerHour = massFlowKgPerHour / density;
    const volumeFlowM3PerSecond = volumeFlowM3PerHour / 3600;

    appliances.push({
      applianceId: appliance.applianceId,
      branchId: appliance.branchId,
      gasType: appliance.gasType,
      gasTypeMatchesService: matches,
      ratedInputKw: appliance.ratedInputKw.value,
      massFlowKgPerHour,
      volumeFlowM3PerHour,
      volumeFlowM3PerSecond,
      pressureAtApplianceKpa: null,
      withinAppliancePressureLimit: null,
    });

    if (branch) {
      const ids = branchAppliances.get(appliance.branchId) ?? [];
      ids.push(appliance.applianceId);
      branchAppliances.set(appliance.branchId, ids);
      branchRatedInputKw.set(appliance.branchId, (branchRatedInputKw.get(appliance.branchId) ?? 0) + appliance.ratedInputKw.value);
    }
  }

  const branchResults = new Map<string, {
    branchId: string;
    applianceIds: string[];
    totalRatedInputKw: number;
    massFlowKgPerHour: number;
    volumeFlowM3PerHour: number;
    volumeFlowM3PerSecond: number;
    velocityMs: number | null;
    withinVelocityLimit: boolean | null;
    pressureDropKpa: number | null;
    pressureAtBranchEndKpa: number | null;
  }>();

  for (const branch of branches.values()) {
    const totalRatedInputKw = branchRatedInputKw.get(branch.branchId) ?? 0;
    const massFlowKgPerHour = (totalRatedInputKw * 3.6) / calorificValue;
    const volumeFlowM3PerHour = massFlowKgPerHour / density;
    const volumeFlowM3PerSecond = volumeFlowM3PerHour / 3600;
    const internalDiameterM = branch.nominalDiameterMm.value / 1000;
    const areaM2 = (Math.PI * internalDiameterM ** 2) / 4;
    const velocityMs = volumeFlowM3PerSecond / areaM2;
    const withinVelocityLimit = velocityMs <= branch.maxVelocityMs.value;
    if (!withinVelocityLimit) {
      issues.push({
        kind: "branch-velocity-over-limit",
        branchId: branch.branchId,
        velocityMs,
        maxVelocityMs: branch.maxVelocityMs.value,
      });
    }
    // Without a supplied fitting equivalent length the fittings loss is unknown, so
    // the branch pressure is unknown rather than the straight run's pressure.
    const pressureDropKpa = branch.fittingEquivalentLengthM === undefined
      ? null
      : branch.pressureDropPerMetreKpa.value * (branch.lengthM.value + branch.fittingEquivalentLengthM.value);
    const pressureAtBranchEndKpa = pressureDropKpa === null ? null : supplyPressureKpa - pressureDropKpa;

    branchResults.set(branch.branchId, {
      branchId: branch.branchId,
      applianceIds: branchAppliances.get(branch.branchId) ?? [],
      totalRatedInputKw,
      massFlowKgPerHour,
      volumeFlowM3PerHour,
      volumeFlowM3PerSecond,
      velocityMs,
      withinVelocityLimit,
      pressureDropKpa,
      pressureAtBranchEndKpa,
    });
  }

  // The pressure an appliance sees is the pressure at the end of its branch.
  for (const appliance of appliances) {
    const branch = branchResults.get(appliance.branchId);
    if (!branch) continue;
    const minimum = parsed.appliances.find((entry) => entry.applianceId === appliance.applianceId)!.minimumSupplyPressureKpa.value;
    const pressureAtApplianceKpa = branch.pressureAtBranchEndKpa;
    const withinAppliancePressureLimit = pressureAtApplianceKpa === null ? null : pressureAtApplianceKpa >= minimum;
    appliance.pressureAtApplianceKpa = pressureAtApplianceKpa;
    appliance.withinAppliancePressureLimit = withinAppliancePressureLimit;
    if (withinAppliancePressureLimit === false && pressureAtApplianceKpa !== null) {
      issues.push({
        kind: "appliance-pressure-insufficient",
        applianceId: appliance.applianceId,
        pressureAtApplianceKpa,
        minimumSupplyPressureKpa: minimum,
      });
    }
  }

  const branchList = [...branchResults.values()];
  const totalRatedInputKw = appliances.reduce((sum, appliance) => sum + appliance.ratedInputKw, 0);
  const withinServiceCapacity = service.declaredCapacityKw === undefined
    ? null
    : totalRatedInputKw <= service.declaredCapacityKw.value;
  if (withinServiceCapacity === false) {
    issues.push({
      kind: "service-capacity-exceeded",
      demandedKw: totalRatedInputKw,
      declaredCapacityKw: service.declaredCapacityKw!.value,
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-gas-supply-v1" as const,
    service: {
      gasType: service.gasType,
      supplyPressureKpa,
      gasDensityKgM3: density,
      referenceCalorificValueMjKg: calorificValue,
      referenceTemperatureC: service.referenceTemperatureC.value,
      declaredCapacityKw: service.declaredCapacityKw?.value ?? null,
    },
    branches: branchList,
    appliances,
    totals: {
      totalRatedInputKw,
      totalVolumeFlowM3PerHour: appliances.reduce((sum, appliance) => sum + appliance.volumeFlowM3PerHour, 0),
      withinServiceCapacity,
    },
    formula: {
      demand: GAS_DEMAND_FORMULA,
      volume: GAS_VOLUME_FORMULA,
      velocity: GAS_VELOCITY_FORMULA,
      pressure: GAS_PRESSURE_FORMULA,
    },
    issues,
    exclusions: [
      "gas properties, density and calorific value derived from a standard",
      "pipe sizing and material selection for a gas service",
      "regulator, meter and upstream capacity sizing",
      "ventilation, combustion air and appliance installation requirements",
      "purge, commissioning and tightness testing procedures",
      "a reference temperature of exactly 0 degrees C, which the positive-operand rule does not express",
      "certification of compliance with any gas safety standard or code",
    ] as const,
  };
}
