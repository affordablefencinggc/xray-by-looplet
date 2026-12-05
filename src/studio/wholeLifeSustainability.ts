// Whole-life & sustainability engineering calculations (W-01..W-14).
// All calculations are deterministic draft models; not externally certified.

// --- W-01: Energy modeling exchange ---
export interface EnergyZoneSnapshot {
  readonly zoneId: string;
  readonly name: string;
  readonly floorAreaM2: number;
  readonly wallAreaM2: number;
  readonly windowAreaM2: number;
  readonly roofAreaM2: number;
  readonly uWall: number;
  readonly uWindow: number;
  readonly uRoof: number;
}

export interface EnergyDiscrepancy {
  readonly zoneId: string;
  readonly kind: "missing-in-import" | "extra-in-import" | "area-mismatch" | "u-value-mismatch";
  readonly field: string;
  readonly sourceValue: number | string | null;
  readonly importedValue: number | string | null;
  readonly delta: number | null;
}

export interface EnergyExchangeReport {
  readonly ok: boolean;
  readonly zoneCount: number;
  readonly totalFloorAreaM2: number;
  readonly discrepancies: readonly EnergyDiscrepancy[];
}

function validateEnergyZones(zones: readonly EnergyZoneSnapshot[], label: string): Map<string, EnergyZoneSnapshot> {
  const map = new Map<string, EnergyZoneSnapshot>();
  for (const z of zones) {
    const id = z.zoneId.trim();
    if (!id) throw new Error(`${label} zoneId must be non-empty.`);
    if (map.has(id)) throw new Error(`Duplicate zoneId "${id}" in ${label}.`);
    const nums = [z.floorAreaM2, z.wallAreaM2, z.windowAreaM2, z.roofAreaM2, z.uWall, z.uWindow, z.uRoof];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      throw new Error(`Invalid negative or non-finite area/U-value on zone "${id}" in ${label}.`);
    }
    map.set(id, z);
  }
  return map;
}

export function reconcileEnergyExchange(
  sourceZones: readonly EnergyZoneSnapshot[],
  importedZones: readonly EnergyZoneSnapshot[],
  areaToleranceM2 = 1e-3,
  uValueTolerance = 1e-3,
): EnergyExchangeReport {
  if (!Number.isFinite(areaToleranceM2) || areaToleranceM2 < 0) {
    throw new Error("areaToleranceM2 must be finite and non-negative.");
  }
  if (!Number.isFinite(uValueTolerance) || uValueTolerance < 0) {
    throw new Error("uValueTolerance must be finite and non-negative.");
  }

  const srcMap = validateEnergyZones(sourceZones, "sourceZones");
  const impMap = validateEnergyZones(importedZones, "importedZones");
  const discrepancies: EnergyDiscrepancy[] = [];

  for (const [id, src] of srcMap.entries()) {
    const imp = impMap.get(id);
    if (!imp) {
      discrepancies.push({
        zoneId: id,
        kind: "missing-in-import",
        field: "zoneId",
        sourceValue: src.name,
        importedValue: null,
        delta: null,
      });
      continue;
    }

    const areaFields: readonly ("floorAreaM2" | "wallAreaM2" | "windowAreaM2" | "roofAreaM2")[] = [
      "floorAreaM2",
      "wallAreaM2",
      "windowAreaM2",
      "roofAreaM2",
    ];
    for (const field of areaFields) {
      const delta = Math.abs(imp[field] - src[field]);
      if (delta > areaToleranceM2) {
        discrepancies.push({
          zoneId: id,
          kind: "area-mismatch",
          field,
          sourceValue: src[field],
          importedValue: imp[field],
          delta,
        });
      }
    }

    const uFields: readonly ("uWall" | "uWindow" | "uRoof")[] = ["uWall", "uWindow", "uRoof"];
    for (const field of uFields) {
      const delta = Math.abs(imp[field] - src[field]);
      if (delta > uValueTolerance) {
        discrepancies.push({
          zoneId: id,
          kind: "u-value-mismatch",
          field,
          sourceValue: src[field],
          importedValue: imp[field],
          delta,
        });
      }
    }
  }

  for (const [id, imp] of impMap.entries()) {
    if (!srcMap.has(id)) {
      discrepancies.push({
        zoneId: id,
        kind: "extra-in-import",
        field: "zoneId",
        sourceValue: null,
        importedValue: imp.name,
        delta: null,
      });
    }
  }

  const totalFloorAreaM2 = sourceZones.reduce((sum, z) => sum + z.floorAreaM2, 0);
  return {
    ok: discrepancies.length === 0,
    zoneCount: sourceZones.length,
    totalFloorAreaM2,
    discrepancies,
  };
}

// --- W-02: Thermal and operational simulation ---
export interface ThermalOperationalInput {
  readonly floorAreaM2: number;
  readonly volumeM3: number;
  readonly wallAreaM2: number;
  readonly uWall: number;
  readonly windowAreaM2: number;
  readonly uWindow: number;
  readonly roofAreaM2: number;
  readonly uRoof: number;
  readonly ach: number;
  readonly heatingDegreeHoursKh: number;
  readonly coolingDegreeHoursKh: number;
  readonly internalGainsKwh: number;
  readonly solarGainKwh: number;
  readonly copHeat: number;
  readonly copCool: number;
  readonly weatherStation: string;
  readonly occupancyProfile: string;
}

export interface ThermalOperationalResult {
  readonly weatherStation: string;
  readonly occupancyProfile: string;
  readonly uaWPerK: number;
  readonly hvWPerK: number;
  readonly heatingKwh: number;
  readonly coolingKwh: number;
  readonly totalOperationalKwh: number;
  readonly euiKwhPerM2Yr: number;
}

