// Specialist assets, yards & infrastructure engineering calculations (Y-01..Y-14).
// All calculations are deterministic engineering drafts; not externally reviewed or signed off.

function assertFinite(value: number, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number.`);
  }
  return value;
}

function assertPositive(value: number, name: string): number {
  assertFinite(value, name);
  if (value <= 0) {
    throw new Error(`${name} must be greater than 0.`);
  }
  return value;
}

function assertNonNegative(value: number, name: string): number {
  assertFinite(value, name);
  if (value < 0) {
    throw new Error(`${name} must be non-negative.`);
  }
  return value;
}

function assertNonEmpty(value: string, name: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string.`);
  }
  return value.trim();
}

// --- Y-01: Road alignments and corridors ---

export interface CorridorStationInput {
  readonly chainageM: number;
  readonly gradePct: number;
  readonly roadWidthM: number;
  readonly cutFillDepthM: number;
  readonly batterSlopeHPerV: number;
}

export interface CorridorStationResult {
  readonly chainageM: number;
  readonly elevationM: number;
  readonly areaM2: number;
  readonly kind: "cut" | "fill" | "grade";
}

export interface CorridorSegmentResult {
  readonly fromChainageM: number;
  readonly toChainageM: number;
  readonly lengthM: number;
  readonly deltaElevationM: number;
  readonly cutVolumeM3: number;
  readonly fillVolumeM3: number;
  readonly zeroCrossingChainageM: number | null;
}

export interface RoadCorridorReport {
  readonly stationCount: number;
  readonly totalLengthM: number;
  readonly cutVolumeM3: number;
  readonly fillVolumeM3: number;
  readonly netEarthworkM3: number;
  readonly finalElevationM: number;
  readonly stations: readonly CorridorStationResult[];
  readonly segments: readonly CorridorSegmentResult[];
}

function trapezoidSectionAreaM2(depthM: number, roadWidthM: number, batterSlopeHPerV: number): number {
  const absD = Math.abs(depthM);
  return absD * (roadWidthM + batterSlopeHPerV * absD);
}

export function evaluateRoadCorridor(stations: readonly CorridorStationInput[]): RoadCorridorReport {
  if (stations.length < 2) {
    throw new Error("evaluateRoadCorridor requires at least 2 stations.");
  }

  for (let i = 0; i < stations.length; i += 1) {
    const s = stations[i];
    assertFinite(s.chainageM, `stations[${i}].chainageM`);
    assertFinite(s.gradePct, `stations[${i}].gradePct`);
    assertPositive(s.roadWidthM, `stations[${i}].roadWidthM`);
    assertFinite(s.cutFillDepthM, `stations[${i}].cutFillDepthM`);
    assertNonNegative(s.batterSlopeHPerV, `stations[${i}].batterSlopeHPerV`);
    if (i > 0 && s.chainageM <= stations[i - 1].chainageM) {
      throw new Error(`Station chainageM must be strictly increasing (index ${i}).`);
    }
  }

  const stationResults: CorridorStationResult[] = [];
  const segmentResults: CorridorSegmentResult[] = [];

  let elevationM = 0;
  let totalCutM3 = 0;
  let totalFillM3 = 0;

  for (let i = 0; i < stations.length; i += 1) {
    const s = stations[i];
    if (i > 0) {
      const prev = stations[i - 1];
      const lengthM = s.chainageM - prev.chainageM;
      const deltaElevationM = lengthM * (prev.gradePct / 100);
      elevationM += deltaElevationM;

      const d0 = prev.cutFillDepthM;
      const d1 = s.cutFillDepthM;
      const a0 = trapezoidSectionAreaM2(d0, prev.roadWidthM, prev.batterSlopeHPerV);
      const a1 = trapezoidSectionAreaM2(d1, s.roadWidthM, s.batterSlopeHPerV);

      let segCut = 0;
      let segFill = 0;
      let zeroCrossingChainageM: number | null = null;

      if ((d0 > 0 && d1 < 0) || (d0 < 0 && d1 > 0)) {
        const t = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1));
        zeroCrossingChainageM = prev.chainageM + t * lengthM;
        const l1 = t * lengthM;
        const l2 = (1 - t) * lengthM;
        const v1 = 0.5 * a0 * l1;
        const v2 = 0.5 * a1 * l2;
        if (d0 > 0) {
          segCut = v1;
          segFill = v2;
        } else {
          segFill = v1;
          segCut = v2;
        }
      } else {
        const vol = 0.5 * (a0 + a1) * lengthM;
        if (d0 > 0 || d1 > 0) {
          segCut = vol;
        } else if (d0 < 0 || d1 < 0) {
          segFill = vol;
        }
      }

      totalCutM3 += segCut;
      totalFillM3 += segFill;
      segmentResults.push({
        fromChainageM: prev.chainageM,
        toChainageM: s.chainageM,
        lengthM,
        deltaElevationM,
        cutVolumeM3: segCut,
        fillVolumeM3: segFill,
        zeroCrossingChainageM,
      });
    }

    const areaM2 = trapezoidSectionAreaM2(s.cutFillDepthM, s.roadWidthM, s.batterSlopeHPerV);
    const kind: CorridorStationResult["kind"] =
      s.cutFillDepthM > 0 ? "cut" : s.cutFillDepthM < 0 ? "fill" : "grade";
    stationResults.push({
      chainageM: s.chainageM,
      elevationM,
      areaM2,
      kind,
    });
  }

  return {
    stationCount: stations.length,
    totalLengthM: stations[stations.length - 1].chainageM - stations[0].chainageM,
    cutVolumeM3: totalCutM3,
    fillVolumeM3: totalFillM3,
    netEarthworkM3: totalCutM3 - totalFillM3,
    finalElevationM: elevationM,
    stations: stationResults,
    segments: segmentResults,
  };
}

// --- Y-02: Intersections and swept paths ---

