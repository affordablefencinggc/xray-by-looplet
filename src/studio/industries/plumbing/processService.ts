import { z } from "zod";
import { PLUMBING_ESTIMATE_LABEL, PLUMBING_SCOPE_RULE } from "./plumbingPolicy.ts";

const text = z.string().trim().min(1);
const MAX = Number.MAX_SAFE_INTEGER;

// Every operand is a positive, finite quantity capped at the safe-integer ceiling and
// carries the reference the designer took it from. Nothing about any fluid is assumed
// here: no density, no viscosity, no temperature, no pressure, no capacity, no table.
const operand = z.object({
  value: z.number().finite().positive().max(MAX),
  sourceReference: text,
}).strict();

const serviceSchema = z.object({
  // The fluid the service carries, in the designer's words. It is compared with the
  // fluid each consumer declares and is never matched against a list of known fluids.
  fluid: text,
  // Design conditions, each supplied and cited by the user.
  supplyPressureKpa: operand,
  supplyTemperatureC: operand,
  densityKgM3: operand,
  // The capacity the service declares, where one is declared.
  declaredCapacityM3PerHour: operand.optional(),
}).strict();

const branchSchema = z.object({
  branchId: text,
  // The pipe material, in the designer's words. Nothing here selects a material.
  material: text,
  nominalDiameterMm: operand,
  lengthM: operand,
  // A pressure drop per metre the designer read from a cited table.
  pressureDropPerMetreKpa: operand,
  // The fittings loss expressed as an equivalent length. An absent field means the
  // fittings loss is unknown, which stays null and is never read as zero.
  fittingEquivalentLengthM: operand.optional(),
  // The designer's own velocity ceiling for this branch.
  maxVelocityMs: operand,
  // The pipe material's own allowable pressure and allowable temperature.
  maxPressureKpa: operand,
  maxTemperatureC: operand,
}).strict();

const consumerSchema = z.object({
  consumerId: text,
  branchId: text,
  // The fluid the consumer requires, in the designer's words.
  fluid: text,
  demandM3PerHour: operand,
  // The pressure the consumer needs and the limits it can accept.
  minSupplyPressureKpa: operand,
  maxPressureKpa: operand,
  maxTemperatureC: operand,
}).strict();

export const processServiceInputSchema = z.object({
  service: serviceSchema,
  branches: z.array(branchSchema).min(1),
  consumers: z.array(consumerSchema).min(1),
}).strict();

export type ProcessServiceIssue =
  | { kind: "fluid-mismatch"; consumerId: string; serviceFluid: string; consumerFluid: string }
  | { kind: "unknown-branch"; consumerId: string; branchId: string }
  | { kind: "duplicate-consumer-id"; consumerId: string }
  | { kind: "duplicate-branch-id"; branchId: string }
  | { kind: "service-capacity-exceeded"; totalDemandM3PerHour: number; declaredCapacityM3PerHour: number }
  | { kind: "branch-velocity-over-limit"; branchId: string; velocityMs: number; maxVelocityMs: number }
  | { kind: "pressure-over-limit"; subject: "branch"; branchId: string; maxPressureKpa: number; supplyPressureKpa: number }
  | { kind: "pressure-over-limit"; subject: "consumer"; consumerId: string; maxPressureKpa: number; supplyPressureKpa: number }
  | { kind: "temperature-over-limit"; subject: "branch"; branchId: string; maxTemperatureC: number; supplyTemperatureC: number }
  | { kind: "temperature-over-limit"; subject: "consumer"; consumerId: string; maxTemperatureC: number; supplyTemperatureC: number }
  | { kind: "consumer-pressure-insufficient"; consumerId: string; pressureAtConsumerKpa: number; minSupplyPressureKpa: number };

const DEMAND_FORMULA =
  "branch demand (m3/h) = sum of the consumer demands on the branch; mass flow (kg/h) = branch demand (m3/h) x fluid density (kg/m3)";
const VELOCITY_FORMULA =
  "velocity (m/s) = (branch demand (m3/h) / 3600) / (pi * (nominal diameter (mm) / 1000)^2 / 4)";
const PRESSURE_FORMULA =
  "pressure drop (kPa) = pressure drop per metre (kPa/m) * (length (m) + fitting equivalent length (m)); pressure at consumer (kPa) = service supply pressure (kPa) - branch pressure drop (kPa)";

/**
 * Checks a process service against the design conditions the user supplied. The
 * service carries the fluid and the design conditions; each branch carries the pipe
 * the fluid runs in and that material's allowable pressure and temperature; each
 * consumer carries the fluid it requires, its demand and its own limits. A branch
 * demand is the sum of the demands of the consumers on it, so nothing about a
 * diversity factor, a load, or a fluid property is assumed. The pressure drop per
 * metre is a table value the designer cited and the fittings loss is an equivalent
 * length the designer supplied: a branch without one has an unknown fittings loss,
 * so its pressure is unknown and never read as zero. The fluid each consumer
 * declares is compared with the fluid the service carries, and the allowable
 * pressure and temperature of every branch and consumer are compared with the
 * supply conditions. Nothing here certifies a process service.
 */