export function runThermalOperationalSim(input: ThermalOperationalInput): ThermalOperationalResult {
  if (!input.weatherStation.trim() || !input.occupancyProfile.trim()) {
    throw new Error("weatherStation and occupancyProfile are required.");
  }
  const positiveFields = [input.floorAreaM2, input.volumeM3, input.copHeat, input.copCool];
  if (positiveFields.some((n) => !Number.isFinite(n) || n <= 0)) {
    throw new Error("floorAreaM2, volumeM3, copHeat, and copCool must be finite positive numbers.");
  }
  const nonNegFields = [
    input.wallAreaM2,
    input.uWall,
    input.windowAreaM2,
    input.uWindow,
    input.roofAreaM2,
    input.uRoof,
    input.ach,
    input.heatingDegreeHoursKh,
    input.coolingDegreeHoursKh,
    input.internalGainsKwh,
    input.solarGainKwh,
  ];
  if (nonNegFields.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error("Envelope areas, U-values, ach, degree-hours, and gains must be finite non-negative numbers.");
  }

  const uaWPerK = input.wallAreaM2 * input.uWall + input.windowAreaM2 * input.uWindow + input.roofAreaM2 * input.uRoof;
  const hvWPerK = 0.34 * input.ach * input.volumeM3;
  const heatingKwh = Math.max(
    0,
    (((uaWPerK + hvWPerK) * input.heatingDegreeHoursKh) / 1000 - input.internalGainsKwh) / input.copHeat,
  );
  const coolingKwh = Math.max(
    0,
    (input.solarGainKwh + input.internalGainsKwh + ((uaWPerK + hvWPerK) * input.coolingDegreeHoursKh) / 1000) /
      input.copCool,
  );
  const totalOperationalKwh = heatingKwh + coolingKwh;
  const euiKwhPerM2Yr = totalOperationalKwh / input.floorAreaM2;

  return {
    weatherStation: input.weatherStation.trim(),
    occupancyProfile: input.occupancyProfile.trim(),
    uaWPerK,
    hvWPerK,
    heatingKwh,
    coolingKwh,
    totalOperationalKwh,
    euiKwhPerM2Yr,
  };
}

// --- W-03: Daylight, glare and solar studies ---
export interface DaylightSolarInput {
  readonly locationName: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly dayOfYear: number;
  readonly solarHour: number;
  readonly windowAreaM2: number;
  readonly roomSurfaceAreaM2: number;
  readonly visibleTransmittance: number;
  readonly shgc: number;
  readonly roomMeanReflectance: number;
  readonly skyAngleDeg: number;
  readonly externalLux: number;
  readonly incidentIrradianceWPerM2: number;
  readonly glareThresholdLux: number;
}

export interface DaylightSolarResult {
  readonly locationName: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly dayOfYear: number;
  readonly solarHour: number;
  readonly visibleTransmittance: number;
  readonly shgc: number;
  readonly roomMeanReflectance: number;
  readonly skyAngleDeg: number;
  readonly solarDeclinationDeg: number;
  readonly solarAltitudeDeg: number;
  readonly dfPct: number;
  readonly indoorLux: number;
  readonly solarHeatGainW: number;
  readonly glareRisk: boolean;
}

// Uses BRE Digest 310 (1986, UK/international reference) average daylight factor equation.
export function runDaylightSolarStudy(input: DaylightSolarInput): DaylightSolarResult {
  if (!input.locationName.trim()) {
    throw new Error("locationName is required.");
  }
  const allNums = [
    input.latitudeDeg,
    input.longitudeDeg,
    input.dayOfYear,
    input.solarHour,
    input.windowAreaM2,
    input.roomSurfaceAreaM2,
    input.visibleTransmittance,
    input.shgc,
    input.roomMeanReflectance,
    input.skyAngleDeg,
    input.externalLux,
    input.incidentIrradianceWPerM2,
    input.glareThresholdLux,
  ];
  if (allNums.some((n) => !Number.isFinite(n))) {
    throw new Error("All daylight and solar inputs must be finite numbers.");
  }
  if (input.latitudeDeg < -90 || input.latitudeDeg > 90) {
    throw new Error("latitudeDeg must be within [-90, 90].");
  }
  if (input.longitudeDeg < -180 || input.longitudeDeg > 180) {
    throw new Error("longitudeDeg must be within [-180, 180].");
  }
  if (input.dayOfYear < 1 || input.dayOfYear > 366) {
    throw new Error("dayOfYear must be within [1, 366].");
  }
  if (input.solarHour < 0 || input.solarHour > 24) {
    throw new Error("solarHour must be within [0, 24].");
  }
  if (input.roomSurfaceAreaM2 <= 0 || input.windowAreaM2 < 0) {
    throw new Error("roomSurfaceAreaM2 must be > 0 and windowAreaM2 >= 0.");
  }
  if (
    input.visibleTransmittance < 0 ||
    input.visibleTransmittance > 1 ||
    input.shgc < 0 ||
    input.shgc > 1 ||
    input.roomMeanReflectance < 0 ||
    input.roomMeanReflectance >= 1
  ) {
    throw new Error("visibleTransmittance and shgc must be in [0, 1]; roomMeanReflectance must be in [0, 1).");
  }
  if (input.skyAngleDeg <= 0 || input.skyAngleDeg > 90) {
    throw new Error("skyAngleDeg must be within (0, 90].");
  }
  if (input.externalLux < 0 || input.incidentIrradianceWPerM2 < 0 || input.glareThresholdLux <= 0) {
    throw new Error("externalLux and incidentIrradianceWPerM2 must be >= 0; glareThresholdLux must be > 0.");
  }

  const declinationDeg = 23.45 * Math.sin(((2 * Math.PI) / 365) * (284 + input.dayOfYear));
  const declRad = (declinationDeg * Math.PI) / 180;
  const latRad = (input.latitudeDeg * Math.PI) / 180;
  const hourAngleRad = ((input.solarHour - 12) * 15 * Math.PI) / 180;
  const sinAlt = Math.max(
    -1,
    Math.min(1, Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad)),
  );
  const solarAltitudeDeg = (Math.asin(sinAlt) * 180) / Math.PI;

  const dfPct =
    (input.visibleTransmittance * input.windowAreaM2 * input.skyAngleDeg) /
    (input.roomSurfaceAreaM2 * (1 - input.roomMeanReflectance ** 2));
  const indoorLux = (input.externalLux * dfPct) / 100;
  const solarHeatGainW = input.incidentIrradianceWPerM2 * input.windowAreaM2 * input.shgc;
  const glareRisk = indoorLux > input.glareThresholdLux;

  return {
    locationName: input.locationName.trim(),
    latitudeDeg: input.latitudeDeg,
    longitudeDeg: input.longitudeDeg,
    dayOfYear: input.dayOfYear,
    solarHour: input.solarHour,
    visibleTransmittance: input.visibleTransmittance,
    shgc: input.shgc,
    roomMeanReflectance: input.roomMeanReflectance,
    skyAngleDeg: input.skyAngleDeg,
    solarDeclinationDeg: declinationDeg,
    solarAltitudeDeg,
    dfPct,
    indoorLux,
    solarHeatGainW,
    glareRisk,
  };
}

