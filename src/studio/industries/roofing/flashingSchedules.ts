/**
 * flashingSchedules.ts — SC-07: ROOF-05/06 Flashing, Fixing Schedules & Full Takeoff Export Deliverable
 * Typesafe JEV (Justified Executable Verification) Engine
 *
 * Standards (reference aid only — not a substitute for site engineering or certifier sign-off):
 * - AS 4055:2021 (Australia, Wind Loads for Housing) / AS/NZS 1170.2:2021 (Australia/New Zealand, Structural Design Actions - Wind)
 * - AS 1562.1:2018 (Australia — Design and Installation of Sheet Roof and Wall Cladding; not applicable in New Zealand)
 * - Cryptographic Delivery Seal (SH-03: xray.delivery-record/v1)
 */

import { z } from "zod";
import type { RoofTakeoffSummary } from "./roofGeometry.ts";
import { sha256Hex } from "../../architect/designedScene.ts";
import {
  DELIVERY_RECORD_SCHEMA,
  deliveryRecordSchema,
  type DeliveryRecord,
} from "../deliveryRecord.ts";

export const WindClassificationSchema = z.enum([
  "N1",
  "N2",
  "N3",
  "N4",
  "N5",
  "C1",
  "C2",
  "C3",
]);
export type WindClassification = z.infer<typeof WindClassificationSchema>;

export const BattenSubstrateSchema = z.enum([
  "timber-softwood",
  "timber-hardwood",
  "steel-battens",
  "steel-purlins",
]);
export type BattenSubstrate = z.infer<typeof BattenSubstrateSchema>;

export const FlashingKindSchema = z.enum([
  "ridge",
  "valley",
  "barge",
  "apron",
  "box-gutter",
  "custom",
]);
export type FlashingKind = z.infer<typeof FlashingKindSchema>;

export const FlashingGirthSchema = z.enum(["300", "400", "600", "custom"]);
export type FlashingGirth = z.infer<typeof FlashingGirthSchema>;

export const FlashingItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: FlashingKindSchema,
  girthMm: FlashingGirthSchema,
  girthDimensionMm: z.number().positive(),
  unitLengthM: z.number().positive().default(2.4),
  linealMetresNet: z.number().nonnegative(),
  lapAllowancePct: z.number().nonnegative(),
  totalLinealM: z.number().nonnegative(),
  piecesRequired: z.number().int().nonnegative(),
  costPerM: z.number().nonnegative(),
  totalCost: z.number().nonnegative(),
});
export type FlashingItem = z.infer<typeof FlashingItemSchema>;

export const FastenerScheduleSchema = z.object({
  windClassification: WindClassificationSchema,
  battenSubstrate: BattenSubstrateSchema,
  screwDescription: z.string(),
  screwCode: z.string(),
  generalDensityPerM2: z.number().positive(),
  perimeterDensityPerM2: z.number().positive(),
  effectiveAverageDensityPerM2: z.number().positive(),
  totalTrueAreaM2: z.number().positive(),
  totalFastenersExact: z.number().nonnegative(),
  totalFastenersWithSpares: z.number().int().positive(),
  boxSize: z.number().int().positive(),
  boxesRequired: z.number().int().positive(),
  costPerBox: z.number().positive(),
  totalFastenerCost: z.number().positive(),
});
export type FastenerSchedule = z.infer<typeof FastenerScheduleSchema>;

export const RoofingDeliverablePackageSchema = z.object({
  schema: z.literal("xray.roofing-deliverable/v1"),
  packageId: z.string(),
  projectId: z.string(),
  generatedAt: z.string(),
  windClassification: WindClassificationSchema,
  battenSubstrate: BattenSubstrateSchema,
  trueSlopeAreaM2: z.number().positive(),
  projectedAreaM2: z.number().positive(),
  linealEdgeTotals: z.object({
    hipLinealM: z.number().nonnegative(),
    valleyLinealM: z.number().nonnegative(),
    ridgeLinealM: z.number().nonnegative(),
    eavesLinealM: z.number().nonnegative(),
    rakeLinealM: z.number().nonnegative(),
    totalLinealM: z.number().nonnegative(),
  }),
  flashings: z.array(FlashingItemSchema),
  fasteners: FastenerScheduleSchema,
  costBreakdown: z.object({
    flashingsSubtotal: z.number().nonnegative(),
    fastenersSubtotal: z.number().nonnegative(),
    estimatedRoofSubtotal: z.number().nonnegative(),
  }),
  deliveryRecord: deliveryRecordSchema,
});
export type RoofingDeliverablePackage = z.infer<typeof RoofingDeliverablePackageSchema>;