export function calculateProcessServiceDraft(input: unknown) {
  const parsed = processServiceInputSchema.parse(input);
  const issues: ProcessServiceIssue[] = [];

  const service = parsed.service;
  const supplyPressureKpa = service.supplyPressureKpa.value;
  const supplyTemperatureC = service.supplyTemperatureC.value;
  const density = service.densityKgM3.value;

  // A repeated branch id is reported and the first branch is used, so the branch is
  // counted once and the repeat changes nothing.
  const seenBranches = new Set<string>();
  const branches = new Map<string, typeof parsed.branches[number]>();
  for (const branch of parsed.branches) {
    if (seenBranches.has(branch.branchId)) {
      issues.push({ kind: "duplicate-branch-id", branchId: branch.branchId });
      continue;
    }
    seenBranches.add(branch.branchId);
    branches.set(branch.branchId, branch);
    // The pipe material's allowable pressure and temperature are compared with the
    // supply conditions the service declares.
    if (branch.maxPressureKpa.value < supplyPressureKpa) {
      issues.push({
        kind: "pressure-over-limit",
        subject: "branch",
        branchId: branch.branchId,
        maxPressureKpa: branch.maxPressureKpa.value,
        supplyPressureKpa,
      });
    }
    if (branch.maxTemperatureC.value < supplyTemperatureC) {
      issues.push({
        kind: "temperature-over-limit",
        subject: "branch",
        branchId: branch.branchId,
        maxTemperatureC: branch.maxTemperatureC.value,
        supplyTemperatureC,
      });
    }
  }

  const seenConsumers = new Set<string>();
  const consumers: Array<{
    consumerId: string;
    branchId: string;
    fluid: string;
    fluidMatchesService: boolean;
    demandM3PerHour: number;
    massFlowKgPerHour: number;
    pressureAtConsumerKpa: number | null;
    withinConsumerPressureLimit: boolean | null;
    withinVelocityLimit: boolean | null;
    withinSupplyPressureLimit: boolean;
    withinSupplyTemperatureLimit: boolean;
  }> = [];
  const branchConsumerIds = new Map<string, string[]>();
  const branchDemandM3PerHour = new Map<string, number>();
  const consumerMinimumPressureKpa = new Map<string, number>();

  for (const consumer of parsed.consumers) {
    // A repeated consumer id is reported and the repeat is skipped, so the demand is
    // counted once.
    if (seenConsumers.has(consumer.consumerId)) {
      issues.push({ kind: "duplicate-consumer-id", consumerId: consumer.consumerId });
      continue;
    }
    seenConsumers.add(consumer.consumerId);
    consumerMinimumPressureKpa.set(consumer.consumerId, consumer.minSupplyPressureKpa.value);

    const matches = consumer.fluid === service.fluid;
    if (!matches) {
      issues.push({
        kind: "fluid-mismatch",
        consumerId: consumer.consumerId,
        serviceFluid: service.fluid,
        consumerFluid: consumer.fluid,
      });
    }

    const branch = branches.get(consumer.branchId);
    if (!branch) {
      issues.push({ kind: "unknown-branch", consumerId: consumer.consumerId, branchId: consumer.branchId });
    } else {
      const ids = branchConsumerIds.get(consumer.branchId) ?? [];
      ids.push(consumer.consumerId);
      branchConsumerIds.set(consumer.branchId, ids);
      branchDemandM3PerHour.set(
        consumer.branchId,
        (branchDemandM3PerHour.get(consumer.branchId) ?? 0) + consumer.demandM3PerHour.value,
      );
    }

    // The consumer's own allowable pressure and temperature are compared with the
    // supply conditions the service declares.
    if (consumer.maxPressureKpa.value < supplyPressureKpa) {
      issues.push({
        kind: "pressure-over-limit",
        subject: "consumer",
        consumerId: consumer.consumerId,
        maxPressureKpa: consumer.maxPressureKpa.value,
        supplyPressureKpa,
      });
    }
    if (consumer.maxTemperatureC.value < supplyTemperatureC) {
      issues.push({
        kind: "temperature-over-limit",
        subject: "consumer",
        consumerId: consumer.consumerId,
        maxTemperatureC: consumer.maxTemperatureC.value,
        supplyTemperatureC,
      });
    }

    consumers.push({
      consumerId: consumer.consumerId,
      branchId: consumer.branchId,
      fluid: consumer.fluid,
      fluidMatchesService: matches,
      demandM3PerHour: consumer.demandM3PerHour.value,
      massFlowKgPerHour: consumer.demandM3PerHour.value * density,
      pressureAtConsumerKpa: null,
      withinConsumerPressureLimit: null,
      withinVelocityLimit: null,
      withinSupplyPressureLimit: consumer.maxPressureKpa.value >= supplyPressureKpa,
      withinSupplyTemperatureLimit: consumer.maxTemperatureC.value >= supplyTemperatureC,
    });
  }

  const branchResults = new Map<string, {
    branchId: string;
    material: string;
    nominalDiameterMm: number;
    lengthM: number;
    consumerIds: string[];
    demandM3PerHour: number;
    massFlowKgPerHour: number;
    velocityMs: number;
    withinVelocityLimit: boolean;
    pressureDropKpa: number | null;
    pressureAtBranchEndKpa: number | null;
    withinSupplyPressureLimit: boolean;
    withinSupplyTemperatureLimit: boolean;
  }>();

  for (const branch of branches.values()) {
    // A branch with no consumers carries no demand and is still reported.
    const demandM3PerHour = branchDemandM3PerHour.get(branch.branchId) ?? 0;
    const massFlowKgPerHour = demandM3PerHour * density;
    const internalDiameterM = branch.nominalDiameterMm.value / 1000;
    const areaM2 = (Math.PI * internalDiameterM ** 2) / 4;
    const velocityMs = (demandM3PerHour / 3600) / areaM2;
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
      material: branch.material,
      nominalDiameterMm: branch.nominalDiameterMm.value,
      lengthM: branch.lengthM.value,
      consumerIds: branchConsumerIds.get(branch.branchId) ?? [],
      demandM3PerHour,
      massFlowKgPerHour,
      velocityMs,
      withinVelocityLimit,
      pressureDropKpa,
      pressureAtBranchEndKpa,
      withinSupplyPressureLimit: branch.maxPressureKpa.value >= supplyPressureKpa,
      withinSupplyTemperatureLimit: branch.maxTemperatureC.value >= supplyTemperatureC,
    });
  }

  // The pressure a consumer sees is the pressure at the end of its branch.
  for (const consumer of consumers) {
    const branch = branchResults.get(consumer.branchId);
    if (!branch) continue;
    const pressureAtConsumerKpa = branch.pressureAtBranchEndKpa;
    const minimum = consumerMinimumPressureKpa.get(consumer.consumerId)!;
    const withinConsumerPressureLimit = pressureAtConsumerKpa === null ? null : pressureAtConsumerKpa >= minimum;
    consumer.pressureAtConsumerKpa = pressureAtConsumerKpa;
    consumer.withinConsumerPressureLimit = withinConsumerPressureLimit;
    consumer.withinVelocityLimit = branch.withinVelocityLimit;
    if (withinConsumerPressureLimit === false) {
      issues.push({
        kind: "consumer-pressure-insufficient",
        consumerId: consumer.consumerId,
        pressureAtConsumerKpa: pressureAtConsumerKpa!,
        minSupplyPressureKpa: minimum,
      });
    }
  }

  // The service total counts every consumer, so the demand of a consumer on a branch
  // that is not declared is never silently omitted.
  const totalDemandM3PerHour = consumers.reduce((sum, consumer) => sum + consumer.demandM3PerHour, 0);
  const withinServiceCapacity = service.declaredCapacityM3PerHour === undefined
    ? null
    : totalDemandM3PerHour <= service.declaredCapacityM3PerHour.value;
  if (withinServiceCapacity === false) {
    issues.push({
      kind: "service-capacity-exceeded",
      totalDemandM3PerHour,
      declaredCapacityM3PerHour: service.declaredCapacityM3PerHour!.value,
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: PLUMBING_ESTIMATE_LABEL,
    scopeRule: PLUMBING_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "plumbing-process-service-v1" as const,
    service: {
      fluid: service.fluid,
      supplyPressureKpa,
      supplyTemperatureC,
      densityKgM3: density,
      declaredCapacityM3PerHour: service.declaredCapacityM3PerHour?.value ?? null,
    },
    branches: [...branchResults.values()],
    consumers,
    totals: {
      totalDemandM3PerHour,
      totalMassFlowKgPerHour: totalDemandM3PerHour * density,
      withinServiceCapacity,
    },
    formula: {
      demand: DEMAND_FORMULA,
      velocity: VELOCITY_FORMULA,
      pressure: PRESSURE_FORMULA,
    },
    issues,
    exclusions: [
      "fluid properties, viscosity and density derived from a standard",
      "pipe sizing and material selection for a process service",
      "pressure drop per metre derived from a friction factor or a pressure drop table",
      "pump, tank, heat exchanger and control valve selection",
      "fluid compatibility, corrosion allowance and material lining",
      "hygienic design, cleanliness and cross connection control",
      "commissioning, flushing, disinfection and leak testing procedures",
      "a reference temperature or pressure of exactly 0, which the positive-operand rule does not express",
      "certification of compliance with any process or plumbing standard",
    ] as const,
  };
}