// --- W-04: Natural ventilation and airflow ---
export interface NaturalVentilationInput {
  readonly openingAreaM2: number;
  readonly dischargeCoeff: number;
  readonly windSpeedMps: number;
  readonly deltaCp: number;
  readonly stackHeightM: number;
  readonly indoorTempC: number;
  readonly outdoorTempC: number;
  readonly zoneVolumeM3: number;
  readonly occupants: number;
  readonly targetLpsPerPerson: number;
}

export interface NaturalVentilationResult {
  readonly qWindM3s: number;
  readonly qStackM3s: number;
  readonly totalFlowM3s: number;
  readonly airflowLps: number;
  readonly ach: number;
  readonly requiredLps: number;
  readonly meetsTarget: boolean;
}

export function calculateNaturalVentilation(input: NaturalVentilationInput): NaturalVentilationResult {
  const nums = [
    input.openingAreaM2,
    input.dischargeCoeff,
    input.windSpeedMps,
    input.deltaCp,
    input.stackHeightM,
    input.indoorTempC,
    input.outdoorTempC,
    input.zoneVolumeM3,
    input.occupants,
    input.targetLpsPerPerson,
  ];
  if (nums.some((n) => !Number.isFinite(n))) {
    throw new Error("All ventilation inputs must be finite numbers.");
  }
  if (input.openingAreaM2 <= 0 || input.zoneVolumeM3 <= 0) {
    throw new Error("openingAreaM2 and zoneVolumeM3 must be > 0.");
  }
  if (input.dischargeCoeff <= 0 || input.dischargeCoeff > 1) {
    throw new Error("dischargeCoeff must be within (0, 1].");
  }
  if (input.windSpeedMps < 0 || input.stackHeightM < 0 || input.occupants < 0 || input.targetLpsPerPerson < 0) {
    throw new Error("windSpeedMps, stackHeightM, occupants, and targetLpsPerPerson must be >= 0.");
  }
  if (input.indoorTempC <= -273.15 || input.outdoorTempC <= -273.15) {
    throw new Error("Temperatures must be above absolute zero (-273.15 C).");
  }

  const qWindM3s = input.dischargeCoeff * input.openingAreaM2 * input.windSpeedMps * Math.sqrt(Math.abs(input.deltaCp));
  const qStackM3s =
    input.dischargeCoeff *
    input.openingAreaM2 *
    Math.sqrt((2 * 9.81 * input.stackHeightM * Math.abs(input.indoorTempC - input.outdoorTempC)) / (input.indoorTempC + 273.15));
  const totalFlowM3s = Math.hypot(qWindM3s, qStackM3s);
  const airflowLps = totalFlowM3s * 1000;
  const ach = (totalFlowM3s * 3600) / input.zoneVolumeM3;
  const requiredLps = input.occupants * input.targetLpsPerPerson;

  return {
    qWindM3s,
    qStackM3s,
    totalFlowM3s,
    airflowLps,
    ach,
    requiredLps,
    meetsTarget: airflowLps >= requiredLps,
  };
}

// --- W-05: Acoustic and vibration assessments ---
export interface AcousticAssessmentInput {
  readonly modelName: string;
  readonly bandsHz: readonly number[];
  readonly volumeM3: number;
  readonly surfaceAreaM2: number;
  readonly avgAlphaByBand: readonly number[];
  readonly partitionAreaM2: number;
  readonly sourceLevelDbByBand: readonly number[];
  readonly partitionTlDbByBand: readonly number[];
  readonly measuredPpvMmPerS: number;
  readonly ppvThresholdMmPerS: number;
}

export interface AcousticBandResult {
  readonly hz: number;
  readonly avgAlpha: number;
  readonly rt60Sec: number;
  readonly receiverDb: number;
}

export interface AcousticAssessmentResult {
  readonly declaredModel: string;
  readonly frequencyRangeHz: { readonly minHz: number; readonly maxHz: number };
  readonly bands: readonly AcousticBandResult[];
  readonly measuredPpvMmPerS: number;
  readonly ppvThresholdMmPerS: number;
  readonly vibrationExceeded: boolean;
}