// Standard Flashing Defaults
export const FLASHING_DEFAULTS: Record<
  FlashingKind,
  { name: string; girthMm: FlashingGirth; dimMm: number; lapPct: number; costPerM: number }
> = {
  ridge: {
    name: "Roll Top Ridge Capping",
    girthMm: "300",
    dimMm: 300,
    lapPct: 5.0,
    costPerM: 19.5,
  },
  valley: {
    name: "Internal Valley Gutter",
    girthMm: "400",
    dimMm: 400,
    lapPct: 8.0,
    costPerM: 25.0,
  },
  barge: {
    name: "Barge / Verge Capping",
    girthMm: "300",
    dimMm: 300,
    lapPct: 5.0,
    costPerM: 21.0,
  },
  apron: {
    name: "Abutment Apron Flashing",
    girthMm: "300",
    dimMm: 300,
    lapPct: 6.0,
    costPerM: 18.0,
  },
  "box-gutter": {
    name: "Commercial Box Gutter",
    girthMm: "600",
    dimMm: 600,
    lapPct: 10.0,
    costPerM: 48.0,
  },
  custom: {
    name: "Custom Profile Flashing",
    girthMm: "custom",
    dimMm: 400,
    lapPct: 5.0,
    costPerM: 28.0,
  },
};

/** Fastener density (screws/m²) reference per AS 4055:2021 (Australia) wind class (not a site engineering certification) */
export const WIND_DENSITY_MAP: Record<
  WindClassification,
  { general: number; perimeter: number }
> = {
  N1: { general: 4.5, perimeter: 6.0 },
  N2: { general: 5.0, perimeter: 7.0 },
  N3: { general: 6.0, perimeter: 8.5 },
  N4: { general: 7.5, perimeter: 10.5 },
  N5: { general: 9.0, perimeter: 12.5 },
  C1: { general: 6.0, perimeter: 8.5 },
  C2: { general: 7.5, perimeter: 10.5 },
  C3: { general: 9.5, perimeter: 13.0 },
};

/** Screw specification by substrate */
export const SUBSTRATE_SCREW_MAP: Record<
  BattenSubstrate,
  { desc: string; code: string; boxSize: number; costPerBox: number }
> = {
  "timber-softwood": {
    desc: "12-11 x 50mm Type 17 Hex Head with EPDM Neo Washer (Class 4 Colorbond)",
    code: "T17-12-50-C4",
    boxSize: 1000,
    costPerBox: 115.0,
  },
  "timber-hardwood": {
    desc: "12-11 x 65mm Type 17 Hex Head Heavy Duty with EPDM Washer",
    code: "T17-12-65-C4",
    boxSize: 1000,
    costPerBox: 138.0,
  },
  "steel-battens": {
    desc: "12-14 x 50mm AutoTek Hex Head Crest-Fixing Screw + EPDM Neo Washer (Custom Orb over Anticon blanket into BlueScope Topspan 40 G550; use 12-14 x 35mm without blanket)",
    code: "TEK-12-50-C4",
    boxSize: 500,
    costPerBox: 98.0,
  },
  "steel-purlins": {
    desc: "12-14 x 45mm Tek Hex Head Heavy Commercial Self-Drilling (1.5-4.5mm steel)",
    code: "TEK-12-45-C4",
    boxSize: 500,
    costPerBox: 86.0,
  },
};

/**
 * Calculate complete flashing schedule from 3D roof takeoff lineal geometry.
 */
