// Landscape, land development & public realm engineering calculations (L-01..L-14).
// All calculations are deterministic draft models; not externally certified.

function assertFiniteNumber(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
}

function assertPositiveFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number.`);
  }
}

function assertNonNegativeFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative finite number.`);
  }
}

function assertNonEmptyString(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must be non-empty.`);
  }
  return trimmed;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// --- L-01: Site constraints and setbacks ---

export interface SiteLotDimensions {
  readonly widthM: number;
  readonly depthM: number;
}

export interface SiteSetbacks {
  readonly frontM: number;
  readonly rearM: number;
  readonly leftM: number;
  readonly rightM: number;
}

export interface SiteFootprintBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface SiteSetbackEvaluation {
  readonly buildableZone: {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
    readonly widthM: number;
    readonly depthM: number;
    readonly areaM2: number;
  };
  readonly outOfLot: boolean;
  readonly outOfLotEdges: {
    readonly front: number;
    readonly rear: number;
    readonly left: number;
    readonly right: number;
  };
  readonly encroachments: {
    readonly front: number;
    readonly rear: number;
    readonly left: number;
    readonly right: number;
  };
  readonly withinSetbacks: boolean;
  readonly designSheetVisible: true;
  readonly issueSheetVisible: true;
  readonly mappedConstraints: readonly string[];
}

export function evaluateSiteSetbacks(
  lot: SiteLotDimensions,
  setbacks: SiteSetbacks,
  footprint: SiteFootprintBounds,
): SiteSetbackEvaluation {
  assertPositiveFinite(lot.widthM, "lot.widthM");
  assertPositiveFinite(lot.depthM, "lot.depthM");
  assertNonNegativeFinite(setbacks.frontM, "setbacks.frontM");
  assertNonNegativeFinite(setbacks.rearM, "setbacks.rearM");
  assertNonNegativeFinite(setbacks.leftM, "setbacks.leftM");
  assertNonNegativeFinite(setbacks.rightM, "setbacks.rightM");

  if (setbacks.leftM + setbacks.rightM >= lot.widthM) {
    throw new Error("leftM + rightM setbacks must be strictly less than lot.widthM.");
  }
  if (setbacks.frontM + setbacks.rearM >= lot.depthM) {
    throw new Error("frontM + rearM setbacks must be strictly less than lot.depthM.");
  }

  assertFiniteNumber(footprint.minX, "footprint.minX");
  assertFiniteNumber(footprint.maxX, "footprint.maxX");
  assertFiniteNumber(footprint.minY, "footprint.minY");
  assertFiniteNumber(footprint.maxY, "footprint.maxY");
  if (footprint.minX >= footprint.maxX) {
    throw new Error("footprint.minX must be strictly less than footprint.maxX.");
  }
  if (footprint.minY >= footprint.maxY) {
    throw new Error("footprint.minY must be strictly less than footprint.maxY.");
  }

  const buildableMinX = setbacks.leftM;
  const buildableMaxX = lot.widthM - setbacks.rightM;
  const buildableMinY = setbacks.frontM;
  const buildableMaxY = lot.depthM - setbacks.rearM;
  const buildableWidthM = buildableMaxX - buildableMinX;
  const buildableDepthM = buildableMaxY - buildableMinY;

  const outOfLotEdges = {
    front: Math.max(0, -footprint.minY),
    rear: Math.max(0, footprint.maxY - lot.depthM),
    left: Math.max(0, -footprint.minX),
    right: Math.max(0, footprint.maxX - lot.widthM),
  };
  const outOfLot =
    footprint.minX < 0 ||
    footprint.maxX > lot.widthM ||
    footprint.minY < 0 ||
    footprint.maxY > lot.depthM;

  const encroachments = {
    front: Math.max(0, buildableMinY - footprint.minY),
    rear: Math.max(0, footprint.maxY - buildableMaxY),
    left: Math.max(0, buildableMinX - footprint.minX),
    right: Math.max(0, footprint.maxX - buildableMaxX),
  };

  const withinSetbacks =
    !outOfLot &&
    encroachments.front === 0 &&
    encroachments.rear === 0 &&
    encroachments.left === 0 &&
    encroachments.right === 0;

  const mappedConstraints: string[] = [
    `Front setback ${setbacks.frontM} m (y >= ${buildableMinY} m)`,
    `Rear setback ${setbacks.rearM} m (y <= ${buildableMaxY} m)`,
    `Left setback ${setbacks.leftM} m (x >= ${buildableMinX} m)`,
    `Right setback ${setbacks.rightM} m (x <= ${buildableMaxX} m)`,
  ];
  if (outOfLot) {
    mappedConstraints.push(
      `Out-of-lot boundary overrun (L ${round4(outOfLotEdges.left)} m, R ${round4(outOfLotEdges.right)} m, F ${round4(outOfLotEdges.front)} m, Rear ${round4(outOfLotEdges.rear)} m)`,
    );
  }
  if (encroachments.front > 0) mappedConstraints.push(`Front encroachment ${round4(encroachments.front)} m`);
  if (encroachments.rear > 0) mappedConstraints.push(`Rear encroachment ${round4(encroachments.rear)} m`);
  if (encroachments.left > 0) mappedConstraints.push(`Left encroachment ${round4(encroachments.left)} m`);
  if (encroachments.right > 0) mappedConstraints.push(`Right encroachment ${round4(encroachments.right)} m`);

  return {
    buildableZone: {
      minX: buildableMinX,
      maxX: buildableMaxX,
      minY: buildableMinY,
      maxY: buildableMaxY,
      widthM: buildableWidthM,
      depthM: buildableDepthM,
      areaM2: buildableWidthM * buildableDepthM,
    },
    outOfLot,
    outOfLotEdges,
    encroachments,
    withinSetbacks,
    designSheetVisible: true,
    issueSheetVisible: true,
    mappedConstraints,
  };
}

// --- L-02: Grading and drainage design ---

export interface GradingCatchmentInput {
  readonly highPointM: number;
  readonly lowPointM: number;
  readonly runM: number;
  readonly minSlopePct: number;
  readonly catchmentAreaM2: number;
  readonly runoffCoeff: number;
  readonly intensityMmHr: number;
}

export interface GradingCatchmentResult {
  readonly elevationDropM: number;
  readonly slopePct: number;
  readonly pondingRisk: boolean;
  readonly peakRunoffLps: number;
  readonly peakRunoffM3s: number;
}

export function evaluateGradingAndCatchment(input: GradingCatchmentInput): GradingCatchmentResult {
  assertFiniteNumber(input.highPointM, "highPointM");
  assertFiniteNumber(input.lowPointM, "lowPointM");
  assertPositiveFinite(input.runM, "runM");
  assertNonNegativeFinite(input.minSlopePct, "minSlopePct");
  assertPositiveFinite(input.catchmentAreaM2, "catchmentAreaM2");
  assertFiniteNumber(input.runoffCoeff, "runoffCoeff");
  if (input.runoffCoeff <= 0 || input.runoffCoeff > 1) {
    throw new Error("runoffCoeff must be in (0, 1].");
  }
  assertNonNegativeFinite(input.intensityMmHr, "intensityMmHr");

  const elevationDropM = input.highPointM - input.lowPointM;
  const slopePct = (elevationDropM / input.runM) * 100;
  const pondingRisk = slopePct < input.minSlopePct;
  const peakRunoffLps = (input.runoffCoeff * input.intensityMmHr * input.catchmentAreaM2) / 3600;

  return {
    elevationDropM,
    slopePct,
    pondingRisk,
    peakRunoffLps,
    peakRunoffM3s: peakRunoffLps / 1000,
  };
}

// --- L-03: Cut/fill and earthworks ---

export interface GridCutFillResult {
  readonly rows: number;
  readonly cols: number;
  readonly cellAreaM2: number;
  readonly swellFactor: number;
  readonly cutVolumeM3: number;
  readonly fillVolumeM3: number;
  readonly netVolumeCheckM3: number;
  readonly bulkedCutHaulM3: number;
  readonly cutCellCount: number;
  readonly fillCellCount: number;
  readonly balancedCellCount: number;
}

export function calculateGridCutFill(
  existingZ: readonly (readonly number[])[],
  proposedZ: readonly (readonly number[])[],
  cellAreaM2: number,
  swellFactor = 1.2,
): GridCutFillResult {
  assertPositiveFinite(cellAreaM2, "cellAreaM2");
  assertFiniteNumber(swellFactor, "swellFactor");
  if (swellFactor < 1) {
    throw new Error("swellFactor must be >= 1.");
  }

  if (existingZ.length === 0 || proposedZ.length === 0) {
    throw new Error("existingZ and proposedZ grids must be non-empty.");
  }
  if (existingZ.length !== proposedZ.length) {
    throw new Error("existingZ and proposedZ must have identical row counts.");
  }

  const rows = existingZ.length;
  const cols = existingZ[0].length;
  if (cols === 0) {
    throw new Error("Grid rows must have at least 1 column.");
  }

  let cutVolumeM3 = 0;
  let fillVolumeM3 = 0;
  let sumDz = 0;
  let cutCellCount = 0;
  let fillCellCount = 0;
  let balancedCellCount = 0;

  for (let r = 0; r < rows; r += 1) {
    const eRow = existingZ[r];
    const pRow = proposedZ[r];
    if (eRow.length !== cols || pRow.length !== cols) {
      throw new Error(`Jagged grid row detected at row ${r}: expected ${cols} columns.`);
    }
    for (let c = 0; c < cols; c += 1) {
      const ez = eRow[c];
      const pz = pRow[c];
      assertFiniteNumber(ez, `existingZ[${r}][${c}]`);
      assertFiniteNumber(pz, `proposedZ[${r}][${c}]`);
      const dz = pz - ez;
      sumDz += dz;
      if (dz < 0) {
        cutVolumeM3 += -dz * cellAreaM2;
        cutCellCount += 1;
      } else if (dz > 0) {
        fillVolumeM3 += dz * cellAreaM2;
        fillCellCount += 1;
      } else {
        balancedCellCount += 1;
      }
    }
  }

  const netVolumeCheckM3 = sumDz * cellAreaM2;
  const tolerance = Math.max(1e-6, 1e-9 * (fillVolumeM3 + cutVolumeM3));
  if (Math.abs(fillVolumeM3 - cutVolumeM3 - netVolumeCheckM3) > tolerance) {
    throw new Error("Cut/fill volume conservation check exceeded tolerance.");
  }

  return {
    rows,
    cols,
    cellAreaM2,
    swellFactor,
    cutVolumeM3,
    fillVolumeM3,
    netVolumeCheckM3,
    bulkedCutHaulM3: cutVolumeM3 * swellFactor,
    cutCellCount,
    fillCellCount,
    balancedCellCount,
  };
}

// --- L-04: Planting and species schedules ---

export interface PlantingZoneInput {
  readonly zoneId: string;
  readonly areaM2: number;
  readonly speciesCode: string;
  readonly botanicalName: string;
  readonly spacingM: number;
  readonly layout: "square" | "triangular";
  readonly matureHeightM: number;
  readonly stockSize: string;
}

export interface PlantingZoneResult extends PlantingZoneInput {
  readonly count: number;
}

export interface PlantingScheduleRow {
  readonly speciesCode: string;
  readonly botanicalName: string;
  readonly matureHeightM: number;
  readonly stockSize: string;
  readonly totalAreaM2: number;
  readonly totalCount: number;
}

export interface PlantingScheduleSummary {
  readonly zones: readonly PlantingZoneResult[];
  readonly schedule: readonly PlantingScheduleRow[];
  readonly totalZoneCount: number;
  readonly totalScheduleCount: number;
}

export function calculatePlantingSchedule(zones: readonly PlantingZoneInput[]): PlantingScheduleSummary {
  const seenZoneIds = new Set<string>();
  const speciesMetadata = new Map<string, { botanicalName: string; matureHeightM: number }>();
  const rollup = new Map<
    string,
    {
      speciesCode: string;
      botanicalName: string;
      matureHeightM: number;
      stockSize: string;
      totalAreaM2: number;
      totalCount: number;
    }
  >();

  const zoneResults: PlantingZoneResult[] = [];
  let totalZoneCount = 0;

  for (const z of zones) {
    const zoneId = assertNonEmptyString(z.zoneId, "zoneId");
    if (seenZoneIds.has(zoneId)) {
      throw new Error(`Duplicate zoneId "${zoneId}" in planting schedule.`);
    }
    seenZoneIds.add(zoneId);

    const speciesCode = assertNonEmptyString(z.speciesCode, `speciesCode for ${zoneId}`);
    const botanicalName = assertNonEmptyString(z.botanicalName, `botanicalName for ${zoneId}`);
    const stockSize = assertNonEmptyString(z.stockSize, `stockSize for ${zoneId}`);
    assertPositiveFinite(z.areaM2, `areaM2 for ${zoneId}`);
    assertPositiveFinite(z.spacingM, `spacingM for ${zoneId}`);
    assertPositiveFinite(z.matureHeightM, `matureHeightM for ${zoneId}`);

    const prevMeta = speciesMetadata.get(speciesCode);
    if (prevMeta) {
      if (prevMeta.botanicalName !== botanicalName || prevMeta.matureHeightM !== z.matureHeightM) {
        throw new Error(
          `Conflicting species metadata for "${speciesCode}": expected ${prevMeta.botanicalName} (${prevMeta.matureHeightM} m).`,
        );
      }
    } else {
      speciesMetadata.set(speciesCode, { botanicalName, matureHeightM: z.matureHeightM });
    }

    const cellAreaM2 =
      z.layout === "square" ? z.spacingM ** 2 : (Math.sqrt(3) / 2) * z.spacingM ** 2;
    const count = Math.ceil(z.areaM2 / cellAreaM2);
    totalZoneCount += count;

    zoneResults.push({
      ...z,
      zoneId,
      speciesCode,
      botanicalName,
      stockSize,
      count,
    });

    const key = `${speciesCode}\0${stockSize}`;
    const existingRow = rollup.get(key);
    if (existingRow) {
      existingRow.totalAreaM2 += z.areaM2;
      existingRow.totalCount += count;
    } else {
      rollup.set(key, {
        speciesCode,
        botanicalName,
        matureHeightM: z.matureHeightM,
        stockSize,
        totalAreaM2: z.areaM2,
        totalCount: count,
      });
    }
  }

  const schedule = [...rollup.values()];
  const totalScheduleCount = schedule.reduce((acc, row) => acc + row.totalCount, 0);
  if (totalScheduleCount !== totalZoneCount) {
    throw new Error("Planting schedule rollup mismatch against zone counts.");
  }

  return {
    zones: zoneResults,
    schedule,
    totalZoneCount,
    totalScheduleCount,
  };
}

// --- L-05: Irrigation networks ---

export interface IrrigationZoneInput {
  readonly zoneId: string;
  readonly areaM2: number;
  readonly emitterCount: number;
  readonly emitterFlowLph: number;
  readonly supplyKpa: number;
  readonly frictionLossKpa: number;
  readonly staticHeadKpa: number;
  readonly minOperatingKpa: number;
}

export interface IrrigationZoneResult extends IrrigationZoneInput {
  readonly flowLpm: number;
  readonly precipMmHr: number;
  readonly residualKpa: number;
  readonly pressureAdequate: boolean;
}

export interface IrrigationNetworkEvaluation {
  readonly zones: readonly IrrigationZoneResult[];
  readonly totalFlowLpm: number;
  readonly mainlineCapacityLpm: number;
  readonly withinMainlineCapacity: boolean;
  readonly allZonesPressureAdequate: boolean;
}

export function evaluateIrrigationNetwork(
  zones: readonly IrrigationZoneInput[],
  mainlineCapacityLpm: number,
): IrrigationNetworkEvaluation {
  assertPositiveFinite(mainlineCapacityLpm, "mainlineCapacityLpm");
  const seenIds = new Set<string>();
  const results: IrrigationZoneResult[] = [];
  let totalFlowLpm = 0;

  for (const z of zones) {
    const zoneId = assertNonEmptyString(z.zoneId, "zoneId");
    if (seenIds.has(zoneId)) {
      throw new Error(`Duplicate zoneId "${zoneId}" in irrigation network.`);
    }
    seenIds.add(zoneId);

    assertPositiveFinite(z.areaM2, `areaM2 for ${zoneId}`);
    if (!Number.isSafeInteger(z.emitterCount) || z.emitterCount < 1) {
      throw new Error(`emitterCount for ${zoneId} must be an integer >= 1.`);
    }
    assertPositiveFinite(z.emitterFlowLph, `emitterFlowLph for ${zoneId}`);
    assertNonNegativeFinite(z.supplyKpa, `supplyKpa for ${zoneId}`);
    assertNonNegativeFinite(z.frictionLossKpa, `frictionLossKpa for ${zoneId}`);
    assertNonNegativeFinite(z.staticHeadKpa, `staticHeadKpa for ${zoneId}`);
    assertNonNegativeFinite(z.minOperatingKpa, `minOperatingKpa for ${zoneId}`);

    const totalZoneLph = z.emitterCount * z.emitterFlowLph;
    const flowLpm = totalZoneLph / 60;
    const precipMmHr = totalZoneLph / z.areaM2;
    const residualKpa = z.supplyKpa - z.frictionLossKpa - z.staticHeadKpa;
    const pressureAdequate = residualKpa >= z.minOperatingKpa;
    totalFlowLpm += flowLpm;

    results.push({
      ...z,
      zoneId,
      flowLpm,
      precipMmHr,
      residualKpa,
      pressureAdequate,
    });
  }

  return {
    zones: results,
    totalFlowLpm,
    mainlineCapacityLpm,
    withinMainlineCapacity: totalFlowLpm <= mainlineCapacityLpm,
    allZonesPressureAdequate: results.every((r) => r.pressureAdequate),
  };
}

// --- L-06: Hardscape and paving patterns ---

export interface HardscapePavingInput {
  readonly zoneWidthM: number;
  readonly zoneLengthM: number;
  readonly paverWidthMm: number;
  readonly paverLengthMm: number;
  readonly jointMm: number;
  readonly pattern: "stack" | "running";
}

export interface HardscapePavingResult {
  readonly pattern: "stack" | "running";
  readonly zoneWidthMm: number;
  readonly zoneLengthMm: number;
  readonly pitchXMm: number;
  readonly pitchYMm: number;
  readonly rows: number;
  readonly fullPavers: number;
  readonly cutPavers: number;
  readonly totalPavers: number;
  readonly zoneAreaM2: number;
  readonly netAreaM2: number;
  readonly grossPaverAreaM2: number;
}

export function calculateHardscapePaving(input: HardscapePavingInput): HardscapePavingResult {
  assertPositiveFinite(input.zoneWidthM, "zoneWidthM");
  assertPositiveFinite(input.zoneLengthM, "zoneLengthM");
  assertPositiveFinite(input.paverWidthMm, "paverWidthMm");
  assertPositiveFinite(input.paverLengthMm, "paverLengthMm");
  assertNonNegativeFinite(input.jointMm, "jointMm");

  const zoneWidthMm = Math.round(input.zoneWidthM * 1000);
  const zoneLengthMm = Math.round(input.zoneLengthM * 1000);
  const paverWidthMm = Math.round(input.paverWidthMm);
  const paverLengthMm = Math.round(input.paverLengthMm);
  const jointMm = Math.round(input.jointMm);

  if (zoneWidthMm <= 0 || zoneLengthMm <= 0 || paverWidthMm <= 0 || paverLengthMm <= 0 || jointMm < 0) {
    throw new Error("Rounded millimetre dimensions must remain positive (and jointMm >= 0).");
  }

  const pitchXMm = paverWidthMm + jointMm;
  const pitchYMm = paverLengthMm + jointMm;
  const halfPitchX = Math.round(pitchXMm / 2);

  let rows = 0;
  let fullPavers = 0;
  let cutPavers = 0;
  let netAreaMm2 = 0;

  for (let yStart = 0; yStart < zoneLengthMm; yStart += pitchYMm) {
    const rowIndex = rows;
    rows += 1;
    const yEnd = Math.min(zoneLengthMm, yStart + paverLengthMm);
    const pieceL = yEnd - yStart;
    if (pieceL <= 0) continue;
    const trimmedY = yStart + paverLengthMm > zoneLengthMm;

    const isOddRunning = input.pattern === "running" && rowIndex % 2 === 1;
    const initialX = isOddRunning ? halfPitchX - pitchXMm : 0;

    for (let xStart = initialX; xStart < zoneWidthMm; xStart += pitchXMm) {
      const xClipStart = Math.max(0, xStart);
      const xClipEnd = Math.min(zoneWidthMm, xStart + paverWidthMm);
      const pieceW = xClipEnd - xClipStart;
      if (pieceW <= 0) continue;

      const trimmedX = xStart < 0 || xStart + paverWidthMm > zoneWidthMm;
      if (!trimmedX && !trimmedY && pieceW === paverWidthMm && pieceL === paverLengthMm) {
        fullPavers += 1;
      } else {
        cutPavers += 1;
      }
      netAreaMm2 += pieceW * pieceL;
    }
  }

  const totalPavers = fullPavers + cutPavers;
  const singlePaverAreaMm2 = paverWidthMm * paverLengthMm;

  return {
    pattern: input.pattern,
    zoneWidthMm,
    zoneLengthMm,
    pitchXMm,
    pitchYMm,
    rows,
    fullPavers,
    cutPavers,
    totalPavers,
    zoneAreaM2: (zoneWidthMm * zoneLengthMm) / 1e6,
    netAreaM2: netAreaMm2 / 1e6,
    grossPaverAreaM2: (totalPavers * singlePaverAreaMm2) / 1e6,
  };
}

// --- L-07: Retaining walls and terraces ---

export interface RetainingWallInput {
  readonly wallId: string;
  readonly lengthM: number;
  readonly baseElevationM: number;
  readonly topElevationM: number;
  readonly stemThicknessM: number;
  readonly footingWidthM: number;
  readonly footingDepthM: number;
}

export interface Point2D {
  readonly xM: number;
  readonly zM: number;
}

export interface RetainingWallQuantities {
  readonly wallId: string;
  readonly lengthM: number;
  readonly baseElevationM: number;
  readonly topElevationM: number;
  readonly retainedHeightM: number;
  readonly faceAreaM2: number;
  readonly stemVolumeM3: number;
  readonly footingVolumeM3: number;
  readonly totalConcreteVolumeM3: number;
  readonly sectionProfile: {
    readonly footingBottomElevationM: number;
    readonly footingPolygon: readonly Point2D[];
    readonly stemPolygon: readonly Point2D[];
  };
}

export function calculateRetainingWallQuantities(wall: RetainingWallInput): RetainingWallQuantities {
  const wallId = assertNonEmptyString(wall.wallId, "wallId");
  assertPositiveFinite(wall.lengthM, "lengthM");
  assertFiniteNumber(wall.baseElevationM, "baseElevationM");
  assertFiniteNumber(wall.topElevationM, "topElevationM");
  if (wall.topElevationM <= wall.baseElevationM) {
    throw new Error("topElevationM must be strictly greater than baseElevationM.");
  }
  assertPositiveFinite(wall.stemThicknessM, "stemThicknessM");
  assertPositiveFinite(wall.footingWidthM, "footingWidthM");
  assertPositiveFinite(wall.footingDepthM, "footingDepthM");

  const retainedHeightM = wall.topElevationM - wall.baseElevationM;
  const faceAreaM2 = wall.lengthM * retainedHeightM;
  const stemVolumeM3 = faceAreaM2 * wall.stemThicknessM;
  const footingVolumeM3 = wall.lengthM * wall.footingWidthM * wall.footingDepthM;
  const footingBottomElevationM = wall.baseElevationM - wall.footingDepthM;

  const toeOffsetM = Math.max(0, (wall.footingWidthM - wall.stemThicknessM) / 3);
  const stemX0 = toeOffsetM;
  const stemX1 = stemX0 + wall.stemThicknessM;

  return {
    wallId,
    lengthM: wall.lengthM,
    baseElevationM: wall.baseElevationM,
    topElevationM: wall.topElevationM,
    retainedHeightM,
    faceAreaM2,
    stemVolumeM3,
    footingVolumeM3,
    totalConcreteVolumeM3: stemVolumeM3 + footingVolumeM3,
    sectionProfile: {
      footingBottomElevationM,
      footingPolygon: [
        { xM: 0, zM: footingBottomElevationM },
        { xM: wall.footingWidthM, zM: footingBottomElevationM },
        { xM: wall.footingWidthM, zM: wall.baseElevationM },
        { xM: 0, zM: wall.baseElevationM },
      ],
      stemPolygon: [
        { xM: stemX0, zM: wall.baseElevationM },
        { xM: stemX1, zM: wall.baseElevationM },
        { xM: stemX1, zM: wall.topElevationM },
        { xM: stemX0, zM: wall.topElevationM },
      ],
    },
  };
}

// --- L-08: Accessible paths and ramps ---

export type AccessibleCriteriaId =
  | "AS-1428.1-2021-AU"
  | "NZS-4121-2001-NZ"
  | "ISO-21542-2021-INT";

export interface AccessiblePathSegmentInput {
  readonly segmentId: string;
  readonly kind: "ramp" | "walkway" | "landing";
  readonly runM: number;
  readonly riseM: number;
  readonly clearWidthMm: number;
  readonly landingLengthMm: number;
}

export interface AccessiblePathEvaluation {
  readonly segmentId: string;
  readonly kind: "ramp" | "walkway" | "landing";
  readonly criteriaId: AccessibleCriteriaId;
  readonly slopeRatio: number | null;
  readonly slopePct: number;
  readonly withinSelectedCriteria: boolean;
  readonly findings: readonly string[];
  readonly basisNote: string;
}

export function evaluateAccessiblePathSegment(
  seg: AccessiblePathSegmentInput,
  criteriaId: AccessibleCriteriaId = "AS-1428.1-2021-AU",
): AccessiblePathEvaluation {
  const segmentId = assertNonEmptyString(seg.segmentId, "segmentId");
  assertPositiveFinite(seg.runM, "runM");
  assertNonNegativeFinite(seg.riseM, "riseM");
  assertPositiveFinite(seg.clearWidthMm, "clearWidthMm");
  assertNonNegativeFinite(seg.landingLengthMm, "landingLengthMm");

  const slopeRatio = seg.riseM > 0 ? seg.runM / seg.riseM : null;
  const slopePct = (seg.riseM / seg.runM) * 100;
  const findings: string[] = [];

  const isAu = criteriaId === "AS-1428.1-2021-AU";
  const isNz = criteriaId === "NZS-4121-2001-NZ";
  const minClearWidthMm = isAu ? 1000 : 1200;
  const minLandingLengthMm = isAu || isNz ? 1200 : 1500;
  const maxRampDenom = isAu ? 14 : 12;
  const maxFlightRiseM = 0.75;
  const maxWalkwayDenom = 20;
  const maxLandingDenom = 50;

  if (seg.clearWidthMm < minClearWidthMm) {
    findings.push(`Clear width ${seg.clearWidthMm} mm is below ${minClearWidthMm} mm threshold.`);
  }

  if (seg.kind === "ramp") {
    if (seg.riseM * maxRampDenom > seg.runM + 1e-9) {
      findings.push(
        `Ramp slope 1:${slopeRatio !== null ? round2(slopeRatio) : "flat"} (${round2(slopePct)}%) is steeper than 1:${maxRampDenom}.`,
      );
    }
    if (seg.riseM > maxFlightRiseM) {
      findings.push(`Single-flight ramp rise ${seg.riseM} m exceeds ${maxFlightRiseM} m limit.`);
    }
  } else if (seg.kind === "walkway") {
    if (seg.riseM * maxWalkwayDenom > seg.runM + 1e-9) {
      findings.push(
        `Walkway slope 1:${slopeRatio !== null ? round2(slopeRatio) : "flat"} (${round2(slopePct)}%) is steeper than 1:${maxWalkwayDenom}.`,
      );
    }
  } else {
    if (seg.riseM * maxLandingDenom > seg.runM + 1e-9) {
      findings.push(
        `Landing slope 1:${slopeRatio !== null ? round2(slopeRatio) : "flat"} (${round2(slopePct)}%) is steeper than 1:${maxLandingDenom}.`,
      );
    }
    if (seg.landingLengthMm < minLandingLengthMm) {
      findings.push(`Landing length ${seg.landingLengthMm} mm is below ${minLandingLengthMm} mm threshold.`);
    }
  }

  const basisNote = isAu
    ? "Draft geometry check referencing AS 1428.1:2021 (Australia); requires qualified access review."
    : isNz
      ? "Draft geometry check referencing NZS 4121:2001 and NZBC D1/AS1 (New Zealand); requires qualified access and BCA review."
      : "Draft geometry check referencing ISO 21542:2021 (international); requires qualified access review.";

  return {
    segmentId,
    kind: seg.kind,
    criteriaId,
    slopeRatio,
    slopePct,
    withinSelectedCriteria: findings.length === 0,
    findings,
    basisNote,
  };
}

// --- L-09: Street furniture and lighting ---

export type StreetFurnitureKind = "bench" | "bollard" | "luminaire" | "bin";

export interface PlacedStreetFurniture {
  readonly instanceId: string;
  readonly code: string;
  readonly kind: StreetFurnitureKind;
  readonly xM: number;
  readonly yM: number;
  readonly wattageW: number;
}

export interface StreetFurnitureReconciliation {
  readonly placedCount: number;
  readonly scheduledCount: number;
  readonly unscheduledPlacedIds: readonly string[];
  readonly missingPlacedIds: readonly string[];
  readonly reconciled: boolean;
  readonly totalLuminaireWatts: number;
  readonly countsByKind: Readonly<Record<StreetFurnitureKind, number>>;
}

export function reconcileStreetFurnitureSchedule(
  placed: readonly PlacedStreetFurniture[],
  scheduledIds: readonly string[],
): StreetFurnitureReconciliation {
  const placedMap = new Map<string, PlacedStreetFurniture>();
  const countsByKind: Record<StreetFurnitureKind, number> = {
    bench: 0,
    bollard: 0,
    luminaire: 0,
    bin: 0,
  };
  let totalLuminaireWatts = 0;

  for (const item of placed) {
    const instanceId = assertNonEmptyString(item.instanceId, "placed.instanceId");
    assertNonEmptyString(item.code, `code for ${instanceId}`);
    if (placedMap.has(instanceId)) {
      throw new Error(`Duplicate placed instanceId "${instanceId}".`);
    }
    assertFiniteNumber(item.xM, `xM for ${instanceId}`);
    assertFiniteNumber(item.yM, `yM for ${instanceId}`);
    assertNonNegativeFinite(item.wattageW, `wattageW for ${instanceId}`);

    placedMap.set(instanceId, item);
    countsByKind[item.kind] += 1;
    if (item.kind === "luminaire") {
      totalLuminaireWatts += item.wattageW;
    }
  }

  const scheduledSet = new Set<string>();
  const cleanScheduledIds: string[] = [];
  for (const rawId of scheduledIds) {
    const id = assertNonEmptyString(rawId, "scheduledIds entry");
    if (scheduledSet.has(id)) {
      throw new Error(`Duplicate scheduledId "${id}".`);
    }
    scheduledSet.add(id);
    cleanScheduledIds.push(id);
  }

  const unscheduledPlacedIds = [...placedMap.keys()].filter((id) => !scheduledSet.has(id));
  const missingPlacedIds = cleanScheduledIds.filter((id) => !placedMap.has(id));

  return {
    placedCount: placedMap.size,
    scheduledCount: cleanScheduledIds.length,
    unscheduledPlacedIds,
    missingPlacedIds,
    reconciled: unscheduledPlacedIds.length === 0 && missingPlacedIds.length === 0,
    totalLuminaireWatts,
    countsByKind,
  };
}

// --- L-10: Arboriculture and tree protection ---

export interface TreeDecisionEntry {
  readonly date: string;
  readonly decision: string;
  readonly arborist: string;
}

export interface SurveyedTreeInput {
  readonly treeId: string;
  readonly species: string;
  readonly dbhMm: number;
  readonly rootPlateRadiusM: number;
  readonly condition: "good" | "fair" | "poor" | "dead";
  readonly decisionHistory: readonly TreeDecisionEntry[];
}

export interface TreeProtectionEvaluation {
  readonly treeId: string;
  readonly species: string;
  readonly dbhMm: number;
  readonly rootPlateRadiusM: number;
  readonly condition: "good" | "fair" | "poor" | "dead";
  readonly tpzRadiusM: number;
  readonly tpzAreaM2: number;
  readonly nearestWorksDistanceM: number;
  readonly encroached: boolean;
  readonly encroachmentM: number;
  readonly rootPlateEncroached: boolean;
  readonly decisionHistory: readonly TreeDecisionEntry[];
  readonly basisNote: string;
}

export function evaluateTreeProtectionZone(
  tree: SurveyedTreeInput,
  nearestWorksDistanceM: number,
): TreeProtectionEvaluation {
  const treeId = assertNonEmptyString(tree.treeId, "treeId");
  const species = assertNonEmptyString(tree.species, "species");
  assertPositiveFinite(tree.dbhMm, "dbhMm");
  assertNonNegativeFinite(tree.rootPlateRadiusM, "rootPlateRadiusM");
  assertNonNegativeFinite(nearestWorksDistanceM, "nearestWorksDistanceM");

  const history = tree.decisionHistory.map((entry, idx) => ({
    date: assertNonEmptyString(entry.date, `decisionHistory[${idx}].date`),
    decision: assertNonEmptyString(entry.decision, `decisionHistory[${idx}].decision`),
    arborist: assertNonEmptyString(entry.arborist, `decisionHistory[${idx}].arborist`),
  }));

  // TPZ radius per AS 4970:2009 (Australia): 12 x DBH, bounded to [2.0 m, 15.0 m].
  const tpzRadiusM = Math.max(2.0, Math.min(15.0, (tree.dbhMm / 1000) * 12));
  const tpzAreaM2 = Math.PI * tpzRadiusM ** 2;
  const encroached = nearestWorksDistanceM < tpzRadiusM;

  return {
    treeId,
    species,
    dbhMm: tree.dbhMm,
    rootPlateRadiusM: tree.rootPlateRadiusM,
    condition: tree.condition,
    tpzRadiusM,
    tpzAreaM2,
    nearestWorksDistanceM,
    encroached,
    encroachmentM: Math.max(0, tpzRadiusM - nearestWorksDistanceM),
    rootPlateEncroached: nearestWorksDistanceM < tree.rootPlateRadiusM,
    decisionHistory: history,
    basisNote: "Draft TPZ calculation referencing AS 4970:2009 (Australia); requires project arborist review.",
  };
}

// --- L-11: Erosion, sediment and water-sensitive design ---

export type ErosionStage = "clearing-bulk-earthworks" | "stabilised-landscape";

export interface SedimentWsudInput {
  readonly catchmentHa: number;
  readonly imperviousFraction: number;
  readonly designRainfallMm: number;
  readonly runoffCoeff: number;
  readonly stage: ErosionStage;
  readonly wsudBioAreaPctOfImpervious: number;
}

export interface SedimentWsudResult {
  readonly stage: ErosionStage;
  readonly catchmentHa: number;
  readonly imperviousAreaM2: number;
  readonly basinVolumeM3: number;
  readonly wsudBioretentionM2: number;
  readonly treatmentAssumptions: {
    readonly stage: ErosionStage;
    readonly designRainfallMm: number;
    readonly runoffCoeff: number;
    readonly imperviousFraction: number;
    readonly wsudBioAreaPctOfImpervious: number;
    readonly summary: string;
  };
}

export function sizeSedimentAndWsud(input: SedimentWsudInput): SedimentWsudResult {
  assertPositiveFinite(input.catchmentHa, "catchmentHa");
  assertFiniteNumber(input.imperviousFraction, "imperviousFraction");
  if (input.imperviousFraction < 0 || input.imperviousFraction > 1) {
    throw new Error("imperviousFraction must be in [0, 1].");
  }
  assertPositiveFinite(input.designRainfallMm, "designRainfallMm");
  assertFiniteNumber(input.runoffCoeff, "runoffCoeff");
  if (input.runoffCoeff <= 0 || input.runoffCoeff > 1) {
    throw new Error("runoffCoeff must be in (0, 1].");
  }
  assertNonNegativeFinite(input.wsudBioAreaPctOfImpervious, "wsudBioAreaPctOfImpervious");

  const basinVolumeM3 = 10 * input.catchmentHa * input.designRainfallMm * input.runoffCoeff;
  const imperviousAreaM2 = input.catchmentHa * 10000 * input.imperviousFraction;
  const wsudBioretentionM2 = imperviousAreaM2 * (input.wsudBioAreaPctOfImpervious / 100);

  return {
    stage: input.stage,
    catchmentHa: input.catchmentHa,
    imperviousAreaM2,
    basinVolumeM3,
    wsudBioretentionM2,
    treatmentAssumptions: {
      stage: input.stage,
      designRainfallMm: input.designRainfallMm,
      runoffCoeff: input.runoffCoeff,
      imperviousFraction: input.imperviousFraction,
      wsudBioAreaPctOfImpervious: input.wsudBioAreaPctOfImpervious,
      summary: `Stage=${input.stage}; P=${input.designRainfallMm} mm; Cv=${input.runoffCoeff}; Imp=${round2(input.imperviousFraction * 100)}%; Bio=${input.wsudBioAreaPctOfImpervious}% of impervious area.`,
    },
  };
}

// --- L-12: Playgrounds, parks and sports facilities ---

export interface PlaygroundEquipmentInput {
  readonly equipmentId: string;
  readonly name: string;
  readonly freeHeightOfFallM: number;
  readonly requiredFallZoneM: number;
  readonly actualClearanceM: number;
  readonly inspectionIntervalDays: number;
}

export interface PlaygroundEquipmentAudit extends PlaygroundEquipmentInput {
  readonly clearanceDeficitM: number;
  readonly withinClearance: boolean;
}

export interface PlaygroundClearanceReport {
  readonly items: readonly PlaygroundEquipmentAudit[];
  readonly allWithinClearance: boolean;
  readonly deficitCount: number;
}

export function auditPlaygroundClearances(
  items: readonly PlaygroundEquipmentInput[],
): PlaygroundClearanceReport {
  const seenIds = new Set<string>();
  const audited: PlaygroundEquipmentAudit[] = [];

  for (const item of items) {
    const equipmentId = assertNonEmptyString(item.equipmentId, "equipmentId");
    const name = assertNonEmptyString(item.name, `name for ${equipmentId}`);
    if (seenIds.has(equipmentId)) {
      throw new Error(`Duplicate equipmentId "${equipmentId}" in playground audit.`);
    }
    seenIds.add(equipmentId);

    assertNonNegativeFinite(item.freeHeightOfFallM, `freeHeightOfFallM for ${equipmentId}`);
    assertNonNegativeFinite(item.requiredFallZoneM, `requiredFallZoneM for ${equipmentId}`);
    assertNonNegativeFinite(item.actualClearanceM, `actualClearanceM for ${equipmentId}`);
    if (!Number.isSafeInteger(item.inspectionIntervalDays) || item.inspectionIntervalDays < 1) {
      throw new Error(`inspectionIntervalDays for ${equipmentId} must be an integer >= 1.`);
    }

    const clearanceDeficitM = Math.max(0, item.requiredFallZoneM - item.actualClearanceM);
    const withinClearance = item.actualClearanceM >= item.requiredFallZoneM;

    audited.push({
      ...item,
      equipmentId,
      name,
      clearanceDeficitM,
      withinClearance,
    });
  }

  const deficitCount = audited.filter((a) => !a.withinClearance).length;
  return {
    items: audited,
    allWithinClearance: deficitCount === 0,
    deficitCount,
  };
}

// --- L-13: Habitat and biodiversity schedules ---

export interface HabitatPatchInput {
  readonly patchId: string;
  readonly vegetationCommunity: string;
  readonly areaHa: number;
  readonly conditionScore: number;
  readonly assessmentMethod: string;
}

export interface HabitatPatchResult extends HabitatPatchInput {
  readonly habitatHectares: number;
}

export interface HabitatScheduleResult {
  readonly patches: readonly HabitatPatchResult[];
  readonly totalAreaHa: number;
  readonly totalHabitatHectares: number;
  readonly weightedMeanCondition: number | null;
  readonly assessmentMethods: readonly string[];
}

export function calculateHabitatSchedule(
  patches: readonly HabitatPatchInput[],
): HabitatScheduleResult {
  const seenIds = new Set<string>();
  const results: HabitatPatchResult[] = [];
  const methods = new Set<string>();
  let totalAreaHa = 0;
  let totalHabitatHectares = 0;

  for (const p of patches) {
    const patchId = assertNonEmptyString(p.patchId, "patchId");
    if (seenIds.has(patchId)) {
      throw new Error(`Duplicate patchId "${patchId}" in habitat schedule.`);
    }
    seenIds.add(patchId);

    const vegetationCommunity = assertNonEmptyString(
      p.vegetationCommunity,
      `vegetationCommunity for ${patchId}`,
    );
    const assessmentMethod = assertNonEmptyString(p.assessmentMethod, `assessmentMethod for ${patchId}`);
    assertPositiveFinite(p.areaHa, `areaHa for ${patchId}`);
    assertFiniteNumber(p.conditionScore, `conditionScore for ${patchId}`);
    if (p.conditionScore < 0 || p.conditionScore > 1) {
      throw new Error(`conditionScore for ${patchId} must be in [0, 1].`);
    }

    const habitatHectares = p.areaHa * p.conditionScore;
    totalAreaHa += p.areaHa;
    totalHabitatHectares += habitatHectares;
    methods.add(assessmentMethod);

    results.push({
      ...p,
      patchId,
      vegetationCommunity,
      assessmentMethod,
      habitatHectares,
    });
  }

  return {
    patches: results,
    totalAreaHa,
    totalHabitatHectares,
    weightedMeanCondition: totalAreaHa > 0 ? totalHabitatHectares / totalAreaHa : null,
    assessmentMethods: [...methods],
  };
}

// --- L-14: Landscape maintenance handover ---

export type HandoverRecordKind =
  | "planting-establishment"
  | "irrigation-warranty"
  | "surface-warranty";

export interface LandscapeHandoverRecord {
  readonly recordId: string;
  readonly linkedAssetId: string;
  readonly kind: HandoverRecordKind;
  readonly warrantyMonths: number;
  readonly careSpec: string;
}

export interface LandscapeHandoverPackage {
  readonly installedAssetIds: readonly string[];
  readonly records: readonly LandscapeHandoverRecord[];
  readonly coveredAssetIds: readonly string[];
  readonly uncoveredAssetIds: readonly string[];
  readonly handoverComplete: boolean;
}

export function buildLandscapeHandoverPackage(
  installedAssetIds: readonly string[],
  records: readonly LandscapeHandoverRecord[],
): LandscapeHandoverPackage {
  const assetSet = new Set<string>();
  const cleanAssets: string[] = [];
  for (const rawId of installedAssetIds) {
    const id = assertNonEmptyString(rawId, "installedAssetIds entry");
    if (assetSet.has(id)) {
      throw new Error(`Duplicate installedAssetId "${id}" in handover package.`);
    }
    assetSet.add(id);
    cleanAssets.push(id);
  }

  const seenRecordIds = new Set<string>();
  const coveredSet = new Set<string>();
  const cleanRecords: LandscapeHandoverRecord[] = [];

  for (const rec of records) {
    const recordId = assertNonEmptyString(rec.recordId, "recordId");
    if (seenRecordIds.has(recordId)) {
      throw new Error(`Duplicate recordId "${recordId}" in handover package.`);
    }
    seenRecordIds.add(recordId);

    const linkedAssetId = assertNonEmptyString(rec.linkedAssetId, `linkedAssetId for ${recordId}`);
    if (!assetSet.has(linkedAssetId)) {
      throw new Error(`Orphaned handover record "${recordId}" references unknown asset "${linkedAssetId}".`);
    }

    if (!Number.isSafeInteger(rec.warrantyMonths) || rec.warrantyMonths < 0) {
      throw new Error(`warrantyMonths for ${recordId} must be a non-negative integer.`);
    }
    const careSpec = assertNonEmptyString(rec.careSpec, `careSpec for ${recordId}`);

    coveredSet.add(linkedAssetId);
    cleanRecords.push({
      ...rec,
      recordId,
      linkedAssetId,
      careSpec,
    });
  }

  const coveredAssetIds = cleanAssets.filter((id) => coveredSet.has(id));
  const uncoveredAssetIds = cleanAssets.filter((id) => !coveredSet.has(id));

  return {
    installedAssetIds: cleanAssets,
    records: cleanRecords,
    coveredAssetIds,
    uncoveredAssetIds,
    handoverComplete: uncoveredAssetIds.length === 0,
  };
}