// Draft Sabine & transmission loss model referencing ISO 3382-2:2008 (international; not externally certified).
export function calculateAcousticAssessment(input: AcousticAssessmentInput): AcousticAssessmentResult {
  if (!input.modelName.trim()) {
    throw new Error("modelName is required.");
  }
  const n = input.bandsHz.length;
  if (n === 0) {
    throw new Error("bandsHz must contain at least one frequency band.");
  }
  if (
    input.avgAlphaByBand.length !== n ||
    input.sourceLevelDbByBand.length !== n ||
    input.partitionTlDbByBand.length !== n
  ) {
    throw new Error("bandsHz, avgAlphaByBand, sourceLevelDbByBand, and partitionTlDbByBand must have equal lengths.");
  }
  if (
    !Number.isFinite(input.volumeM3) ||
    input.volumeM3 <= 0 ||
    !Number.isFinite(input.surfaceAreaM2) ||
    input.surfaceAreaM2 <= 0 ||
    !Number.isFinite(input.partitionAreaM2) ||
    input.partitionAreaM2 <= 0
  ) {
    throw new Error("volumeM3, surfaceAreaM2, and partitionAreaM2 must be finite positive numbers.");
  }
  if (
    !Number.isFinite(input.measuredPpvMmPerS) ||
    input.measuredPpvMmPerS < 0 ||
    !Number.isFinite(input.ppvThresholdMmPerS) ||
    input.ppvThresholdMmPerS <= 0
  ) {
    throw new Error("measuredPpvMmPerS must be >= 0 and ppvThresholdMmPerS must be > 0.");
  }

  const bands: AcousticBandResult[] = [];
  for (let i = 0; i < n; i += 1) {
    const hz = input.bandsHz[i];
    const alpha = input.avgAlphaByBand[i];
    const sourceDb = input.sourceLevelDbByBand[i];
    const tlDb = input.partitionTlDbByBand[i];
    if (!Number.isFinite(hz) || hz <= 0) {
      throw new Error(`Invalid frequency band at index ${i}.`);
    }
    if (!Number.isFinite(alpha) || alpha <= 0 || alpha > 1) {
      throw new Error(`avgAlphaByBand[${i}] must be within (0, 1].`);
    }
    if (!Number.isFinite(sourceDb) || !Number.isFinite(tlDb)) {
      throw new Error(`sourceLevelDbByBand[${i}] and partitionTlDbByBand[${i}] must be finite.`);
    }

    const equivalentAbsorption = input.surfaceAreaM2 * alpha;
    const rt60Sec = (0.161 * input.volumeM3) / equivalentAbsorption;
    const receiverDb = sourceDb - tlDb + 10 * Math.log10(input.partitionAreaM2 / equivalentAbsorption);
    bands.push({ hz, avgAlpha: alpha, rt60Sec, receiverDb });
  }

  return {
    declaredModel: input.modelName.trim(),
    frequencyRangeHz: {
      minHz: Math.min(...input.bandsHz),
      maxHz: Math.max(...input.bandsHz),
    },
    bands,
    measuredPpvMmPerS: input.measuredPpvMmPerS,
    ppvThresholdMmPerS: input.ppvThresholdMmPerS,
    vibrationExceeded: input.measuredPpvMmPerS > input.ppvThresholdMmPerS,
  };
}

// --- W-06: Embodied carbon and EPD mapping ---
export type LifeStage = "A1-A3" | "A4" | "A5" | "B" | "C" | "D";

export interface EpdFactorRecord {
  readonly epdId: string;
  readonly materialName: string;
  readonly unit: string;
  readonly source: string;
  readonly factorsKgCo2ePerUnit: Readonly<Partial<Record<LifeStage, number>>>;
}

export interface CarbonTakeoffItem {
  readonly itemId: string;
  readonly description: string;
  readonly epdId: string;
  readonly quantity: number;
  readonly unit: string;
  readonly declaredStages: readonly LifeStage[];
}

export interface CarbonLineResult {
  readonly itemId: string;
  readonly description: string;
  readonly epdId: string;
  readonly source: string;
  readonly unit: string;
  readonly quantity: number;
  readonly byStageKgCo2e: Readonly<Partial<Record<LifeStage, number>>>;
  readonly totalAC_KgCo2e: number;
  readonly moduleDCreditKgCo2e: number;
}

export interface EmbodiedCarbonReport {
  readonly lines: readonly CarbonLineResult[];
  readonly byStageKgCo2e: Readonly<Record<LifeStage, number>>;
  readonly upfrontA1A3KgCo2e: number;
  readonly totalAC_KgCo2e: number;
  readonly moduleDCreditKgCo2e: number;
}

const ALL_STAGES: readonly LifeStage[] = ["A1-A3", "A4", "A5", "B", "C", "D"];

// Draft embodied carbon ledger referencing EN 15978:2011 (international; not externally certified).
export function calculateEmbodiedCarbon(
  items: readonly CarbonTakeoffItem[],
  epds: readonly EpdFactorRecord[],
): EmbodiedCarbonReport {
  const epdMap = new Map<string, EpdFactorRecord>();
  for (const epd of epds) {
    const id = epd.epdId.trim();
    if (!id) throw new Error("EPD epdId is required.");
    if (epdMap.has(id)) throw new Error(`Duplicate EPD id "${id}".`);
    if (!epd.source.trim()) throw new Error(`EPD "${id}" requires non-empty source provenance.`);
    if (!epd.unit.trim()) throw new Error(`EPD "${id}" requires non-empty unit.`);
    for (const stage of ALL_STAGES) {
      const f = epd.factorsKgCo2ePerUnit[stage];
      if (f !== undefined && !Number.isFinite(f)) {
        throw new Error(`EPD "${id}" has non-finite factor for stage ${stage}.`);
      }
    }
    epdMap.set(id, epd);
  }

  const seenItems = new Set<string>();
  const byStageTotals: Record<LifeStage, number> = {
    "A1-A3": 0,
    A4: 0,
    A5: 0,
    B: 0,
    C: 0,
    D: 0,
  };
  const lines: CarbonLineResult[] = [];

  for (const item of items) {
    const itemId = item.itemId.trim();
    if (!itemId) throw new Error("Carbon itemId is required.");
    if (seenItems.has(itemId)) throw new Error(`Duplicate carbon itemId "${itemId}".`);
    seenItems.add(itemId);
    if (!Number.isFinite(item.quantity) || item.quantity < 0) {
      throw new Error(`Carbon item "${itemId}" quantity must be finite and >= 0.`);
    }
    if (item.declaredStages.length === 0) {
      throw new Error(`Carbon item "${itemId}" must declare at least one life stage.`);
    }

    const epd = epdMap.get(item.epdId.trim());
    if (!epd) {
      throw new Error(`Carbon item "${itemId}" references missing EPD "${item.epdId}".`);
    }
    if (item.unit.trim() !== epd.unit.trim()) {
      throw new Error(`Unit mismatch on item "${itemId}": "${item.unit}" vs EPD "${epd.unit}".`);
    }

    const lineStages: Partial<Record<LifeStage, number>> = {};
    let lineAC = 0;
    let lineD = 0;
    for (const stage of new Set(item.declaredStages)) {
      const factor = epd.factorsKgCo2ePerUnit[stage];
      if (factor === undefined) {
        throw new Error(`EPD "${epd.epdId}" has no declared factor for stage ${stage} requested by "${itemId}".`);
      }
      const kg = item.quantity * factor;
      lineStages[stage] = kg;
      byStageTotals[stage] += kg;
      if (stage === "D") lineD += kg;
      else lineAC += kg;
    }

    lines.push({
      itemId,
      description: item.description,
      epdId: epd.epdId,
      source: epd.source,
      unit: epd.unit,
      quantity: item.quantity,
      byStageKgCo2e: lineStages,
      totalAC_KgCo2e: lineAC,
      moduleDCreditKgCo2e: lineD,
    });
  }

  const totalAC_KgCo2e =
    byStageTotals["A1-A3"] + byStageTotals.A4 + byStageTotals.A5 + byStageTotals.B + byStageTotals.C;

  return {
    lines,
    byStageKgCo2e: byStageTotals,
    upfrontA1A3KgCo2e: byStageTotals["A1-A3"],
    totalAC_KgCo2e,
    moduleDCreditKgCo2e: byStageTotals.D,
  };
}