export function calculateFlashingSchedule(
  takeoff: RoofTakeoffSummary,
  unitLengthM = 2.4,
): FlashingItem[] {
  const items: FlashingItem[] = [];

  // 1. Ridge Capping (300mm girth)
  if (takeoff.ridgeLinealM > 0) {
    const d = FLASHING_DEFAULTS.ridge;
    const totalLineal = round2(takeoff.ridgeLinealM * (1 + d.lapPct / 100));
    const pieces = Math.max(1, Math.ceil(totalLineal / unitLengthM));
    items.push({
      id: "flashing-ridge",
      name: d.name,
      kind: "ridge",
      girthMm: d.girthMm,
      girthDimensionMm: d.dimMm,
      unitLengthM,
      linealMetresNet: round2(takeoff.ridgeLinealM),
      lapAllowancePct: d.lapPct,
      totalLinealM: totalLineal,
      piecesRequired: pieces,
      costPerM: d.costPerM,
      totalCost: round2(totalLineal * d.costPerM),
    });
  }

  // 2. Valley Gutters (400mm girth)
  if (takeoff.valleyLinealM > 0) {
    const d = FLASHING_DEFAULTS.valley;
    const totalLineal = round2(takeoff.valleyLinealM * (1 + d.lapPct / 100));
    const pieces = Math.max(1, Math.ceil(totalLineal / unitLengthM));
    items.push({
      id: "flashing-valley",
      name: d.name,
      kind: "valley",
      girthMm: d.girthMm,
      girthDimensionMm: d.dimMm,
      unitLengthM,
      linealMetresNet: round2(takeoff.valleyLinealM),
      lapAllowancePct: d.lapPct,
      totalLinealM: totalLineal,
      piecesRequired: pieces,
      costPerM: d.costPerM,
      totalCost: round2(totalLineal * d.costPerM),
    });
  }

  // 3. Barge / Rake Verge Capping (300mm girth)
  if (takeoff.rakeLinealM > 0) {
    const d = FLASHING_DEFAULTS.barge;
    const totalLineal = round2(takeoff.rakeLinealM * (1 + d.lapPct / 100));
    const pieces = Math.max(1, Math.ceil(totalLineal / unitLengthM));
    items.push({
      id: "flashing-barge",
      name: d.name,
      kind: "barge",
      girthMm: d.girthMm,
      girthDimensionMm: d.dimMm,
      unitLengthM,
      linealMetresNet: round2(takeoff.rakeLinealM),
      lapAllowancePct: d.lapPct,
      totalLinealM: totalLineal,
      piecesRequired: pieces,
      costPerM: d.costPerM,
      totalCost: round2(totalLineal * d.costPerM),
    });
  }

  // 4. Abutment / Apron (if any abutment edges exist)
  const abutmentEdges = takeoff.edges.filter((e) => e.kind === "abutment");
  const abutmentLineal = abutmentEdges.reduce((sum, e) => sum + e.length3D, 0);
  if (abutmentLineal > 0) {
    const d = FLASHING_DEFAULTS.apron;
    const totalLineal = round2(abutmentLineal * (1 + d.lapPct / 100));
    const pieces = Math.max(1, Math.ceil(totalLineal / unitLengthM));
    items.push({
      id: "flashing-apron",
      name: d.name,
      kind: "apron",
      girthMm: d.girthMm,
      girthDimensionMm: d.dimMm,
      unitLengthM,
      linealMetresNet: round2(abutmentLineal),
      lapAllowancePct: d.lapPct,
      totalLinealM: totalLineal,
      piecesRequired: pieces,
      costPerM: d.costPerM,
      totalCost: round2(totalLineal * d.costPerM),
    });
  }

  return items;
}

/**
 * Calculate fastener schedule reference per AS 4055:2021 (Australia) / AS/NZS 1170.2:2021 (Australia/New Zealand)
 * (reference aid only — not a substitute for site engineer sign-off).
 * Factor in general field area (85%) vs local pressure perimeter/eave edge zone (15%).
 */
export function calculateFastenerSchedule(
  trueAreaM2: number,
  wind: WindClassification = "N2",
  substrate: BattenSubstrate = "timber-softwood",
  spareAllowancePct = 5.0,
): FastenerSchedule {
  const densities = WIND_DENSITY_MAP[wind] ?? WIND_DENSITY_MAP.N2;
  const screwInfo = SUBSTRATE_SCREW_MAP[substrate] ?? SUBSTRATE_SCREW_MAP["timber-softwood"];

  // Weighted average: 85% general field, 15% edge/perimeter (AS/NZS 1170.2:2021 Australia/New Zealand Kl=1.5 multiplier)
  const effectiveDensity = round2(0.85 * densities.general + 0.15 * densities.perimeter);
  const exactCount = round2(trueAreaM2 * effectiveDensity);
  const withSpares = Math.ceil(exactCount * (1 + spareAllowancePct / 100));

  const boxSize = screwInfo.boxSize;
  const boxes = Math.max(1, Math.ceil(withSpares / boxSize));
  const totalCost = round2(boxes * screwInfo.costPerBox);

  return {
    windClassification: wind,
    battenSubstrate: substrate,
    screwDescription: screwInfo.desc,
    screwCode: screwInfo.code,
    generalDensityPerM2: densities.general,
    perimeterDensityPerM2: densities.perimeter,
    effectiveAverageDensityPerM2: effectiveDensity,
    totalTrueAreaM2: round2(trueAreaM2),
    totalFastenersExact: exactCount,
    totalFastenersWithSpares: withSpares,
    boxSize,
    boxesRequired: boxes,
    costPerBox: screwInfo.costPerBox,
    totalFastenerCost: totalCost,
  };
}