export interface SweptPathVehicleInput {
  readonly name: string;
  readonly wheelbaseM: number;
  readonly frontOverhangM: number;
  readonly rearOverhangM: number;
  readonly widthM: number;
  readonly maxSteerDeg: number;
}

export interface SweptPathInput {
  readonly radiusM: number;
  readonly turnAngleDeg: number;
  readonly speedKmh: number;
}

export interface SweptPathReport {
  readonly vehicleName: string;
  readonly centerlineRadiusM: number;
  readonly turnAngleDeg: number;
  readonly speedKmh: number;
  readonly requiredSteerDeg: number;
  readonly maxSteerDeg: number;
  readonly steerWithinLimit: boolean;
  readonly innerRadiusM: number;
  readonly outerFrontRadiusM: number;
  readonly outerRearRadiusM: number;
  readonly outerRadiusM: number;
  readonly sweptWidthM: number;
  readonly arcLengthM: number;
  readonly criteriaNote: string;
}

export function simulateVehicleSweptPath(
  vehicle: SweptPathVehicleInput,
  path: SweptPathInput,
): SweptPathReport {
  const vehicleName = assertNonEmpty(vehicle.name, "vehicle.name");
  assertPositive(vehicle.wheelbaseM, "vehicle.wheelbaseM");
  assertNonNegative(vehicle.frontOverhangM, "vehicle.frontOverhangM");
  assertNonNegative(vehicle.rearOverhangM, "vehicle.rearOverhangM");
  assertPositive(vehicle.widthM, "vehicle.widthM");
  assertPositive(vehicle.maxSteerDeg, "vehicle.maxSteerDeg");
  if (vehicle.maxSteerDeg >= 90) {
    throw new Error("vehicle.maxSteerDeg must be less than 90.");
  }

  assertFinite(path.radiusM, "path.radiusM");
  if (path.radiusM <= vehicle.widthM / 2) {
    throw new Error("path.radiusM (rear-axle centerline radius) must exceed vehicle.widthM / 2.");
  }
  assertPositive(path.turnAngleDeg, "path.turnAngleDeg");
  if (path.turnAngleDeg > 180) {
    throw new Error("path.turnAngleDeg must be at most 180 degrees.");
  }
  assertNonNegative(path.speedKmh, "path.speedKmh");

  const r = path.radiusM;
  const requiredSteerDeg = (Math.atan(vehicle.wheelbaseM / r) * 180) / Math.PI;
  const steerWithinLimit = requiredSteerDeg <= vehicle.maxSteerDeg;

  const innerRadiusM = Math.max(0, r - vehicle.widthM / 2);
  const outerTrackRadiusM = r + vehicle.widthM / 2;
  const outerFrontRadiusM = Math.hypot(
    outerTrackRadiusM,
    vehicle.wheelbaseM + vehicle.frontOverhangM,
  );
  const outerRearRadiusM = Math.hypot(outerTrackRadiusM, vehicle.rearOverhangM);
  const outerRadiusM = Math.max(outerFrontRadiusM, outerRearRadiusM);
  const sweptWidthM = outerRadiusM - innerRadiusM;
  const arcLengthM = r * ((path.turnAngleDeg * Math.PI) / 180);

  return {
    vehicleName,
    centerlineRadiusM: r,
    turnAngleDeg: path.turnAngleDeg,
    speedKmh: path.speedKmh,
    requiredSteerDeg,
    maxSteerDeg: vehicle.maxSteerDeg,
    steerWithinLimit,
    innerRadiusM,
    outerFrontRadiusM,
    outerRearRadiusM,
    outerRadiusM,
    sweptWidthM,
    arcLengthM,
    criteriaNote:
      "Draft geometric swept-path envelope referencing Austroads AGRD Part 4A:2023 (Australia); requires registered engineer review.",
  };
}

// --- Y-03: Rail and transit infrastructure ---

export interface RailAlignmentInput {
  readonly ruleVersion: string;
  readonly chainageStartM: number;
  readonly chainageEndM: number;
  readonly curveRadiusM: number;
  readonly speedKmh: number;
  readonly appliedCantMm: number;
  readonly maxCantDeficiencyMm: number;
  readonly structureOffsetM: number;
  readonly kinematicHalfWidthMm: number;
  readonly trackGaugeMm?: number;
}

export interface RailAlignmentReport {
  readonly ruleVersion: string;
  readonly referenceStandard: string;
  readonly chainageStartM: number;
  readonly chainageEndM: number;
  readonly corridorLengthM: number;
  readonly trackGaugeMm: number;
  readonly railCentersMm: number;
  readonly eqCantMm: number;
  readonly appliedCantMm: number;
  readonly cantDeficiencyMm: number;
  readonly cantOk: boolean;
  readonly clearanceMm: number;
  readonly clearanceOk: boolean;
}

export function evaluateRailAlignment(input: RailAlignmentInput): RailAlignmentReport {
  const ruleVersion = assertNonEmpty(input.ruleVersion, "ruleVersion");
  assertFinite(input.chainageStartM, "chainageStartM");
  assertFinite(input.chainageEndM, "chainageEndM");
  if (input.chainageEndM <= input.chainageStartM) {
    throw new Error("chainageEndM must be greater than chainageStartM.");
  }
  assertPositive(input.curveRadiusM, "curveRadiusM");
  assertNonNegative(input.speedKmh, "speedKmh");
  assertNonNegative(input.appliedCantMm, "appliedCantMm");
  assertNonNegative(input.maxCantDeficiencyMm, "maxCantDeficiencyMm");
  assertPositive(input.structureOffsetM, "structureOffsetM");
  assertPositive(input.kinematicHalfWidthMm, "kinematicHalfWidthMm");

  const trackGaugeMm = input.trackGaugeMm ?? 1435;
  assertPositive(trackGaugeMm, "trackGaugeMm");

  const railCentersMm = trackGaugeMm + 65;
  const eqCantMm = (railCentersMm / (9.81 * 12.96)) * (input.speedKmh ** 2 / input.curveRadiusM);
  const cantDeficiencyMm = eqCantMm - input.appliedCantMm;
  const cantOk = cantDeficiencyMm <= input.maxCantDeficiencyMm;
  const clearanceMm = input.structureOffsetM * 1000 - input.kinematicHalfWidthMm;
  const clearanceOk = clearanceMm >= 0;

  return {
    ruleVersion,
    referenceStandard: "EN 13848-1:2019 (EU/International)",
    chainageStartM: input.chainageStartM,
    chainageEndM: input.chainageEndM,
    corridorLengthM: input.chainageEndM - input.chainageStartM,
    trackGaugeMm,
    railCentersMm,
    eqCantMm,
    appliedCantMm: input.appliedCantMm,
    cantDeficiencyMm,
    cantOk,
    clearanceMm,
    clearanceOk,
  };
}