// --- W-07: Lifecycle cost comparison ---
export interface LccOptionInput {
  readonly optionId: string;
  readonly label: string;
  readonly capexAud: number;
  readonly annualMaintenanceAud: number;
  readonly replacementIntervalYears: number;
  readonly replacementCostAud: number;
  readonly residualValueAud?: number;
}

export interface LccOptionResult {
  readonly optionId: string;
  readonly label: string;
  readonly capexAud: number;
  readonly pvMaintenanceAud: number;
  readonly pvReplacementsAud: number;
  readonly pvResidualCreditAud: number;
  readonly totalNpvAud: number;
  readonly replacementCount: number;
}

export interface LccComparisonResult {
  readonly discountRatePct: number;
  readonly studyYears: number;
  readonly lowestNpvOptionId: string;
  readonly options: readonly LccOptionResult[];
}

export function compareLifecycleCostNpv(
  options: readonly LccOptionInput[],
  discountRatePct: number,
  studyYears: number,
): LccComparisonResult {
  if (options.length === 0) throw new Error("At least one LCC option is required.");
  if (!Number.isFinite(discountRatePct) || discountRatePct < 0) {
    throw new Error("discountRatePct must be finite and >= 0.");
  }
  if (!Number.isInteger(studyYears) || studyYears < 1) {
    throw new Error("studyYears must be an integer >= 1.");
  }

  const r = discountRatePct / 100;
  const seen = new Set<string>();
  const results: LccOptionResult[] = [];

  for (const opt of options) {
    const id = opt.optionId.trim();
    if (!id || seen.has(id)) throw new Error(`Duplicate or empty optionId "${opt.optionId}".`);
    seen.add(id);
    const residual = opt.residualValueAud ?? 0;
    if (
      !Number.isFinite(opt.capexAud) ||
      opt.capexAud < 0 ||
      !Number.isFinite(opt.annualMaintenanceAud) ||
      opt.annualMaintenanceAud < 0 ||
      !Number.isInteger(opt.replacementIntervalYears) ||
      opt.replacementIntervalYears < 1 ||
      !Number.isFinite(opt.replacementCostAud) ||
      opt.replacementCostAud < 0 ||
      !Number.isFinite(residual) ||
      residual < 0
    ) {
      throw new Error(`Invalid LCC cost or interval assumptions on option "${id}".`);
    }

    let pvMaintenanceAud = 0;
    for (let t = 1; t <= studyYears; t += 1) {
      pvMaintenanceAud += opt.annualMaintenanceAud / (1 + r) ** t;
    }

    let pvReplacementsAud = 0;
    let replacementCount = 0;
    for (let t = opt.replacementIntervalYears; t < studyYears; t += opt.replacementIntervalYears) {
      pvReplacementsAud += opt.replacementCostAud / (1 + r) ** t;
      replacementCount += 1;
    }

    const pvResidualCreditAud = residual / (1 + r) ** studyYears;
    const totalNpvAud = opt.capexAud + pvMaintenanceAud + pvReplacementsAud - pvResidualCreditAud;

    results.push({
      optionId: id,
      label: opt.label,
      capexAud: opt.capexAud,
      pvMaintenanceAud,
      pvReplacementsAud,
      pvResidualCreditAud,
      totalNpvAud,
      replacementCount,
    });
  }

  results.sort((a, b) => a.totalNpvAud - b.totalNpvAud);
  return {
    discountRatePct,
    studyYears,
    lowestNpvOptionId: results[0].optionId,
    options: results,
  };
}

// --- W-08: Circularity and material reuse ---
export interface CircularMaterialInput {
  readonly materialId: string;
  readonly name: string;
  readonly massKg: number;
  readonly recoverabilityPct: number;
  readonly qualityRetentionPct: number;
  readonly virginFactorKgCo2ePerKg: number;
  readonly disassemblyMethod: string;
  readonly contaminationRisk: "low" | "medium" | "high";
}

export interface CircularMaterialResult {
  readonly materialId: string;
  readonly name: string;
  readonly massKg: number;
  readonly recoverabilityPct: number;
  readonly qualityRetentionPct: number;
  readonly disassemblyMethod: string;
  readonly contaminationRisk: "low" | "medium" | "high";
  readonly recoverableMassKg: number;
  readonly highQualityReuseMassKg: number;
  readonly avoidedCarbonKgCo2e: number;
  readonly reuseDisposition: "direct-reuse" | "downcycle-or-remediate";
}

export interface CircularReuseReport {
  readonly items: readonly CircularMaterialResult[];
  readonly totalMassKg: number;
  readonly totalRecoverableMassKg: number;
  readonly totalHighQualityReuseMassKg: number;
  readonly totalAvoidedCarbonKgCo2e: number;
}