/**
 * Compile the complete, cryptographically sealed Roofing Takeoff Deliverable (SH-03).
 */
export function compileRoofingDeliverable(
  takeoff: RoofTakeoffSummary,
  options?: {
    projectId?: string;
    wind?: WindClassification;
    substrate?: BattenSubstrate;
    timestampIso?: string;
  },
): RoofingDeliverablePackage {
  const projectId = options?.projectId ?? "proj-xray-roofing";
  const wind = options?.wind ?? "N2";
  const substrate = options?.substrate ?? "timber-softwood";
  const now = options?.timestampIso ?? new Date().toISOString();

  const flashings = calculateFlashingSchedule(takeoff);
  const fasteners = calculateFastenerSchedule(takeoff.trueSlopeAreaM2, wind, substrate);

  const flashingsSubtotal = round2(flashings.reduce((sum, f) => sum + f.totalCost, 0));
  const fastenersSubtotal = fasteners.totalFastenerCost;
  const estimatedRoofSubtotal = round2(flashingsSubtotal + fastenersSubtotal);

  const payloadToHash = {
    schema: "xray.roofing-deliverable/v1",
    projectId,
    generatedAt: now,
    windClassification: wind,
    battenSubstrate: substrate,
    trueSlopeAreaM2: round2(takeoff.trueSlopeAreaM2),
    projectedAreaM2: round2(takeoff.projectedAreaM2),
    linealEdges: {
      hip: round2(takeoff.hipLinealM),
      valley: round2(takeoff.valleyLinealM),
      ridge: round2(takeoff.ridgeLinealM),
      eaves: round2(takeoff.eavesLinealM),
      rake: round2(takeoff.rakeLinealM),
    },
    flashings: flashings.map((f) => ({
      name: f.name,
      girth: f.girthMm,
      linealM: f.totalLinealM,
      pieces: f.piecesRequired,
      cost: f.totalCost,
    })),
    fasteners: {
      code: fasteners.screwCode,
      count: fasteners.totalFastenersWithSpares,
      boxes: fasteners.boxesRequired,
      cost: fasteners.totalFastenerCost,
    },
    estimatedSubtotal: estimatedRoofSubtotal,
  };

  const canonicalJson = JSON.stringify(payloadToHash, Object.keys(payloadToHash).sort());
  const contentSha256 = sha256Hex(canonicalJson);

  const deliveryRecord: DeliveryRecord = {
    format: DELIVERY_RECORD_SCHEMA,
    id: `deliv-roof-${Date.now()}`,
    kind: "roofing",
    projectId,
    state: "issued-deliverable",
    revision: 1,
    createdAt: now,
    reviewedAt: now,
    issuedAt: now,
    sourceBinding: null,
    contentSha256,
    status: "active",
  };

  // Validate delivery record
  deliveryRecordSchema.parse(deliveryRecord);

  return {
    schema: "xray.roofing-deliverable/v1",
    packageId: deliveryRecord.id,
    projectId,
    generatedAt: now,
    windClassification: wind,
    battenSubstrate: substrate,
    trueSlopeAreaM2: round2(takeoff.trueSlopeAreaM2),
    projectedAreaM2: round2(takeoff.projectedAreaM2),
    linealEdgeTotals: {
      hipLinealM: round2(takeoff.hipLinealM),
      valleyLinealM: round2(takeoff.valleyLinealM),
      ridgeLinealM: round2(takeoff.ridgeLinealM),
      eavesLinealM: round2(takeoff.eavesLinealM),
      rakeLinealM: round2(takeoff.rakeLinealM),
      totalLinealM: round2(
        takeoff.hipLinealM +
          takeoff.valleyLinealM +
          takeoff.ridgeLinealM +
          takeoff.eavesLinealM +
          takeoff.rakeLinealM,
      ),
    },
    flashings,
    fasteners,
    costBreakdown: {
      flashingsSubtotal,
      fastenersSubtotal,
      estimatedRoofSubtotal,
    },
    deliveryRecord,
  };
}