// --- Y-04: Airports, ports and marine works ---

export interface AirportRunwayInput {
  readonly mode: "airport-runway";
  readonly criteriaRef: string;
  readonly runwayLengthM: number;
  readonly requiredLengthM: number;
  readonly longitudinalSlopePct: number;
  readonly maxSlopePct: number;
  readonly resaLengthM: number;
  readonly minResaM: number;
}

export interface MarineBerthInput {
  readonly mode: "marine-berth";
  readonly criteriaRef: string;
  readonly chartDepthM: number;
  readonly vesselDraftM: number;
  readonly squatM: number;
  readonly waveAllowanceM: number;
  readonly minUnderKeelClearanceM: number;
  readonly bollardDemandKn: number;
  readonly bollardCapacityKn: number;
}

export type AviationMarineAssetInput = AirportRunwayInput | MarineBerthInput;

export type AviationMarineAssetReport =
  | {
      readonly mode: "airport-runway";
      readonly criteriaRef: string;
      readonly lengthAdequate: boolean;
      readonly slopeAdequate: boolean;
      readonly resaAdequate: boolean;
      readonly lengthMarginM: number;
      readonly resaMarginM: number;
      readonly criteriaMet: boolean;
    }
  | {
      readonly mode: "marine-berth";
      readonly criteriaRef: string;
      readonly ukcM: number;
      readonly minUnderKeelClearanceM: number;
      readonly ukcAdequate: boolean;
      readonly ukcMarginM: number;
      readonly bollardAdequate: boolean;
      readonly bollardMarginKn: number;
      readonly criteriaMet: boolean;
    };

export function evaluateAviationMarineAsset(
  input: AviationMarineAssetInput,
): AviationMarineAssetReport {
  const criteriaRef = assertNonEmpty(input.criteriaRef, "criteriaRef");

  if (input.mode === "airport-runway") {
    assertPositive(input.runwayLengthM, "runwayLengthM");
    assertPositive(input.requiredLengthM, "requiredLengthM");
    assertNonNegative(input.longitudinalSlopePct, "longitudinalSlopePct");
    assertPositive(input.maxSlopePct, "maxSlopePct");
    assertNonNegative(input.resaLengthM, "resaLengthM");
    assertNonNegative(input.minResaM, "minResaM");

    const lengthAdequate = input.runwayLengthM >= input.requiredLengthM;
    const slopeAdequate = input.longitudinalSlopePct <= input.maxSlopePct;
    const resaAdequate = input.resaLengthM >= input.minResaM;

    return {
      mode: "airport-runway",
      criteriaRef,
      lengthAdequate,
      slopeAdequate,
      resaAdequate,
      lengthMarginM: input.runwayLengthM - input.requiredLengthM,
      resaMarginM: input.resaLengthM - input.minResaM,
      criteriaMet: lengthAdequate && slopeAdequate && resaAdequate,
    };
  }

  assertPositive(input.chartDepthM, "chartDepthM");
  assertPositive(input.vesselDraftM, "vesselDraftM");
  assertNonNegative(input.squatM, "squatM");
  assertNonNegative(input.waveAllowanceM, "waveAllowanceM");
  assertNonNegative(input.minUnderKeelClearanceM, "minUnderKeelClearanceM");
  assertNonNegative(input.bollardDemandKn, "bollardDemandKn");
  assertPositive(input.bollardCapacityKn, "bollardCapacityKn");

  const ukcM = input.chartDepthM - input.vesselDraftM - input.squatM - input.waveAllowanceM;
  const ukcAdequate = ukcM >= input.minUnderKeelClearanceM;
  const bollardAdequate = input.bollardDemandKn <= input.bollardCapacityKn;

  return {
    mode: "marine-berth",
    criteriaRef,
    ukcM,
    minUnderKeelClearanceM: input.minUnderKeelClearanceM,
    ukcAdequate,
    ukcMarginM: ukcM - input.minUnderKeelClearanceM,
    bollardAdequate,
    bollardMarginKn: input.bollardCapacityKn - input.bollardDemandKn,
    criteriaMet: ukcAdequate && bollardAdequate,
  };
}

// --- Y-05: Water, sewer and utility networks ---

export interface UtilityNodeInput {
  readonly nodeId: string;
  readonly gisId: string;
  readonly invertM: number;
}

export interface UtilityPipeInput {
  readonly pipeId: string;
  readonly gisId: string;
  readonly fromNode: string;
  readonly toNode: string;
  readonly lengthM: number;
  readonly diameterMm: number;
  readonly manningN: number;
}

export interface UtilityPipeReport {
  readonly pipeId: string;
  readonly gisId: string;
  readonly fromNode: string;
  readonly toNode: string;
  readonly fromGisId: string;
  readonly toGisId: string;
  readonly slope: number;
  readonly adverseOrFlat: boolean;
  readonly fullFlowLps: number;
}

export interface UtilityNetworkReport {
  readonly nodeCount: number;
  readonly pipeCount: number;
  readonly totalLengthM: number;
  readonly pipes: readonly UtilityPipeReport[];
  readonly adverseOrFlatPipeIds: readonly string[];
  readonly allGravitySlopesPositive: boolean;
}