export function evaluateCircularReuse(items: readonly CircularMaterialInput[]): CircularReuseReport {
  const seen = new Set<string>();
  const results: CircularMaterialResult[] = [];

  for (const item of items) {
    const id = item.materialId.trim();
    if (!id || seen.has(id)) throw new Error(`Duplicate or empty materialId "${item.materialId}".`);
    seen.add(id);
    if (!item.disassemblyMethod.trim()) {
      throw new Error(`Material "${id}" requires non-empty disassemblyMethod.`);
    }
    if (
      !Number.isFinite(item.massKg) ||
      item.massKg < 0 ||
      !Number.isFinite(item.recoverabilityPct) ||
      item.recoverabilityPct < 0 ||
      item.recoverabilityPct > 100 ||
      !Number.isFinite(item.qualityRetentionPct) ||
      item.qualityRetentionPct < 0 ||
      item.qualityRetentionPct > 100 ||
      !Number.isFinite(item.virginFactorKgCo2ePerKg) ||
      item.virginFactorKgCo2ePerKg < 0
    ) {
      throw new Error(`Invalid mass, recoverability, quality retention, or virgin factor on material "${id}".`);
    }

    const recoverableMassKg = item.massKg * (item.recoverabilityPct / 100);
    const highQualityReuseMassKg = recoverableMassKg * (item.qualityRetentionPct / 100);
    const avoidedCarbonKgCo2e = highQualityReuseMassKg * item.virginFactorKgCo2ePerKg;
    const reuseDisposition =
      item.qualityRetentionPct >= 80 && item.contaminationRisk === "low" ? "direct-reuse" : "downcycle-or-remediate";

    results.push({
      materialId: id,
      name: item.name,
      massKg: item.massKg,
      recoverabilityPct: item.recoverabilityPct,
      qualityRetentionPct: item.qualityRetentionPct,
      disassemblyMethod: item.disassemblyMethod.trim(),
      contaminationRisk: item.contaminationRisk,
      recoverableMassKg,
      highQualityReuseMassKg,
      avoidedCarbonKgCo2e,
      reuseDisposition,
    });
  }

  return {
    items: results,
    totalMassKg: results.reduce((s, r) => s + r.massKg, 0),
    totalRecoverableMassKg: results.reduce((s, r) => s + r.recoverableMassKg, 0),
    totalHighQualityReuseMassKg: results.reduce((s, r) => s + r.highQualityReuseMassKg, 0),
    totalAvoidedCarbonKgCo2e: results.reduce((s, r) => s + r.avoidedCarbonKgCo2e, 0),
  };
}

// --- W-09: Water consumption and reuse ---
export interface WaterBalanceInput {
  readonly potableDemandKl: number;
  readonly nonPotableDemandKl: number;
  readonly catchmentM2: number;
  readonly rainfallMm: number;
  readonly runoffCoeff: number;
  readonly tankYieldCapKl: number;
  readonly greywaterSourceKl: number;
  readonly treatmentRecoveryPct: number;
}

export interface WaterBalanceResult {
  readonly rainwaterCapturedKl: number;
  readonly treatedGreywaterKl: number;
  readonly treatmentLossKl: number;
  readonly altSupplyUsedNonPotableKl: number;
  readonly overflowUnusedKl: number;
  readonly mainsImportKl: number;
  readonly demandBalanceErrorKl: number;
  readonly supplyBalanceErrorKl: number;
  readonly balanced: boolean;
}

export function solveWaterBalance(input: WaterBalanceInput): WaterBalanceResult {
  const nums = [
    input.potableDemandKl,
    input.nonPotableDemandKl,
    input.catchmentM2,
    input.rainfallMm,
    input.runoffCoeff,
    input.tankYieldCapKl,
    input.greywaterSourceKl,
    input.treatmentRecoveryPct,
  ];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error("All water balance inputs must be finite non-negative numbers.");
  }
  if (input.runoffCoeff > 1) {
    throw new Error("runoffCoeff must be within [0, 1].");
  }
  if (input.treatmentRecoveryPct > 100) {
    throw new Error("treatmentRecoveryPct must be within [0, 100].");
  }

  const rainwaterCapturedKl = Math.min(
    input.tankYieldCapKl,
    input.catchmentM2 * input.rainfallMm * input.runoffCoeff * 0.001,
  );
  const treatedGreywaterKl = input.greywaterSourceKl * (input.treatmentRecoveryPct / 100);
  const treatmentLossKl = input.greywaterSourceKl - treatedGreywaterKl;
  const altSupplyUsedNonPotableKl = Math.min(input.nonPotableDemandKl, rainwaterCapturedKl + treatedGreywaterKl);
  const overflowUnusedKl = Math.max(0, rainwaterCapturedKl + treatedGreywaterKl - altSupplyUsedNonPotableKl);
  const mainsImportKl = input.potableDemandKl + (input.nonPotableDemandKl - altSupplyUsedNonPotableKl);

  const demandBalanceErrorKl = Math.abs(
    mainsImportKl + altSupplyUsedNonPotableKl - (input.potableDemandKl + input.nonPotableDemandKl),
  );
  const supplyBalanceErrorKl = Math.abs(
    rainwaterCapturedKl + treatedGreywaterKl - (altSupplyUsedNonPotableKl + overflowUnusedKl),
  );
  const balanced = demandBalanceErrorKl < 1e-6 && supplyBalanceErrorKl < 1e-6;
  if (!balanced) {
    throw new Error("Water conservation balance check failed.");
  }

  return {
    rainwaterCapturedKl,
    treatedGreywaterKl,
    treatmentLossKl,
    altSupplyUsedNonPotableKl,
    overflowUnusedKl,
    mainsImportKl,
    demandBalanceErrorKl,
    supplyBalanceErrorKl,
    balanced,
  };
}

// --- W-10: Climate and resilience scenarios ---
export interface ClimateBaseline {
  readonly coolingDegreeHoursKh: number;
  readonly peakRainfallMmHr: number;
  readonly groundLevelM: number;
  readonly baseFloodLevelM: number;
}

export interface ClimateScenario {
  readonly scenarioId: string;
  readonly source: string;
  readonly pathway: string;
  readonly horizonYear: number;
  readonly deltaTempC: number;
  readonly rainfallIncreasePct: number;
  readonly seaLevelRiseM: number;
}

export interface ClimateResilienceResult {
  readonly scenarioId: string;
  readonly source: string;
  readonly pathway: string;
  readonly horizonYear: number;
  readonly futureRainfallMmHr: number;
  readonly futureFloodLevelM: number;
  readonly freeboardM: number;
  readonly futureCoolingDegreeHoursKh: number;
  readonly floodRiskExceeded: boolean;
}