/**
 * Format full package as clean CSV transmittal.
 */
export function exportRoofingPackageToCsv(pkg: RoofingDeliverablePackage): string {
  const lines: string[] = [];
  lines.push("X-RAY ARCHITECTURAL CAD & TAKEOFF WORKSTATION");
  lines.push(`ROOFING & CLADDING SCHEDULE (SH-03 DELIVERABLE),Package ID: ${pkg.packageId}`);
  lines.push(`Generated: ${pkg.generatedAt},Cryptographic SHA-256: ${pkg.deliveryRecord.contentSha256}`);
  lines.push(`Wind Classification: ${pkg.windClassification} (AS 4055:2021 Australia reference),Substrate: ${pkg.battenSubstrate}`);
  lines.push(`True Slope Area (m²): ${pkg.trueSlopeAreaM2.toFixed(2)},Projected Plan Area (m²): ${pkg.projectedAreaM2.toFixed(2)}`);
  lines.push("");

  lines.push("--- FLASHING SCHEDULE ---");
  lines.push("Item,Kind,Girth (mm),Net Lineal (m),Lap %,Order Lineal (m),Pieces (2.4m),Rate ($/m),Total ($)");
  for (const f of pkg.flashings) {
    lines.push(
      `"${f.name}",${f.kind},${f.girthMm},${f.linealMetresNet.toFixed(2)},${f.lapAllowancePct}%,${f.totalLinealM.toFixed(2)},${f.piecesRequired},${f.costPerM.toFixed(2)},${f.totalCost.toFixed(2)}`,
    );
  }
  lines.push("");

  lines.push("--- FASTENER SCHEDULE (AS/NZS 1170.2:2021 Australia/New Zealand Reference Aid) ---");
  lines.push(`Fastener Description,"${pkg.fasteners.screwDescription}"`);
  lines.push(`Screw Code,${pkg.fasteners.screwCode}`);
  lines.push(`Fastener Density (screws/m²),${pkg.fasteners.effectiveAverageDensityPerM2.toFixed(2)} (General: ${pkg.fasteners.generalDensityPerM2}, Perimeter: ${pkg.fasteners.perimeterDensityPerM2})`);
  lines.push(`Total Fasteners (incl 5% spares),${pkg.fasteners.totalFastenersWithSpares}`);
  lines.push(`Boxes Required (${pkg.fasteners.boxSize}/box),${pkg.fasteners.boxesRequired}`);
  lines.push(`Rate per Box,${pkg.fasteners.costPerBox.toFixed(2)}`);
  lines.push(`Total Fastener Cost,${pkg.fasteners.totalFastenerCost.toFixed(2)}`);
  lines.push("");

  lines.push("--- FINANCIAL SUMMARY ---");
  lines.push(`Flashing Subtotal,${pkg.costBreakdown.flashingsSubtotal.toFixed(2)}`);
  lines.push(`Fasteners Subtotal,${pkg.costBreakdown.fastenersSubtotal.toFixed(2)}`);
  lines.push(`Total Package Cost (AUD),${pkg.costBreakdown.estimatedRoofSubtotal.toFixed(2)}`);
  lines.push("");
  lines.push(`CRYPTOGRAPHIC VERIFICATION SEAL: ${pkg.deliveryRecord.contentSha256}`);

  return lines.join("\n");
}

/** Maximum permissible roof batten span (mm) for standard Australian Colorbond roof sheeting. */
export const MAX_COLORBOND_BATTEN_SPAN_MM = 900;

export interface TopHatBattenSchedule {
  readonly battenProfile: "bluescope-tophat-40mm" | "timber-batten";
  readonly profileLabel: string;
  readonly battenSpacingMm: number;
  readonly rafterSpacingMm: number;
  readonly stockLengthM: number;
  readonly netLinealM: number;
  readonly orderLinealM: number;
  readonly stockLengthsRequired: number;
  readonly battenToRafterScrewCode: string;
  readonly battenToRafterScrewDesc: string;
  readonly battenToRafterScrewCount: number;
}