export function reconcileUtilityNetwork(
  nodes: readonly UtilityNodeInput[],
  pipes: readonly UtilityPipeInput[],
): UtilityNetworkReport {
  const nodeMap = new Map<string, UtilityNodeInput>();
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    const nodeId = assertNonEmpty(n.nodeId, `nodes[${i}].nodeId`);
    const gisId = assertNonEmpty(n.gisId, `nodes[${i}].gisId`);
    assertFinite(n.invertM, `nodes[${i}].invertM`);
    if (nodeMap.has(nodeId)) {
      throw new Error(`Duplicate nodeId "${nodeId}".`);
    }
    nodeMap.set(nodeId, { nodeId, gisId, invertM: n.invertM });
  }

  const pipeIds = new Set<string>();
  const pipeReports: UtilityPipeReport[] = [];
  const adverseOrFlatPipeIds: string[] = [];
  let totalLengthM = 0;

  for (let i = 0; i < pipes.length; i += 1) {
    const p = pipes[i];
    const pipeId = assertNonEmpty(p.pipeId, `pipes[${i}].pipeId`);
    const gisId = assertNonEmpty(p.gisId, `pipes[${i}].gisId`);
    const fromNodeId = assertNonEmpty(p.fromNode, `pipes[${i}].fromNode`);
    const toNodeId = assertNonEmpty(p.toNode, `pipes[${i}].toNode`);
    if (pipeIds.has(pipeId)) {
      throw new Error(`Duplicate pipeId "${pipeId}".`);
    }
    pipeIds.add(pipeId);

    const from = nodeMap.get(fromNodeId);
    if (!from) {
      throw new Error(`Pipe "${pipeId}" references unknown fromNode "${fromNodeId}".`);
    }
    const to = nodeMap.get(toNodeId);
    if (!to) {
      throw new Error(`Pipe "${pipeId}" references unknown toNode "${toNodeId}".`);
    }

    assertPositive(p.lengthM, `pipes[${i}].lengthM`);
    assertPositive(p.diameterMm, `pipes[${i}].diameterMm`);
    assertPositive(p.manningN, `pipes[${i}].manningN`);

    const slope = (from.invertM - to.invertM) / p.lengthM;
    const adverseOrFlat = slope <= 0;
    if (adverseOrFlat) {
      adverseOrFlatPipeIds.push(pipeId);
    }

    const diameterM = p.diameterMm / 1000;
    const areaM2 = Math.PI * (diameterM / 2) ** 2;
    const hydraulicRadiusM = diameterM / 4;
    const fullFlowLps =
      1000 *
      (1 / p.manningN) *
      areaM2 *
      hydraulicRadiusM ** (2 / 3) *
      Math.sqrt(Math.max(0, slope));

    totalLengthM += p.lengthM;
    pipeReports.push({
      pipeId,
      gisId,
      fromNode: fromNodeId,
      toNode: toNodeId,
      fromGisId: from.gisId,
      toGisId: to.gisId,
      slope,
      adverseOrFlat,
      fullFlowLps,
    });
  }

  return {
    nodeCount: nodeMap.size,
    pipeCount: pipeReports.length,
    totalLengthM,
    pipes: pipeReports,
    adverseOrFlatPipeIds,
    allGravitySlopesPositive: adverseOrFlatPipeIds.length === 0,
  };
}

// --- Y-06: Plant P&IDs and isometrics ---

export interface PidLineInput {
  readonly lineTag: string;
  readonly dn: number;
  readonly spec: string;
}

export interface IsoLineInput {
  readonly lineTag: string;
  readonly dn: number;
  readonly spec: string;
  readonly spoolCount: number;
}

export interface PidIsoMismatch {
  readonly lineTag: string;
  readonly field: "dn" | "spec";
  readonly pidValue: number | string;
  readonly isoValue: number | string;
}

export interface PidIsoReconciliationReport {
  readonly pidCount: number;
  readonly isoCount: number;
  readonly totalSpools: number;
  readonly matchedCount: number;
  readonly missingInIso: readonly string[];
  readonly missingInPid: readonly string[];
  readonly attributeMismatches: readonly PidIsoMismatch[];
  readonly reconciled: boolean;
}

export function reconcilePidAndIsometrics(
  pidLines: readonly PidLineInput[],
  isoLines: readonly IsoLineInput[],
): PidIsoReconciliationReport {
  const pidMap = new Map<string, PidLineInput>();
  for (let i = 0; i < pidLines.length; i += 1) {
    const l = pidLines[i];
    const lineTag = assertNonEmpty(l.lineTag, `pidLines[${i}].lineTag`);
    assertPositive(l.dn, `pidLines[${i}].dn`);
    const spec = assertNonEmpty(l.spec, `pidLines[${i}].spec`);
    if (pidMap.has(lineTag)) {
      throw new Error(`Duplicate P&ID lineTag "${lineTag}".`);
    }
    pidMap.set(lineTag, { lineTag, dn: l.dn, spec });
  }

  const isoMap = new Map<string, IsoLineInput>();
  let totalSpools = 0;
  for (let i = 0; i < isoLines.length; i += 1) {
    const l = isoLines[i];
    const lineTag = assertNonEmpty(l.lineTag, `isoLines[${i}].lineTag`);
    assertPositive(l.dn, `isoLines[${i}].dn`);
    const spec = assertNonEmpty(l.spec, `isoLines[${i}].spec`);
    assertNonNegative(l.spoolCount, `isoLines[${i}].spoolCount`);
    if (!Number.isInteger(l.spoolCount)) {
      throw new Error(`isoLines[${i}].spoolCount must be an integer.`);
    }
    if (isoMap.has(lineTag)) {
      throw new Error(`Duplicate isometric lineTag "${lineTag}".`);
    }
    totalSpools += l.spoolCount;
    isoMap.set(lineTag, { lineTag, dn: l.dn, spec, spoolCount: l.spoolCount });
  }

  const missingInIso: string[] = [];
  const missingInPid: string[] = [];
  const attributeMismatches: PidIsoMismatch[] = [];
  let matchedCount = 0;

  for (const [tag, pid] of pidMap.entries()) {
    const iso = isoMap.get(tag);
    if (!iso) {
      missingInIso.push(tag);
      continue;
    }
    let hasMismatch = false;
    if (pid.dn !== iso.dn) {
      attributeMismatches.push({
        lineTag: tag,
        field: "dn",
        pidValue: pid.dn,
        isoValue: iso.dn,
      });
      hasMismatch = true;
    }
    if (pid.spec !== iso.spec) {
      attributeMismatches.push({
        lineTag: tag,
        field: "spec",
        pidValue: pid.spec,
        isoValue: iso.spec,
      });
      hasMismatch = true;
    }
    if (!hasMismatch) {
      matchedCount += 1;
    }
  }

  for (const tag of isoMap.keys()) {
    if (!pidMap.has(tag)) {
      missingInPid.push(tag);
    }
  }

  return {
    pidCount: pidMap.size,
    isoCount: isoMap.size,
    totalSpools,
    matchedCount,
    missingInIso,
    missingInPid,
    attributeMismatches,
    reconciled:
      missingInIso.length === 0 && missingInPid.length === 0 && attributeMismatches.length === 0,
  };
}