export function evaluateClimateResilience(
  baseline: ClimateBaseline,
  scenario: ClimateScenario,
): ClimateResilienceResult {
  if (!scenario.scenarioId.trim() || !scenario.source.trim() || !scenario.pathway.trim()) {
    throw new Error("scenarioId, source, and pathway are required.");
  }
  if (!Number.isInteger(scenario.horizonYear) || scenario.horizonYear < 2025) {
    throw new Error("horizonYear must be an integer >= 2025.");
  }
  if (
    !Number.isFinite(baseline.coolingDegreeHoursKh) ||
    baseline.coolingDegreeHoursKh < 0 ||
    !Number.isFinite(baseline.peakRainfallMmHr) ||
    baseline.peakRainfallMmHr < 0 ||
    !Number.isFinite(baseline.groundLevelM) ||
    !Number.isFinite(baseline.baseFloodLevelM)
  ) {
    throw new Error("Invalid baseline climate inputs.");
  }
  if (
    !Number.isFinite(scenario.deltaTempC) ||
    !Number.isFinite(scenario.rainfallIncreasePct) ||
    !Number.isFinite(scenario.seaLevelRiseM)
  ) {
    throw new Error("Scenario deltaTempC, rainfallIncreasePct, and seaLevelRiseM must be finite.");
  }

  const futureRainfallMmHr = baseline.peakRainfallMmHr * (1 + scenario.rainfallIncreasePct / 100);
  const futureFloodLevelM = baseline.baseFloodLevelM + scenario.seaLevelRiseM;
  const freeboardM = baseline.groundLevelM - futureFloodLevelM;
  const futureCoolingDegreeHoursKh = Math.max(0, baseline.coolingDegreeHoursKh * (1 + 0.08 * scenario.deltaTempC));

  return {
    scenarioId: scenario.scenarioId.trim(),
    source: scenario.source.trim(),
    pathway: scenario.pathway.trim(),
    horizonYear: scenario.horizonYear,
    futureRainfallMmHr,
    futureFloodLevelM,
    freeboardM,
    futureCoolingDegreeHoursKh,
    floodRiskExceeded: freeboardM < 0,
  };
}

// --- W-11: Design risk register ---
export interface DesignRiskItem {
  readonly riskId: string;
  readonly title: string;
  readonly ownerId: string;
  readonly likelihood: number;
  readonly consequence: number;
  readonly mitigation: string;
  readonly unresolvedAssumptions: readonly string[];
  readonly status: "open" | "mitigated";
}

export interface EvaluatedDesignRisk extends DesignRiskItem {
  readonly inherentScore: number;
  readonly effectiveStatus: "open" | "mitigated";
  readonly blockedFromMitigated: boolean;
}

export interface DesignRiskRegisterReport {
  readonly risks: readonly EvaluatedDesignRisk[];
  readonly blockedMitigationIds: readonly string[];
  readonly maxInherentScore: number;
}

export function evaluateDesignRiskRegister(risks: readonly DesignRiskItem[]): DesignRiskRegisterReport {
  const seen = new Set<string>();
  const evaluated: EvaluatedDesignRisk[] = [];
  const blockedMitigationIds: string[] = [];

  for (const r of risks) {
    const id = r.riskId.trim();
    if (!id || seen.has(id)) throw new Error(`Duplicate or empty riskId "${r.riskId}".`);
    seen.add(id);
    if (!r.ownerId.trim() || !r.mitigation.trim() || !r.title.trim()) {
      throw new Error(`Risk "${id}" requires non-empty title, ownerId, and mitigation.`);
    }
    if (!Number.isInteger(r.likelihood) || r.likelihood < 1 || r.likelihood > 5) {
      throw new Error(`Risk "${id}" likelihood must be an integer in [1..5].`);
    }
    if (!Number.isInteger(r.consequence) || r.consequence < 1 || r.consequence > 5) {
      throw new Error(`Risk "${id}" consequence must be an integer in [1..5].`);
    }

    const hasUnresolved = r.unresolvedAssumptions.some((a) => a.trim().length > 0);
    const blockedFromMitigated = r.status === "mitigated" && hasUnresolved;
    if (blockedFromMitigated) blockedMitigationIds.push(id);

    evaluated.push({
      ...r,
      riskId: id,
      inherentScore: r.likelihood * r.consequence,
      effectiveStatus: blockedFromMitigated ? "open" : r.status,
      blockedFromMitigated,
    });
  }

  return {
    risks: evaluated,
    blockedMitigationIds,
    maxInherentScore: evaluated.reduce((m, r) => Math.max(m, r.inherentScore), 0),
  };
}

// --- W-12: Hazard and emergency planning ---
export interface EmergencyProposal {
  readonly proposalId: string;
  readonly title: string;
  readonly travelDistanceM: number;
  readonly clearWidthMm: number;
  readonly fireApplianceAccessM: number;
  readonly reviewStatus: "draft-unreviewed" | "reviewed-with-notes";
  readonly reviewerName?: string;
  readonly reviewDate?: string;
  readonly reviewNotes?: string;
}

export interface EvaluatedEmergencyProposal extends EmergencyProposal {
  readonly notice: string;
}

export interface EmergencyPlanningReport {
  readonly proposals: readonly EvaluatedEmergencyProposal[];
  readonly unreviewedCount: number;
  readonly reviewedCount: number;
}