/**
 * Deterministic Australian roof batten & batten-to-rafter fixing schedule.
 * Enforces the 900 mm maximum batten span limit for Colorbond roof sheeting.
 * Default Australian residential practice: BlueScope 40mm G550 steel top-hat battens
 * (0.48-0.55mm BMT) fixed over timber trusses/rafters using 2 x 12-11 x 40mm Type 17
 * flange screws per crossing.
 */
export function calculateTopHatBattenSchedule(
  trueSlopeAreaM2: number,
  options: {
    battenSpacingMm?: number;
    rafterSpacingMm?: number;
    stockLengthM?: number;
    battenProfile?: "bluescope-tophat-40mm" | "timber-batten";
  } = {},
): TopHatBattenSchedule {
  if (!Number.isFinite(trueSlopeAreaM2) || trueSlopeAreaM2 <= 0) {
    throw new RangeError("trueSlopeAreaM2 must be a positive finite number");
  }
  const battenSpacingMm = options.battenSpacingMm ?? MAX_COLORBOND_BATTEN_SPAN_MM;
  if (!Number.isFinite(battenSpacingMm) || battenSpacingMm < 300 || battenSpacingMm > MAX_COLORBOND_BATTEN_SPAN_MM) {
    throw new RangeError(
      `Colorbond roof sheeting batten spacing (${battenSpacingMm} mm) must be between 300 mm and ${MAX_COLORBOND_BATTEN_SPAN_MM} mm max.`,
    );
  }
  const rafterSpacingMm = options.rafterSpacingMm ?? 600;
  if (!Number.isFinite(rafterSpacingMm) || rafterSpacingMm < 300 || rafterSpacingMm > 1200) {
    throw new RangeError("rafterSpacingMm must be between 300 mm and 1200 mm");
  }
  const stockLengthM = options.stockLengthM ?? 6.1;
  const battenProfile = options.battenProfile ?? "bluescope-tophat-40mm";

  const spacingM = battenSpacingMm / 1000;
  // Base lineal run from sloped roof area / batten spacing + ridge & eave starter rows (~12% geometric allowance)
  const netLinealM = round2((trueSlopeAreaM2 / spacingM) * 1.12);
  // 10% lap, mitre & cut waste allowance
  const orderLinealM = round2(netLinealM * 1.1);
  const stockLengthsRequired = Math.max(1, Math.ceil(orderLinealM / stockLengthM));

  // Rafter crossings along every batten run: 2 flange screws per crossing for steel top-hat (one per flange)
  const crossings = Math.ceil(netLinealM / (rafterSpacingMm / 1000));
  const screwsPerCrossing = battenProfile === "bluescope-tophat-40mm" ? 2 : 1;
  const battenToRafterScrewCount = Math.ceil(crossings * screwsPerCrossing * 1.05); // +5% spares

  return {
    battenProfile,
    profileLabel:
      battenProfile === "bluescope-tophat-40mm"
        ? "BlueScope ZINCALUME 40mm Steel Top-Hat (TS40048/55 G550)"
        : "MGP10 Treated Pine Roof Batten (70x35mm)",
    battenSpacingMm,
    rafterSpacingMm,
    stockLengthM,
    netLinealM,
    orderLinealM,
    stockLengthsRequired,
    battenToRafterScrewCode:
      battenProfile === "bluescope-tophat-40mm" ? "BZIP-M5.5-40" : "T17-14-75-BUGLE",
    battenToRafterScrewDesc:
      battenProfile === "bluescope-tophat-40mm"
        ? "2 × M5.5-11 × 40mm BattenZips® (Type 17) per rafter crossing (40mm min lap on rafter)"
        : "14g × 75mm Type 17 Bugle Batten Screw per rafter/truss crossing",
    battenToRafterScrewCount,
  };
}

export interface RoofBracingTieDownSchedule {
  readonly speedbraceSpec: string;
  readonly speedbraceAngleDeg: number;
  readonly speedbraceLinealM: number;
  readonly speedbraceCoils30m: number;
  readonly connectorNailSpec: string;
  readonly connectorNailCount: number;
  readonly cycloneStrapSpec: string;
  readonly cycloneStrapCount: number;
}