// --- Y-07: Piping stress and support design ---

export interface PipingStressInput {
  readonly loadCase: string;
  readonly boundaryCondition: string;
  readonly designPressureMpa: number;
  readonly outerDiameterMm: number;
  readonly wallThicknessMm: number;
  readonly allowableStressMpa: number;
  readonly lengthM: number;
  readonly deltaTempC: number;
  readonly alphaPerC: number;
  readonly actualSupportSpanM: number;
  readonly maxAllowableSpanM: number;
}

export interface PipingStressReport {
  readonly loadCase: string;
  readonly boundaryCondition: string;
  readonly hoopStressMpa: number;
  readonly longStressMpa: number;
  readonly expansionMm: number;
  readonly stressOk: boolean;
  readonly spanOk: boolean;
  readonly overallOk: boolean;
  readonly criteriaNote: string;
}

export function evaluatePipingStress(input: PipingStressInput): PipingStressReport {
  const loadCase = assertNonEmpty(input.loadCase, "loadCase");
  const boundaryCondition = assertNonEmpty(input.boundaryCondition, "boundaryCondition");
  assertNonNegative(input.designPressureMpa, "designPressureMpa");
  assertPositive(input.outerDiameterMm, "outerDiameterMm");
  assertPositive(input.wallThicknessMm, "wallThicknessMm");
  if (input.outerDiameterMm <= 2 * input.wallThicknessMm) {
    throw new Error("outerDiameterMm must exceed 2 * wallThicknessMm.");
  }
  assertPositive(input.allowableStressMpa, "allowableStressMpa");
  assertPositive(input.lengthM, "lengthM");
  assertFinite(input.deltaTempC, "deltaTempC");
  assertNonNegative(input.alphaPerC, "alphaPerC");
  assertPositive(input.actualSupportSpanM, "actualSupportSpanM");
  assertPositive(input.maxAllowableSpanM, "maxAllowableSpanM");

  const hoopStressMpa =
    (input.designPressureMpa * input.outerDiameterMm) / (2 * input.wallThicknessMm);
  const longStressMpa = hoopStressMpa / 2;
  const expansionMm = input.lengthM * 1000 * input.alphaPerC * input.deltaTempC;
  const stressOk = hoopStressMpa <= input.allowableStressMpa;
  const spanOk = input.actualSupportSpanM <= input.maxAllowableSpanM;

  return {
    loadCase,
    boundaryCondition,
    hoopStressMpa,
    longStressMpa,
    expansionMm,
    stressOk,
    spanOk,
    overallOk: stressOk && spanOk,
    criteriaNote:
      "Draft piping check referencing ASME B31.3:2022 (International); requires registered engineer review.",
  };
}

// --- Y-08: Mining, quarries and bulk materials ---

export interface StockpileInput {
  readonly stockpileId: string;
  readonly material: string;
  readonly surveyDate: string;
  readonly baseAreaM2: number;
  readonly topAreaM2: number;
  readonly heightM: number;
  readonly bulkDensityTPerM3: number;
}