export function validateEmergencyProposals(proposals: readonly EmergencyProposal[]): EmergencyPlanningReport {
  const seen = new Set<string>();
  const evaluated: EvaluatedEmergencyProposal[] = [];
  let unreviewedCount = 0;
  let reviewedCount = 0;

  for (const p of proposals) {
    const id = p.proposalId.trim();
    if (!id || seen.has(id)) throw new Error(`Duplicate or empty proposalId "${p.proposalId}".`);
    seen.add(id);
    if (!p.title.trim()) throw new Error(`Proposal "${id}" requires non-empty title.`);
    if (
      !Number.isFinite(p.travelDistanceM) ||
      p.travelDistanceM <= 0 ||
      !Number.isFinite(p.clearWidthMm) ||
      p.clearWidthMm <= 0 ||
      !Number.isFinite(p.fireApplianceAccessM) ||
      p.fireApplianceAccessM <= 0
    ) {
      throw new Error(`Proposal "${id}" requires positive finite travelDistanceM, clearWidthMm, and fireApplianceAccessM.`);
    }

    if (p.reviewStatus === "reviewed-with-notes") {
      if (!p.reviewerName?.trim() || !p.reviewDate?.trim()) {
        throw new Error(`Proposal "${id}" marked reviewed-with-notes requires non-empty reviewerName and reviewDate.`);
      }
      reviewedCount += 1;
      evaluated.push({
        ...p,
        proposalId: id,
        notice: `Reviewed by ${p.reviewerName.trim()} on ${p.reviewDate.trim()}.`,
      });
    } else {
      unreviewedCount += 1;
      evaluated.push({
        ...p,
        proposalId: id,
        notice: "Draft proposal: requires qualified fire/safety engineer sign-off prior to statutory submission.",
      });
    }
  }

  return {
    proposals: evaluated,
    unreviewedCount,
    reviewedCount,
  };
}

// --- W-13: Performance targets and dashboards ---
export interface PerformanceTargetMetric {
  readonly metricId: string;
  readonly label: string;
  readonly unit: string;
  readonly direction: "max" | "min";
  readonly targetValue: number;
  readonly actualValue: number;
  readonly basis: "measured" | "calculated";
  readonly sourceAttribution: string;
}

export interface EvaluatedPerformanceMetric extends PerformanceTargetMetric {
  readonly variance: number;
  readonly withinTarget: boolean;
}

export interface PerformanceDashboardReport {
  readonly metrics: readonly EvaluatedPerformanceMetric[];
  readonly totalCount: number;
  readonly withinTargetCount: number;
  readonly outsideTargetCount: number;
}

export function evaluatePerformanceTargets(
  metrics: readonly PerformanceTargetMetric[],
): PerformanceDashboardReport {
  const seen = new Set<string>();
  const evaluated: EvaluatedPerformanceMetric[] = [];
  let withinTargetCount = 0;

  for (const m of metrics) {
    const id = m.metricId.trim();
    if (!id || seen.has(id)) throw new Error(`Duplicate or empty metricId "${m.metricId}".`);
    seen.add(id);
    if (!m.label.trim() || !m.unit.trim() || !m.sourceAttribution.trim()) {
      throw new Error(`Metric "${id}" requires non-empty label, unit, and sourceAttribution.`);
    }
    if (m.basis !== "measured" && m.basis !== "calculated") {
      throw new Error(`Metric "${id}" basis must be "measured" or "calculated".`);
    }
    if (!Number.isFinite(m.targetValue) || !Number.isFinite(m.actualValue)) {
      throw new Error(`Metric "${id}" targetValue and actualValue must be finite.`);
    }

    const variance = m.actualValue - m.targetValue;
    const withinTarget = m.direction === "max" ? m.actualValue <= m.targetValue : m.actualValue >= m.targetValue;
    if (withinTarget) withinTargetCount += 1;

    evaluated.push({
      ...m,
      metricId: id,
      variance,
      withinTarget,
    });
  }

  return {
    metrics: evaluated,
    totalCount: evaluated.length,
    withinTargetCount,
    outsideTargetCount: evaluated.length - withinTargetCount,
  };
}

// --- W-14: As-designed versus in-use review ---
export interface DesignModelPerformance {
  readonly modelId: string;
  readonly modelRevision: string;
  readonly euiKwhM2Yr: number;
  readonly waterKlYr: number;
}

export interface InUseOperationalEvidence {
  readonly modelId: string;
  readonly modelRevision: string;
  readonly periodLabel: string;
  readonly euiKwhM2Yr: number;
  readonly waterKlYr: number;
}

export type AsDesignedVsInUseResult =
  | {
      readonly status: "matched";
      readonly modelId: string;
      readonly modelRevision: string;
      readonly periodLabel: string;
      readonly euiGapKwhM2Yr: number;
      readonly waterGapKlYr: number;
    }
  | {
      readonly status: "revision-mismatch";
      readonly error: string;
    };

export function compareAsDesignedVsInUse(
  asDesigned: DesignModelPerformance,
  inUse: InUseOperationalEvidence,
): AsDesignedVsInUseResult {
  if (
    !asDesigned.modelId.trim() ||
    !asDesigned.modelRevision.trim() ||
    !inUse.modelId.trim() ||
    !inUse.modelRevision.trim() ||
    !inUse.periodLabel.trim()
  ) {
    throw new Error("modelId, modelRevision, and periodLabel are required.");
  }
  if (
    !Number.isFinite(asDesigned.euiKwhM2Yr) ||
    asDesigned.euiKwhM2Yr < 0 ||
    !Number.isFinite(asDesigned.waterKlYr) ||
    asDesigned.waterKlYr < 0 ||
    !Number.isFinite(inUse.euiKwhM2Yr) ||
    inUse.euiKwhM2Yr < 0 ||
    !Number.isFinite(inUse.waterKlYr) ||
    inUse.waterKlYr < 0
  ) {
    throw new Error("euiKwhM2Yr and waterKlYr must be finite non-negative numbers.");
  }

  if (
    inUse.modelId.trim() !== asDesigned.modelId.trim() ||
    inUse.modelRevision.trim() !== asDesigned.modelRevision.trim()
  ) {
    return {
      status: "revision-mismatch",
      error: `Operational evidence revision "${inUse.modelId}@${inUse.modelRevision}" does not match design model revision "${asDesigned.modelId}@${asDesigned.modelRevision}".`,
    };
  }

  return {
    status: "matched",
    modelId: asDesigned.modelId.trim(),
    modelRevision: asDesigned.modelRevision.trim(),
    periodLabel: inUse.periodLabel.trim(),
    euiGapKwhM2Yr: inUse.euiKwhM2Yr - asDesigned.euiKwhM2Yr,
    waterGapKlYr: inUse.waterKlYr - asDesigned.waterKlYr,
  };
}