/**
 * Deterministic AS 4440:2004 (Australia) top-chord diagonal steel Speedbrace &
 * AS 1684.2:2021 / AS 1684.3:2021 (Australia) cyclone tie-down strap schedule.
 */
export function calculateRoofBracingSchedule(
  trueSlopeAreaM2: number,
  eavesLinealM: number,
  rafterSpacingMm = 600,
): RoofBracingTieDownSchedule {
  const safeArea = Math.max(10, trueSlopeAreaM2);
  const safeEaves = Math.max(8, eavesLinealM);
  // Diagonal 30 x 0.8 mm Speedbrace on both slopes at ~38 deg + apex/top-plate wrap allowance
  const speedbraceLinealM = round2(Math.max(18, safeArea * 0.34));
  const speedbraceCoils30m = Math.max(1, Math.ceil(speedbraceLinealM / 30));
  const rafterCrossings = Math.ceil(speedbraceLinealM / ((rafterSpacingMm / 1000) * 1.25));
  // 2 connector nails per truss crossing + 8 anchor nails per strap end
  const connectorNailCount = Math.ceil((rafterCrossings * 2 + speedbraceCoils30m * 32) * 1.1);
  // Continuous wrap-over & stud-return cyclone strap at every truss/rafter bearing along eaves perimeter
  const cycloneStrapCount = Math.max(8, Math.ceil(safeEaves / (rafterSpacingMm / 1000)));

  return {
    speedbraceSpec: "AS 4440:2004 (Australia) 30 × 0.8 mm G300/G550 Galvanised Diagonal Speedbrace",
    speedbraceAngleDeg: 38,
    speedbraceLinealM,
    speedbraceCoils30m,
    connectorNailSpec: "35 × 3.15 mm Galvanised Timber Connector Nails (hand-driven)",
    connectorNailCount,
    cycloneStrapSpec: "AS 1684.2:2021 (Australia) 30 × 0.8 mm Cyclone Strap wrapped over rafter, around double top plate & returned to stud (min 4 nails/leg)",
    cycloneStrapCount,
  };
}

/**
 * Compute exact upslope batten coordinates along a roof face's batten axis.
 * Always pins:
 *  - Bottom eave batten at `eaveSetbackM` (default 120 mm) upslope from the eave/fascia line.
 *  - Top ridge/apex batten at `ridgeSetbackM` (default 110 mm) downslope from the ridge or hip apex,
 *    ensuring roof sheeting and ridge/hip capping always fix solidly at the apex.
 *  - Intermediate battens evenly divided so every bay is strictly <= maxSpacingMm (<= 900 mm Colorbond max).
 */
export function computeRoofFaceBattenPositions(
  minCoord: number,
  maxCoord: number,
  axisSlopeZ: number,
  maxSpacingMm = MAX_COLORBOND_BATTEN_SPAN_MM,
  eaveSetbackM = 0.12,
  ridgeSetbackM = 0.11,
): number[] {
  if (!Number.isFinite(minCoord) || !Number.isFinite(maxCoord) || maxCoord <= minCoord) {
    return [];
  }
  const runLen = maxCoord - minCoord;
  if (runLen < 0.08) return [];

  const effectiveMaxM =
    Math.min(MAX_COLORBOND_BATTEN_SPAN_MM, Math.max(300, maxSpacingMm)) / 1000;
  const eaveIsMin = axisSlopeZ >= 0;
  const eaveCoord = eaveIsMin ? minCoord : maxCoord;
  const ridgeCoord = eaveIsMin ? maxCoord : minCoord;
  const dir = eaveIsMin ? 1 : -1;

  if (runLen <= eaveSetbackM + ridgeSetbackM + 0.05) {
    return [(minCoord + maxCoord) / 2];
  }

  const startBatten = eaveCoord + dir * eaveSetbackM;
  const topBatten = ridgeCoord - dir * ridgeSetbackM;
  const span = Math.abs(topBatten - startBatten);
  const numBays = Math.max(1, Math.ceil(span / effectiveMaxM));
  const bayStep = span / numBays;

  const positions: number[] = [];
  for (let i = 0; i <= numBays; i++) {
    positions.push(i === numBays ? topBatten : startBatten + dir * i * bayStep);
  }
  return positions;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