export interface StockpileVolumeReport {
  readonly stockpileId: string;
  readonly material: string;
  readonly surveyDate: string;
  readonly volumeM3: number;
  readonly massTonnes: number;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function assertValidCalendarDate(dateStr: string, name: string): string {
  const trimmed = assertNonEmpty(dateStr, name);
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) {
    throw new Error(`${name} must use YYYY-MM-DD calendar format.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error(`${name} "${trimmed}" is not a valid UTC calendar date.`);
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new Error(`${name} "${trimmed}" is not a real calendar date.`);
  }
  return trimmed;
}

export function calculateStockpileVolume(stockpile: StockpileInput): StockpileVolumeReport {
  const stockpileId = assertNonEmpty(stockpile.stockpileId, "stockpileId");
  const material = assertNonEmpty(stockpile.material, "material");
  const surveyDate = assertValidCalendarDate(stockpile.surveyDate, "surveyDate");
  assertPositive(stockpile.baseAreaM2, "baseAreaM2");
  assertNonNegative(stockpile.topAreaM2, "topAreaM2");
  assertPositive(stockpile.heightM, "heightM");
  assertPositive(stockpile.bulkDensityTPerM3, "bulkDensityTPerM3");

  const volumeM3 =
    (stockpile.heightM / 3) *
    (stockpile.baseAreaM2 +
      stockpile.topAreaM2 +
      Math.sqrt(stockpile.baseAreaM2 * stockpile.topAreaM2));
  const massTonnes = volumeM3 * stockpile.bulkDensityTPerM3;

  return {
    stockpileId,
    material,
    surveyDate,
    volumeM3,
    massTonnes,
  };
}

// --- Y-09: Power generation and transmission ---

export interface TransmissionSagInput {
  readonly routeId: string;
  readonly equipmentIds: readonly string[];
  readonly spanM: number;
  readonly conductorWeightNPerM: number;
  readonly horizontalTensionN: number;
  readonly attachmentHeightM: number;
  readonly thermalExtraSagM: number;
  readonly minGroundClearanceM: number;
  readonly reviewerName: string;
}

export interface TransmissionSagReport {
  readonly routeId: string;
  readonly equipmentIds: readonly string[];
  readonly reviewerName: string;
  readonly sagM: number;
  readonly totalSagM: number;
  readonly minClearanceActualM: number;
  readonly minGroundClearanceM: number;
  readonly clearanceMarginM: number;
  readonly clearanceAdequate: boolean;
}

export function evaluateTransmissionSagAndClearance(
  input: TransmissionSagInput,
): TransmissionSagReport {
  const routeId = assertNonEmpty(input.routeId, "routeId");
  const reviewerName = assertNonEmpty(input.reviewerName, "reviewerName");
  if (input.equipmentIds.length < 1) {
    throw new Error("equipmentIds must contain at least 1 equipment ID.");
  }
  const equipmentIds = input.equipmentIds.map((id, i) =>
    assertNonEmpty(id, `equipmentIds[${i}]`),
  );

  assertPositive(input.spanM, "spanM");
  assertNonNegative(input.conductorWeightNPerM, "conductorWeightNPerM");
  assertPositive(input.horizontalTensionN, "horizontalTensionN");
  assertPositive(input.attachmentHeightM, "attachmentHeightM");
  assertNonNegative(input.thermalExtraSagM, "thermalExtraSagM");
  assertNonNegative(input.minGroundClearanceM, "minGroundClearanceM");

  const sagM = (input.conductorWeightNPerM * input.spanM ** 2) / (8 * input.horizontalTensionN);
  const totalSagM = sagM + input.thermalExtraSagM;
  const minClearanceActualM = input.attachmentHeightM - totalSagM;
  const clearanceMarginM = minClearanceActualM - input.minGroundClearanceM;

  return {
    routeId,
    equipmentIds,
    reviewerName,
    sagM,
    totalSagM,
    minClearanceActualM,
    minGroundClearanceM: input.minGroundClearanceM,
    clearanceMarginM,
    clearanceAdequate: minClearanceActualM >= input.minGroundClearanceM,
  };
}

// --- Y-10: Telecom and linear utility corridors ---

export interface TelecomCrossingInput {
  readonly id: string;
  readonly utility: string;
  readonly verticalSeparationMm: number;
  readonly minRequiredMm: number;
}

export interface TelecomSegmentInput {
  readonly segId: string;
  readonly lengthM: number;
  readonly crossings: readonly TelecomCrossingInput[];
  readonly accessConstraint: string;
}

export interface TelecomConflictCrossing {
  readonly segId: string;
  readonly crossingId: string;
  readonly utility: string;
  readonly verticalSeparationMm: number;
  readonly minRequiredMm: number;
  readonly deficitMm: number;
}

export interface TelecomCorridorReport {
  readonly segmentCount: number;
  readonly totalLengthM: number;
  readonly totalCrossings: number;
  readonly conflictCrossings: readonly TelecomConflictCrossing[];
  readonly cleared: boolean;
  readonly accessConstraints: readonly { readonly segId: string; readonly accessConstraint: string }[];
}

export function evaluateTelecomCorridor(
  segments: readonly TelecomSegmentInput[],
): TelecomCorridorReport {
  if (segments.length < 1) {
    throw new Error("evaluateTelecomCorridor requires at least 1 segment.");
  }

  const segIds = new Set<string>();
  const conflictCrossings: TelecomConflictCrossing[] = [];
  const accessConstraints: { readonly segId: string; readonly accessConstraint: string }[] = [];
  let totalLengthM = 0;
  let totalCrossings = 0;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const segId = assertNonEmpty(seg.segId, `segments[${i}].segId`);
    if (segIds.has(segId)) {
      throw new Error(`Duplicate segId "${segId}".`);
    }
    segIds.add(segId);
    assertPositive(seg.lengthM, `segments[${i}].lengthM`);
    const accessConstraint = assertNonEmpty(
      seg.accessConstraint,
      `segments[${i}].accessConstraint`,
    );

    totalLengthM += seg.lengthM;
    accessConstraints.push({ segId, accessConstraint });

    const crossingIds = new Set<string>();
    for (let j = 0; j < seg.crossings.length; j += 1) {
      const c = seg.crossings[j];
      const crossingId = assertNonEmpty(c.id, `segments[${i}].crossings[${j}].id`);
      if (crossingIds.has(crossingId)) {
        throw new Error(`Duplicate crossing id "${crossingId}" in segment "${segId}".`);
      }
      crossingIds.add(crossingId);
      const utility = assertNonEmpty(c.utility, `segments[${i}].crossings[${j}].utility`);
      assertNonNegative(
        c.verticalSeparationMm,
        `segments[${i}].crossings[${j}].verticalSeparationMm`,
      );
      assertPositive(c.minRequiredMm, `segments[${i}].crossings[${j}].minRequiredMm`);

      totalCrossings += 1;
      if (c.verticalSeparationMm < c.minRequiredMm) {
        conflictCrossings.push({
          segId,
          crossingId,
          utility,
          verticalSeparationMm: c.verticalSeparationMm,
          minRequiredMm: c.minRequiredMm,
          deficitMm: c.minRequiredMm - c.verticalSeparationMm,
        });
      }
    }
  }

  return {
    segmentCount: segments.length,
    totalLengthM,
    totalCrossings,
    conflictCrossings,
    cleared: conflictCrossings.length === 0,
    accessConstraints,
  };
}

// --- Y-11: Warehouses and logistics yards ---

export interface WarehouseLogisticsInput {
  readonly bayCount: number;
  readonly rackBayAreaM2: number;
  readonly aisleWidthM: number;
  readonly minForkliftAisleM: number;
  readonly pedWalkwayClearM: number;
  readonly minPedClearM: number;
  readonly dockApronDepthM: number;
  readonly minDockApronM: number;
}

export interface WarehouseZoneDeficit {
  readonly zone: "forklift-aisle" | "pedestrian-walkway" | "dock-apron";
  readonly actualM: number;
  readonly requiredM: number;
  readonly deficitM: number;
}

export interface WarehouseLogisticsReport {
  readonly bayCount: number;
  readonly totalStorageAreaM2: number;
  readonly aisleAdequate: boolean;
  readonly pedWalkwayAdequate: boolean;
  readonly dockApronAdequate: boolean;
  readonly zoneDeficits: readonly WarehouseZoneDeficit[];
  readonly allZonesClear: boolean;
}

export function auditWarehouseLogisticsYard(
  input: WarehouseLogisticsInput,
): WarehouseLogisticsReport {
  assertNonNegative(input.bayCount, "bayCount");
  if (!Number.isInteger(input.bayCount)) {
    throw new Error("bayCount must be an integer.");
  }
  assertPositive(input.rackBayAreaM2, "rackBayAreaM2");
  assertNonNegative(input.aisleWidthM, "aisleWidthM");
  assertPositive(input.minForkliftAisleM, "minForkliftAisleM");
  assertNonNegative(input.pedWalkwayClearM, "pedWalkwayClearM");
  assertPositive(input.minPedClearM, "minPedClearM");
  assertNonNegative(input.dockApronDepthM, "dockApronDepthM");
  assertPositive(input.minDockApronM, "minDockApronM");

  const aisleAdequate = input.aisleWidthM >= input.minForkliftAisleM;
  const pedWalkwayAdequate = input.pedWalkwayClearM >= input.minPedClearM;
  const dockApronAdequate = input.dockApronDepthM >= input.minDockApronM;

  const zoneDeficits: WarehouseZoneDeficit[] = [];
  if (!aisleAdequate) {
    zoneDeficits.push({
      zone: "forklift-aisle",
      actualM: input.aisleWidthM,
      requiredM: input.minForkliftAisleM,
      deficitM: input.minForkliftAisleM - input.aisleWidthM,
    });
  }
  if (!pedWalkwayAdequate) {
    zoneDeficits.push({
      zone: "pedestrian-walkway",
      actualM: input.pedWalkwayClearM,
      requiredM: input.minPedClearM,
      deficitM: input.minPedClearM - input.pedWalkwayClearM,
    });
  }
  if (!dockApronAdequate) {
    zoneDeficits.push({
      zone: "dock-apron",
      actualM: input.dockApronDepthM,
      requiredM: input.minDockApronM,
      deficitM: input.minDockApronM - input.dockApronDepthM,
    });
  }

  return {
    bayCount: input.bayCount,
    totalStorageAreaM2: input.bayCount * input.rackBayAreaM2,
    aisleAdequate,
    pedWalkwayAdequate,
    dockApronAdequate,
    zoneDeficits,
    allZonesClear: zoneDeficits.length === 0,
  };
}

// --- Y-12: Agricultural and rural infrastructure ---

export interface RuralSiteRecordInput {
  readonly fencingKm: number;
  readonly shedAreaM2: number;
  readonly irrigationAllocationMlYr: number;
  readonly gateClearWidthM: number;
}

export interface RuralAssetInputs {
  readonly fenceRunsM: readonly number[];
  readonly shedFootprintsM2: readonly number[];
  readonly irrigationDemandMlYr: number;
  readonly minAccessWidthM: number;
}

export interface RuralReconciliationReport {
  readonly measuredFencingKm: number;
  readonly recordedFencingKm: number;
  readonly fencingDeltaKm: number;
  readonly fencingReconciled: boolean;
  readonly measuredShedAreaM2: number;
  readonly recordedShedAreaM2: number;
  readonly shedAreaDeltaM2: number;
  readonly shedAreaReconciled: boolean;
  readonly irrigationDemandMlYr: number;
  readonly irrigationAllocationMlYr: number;
  readonly irrigationHeadroomMlYr: number;
  readonly irrigationWithinAllocation: boolean;
  readonly gateClearWidthM: number;
  readonly minAccessWidthM: number;
  readonly gateAccessAdequate: boolean;
  readonly allReconciled: boolean;
}

export function reconcileRuralInfrastructure(
  siteRecord: RuralSiteRecordInput,
  assetInputs: RuralAssetInputs,
): RuralReconciliationReport {
  assertNonNegative(siteRecord.fencingKm, "siteRecord.fencingKm");
  assertNonNegative(siteRecord.shedAreaM2, "siteRecord.shedAreaM2");
  assertNonNegative(siteRecord.irrigationAllocationMlYr, "siteRecord.irrigationAllocationMlYr");
  assertNonNegative(siteRecord.gateClearWidthM, "siteRecord.gateClearWidthM");

  assertNonNegative(assetInputs.irrigationDemandMlYr, "assetInputs.irrigationDemandMlYr");
  assertPositive(assetInputs.minAccessWidthM, "assetInputs.minAccessWidthM");

  let totalFenceM = 0;
  for (let i = 0; i < assetInputs.fenceRunsM.length; i += 1) {
    totalFenceM += assertNonNegative(assetInputs.fenceRunsM[i], `assetInputs.fenceRunsM[${i}]`);
  }
  let totalShedM2 = 0;
  for (let i = 0; i < assetInputs.shedFootprintsM2.length; i += 1) {
    totalShedM2 += assertNonNegative(
      assetInputs.shedFootprintsM2[i],
      `assetInputs.shedFootprintsM2[${i}]`,
    );
  }

  const measuredFencingKm = totalFenceM / 1000;
  const fencingDeltaKm = measuredFencingKm - siteRecord.fencingKm;
  const fencingReconciled = Math.abs(fencingDeltaKm) <= 1e-3;

  const shedAreaDeltaM2 = totalShedM2 - siteRecord.shedAreaM2;
  const shedAreaReconciled = Math.abs(shedAreaDeltaM2) <= 1e-2;

  const irrigationHeadroomMlYr =
    siteRecord.irrigationAllocationMlYr - assetInputs.irrigationDemandMlYr;
  const irrigationWithinAllocation = irrigationHeadroomMlYr >= 0;

  const gateAccessAdequate = siteRecord.gateClearWidthM >= assetInputs.minAccessWidthM;

  return {
    measuredFencingKm,
    recordedFencingKm: siteRecord.fencingKm,
    fencingDeltaKm,
    fencingReconciled,
    measuredShedAreaM2: totalShedM2,
    recordedShedAreaM2: siteRecord.shedAreaM2,
    shedAreaDeltaM2,
    shedAreaReconciled,
    irrigationDemandMlYr: assetInputs.irrigationDemandMlYr,
    irrigationAllocationMlYr: siteRecord.irrigationAllocationMlYr,
    irrigationHeadroomMlYr,
    irrigationWithinAllocation,
    gateClearWidthM: siteRecord.gateClearWidthM,
    minAccessWidthM: assetInputs.minAccessWidthM,
    gateAccessAdequate,
    allReconciled:
      fencingReconciled &&
      shedAreaReconciled &&
      irrigationWithinAllocation &&
      gateAccessAdequate,
  };
}

// --- Y-13: Temporary events and modular facilities ---

export interface ModularStageBallastInput {
  readonly configId: string;
  readonly windUpliftKn: number;
  readonly leverArmM: number;
  readonly ballastMassKg: number;
  readonly ballastArmM: number;
  readonly safetyFactor: number;
  readonly loadReviewRef: string;
  readonly installerReviewRef: string;
}

export interface ModularStageBallastReport {
  readonly configId: string;
  readonly loadReviewRef: string;
  readonly installerReviewRef: string;
  readonly overturningMomentKnm: number;
  readonly stabilizingMomentKnm: number;
  readonly stabilityRatio: number;
  readonly safetyFactor: number;
  readonly ballastAdequate: boolean;
}

export function evaluateModularStageBallast(
  config: ModularStageBallastInput,
): ModularStageBallastReport {
  const configId = assertNonEmpty(config.configId, "configId");
  const loadReviewRef = assertNonEmpty(config.loadReviewRef, "loadReviewRef");
  const installerReviewRef = assertNonEmpty(config.installerReviewRef, "installerReviewRef");

  assertPositive(config.windUpliftKn, "windUpliftKn");
  assertPositive(config.leverArmM, "leverArmM");
  assertPositive(config.ballastMassKg, "ballastMassKg");
  assertPositive(config.ballastArmM, "ballastArmM");
  assertFinite(config.safetyFactor, "safetyFactor");
  if (config.safetyFactor < 1) {
    throw new Error("safetyFactor must be at least 1.");
  }

  const overturningMomentKnm = config.windUpliftKn * config.leverArmM;
  const stabilizingMomentKnm = ((config.ballastMassKg * 9.81) / 1000) * config.ballastArmM;
  const stabilityRatio = stabilizingMomentKnm / overturningMomentKnm;

  return {
    configId,
    loadReviewRef,
    installerReviewRef,
    overturningMomentKnm,
    stabilizingMomentKnm,
    stabilityRatio,
    safetyFactor: config.safetyFactor,
    ballastAdequate: stabilityRatio >= config.safetyFactor,
  };
}

// --- Y-14: Brownfield retrofit and decommissioning ---

export type BrownfieldLifecycle =
  | "existing-retained"
  | "decommissioned-removed"
  | "new-retrofit";

export interface BrownfieldAssetInput {
  readonly assetId: string;
  readonly name: string;
  readonly lifecycle: BrownfieldLifecycle;
  readonly sourceEvidenceRef: string;
}

export interface BrownfieldPartitionReport {
  readonly totalCount: number;
  readonly existingRetained: readonly BrownfieldAssetInput[];
  readonly decommissionedRemoved: readonly BrownfieldAssetInput[];
  readonly newRetrofit: readonly BrownfieldAssetInput[];
  readonly disjointVerified: boolean;
}

export function partitionBrownfieldAssets(
  assets: readonly BrownfieldAssetInput[],
): BrownfieldPartitionReport {
  const seenIds = new Set<string>();
  const existingRetained: BrownfieldAssetInput[] = [];
  const decommissionedRemoved: BrownfieldAssetInput[] = [];
  const newRetrofit: BrownfieldAssetInput[] = [];

  for (let i = 0; i < assets.length; i += 1) {
    const a = assets[i];
    const assetId = assertNonEmpty(a.assetId, `assets[${i}].assetId`);
    const name = assertNonEmpty(a.name, `assets[${i}].name`);
    const sourceEvidenceRef = assertNonEmpty(
      a.sourceEvidenceRef,
      `assets[${i}].sourceEvidenceRef`,
    );
    if (seenIds.has(assetId)) {
      throw new Error(`Duplicate brownfield assetId "${assetId}".`);
    }
    seenIds.add(assetId);

    const record: BrownfieldAssetInput = {
      assetId,
      name,
      lifecycle: a.lifecycle,
      sourceEvidenceRef,
    };

    if (a.lifecycle === "existing-retained") {
      existingRetained.push(record);
    } else if (a.lifecycle === "decommissioned-removed") {
      decommissionedRemoved.push(record);
    } else if (a.lifecycle === "new-retrofit") {
      newRetrofit.push(record);
    } else {
      throw new Error(`Unsupported brownfield lifecycle "${String(a.lifecycle)}".`);
    }
  }

  return {
    totalCount: assets.length,
    existingRetained,
    decommissionedRemoved,
    newRetrofit,
    disjointVerified:
      existingRetained.length + decommissionedRemoved.length + newRetrofit.length ===
      seenIds.size,
  };
}
