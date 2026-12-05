// Geospatial, surveying & reality capture engineering calculations (G-01..G-14).
// Deterministic draft models; requires registered surveyor review before field sign-off.

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function assertFiniteNumber(value: number, label: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
}

function assertNonEmptyText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must be non-empty.`);
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// G-01: CRS, datum and geoid management
// ---------------------------------------------------------------------------

export interface Helmert2DPoint {
  readonly eastingM: number;
  readonly northingM: number;
  readonly ellipsoidalHeightM: number;
}

export interface Helmert2DParams {
  readonly txM: number;
  readonly tyM: number;
  readonly scale: number;
  readonly rotationArcSec: number;
  readonly geoidUndulationM: number;
  readonly sourceCrs: string;
  readonly targetCrs: string;
  readonly toleranceM: number;
}

export interface SurveyControlExpectation {
  readonly expectedE: number;
  readonly expectedN: number;
  readonly expectedAHD: number;
}

export interface Helmert2DTransformResult {
  readonly sourceCrs: string;
  readonly targetCrs: string;
  readonly eastingM: number;
  readonly northingM: number;
  readonly orthometricHeightM: number;
  readonly toleranceM: number;
  readonly horizontalErrorM: number | null;
  readonly verticalErrorM: number | null;
  readonly withinTolerance: boolean | null;
}

export function transformHelmert2DAndGeoid(
  point: Helmert2DPoint,
  params: Helmert2DParams,
  checkControl?: SurveyControlExpectation,
): Helmert2DTransformResult {
  assertFiniteNumber(point.eastingM, "point.eastingM");
  assertFiniteNumber(point.northingM, "point.northingM");
  assertFiniteNumber(point.ellipsoidalHeightM, "point.ellipsoidalHeightM");
  assertFiniteNumber(params.txM, "params.txM");
  assertFiniteNumber(params.tyM, "params.tyM");
  assertFiniteNumber(params.scale, "params.scale");
  assertFiniteNumber(params.rotationArcSec, "params.rotationArcSec");
  assertFiniteNumber(params.geoidUndulationM, "params.geoidUndulationM");
  assertFiniteNumber(params.toleranceM, "params.toleranceM");

  if (params.scale <= 0) {
    throw new Error("params.scale must be > 0.");
  }
  if (params.toleranceM <= 0) {
    throw new Error("params.toleranceM must be > 0.");
  }
  const sourceCrs = assertNonEmptyText(params.sourceCrs, "params.sourceCrs");
  const targetCrs = assertNonEmptyText(params.targetCrs, "params.targetCrs");

  if (checkControl !== undefined) {
    assertFiniteNumber(checkControl.expectedE, "checkControl.expectedE");
    assertFiniteNumber(checkControl.expectedN, "checkControl.expectedN");
    assertFiniteNumber(checkControl.expectedAHD, "checkControl.expectedAHD");
  }

  const theta = (params.rotationArcSec / 3600) * (Math.PI / 180);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const eastingM = params.txM + params.scale * (point.eastingM * cosT - point.northingM * sinT);
  const northingM = params.tyM + params.scale * (point.eastingM * sinT + point.northingM * cosT);
  const orthometricHeightM = point.ellipsoidalHeightM - params.geoidUndulationM;

  if (checkControl === undefined) {
    return {
      sourceCrs,
      targetCrs,
      eastingM,
      northingM,
      orthometricHeightM,
      toleranceM: params.toleranceM,
      horizontalErrorM: null,
      verticalErrorM: null,
      withinTolerance: null,
    };
  }

  const horizontalErrorM = Math.hypot(eastingM - checkControl.expectedE, northingM - checkControl.expectedN);
  const verticalErrorM = Math.abs(orthometricHeightM - checkControl.expectedAHD);
  const withinTolerance = horizontalErrorM <= params.toleranceM && verticalErrorM <= params.toleranceM;

  return {
    sourceCrs,
    targetCrs,
    eastingM,
    northingM,
    orthometricHeightM,
    toleranceM: params.toleranceM,
    horizontalErrorM,
    verticalErrorM,
    withinTolerance,
  };
}

// ---------------------------------------------------------------------------
// G-02: Survey points and coding
// ---------------------------------------------------------------------------

export type SurveyLengthUnit = "m" | "mm";

export interface ImportedSurveyPoint {
  readonly pointId: string;
  readonly originalE: number;
  readonly originalN: number;
  readonly originalZ: number;
  readonly eastingM: number;
  readonly northingM: number;
  readonly elevationM: number;
  readonly code: string;
  readonly description: string;
  readonly declaredUnit: SurveyLengthUnit;
}

export interface SurveyPointImportResult {
  readonly declaredUnit: SurveyLengthUnit;
  readonly headerSkipped: boolean;
  readonly pointCount: number;
  readonly points: readonly ImportedSurveyPoint[];
}

function parseRfc4180CsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldQuoted = false;
  let atFieldStart = true;

  const normalized = csvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (atFieldStart && ch === '"') {
      inQuotes = true;
      fieldQuoted = true;
      atFieldStart = false;
      continue;
    }

    if (fieldQuoted && ch !== "," && ch !== "\n") {
      throw new Error("Unexpected character after closing CSV quote.");
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      fieldQuoted = false;
      atFieldStart = true;
      continue;
    }

    if (ch === "\n") {
      row.push(field);
      if (row.some((cell) => cell.trim() !== "") || row.length > 1) {
        rows.push(row);
      }
      row = [];
      field = "";
      fieldQuoted = false;
      atFieldStart = true;
      continue;
    }

    if (ch === '"') {
      throw new Error("Unexpected quote inside unquoted CSV field.");
    }

    field += ch;
    atFieldStart = false;
  }

  if (inQuotes) {
    throw new Error("Unterminated quoted field in CSV input.");
  }

  if (!atFieldStart || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "") || row.length > 1) {
      rows.push(row);
    }
  }

  return rows;
}

function parseStrictCoordinate(raw: string, fieldName: string, rowNumber: number): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Row ${rowNumber}: coordinate "${fieldName}" cannot be blank.`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new Error(`Row ${rowNumber}: coordinate "${fieldName}" (${raw}) must be finite.`);
  }
  return num;
}

export function importSurveyPointsCsv(
  csvText: string,
  declaredUnit: SurveyLengthUnit = "m",
): SurveyPointImportResult {
  if (declaredUnit !== "m" && declaredUnit !== "mm") {
    throw new Error(`Unsupported declaredUnit "${declaredUnit}"; expected "m" or "mm".`);
  }

  const rows = parseRfc4180CsvRows(csvText);
  if (rows.length === 0) {
    throw new Error("Survey point CSV input is empty.");
  }

  const firstCellLower = rows[0][0].trim().toLowerCase();
  const headerSkipped = firstCellLower === "pointid" || firstCellLower === "id";
  const dataRows = headerSkipped ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    throw new Error("Survey point CSV contains a header only and no data rows.");
  }

  const scaleToMeters = declaredUnit === "mm" ? 0.001 : 1;
  const seenIds = new Set<string>();
  const points: ImportedSurveyPoint[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = i + (headerSkipped ? 2 : 1);
    if (row.length < 5 || row.length > 6) {
      throw new Error(`Row ${rowNumber}: expected 5 or 6 CSV columns (pointId, E, N, Z, code[, description]).`);
    }

    const pointId = assertNonEmptyText(row[0], `Row ${rowNumber} pointId`);
    if (seenIds.has(pointId)) {
      throw new Error(`Duplicate survey pointId "${pointId}" at row ${rowNumber}.`);
    }
    seenIds.add(pointId);

    const originalE = parseStrictCoordinate(row[1], "easting", rowNumber);
    const originalN = parseStrictCoordinate(row[2], "northing", rowNumber);
    const originalZ = parseStrictCoordinate(row[3], "elevation", rowNumber);
    const code = assertNonEmptyText(row[4], `Row ${rowNumber} code`);
    const description = row.length === 6 ? row[5] : "";

    points.push({
      pointId,
      originalE,
      originalN,
      originalZ,
      eastingM: originalE * scaleToMeters,
      northingM: originalN * scaleToMeters,
      elevationM: originalZ * scaleToMeters,
      code,
      description,
      declaredUnit,
    });
  }

  return {
    declaredUnit,
    headerSkipped,
    pointCount: points.length,
    points,
  };
}

// ---------------------------------------------------------------------------
// G-03: Traverses and network adjustment
// ---------------------------------------------------------------------------

export interface TraverseStationCoord {
  readonly e: number;
  readonly n: number;
}

export interface TraverseLegInput {
  readonly stationId: string;
  readonly bearingDeg: number;
  readonly distanceM: number;
}

export interface AdjustedTraverseLeg {
  readonly stationId: string;
  readonly bearingDeg: number;
  readonly distanceM: number;
  readonly rawDepartureE_M: number;
  readonly rawLatitudeN_M: number;
  readonly correctionE_M: number;
  readonly correctionN_M: number;
  readonly adjustedDepartureE_M: number;
  readonly adjustedLatitudeN_M: number;
  readonly adjustedStationE_M: number;
  readonly adjustedStationN_M: number;
}

export interface BowditchTraverseResult {
  readonly totalDistanceM: number;
  readonly rawEnd: TraverseStationCoord;
  readonly misclosureE_M: number;
  readonly misclosureN_M: number;
  readonly misclosureM: number;
  readonly precisionRatio: number;
  readonly adjustedEnd: TraverseStationCoord;
  readonly closureErrorAfterAdjustmentM: number;
  readonly legs: readonly AdjustedTraverseLeg[];
}

export function adjustClosedTraverseBowditch(
  start: TraverseStationCoord,
  closingControl: TraverseStationCoord,
  legs: readonly TraverseLegInput[],
): BowditchTraverseResult {
  assertFiniteNumber(start.e, "start.e");
  assertFiniteNumber(start.n, "start.n");
  assertFiniteNumber(closingControl.e, "closingControl.e");
  assertFiniteNumber(closingControl.n, "closingControl.n");

  if (legs.length < 2) {
    throw new Error("Traverse adjustment requires at least 2 legs.");
  }

  let totalDistanceM = 0;
  let sumRawDE = 0;
  let sumRawDN = 0;
  const rawLegs: { stationId: string; bearingDeg: number; distanceM: number; dE: number; dN: number }[] = [];

  for (let i = 0; i < legs.length; i += 1) {
    const leg = legs[i];
    const stationId = assertNonEmptyText(leg.stationId, `legs[${i}].stationId`);
    assertFiniteNumber(leg.bearingDeg, `legs[${i}].bearingDeg`);
    assertFiniteNumber(leg.distanceM, `legs[${i}].distanceM`);
    if (leg.bearingDeg < 0 || leg.bearingDeg >= 360) {
      throw new Error(`legs[${i}].bearingDeg must be in [0, 360).`);
    }
    if (leg.distanceM <= 0) {
      throw new Error(`legs[${i}].distanceM must be > 0.`);
    }

    const rad = (leg.bearingDeg * Math.PI) / 180;
    const dE = leg.distanceM * Math.sin(rad);
    const dN = leg.distanceM * Math.cos(rad);
    totalDistanceM += leg.distanceM;
    sumRawDE += dE;
    sumRawDN += dN;
    rawLegs.push({ stationId, bearingDeg: leg.bearingDeg, distanceM: leg.distanceM, dE, dN });
  }

  const rawE = start.e + sumRawDE;
  const rawN = start.n + sumRawDN;
  const misclosureE_M = (start.e - closingControl.e) + sumRawDE;
  const misclosureN_M = (start.n - closingControl.n) + sumRawDN;
  const misclosureM = Math.hypot(misclosureE_M, misclosureN_M);
  const precisionRatio = misclosureM > 0 ? totalDistanceM / misclosureM : Infinity;

  let sumAdjDE = 0;
  let sumAdjDN = 0;
  const adjustedLegs: AdjustedTraverseLeg[] = [];

  for (const leg of rawLegs) {
    const weight = leg.distanceM / totalDistanceM;
    const correctionE_M = -misclosureE_M * weight;
    const correctionN_M = -misclosureN_M * weight;
    const adjustedDepartureE_M = leg.dE + correctionE_M;
    const adjustedLatitudeN_M = leg.dN + correctionN_M;
    sumAdjDE += adjustedDepartureE_M;
    sumAdjDN += adjustedLatitudeN_M;
    const adjE = start.e + sumAdjDE;
    const adjN = start.n + sumAdjDN;

    adjustedLegs.push({
      stationId: leg.stationId,
      bearingDeg: leg.bearingDeg,
      distanceM: leg.distanceM,
      rawDepartureE_M: leg.dE,
      rawLatitudeN_M: leg.dN,
      correctionE_M,
      correctionN_M,
      adjustedDepartureE_M,
      adjustedLatitudeN_M,
      adjustedStationE_M: adjE,
      adjustedStationN_M: adjN,
    });
  }

  const adjE = start.e + sumAdjDE;
  const adjN = start.n + sumAdjDN;
  const closureErrorAfterAdjustmentM = Math.hypot(
    (start.e - closingControl.e) + sumAdjDE,
    (start.n - closingControl.n) + sumAdjDN,
  );
  if (closureErrorAfterAdjustmentM > 1e-9) {
    throw new Error(`Bowditch closure residual ${closureErrorAfterAdjustmentM} exceeded 1e-9 m.`);
  }

  return {
    totalDistanceM,
    rawEnd: { e: rawE, n: rawN },
    misclosureE_M,
    misclosureN_M,
    misclosureM,
    precisionRatio,
    adjustedEnd: { e: adjE, n: adjN },
    closureErrorAfterAdjustmentM,
    legs: adjustedLegs,
  };
}

// ---------------------------------------------------------------------------
// G-04: GNSS and total-station exchange
// ---------------------------------------------------------------------------

export type SurveyInstrumentKind = "GNSS" | "TotalStation";
export type SurveyFixStatus = "RTK-Fixed" | "RTK-Float" | "Autonomous" | "Prism-Lock";

export interface GnssTotalStationObservation {
  readonly obsId: string;
  readonly instrument: SurveyInstrumentKind;
  readonly fixStatus: SurveyFixStatus;
  readonly pdop: number;
  readonly hrmsM: number;
  readonly vrmsM: number;
  readonly ppm: number;
  readonly satellites: number;
}

export interface ObsQualityLimits {
  readonly maxPdop: number;
  readonly maxHrmsM: number;
}

export interface EvaluatedObservation extends GnssTotalStationObservation {
  readonly qualityAccepted: boolean;
}

export interface GnssTotalStationExchangeReport {
  readonly limits: ObsQualityLimits;
  readonly totalCount: number;
  readonly acceptedCount: number;
  readonly rejectedCount: number;
  readonly observations: readonly EvaluatedObservation[];
}

function validateObservationItem(obs: GnssTotalStationObservation, index: number): GnssTotalStationObservation {
  const obsId = assertNonEmptyText(obs.obsId, `obs[${index}].obsId`);
  if (obs.instrument !== "GNSS" && obs.instrument !== "TotalStation") {
    throw new Error(`obs[${index}].instrument "${String(obs.instrument)}" is unsupported.`);
  }
  if (
    obs.fixStatus !== "RTK-Fixed" &&
    obs.fixStatus !== "RTK-Float" &&
    obs.fixStatus !== "Autonomous" &&
    obs.fixStatus !== "Prism-Lock"
  ) {
    throw new Error(`obs[${index}].fixStatus "${String(obs.fixStatus)}" is unsupported.`);
  }
  if (obs.instrument === "GNSS" && obs.fixStatus === "Prism-Lock") {
    throw new Error(`obs[${index}] ("${obsId}") has mismatched instrument "GNSS" with fixStatus "Prism-Lock".`);
  }
  if (
    obs.instrument === "TotalStation" &&
    (obs.fixStatus === "RTK-Fixed" || obs.fixStatus === "RTK-Float" || obs.fixStatus === "Autonomous")
  ) {
    throw new Error(
      `obs[${index}] ("${obsId}") has mismatched instrument "TotalStation" with fixStatus "${obs.fixStatus}".`,
    );
  }

  assertFiniteNumber(obs.pdop, `obs[${index}].pdop`);
  assertFiniteNumber(obs.hrmsM, `obs[${index}].hrmsM`);
  assertFiniteNumber(obs.vrmsM, `obs[${index}].vrmsM`);
  assertFiniteNumber(obs.ppm, `obs[${index}].ppm`);
  assertFiniteNumber(obs.satellites, `obs[${index}].satellites`);

  if (obs.pdop < 0 || obs.hrmsM < 0 || obs.vrmsM < 0) {
    throw new Error(`obs[${index}] ("${obsId}") cannot have negative pdop, hrmsM, or vrmsM.`);
  }
  if (obs.ppm < 0) {
    throw new Error(`obs[${index}] ("${obsId}") cannot have negative ppm.`);
  }
  if (obs.satellites < 0 || !Number.isInteger(obs.satellites)) {
    throw new Error(`obs[${index}] ("${obsId}") satellites must be a non-negative integer.`);
  }

  return {
    obsId,
    instrument: obs.instrument,
    fixStatus: obs.fixStatus,
    pdop: obs.pdop,
    hrmsM: obs.hrmsM,
    vrmsM: obs.vrmsM,
    ppm: obs.ppm,
    satellites: obs.satellites,
  };
}

export function ingestGnssTotalStationObs(
  obs: readonly GnssTotalStationObservation[],
  limits: ObsQualityLimits,
): GnssTotalStationExchangeReport {
  assertFiniteNumber(limits.maxPdop, "limits.maxPdop");
  assertFiniteNumber(limits.maxHrmsM, "limits.maxHrmsM");
  if (limits.maxPdop <= 0 || limits.maxHrmsM <= 0) {
    throw new Error("limits.maxPdop and limits.maxHrmsM must be > 0.");
  }

  const seenIds = new Set<string>();
  const evaluated: EvaluatedObservation[] = [];

  for (let i = 0; i < obs.length; i += 1) {
    const clean = validateObservationItem(obs[i], i);
    if (seenIds.has(clean.obsId)) {
      throw new Error(`Duplicate observation obsId "${clean.obsId}".`);
    }
    seenIds.add(clean.obsId);

    const qualityAccepted =
      (clean.fixStatus === "RTK-Fixed" || clean.fixStatus === "Prism-Lock") &&
      clean.pdop <= limits.maxPdop &&
      clean.hrmsM <= limits.maxHrmsM;

    evaluated.push({
      ...clean,
      qualityAccepted,
    });
  }

  const acceptedCount = evaluated.filter((item) => item.qualityAccepted).length;
  return {
    limits: { maxPdop: limits.maxPdop, maxHrmsM: limits.maxHrmsM },
    totalCount: evaluated.length,
    acceptedCount,
    rejectedCount: evaluated.length - acceptedCount,
    observations: evaluated,
  };
}

export function serializeObsExchange(report: GnssTotalStationExchangeReport): string {
  return JSON.stringify({
    schema: "xray.gnss-ts-exchange/v1",
    limits: report.limits,
    observations: report.observations,
  });
}

export function parseObsExchange(payload: string): GnssTotalStationExchangeReport {
  const parsed: unknown = JSON.parse(payload);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid observation exchange payload.");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== "xray.gnss-ts-exchange/v1") {
    throw new Error("Unsupported observation exchange schema.");
  }
  const limitsRaw = obj.limits as Record<string, unknown> | undefined;
  if (!limitsRaw || typeof limitsRaw !== "object" || Array.isArray(limitsRaw)) {
    throw new Error("Missing exchange limits.");
  }
  if (typeof limitsRaw.maxPdop !== "number" || !Number.isFinite(limitsRaw.maxPdop)) {
    throw new Error("Exchange limits.maxPdop must be a finite number.");
  }
  if (typeof limitsRaw.maxHrmsM !== "number" || !Number.isFinite(limitsRaw.maxHrmsM)) {
    throw new Error("Exchange limits.maxHrmsM must be a finite number.");
  }
  const limits: ObsQualityLimits = {
    maxPdop: limitsRaw.maxPdop,
    maxHrmsM: limitsRaw.maxHrmsM,
  };
  if (!Array.isArray(obj.observations)) {
    throw new Error("Missing exchange observations array.");
  }
  const rawObs: EvaluatedObservation[] = obj.observations.map((entry, idx) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid observation entry at index ${idx}.`);
    }
    const rec = entry as Record<string, unknown>;
    if (typeof rec.obsId !== "string" || rec.obsId.trim() === "") {
      throw new Error(`Observation index ${idx} obsId must be a non-empty string.`);
    }
    if (typeof rec.instrument !== "string") {
      throw new Error(`Observation index ${idx} instrument must be a string.`);
    }
    if (typeof rec.fixStatus !== "string") {
      throw new Error(`Observation index ${idx} fixStatus must be a string.`);
    }
    if (typeof rec.pdop !== "number" || !Number.isFinite(rec.pdop)) {
      throw new Error(`Observation index ${idx} pdop must be a finite number.`);
    }
    if (typeof rec.hrmsM !== "number" || !Number.isFinite(rec.hrmsM)) {
      throw new Error(`Observation index ${idx} hrmsM must be a finite number.`);
    }
    if (typeof rec.vrmsM !== "number" || !Number.isFinite(rec.vrmsM)) {
      throw new Error(`Observation index ${idx} vrmsM must be a finite number.`);
    }
    if (typeof rec.ppm !== "number" || !Number.isFinite(rec.ppm)) {
      throw new Error(`Observation index ${idx} ppm must be a finite number.`);
    }
    if (typeof rec.satellites !== "number" || !Number.isFinite(rec.satellites)) {
      throw new Error(`Observation index ${idx} satellites must be a finite number.`);
    }
    if (typeof rec.qualityAccepted !== "boolean") {
      throw new Error(`Missing boolean qualityAccepted on observation index ${idx}.`);
    }
    const validated = validateObservationItem(
      {
        obsId: rec.obsId,
        instrument: rec.instrument as SurveyInstrumentKind,
        fixStatus: rec.fixStatus as SurveyFixStatus,
        pdop: rec.pdop,
        hrmsM: rec.hrmsM,
        vrmsM: rec.vrmsM,
        ppm: rec.ppm,
        satellites: rec.satellites,
      },
      idx,
    );
    return { ...validated, qualityAccepted: rec.qualityAccepted };
  });

  const recomputed = ingestGnssTotalStationObs(rawObs, limits);
  for (let i = 0; i < rawObs.length; i += 1) {
    if (rawObs[i].qualityAccepted !== recomputed.observations[i].qualityAccepted) {
      throw new Error(`Observation "${rawObs[i].obsId}" qualityAccepted flag does not match exchange limits.`);
    }
  }
  return recomputed;
}

// ---------------------------------------------------------------------------
// G-05: COGO and boundaries
// ---------------------------------------------------------------------------

export interface CogoCourseInput {
  readonly bearingDeg: number;
  readonly distanceM: number;
}

export interface CogoInverseCourse {
  readonly index: number;
  readonly bearingDeg: number;
  readonly distanceM: number;
  readonly angularDeltaDeg: number;
}

export interface CogoParcelResult {
  readonly closed: boolean;
  readonly selfIntersecting: boolean;
  readonly misclosureM: number;
  readonly perimeterM: number;
  readonly areaM2: number | null;
  readonly vertices: readonly TraverseStationCoord[];
  readonly inverseCourses: readonly CogoInverseCourse[];
}

export function normalizeBearingDeg(bearingDeg: number): number {
  const mod = ((bearingDeg % 360) + 360) % 360;
  return mod >= 360 ? 0 : mod;
}

export function shortestBearingDeltaDeg(aDeg: number, bDeg: number): number {
  const a = normalizeBearingDeg(aDeg);
  const b = normalizeBearingDeg(bDeg);
  const diff = Math.abs(a - b);
  return Math.min(diff, 360 - diff);
}

function orient2D(a: TraverseStationCoord, b: TraverseStationCoord, c: TraverseStationCoord): number {
  return (b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e);
}

function pointOnSegment2D(p: TraverseStationCoord, a: TraverseStationCoord, b: TraverseStationCoord): boolean {
  const eps = 1e-9;
  return (
    Math.min(a.e, b.e) - eps <= p.e &&
    p.e <= Math.max(a.e, b.e) + eps &&
    Math.min(a.n, b.n) - eps <= p.n &&
    p.n <= Math.max(a.n, b.n) + eps
  );
}

function segmentsIntersect2D(
  a1: TraverseStationCoord,
  a2: TraverseStationCoord,
  b1: TraverseStationCoord,
  b2: TraverseStationCoord,
): boolean {
  const eps = 1e-9;
  const o1 = orient2D(a1, a2, b1);
  const o2 = orient2D(a1, a2, b2);
  const o3 = orient2D(b1, b2, a1);
  const o4 = orient2D(b1, b2, a2);

  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }
  if (Math.abs(o1) <= eps && pointOnSegment2D(b1, a1, a2)) return true;
  if (Math.abs(o2) <= eps && pointOnSegment2D(b2, a1, a2)) return true;
  if (Math.abs(o3) <= eps && pointOnSegment2D(a1, b1, b2)) return true;
  if (Math.abs(o4) <= eps && pointOnSegment2D(a2, b1, b2)) return true;
  return false;
}

export function solveCogoParcel(
  start: TraverseStationCoord,
  courses: readonly CogoCourseInput[],
): CogoParcelResult {
  assertFiniteNumber(start.e, "start.e");
  assertFiniteNumber(start.n, "start.n");
  if (courses.length < 3) {
    throw new Error("COGO parcel requires at least 3 courses.");
  }

  const vertices: TraverseStationCoord[] = [{ e: start.e, n: start.n }];
  const localVertices: TraverseStationCoord[] = [{ e: 0, n: 0 }];
  const inverseCourses: CogoInverseCourse[] = [];
  let localE = 0;
  let localN = 0;
  let perimeterM = 0;

  for (let i = 0; i < courses.length; i += 1) {
    const course = courses[i];
    assertFiniteNumber(course.bearingDeg, `courses[${i}].bearingDeg`);
    assertFiniteNumber(course.distanceM, `courses[${i}].distanceM`);
    if (course.bearingDeg < 0 || course.bearingDeg >= 360) {
      throw new Error(`courses[${i}].bearingDeg must be in [0, 360).`);
    }
    if (course.distanceM <= 0) {
      throw new Error(`courses[${i}].distanceM must be > 0.`);
    }

    const rad = (course.bearingDeg * Math.PI) / 180;
    const nextLocalE = localE + course.distanceM * Math.sin(rad);
    const nextLocalN = localN + course.distanceM * Math.cos(rad);
    perimeterM += course.distanceM;

    const de = nextLocalE - localE;
    const dn = nextLocalN - localN;
    const invDist = Math.hypot(de, dn);
    const invBearing = normalizeBearingDeg((Math.atan2(de, dn) * 180) / Math.PI);
    const angularDeltaDeg = shortestBearingDeltaDeg(invBearing, course.bearingDeg);

    if (angularDeltaDeg >= 1e-8 || Math.abs(invDist - course.distanceM) >= 1e-8) {
      throw new Error(`Course ${i} inverse round-trip failed tolerance.`);
    }

    inverseCourses.push({
      index: i,
      bearingDeg: invBearing,
      distanceM: invDist,
      angularDeltaDeg,
    });

    localE = nextLocalE;
    localN = nextLocalN;
    localVertices.push({ e: localE, n: localN });
    vertices.push({ e: start.e + localE, n: start.n + localN });
  }

  const misclosureM = Math.hypot(localE, localN);
  const closed = misclosureM <= 0.05;

  const ringCount = courses.length;
  const ringVertices = localVertices.slice(0, ringCount);
  let selfIntersecting = false;
  for (let i = 0; i < ringCount; i += 1) {
    const a1 = ringVertices[i];
    const a2 = ringVertices[(i + 1) % ringCount];
    for (let j = i + 1; j < ringCount; j += 1) {
      const adjacent = j === i || j === (i + 1) % ringCount || i === (j + 1) % ringCount;
      if (adjacent) continue;
      const b1 = ringVertices[j];
      const b2 = ringVertices[(j + 1) % ringCount];
      if (segmentsIntersect2D(a1, a2, b1, b2)) {
        selfIntersecting = true;
        break;
      }
    }
    if (selfIntersecting) break;
  }

  let areaM2: number | null = null;
  if (closed && !selfIntersecting) {
    let doubleArea = 0;
    for (let i = 0; i < ringCount; i += 1) {
      const p0 = ringVertices[i];
      const p1 = ringVertices[(i + 1) % ringCount];
      doubleArea += p0.e * p1.n - p1.e * p0.n;
    }
    areaM2 = 0.5 * Math.abs(doubleArea);
  }

  return {
    closed,
    selfIntersecting,
    misclosureM,
    perimeterM,
    areaM2,
    vertices,
    inverseCourses,
  };
}

// ---------------------------------------------------------------------------
// G-06: Terrain surfaces and breaklines
// ---------------------------------------------------------------------------

export interface ConstrainedTinResult {
  readonly keptTriangles: readonly (readonly [number, number, number])[];
  readonly rejectedOutsideOrHoleIndices: readonly number[];
  readonly missingBreaklines: readonly (readonly [number, number])[];
  readonly allBreaklinesPresent: boolean;
  readonly surfaceArea2D: number;
}

export function isPointInPolygon2D(point: Point2D, polygon: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const crossesY = (yi > point.y) !== (yj > point.y);
    if (!crossesY) continue;
    const intersectX = ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (point.x < intersectX) {
      inside = !inside;
    }
  }
  return inside;
}

function validatePoint2DArray(pts: readonly Point2D[], label: string): void {
  if (pts.length < 3) {
    throw new Error(`${label} polygon must have at least 3 vertices.`);
  }
  for (let i = 0; i < pts.length; i += 1) {
    assertFiniteNumber(pts[i].x, `${label}[${i}].x`);
    assertFiniteNumber(pts[i].y, `${label}[${i}].y`);
  }
}

function validateVertexIndex(idx: number, count: number, label: string): void {
  if (!Number.isInteger(idx) || idx < 0 || idx >= count) {
    throw new Error(`${label} vertex index ${idx} is out of bounds [0, ${count - 1}].`);
  }
}

export function buildConstrainedTinSurface(
  vertices: readonly Point3D[],
  triangles: readonly (readonly [number, number, number])[],
  boundary2D: readonly Point2D[],
  holes2D: readonly (readonly Point2D[])[],
  requiredBreaklines: readonly (readonly [number, number])[],
): ConstrainedTinResult {
  if (vertices.length < 3) {
    throw new Error("TIN surface requires at least 3 vertices.");
  }
  for (let i = 0; i < vertices.length; i += 1) {
    assertFiniteNumber(vertices[i].x, `vertices[${i}].x`);
    assertFiniteNumber(vertices[i].y, `vertices[${i}].y`);
    assertFiniteNumber(vertices[i].z, `vertices[${i}].z`);
  }
  validatePoint2DArray(boundary2D, "boundary2D");
  for (let h = 0; h < holes2D.length; h += 1) {
    validatePoint2DArray(holes2D[h], `holes2D[${h}]`);
  }

  for (let b = 0; b < requiredBreaklines.length; b += 1) {
    const [a, c] = requiredBreaklines[b];
    validateVertexIndex(a, vertices.length, `requiredBreaklines[${b}][0]`);
    validateVertexIndex(c, vertices.length, `requiredBreaklines[${b}][1]`);
    if (a === c) {
      throw new Error(`requiredBreaklines[${b}] cannot reference the same vertex twice.`);
    }
  }

  const keptTriangles: [number, number, number][] = [];
  const rejectedOutsideOrHoleIndices: number[] = [];
  const undirectedEdges = new Set<string>();
  let surfaceArea2D = 0;

  for (let t = 0; t < triangles.length; t += 1) {
    const [i0, i1, i2] = triangles[t];
    validateVertexIndex(i0, vertices.length, `triangles[${t}][0]`);
    validateVertexIndex(i1, vertices.length, `triangles[${t}][1]`);
    validateVertexIndex(i2, vertices.length, `triangles[${t}][2]`);
    if (i0 === i1 || i1 === i2 || i0 === i2) {
      throw new Error(`triangles[${t}] contains duplicate vertex indices.`);
    }

    const p0 = vertices[i0];
    const p1 = vertices[i1];
    const p2 = vertices[i2];
    const area2D = 0.5 * Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
    if (area2D <= 1e-9) {
      throw new Error(`triangles[${t}] has degenerate 2D area (${area2D} <= 1e-9).`);
    }

    const centroid: Point2D = {
      x: (p0.x + p1.x + p2.x) / 3,
      y: (p0.y + p1.y + p2.y) / 3,
    };

    const inBoundary = isPointInPolygon2D(centroid, boundary2D);
    const inAnyHole = holes2D.some((hole) => isPointInPolygon2D(centroid, hole));
    if (!inBoundary || inAnyHole) {
      rejectedOutsideOrHoleIndices.push(t);
      continue;
    }

    keptTriangles.push([i0, i1, i2]);
    surfaceArea2D += area2D;
    const edges: [number, number][] = [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ];
    for (const [u, v] of edges) {
      undirectedEdges.add(`${Math.min(u, v)}:${Math.max(u, v)}`);
    }
  }

  const missingBreaklines: [number, number][] = [];
  for (const [a, b] of requiredBreaklines) {
    const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
    if (!undirectedEdges.has(key)) {
      missingBreaklines.push([a, b]);
    }
  }

  return {
    keptTriangles,
    rejectedOutsideOrHoleIndices,
    missingBreaklines,
    allBreaklinesPresent: missingBreaklines.length === 0,
    surfaceArea2D,
  };
}

// ---------------------------------------------------------------------------
// G-07: Contours and spot elevations
// ---------------------------------------------------------------------------

export interface ContourSegment {
  readonly zLevel: number;
  readonly start: Point2D;
  readonly end: Point2D;
  readonly triangleIndex: number;
}

export interface SpotElevationQueryResult {
  readonly onSurface: boolean;
  readonly spotElevationM: number | null;
  readonly planeResidualM: number | null;
  readonly triangleIndex: number | null;
}

export interface ContoursAndSpotResult {
  readonly intervalM: number;
  readonly contourLevels: readonly number[];
  readonly contourSegments: readonly ContourSegment[];
  readonly spotElevation: SpotElevationQueryResult;
}

export function extractContoursAndSpotElevation(
  vertices: readonly Point3D[],
  triangles: readonly (readonly [number, number, number])[],
  intervalM: number,
  queryXY: Point2D,
): ContoursAndSpotResult {
  assertFiniteNumber(intervalM, "intervalM");
  if (intervalM <= 0) {
    throw new Error("intervalM must be > 0.");
  }
  assertFiniteNumber(queryXY.x, "queryXY.x");
  assertFiniteNumber(queryXY.y, "queryXY.y");

  for (let i = 0; i < vertices.length; i += 1) {
    assertFiniteNumber(vertices[i].x, `vertices[${i}].x`);
    assertFiniteNumber(vertices[i].y, `vertices[${i}].y`);
    assertFiniteNumber(vertices[i].z, `vertices[${i}].z`);
  }

  const contourSegments: ContourSegment[] = [];
  const levelSet = new Set<number>();
  let spotElevation: SpotElevationQueryResult = {
    onSurface: false,
    spotElevationM: null,
    planeResidualM: null,
    triangleIndex: null,
  };

  for (let t = 0; t < triangles.length; t += 1) {
    const [i0, i1, i2] = triangles[t];
    validateVertexIndex(i0, vertices.length, `triangles[${t}][0]`);
    validateVertexIndex(i1, vertices.length, `triangles[${t}][1]`);
    validateVertexIndex(i2, vertices.length, `triangles[${t}][2]`);
    if (i0 === i1 || i1 === i2 || i0 === i2) {
      throw new Error(`triangles[${t}] contains duplicate vertex indices.`);
    }

    const p0 = vertices[i0];
    const p1 = vertices[i1];
    const p2 = vertices[i2];

    if (!spotElevation.onSurface) {
      const denom = (p1.y - p2.y) * (p0.x - p2.x) + (p2.x - p1.x) * (p0.y - p2.y);
      if (Math.abs(denom) > 1e-12) {
        const w0 = ((p1.y - p2.y) * (queryXY.x - p2.x) + (p2.x - p1.x) * (queryXY.y - p2.y)) / denom;
        const w1 = ((p2.y - p0.y) * (queryXY.x - p2.x) + (p0.x - p2.x) * (queryXY.y - p2.y)) / denom;
        const w2 = 1 - w0 - w1;
        if (w0 >= -1e-9 && w1 >= -1e-9 && w2 >= -1e-9) {
          const spotZ = w0 * p0.z + w1 * p1.z + w2 * p2.z;
          const u = { x: p1.x - p0.x, y: p1.y - p0.y, z: p1.z - p0.z };
          const v = { x: p2.x - p0.x, y: p2.y - p0.y, z: p2.z - p0.z };
          const nx = u.y * v.z - u.z * v.y;
          const ny = u.z * v.x - u.x * v.z;
          const nz = u.x * v.y - u.y * v.x;
          const nLen = Math.hypot(nx, ny, nz);
          const planeResidualM =
            nLen > 0
              ? Math.abs((queryXY.x - p0.x) * nx + (queryXY.y - p0.y) * ny + (spotZ - p0.z) * nz) / nLen
              : 0;
          if (planeResidualM >= 1e-9) {
            throw new Error(`Spot elevation plane residual ${planeResidualM} exceeded 1e-9 m.`);
          }
          spotElevation = {
            onSurface: true,
            spotElevationM: spotZ,
            planeResidualM,
            triangleIndex: t,
          };
        }
      }
    }

    if (p0.z === p1.z && p1.z === p2.z) {
      continue;
    }

    const zMin = Math.min(p0.z, p1.z, p2.z);
    const zMax = Math.max(p0.z, p1.z, p2.z);
    const kMin = Math.ceil(zMin / intervalM);
    const kMax = Math.floor(zMax / intervalM);

    const edges: readonly [Point3D, Point3D][] = [
      [p0, p1],
      [p1, p2],
      [p2, p0],
    ];

    for (let k = kMin; k <= kMax; k += 1) {
      const rawLevel = k * intervalM;
      const zLevel = rawLevel === 0 ? 0 : rawLevel;
      const crossings: Point2D[] = [];
      for (const [va, vb] of edges) {
        if ((va.z <= zLevel && vb.z > zLevel) || (vb.z <= zLevel && va.z > zLevel)) {
          const tEdge = (zLevel - va.z) / (vb.z - va.z);
          crossings.push({
            x: va.x + tEdge * (vb.x - va.x),
            y: va.y + tEdge * (vb.y - va.y),
          });
        }
      }
      if (crossings.length === 2) {
        if (Math.hypot(crossings[1].x - crossings[0].x, crossings[1].y - crossings[0].y) <= 1e-12) {
          continue;
        }
        levelSet.add(zLevel);
        contourSegments.push({
          zLevel,
          start: crossings[0],
          end: crossings[1],
          triangleIndex: t,
        });
      }
    }
  }

  return {
    intervalM,
    contourLevels: [...levelSet].sort((a, b) => a - b),
    contourSegments,
    spotElevation,
  };
}

// ---------------------------------------------------------------------------
// G-08: Point-cloud import and indexing
// ---------------------------------------------------------------------------

export interface PointCloudIndexOptions {
  readonly voxelSizeM: number;
  readonly chunkSize: number;
  readonly declaredAccuracyMm: number;
  readonly indexOnly?: boolean;
}

export interface PointCloudBounds {
  readonly min: Point3D;
  readonly max: Point3D;
}

export interface PointCloudIndexResult {
  readonly totalPoints: number;
  readonly chunksProcessed: number;
  readonly voxelCount: number;
  readonly voxelSizeM: number;
  readonly declaredAccuracyMm: number;
  readonly indexOnly: boolean;
  readonly bounds: PointCloudBounds | null;
  readonly retainedPoints: readonly Point3D[];
}

export function streamIndexPointCloud(
  points: Iterable<Point3D>,
  options: PointCloudIndexOptions,
): PointCloudIndexResult {
  assertFiniteNumber(options.voxelSizeM, "options.voxelSizeM");
  assertFiniteNumber(options.chunkSize, "options.chunkSize");
  assertFiniteNumber(options.declaredAccuracyMm, "options.declaredAccuracyMm");

  if (options.voxelSizeM <= 0) {
    throw new Error("options.voxelSizeM must be > 0.");
  }
  if (!Number.isInteger(options.chunkSize) || options.chunkSize < 1) {
    throw new Error("options.chunkSize must be an integer >= 1.");
  }
  if (options.declaredAccuracyMm <= 0) {
    throw new Error("options.declaredAccuracyMm must be > 0.");
  }

  const indexOnly = options.indexOnly !== false;
  const voxelCounts = new Map<string, number>();
  const retainedPoints: Point3D[] = [];
  let totalPoints = 0;
  let chunksProcessed = 0;
  let inChunkCount = 0;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const pt of points) {
    assertFiniteNumber(pt.x, `point[${totalPoints}].x`);
    assertFiniteNumber(pt.y, `point[${totalPoints}].y`);
    assertFiniteNumber(pt.z, `point[${totalPoints}].z`);

    totalPoints += 1;
    inChunkCount += 1;
    if (inChunkCount === options.chunkSize) {
      chunksProcessed += 1;
      inChunkCount = 0;
    }

    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
    if (pt.z > maxZ) maxZ = pt.z;

    const ix = Math.floor(pt.x / options.voxelSizeM);
    const iy = Math.floor(pt.y / options.voxelSizeM);
    const iz = Math.floor(pt.z / options.voxelSizeM);
    const key = `${ix},${iy},${iz}`;
    voxelCounts.set(key, (voxelCounts.get(key) ?? 0) + 1);

    if (!indexOnly) {
      retainedPoints.push({ x: pt.x, y: pt.y, z: pt.z });
    }
  }

  if (inChunkCount > 0) {
    chunksProcessed += 1;
  }

  return {
    totalPoints,
    chunksProcessed,
    voxelCount: voxelCounts.size,
    voxelSizeM: options.voxelSizeM,
    declaredAccuracyMm: options.declaredAccuracyMm,
    indexOnly,
    bounds:
      totalPoints > 0
        ? {
            min: { x: minX, y: minY, z: minZ },
            max: { x: maxX, y: maxY, z: maxZ },
          }
        : null,
    retainedPoints,
  };
}

// ---------------------------------------------------------------------------
// G-09: Registration and control fitting
// ---------------------------------------------------------------------------

export interface ControlPair2D {
  readonly id: string;
  readonly src: Point2D;
  readonly dst: Point2D;
}

export interface ControlResidual {
  readonly id: string;
  readonly residualM: number;
  readonly excluded: boolean;
}

export interface ControlRegistration2DResult {
  readonly transform: {
    readonly a: number;
    readonly b: number;
    readonly tx: number;
    readonly ty: number;
    readonly scale: number;
    readonly rotationDeg: number;
  };
  readonly inlierIds: readonly string[];
  readonly excludedOutlierIds: readonly string[];
  readonly residuals: readonly ControlResidual[];
  readonly rmseM: number;
}

function solveHelmert2DPairs(pairs: readonly ControlPair2D[], label: string): {
  a: number;
  b: number;
  tx: number;
  ty: number;
  scale: number;
  rotationDeg: number;
} {
  let sumSrcX = 0;
  let sumSrcY = 0;
  let sumDstX = 0;
  let sumDstY = 0;
  for (const pair of pairs) {
    sumSrcX += pair.src.x;
    sumSrcY += pair.src.y;
    sumDstX += pair.dst.x;
    sumDstY += pair.dst.y;
  }
  const n = pairs.length;
  const meanSrcX = sumSrcX / n;
  const meanSrcY = sumSrcY / n;
  const meanDstX = sumDstX / n;
  const meanDstY = sumDstY / n;

  let denom = 0;
  let numA = 0;
  let numB = 0;
  for (const pair of pairs) {
    const sx = pair.src.x - meanSrcX;
    const sy = pair.src.y - meanSrcY;
    const dx = pair.dst.x - meanDstX;
    const dy = pair.dst.y - meanDstY;
    denom += sx * sx + sy * sy;
    numA += dx * sx + dy * sy;
    numB += dy * sx - dx * sy;
  }

  if (denom <= 1e-12) {
    throw new Error(`${label}: coincident source control points (denom <= 1e-12).`);
  }

  const a = numA / denom;
  const b = numB / denom;
  const tx = meanDstX - (a * meanSrcX - b * meanSrcY);
  const ty = meanDstY - (b * meanSrcX + a * meanSrcY);

  return {
    a,
    b,
    tx,
    ty,
    scale: Math.hypot(a, b),
    rotationDeg: (Math.atan2(b, a) * 180) / Math.PI,
  };
}

function residual2D(pair: ControlPair2D, t: { a: number; b: number; tx: number; ty: number }): number {
  const predX = t.tx + t.a * pair.src.x - t.b * pair.src.y;
  const predY = t.ty + t.b * pair.src.x + t.a * pair.src.y;
  return Math.hypot(predX - pair.dst.x, predY - pair.dst.y);
}

export function fitControlRegistration2D(
  pairs: readonly ControlPair2D[],
  outlierThresholdM: number,
): ControlRegistration2DResult {
  assertFiniteNumber(outlierThresholdM, "outlierThresholdM");
  if (outlierThresholdM <= 0) {
    throw new Error("outlierThresholdM must be > 0.");
  }
  if (pairs.length < 2) {
    throw new Error("Control registration requires at least 2 control pairs.");
  }

  const seenIds = new Set<string>();
  const cleanPairs: ControlPair2D[] = [];
  for (let i = 0; i < pairs.length; i += 1) {
    const id = assertNonEmptyText(pairs[i].id, `pairs[${i}].id`);
    if (seenIds.has(id)) {
      throw new Error(`Duplicate control pair id "${id}".`);
    }
    seenIds.add(id);
    assertFiniteNumber(pairs[i].src.x, `pairs[${i}].src.x`);
    assertFiniteNumber(pairs[i].src.y, `pairs[${i}].src.y`);
    assertFiniteNumber(pairs[i].dst.x, `pairs[${i}].dst.x`);
    assertFiniteNumber(pairs[i].dst.y, `pairs[${i}].dst.y`);
    cleanPairs.push({ id, src: pairs[i].src, dst: pairs[i].dst });
  }

  const pass1 = solveHelmert2DPairs(cleanPairs, "Pass 1");
  const inliers: ControlPair2D[] = [];
  const excludedOutlierIds: string[] = [];
  const excludedSet = new Set<string>();

  for (const pair of cleanPairs) {
    const res = residual2D(pair, pass1);
    if (res > outlierThresholdM) {
      excludedOutlierIds.push(pair.id);
      excludedSet.add(pair.id);
    } else {
      inliers.push(pair);
    }
  }

  if (inliers.length < 2) {
    throw new Error(
      `Control registration failed: fewer than 2 inliers (${inliers.length}) remain after outlier exclusion.`,
    );
  }

  const pass2 = solveHelmert2DPairs(inliers, "Pass 2 inliers");
  const residuals: ControlResidual[] = [];
  let inlierSqSum = 0;

  for (const pair of cleanPairs) {
    const residualM = residual2D(pair, pass2);
    const excluded = excludedSet.has(pair.id);
    residuals.push({ id: pair.id, residualM, excluded });
    if (!excluded) {
      inlierSqSum += residualM * residualM;
    }
  }

  const rmseM = Math.sqrt(inlierSqSum / inliers.length);
  return {
    transform: pass2,
    inlierIds: inliers.map((p) => p.id),
    excludedOutlierIds,
    residuals,
    rmseM,
  };
}

// ---------------------------------------------------------------------------
// G-10: Scan-to-model review
// ---------------------------------------------------------------------------

export interface ScanToModelInput {
  readonly objectId: string;
  readonly elementKind: "wall" | "pipe" | "slab";
  readonly cloudId: string;
  readonly regionBounds: PointCloudBounds;
  readonly pointSupportCount: number;
  readonly fitRmseMm: number;
  readonly maxAllowedRmseMm: number;
}

export interface ScanToModelRecord extends ScanToModelInput {
  readonly accepted: boolean;
}

export function recordScanToModelObject(input: ScanToModelInput): ScanToModelRecord {
  const objectId = assertNonEmptyText(input.objectId, "objectId");
  const cloudId = assertNonEmptyText(input.cloudId, "cloudId");
  if (input.elementKind !== "wall" && input.elementKind !== "pipe" && input.elementKind !== "slab") {
    throw new Error(`Unsupported elementKind "${String(input.elementKind)}".`);
  }

  const { min, max } = input.regionBounds;
  assertFiniteNumber(min.x, "regionBounds.min.x");
  assertFiniteNumber(min.y, "regionBounds.min.y");
  assertFiniteNumber(min.z, "regionBounds.min.z");
  assertFiniteNumber(max.x, "regionBounds.max.x");
  assertFiniteNumber(max.y, "regionBounds.max.y");
  assertFiniteNumber(max.z, "regionBounds.max.z");
  if (min.x > max.x || min.y > max.y || min.z > max.z) {
    throw new Error("regionBounds.min must be <= regionBounds.max on all axes.");
  }

  assertFiniteNumber(input.pointSupportCount, "pointSupportCount");
  assertFiniteNumber(input.fitRmseMm, "fitRmseMm");
  assertFiniteNumber(input.maxAllowedRmseMm, "maxAllowedRmseMm");

  if (!Number.isInteger(input.pointSupportCount) || input.pointSupportCount < 3) {
    throw new Error("pointSupportCount must be an integer >= 3.");
  }
  if (input.fitRmseMm < 0 || input.maxAllowedRmseMm < 0) {
    throw new Error("fitRmseMm and maxAllowedRmseMm must be >= 0.");
  }

  return {
    objectId,
    elementKind: input.elementKind,
    cloudId,
    regionBounds: {
      min: { ...min },
      max: { ...max },
    },
    pointSupportCount: input.pointSupportCount,
    fitRmseMm: input.fitRmseMm,
    maxAllowedRmseMm: input.maxAllowedRmseMm,
    accepted: input.fitRmseMm <= input.maxAllowedRmseMm,
  };
}

// ---------------------------------------------------------------------------
// G-11: Drone imagery and orthophotos
// ---------------------------------------------------------------------------

export interface OrthophotoGsdInput {
  readonly sensorWidthMm: number;
  readonly imageWidthPx: number;
  readonly focalLengthMm: number;
  readonly flightAltitudeAglM: number;
  readonly gcpIds: readonly string[];
  readonly gcpRmseM: number;
}

export interface OrthophotoGsdResult {
  readonly gsdCmPerPx: number;
  readonly groundWidthM: number;
  readonly gcpIds: readonly string[];
  readonly gcpCount: number;
  readonly gcpRmseM: number;
}

export function calculateOrthophotoGsd(input: OrthophotoGsdInput): OrthophotoGsdResult {
  assertFiniteNumber(input.sensorWidthMm, "sensorWidthMm");
  assertFiniteNumber(input.imageWidthPx, "imageWidthPx");
  assertFiniteNumber(input.focalLengthMm, "focalLengthMm");
  assertFiniteNumber(input.flightAltitudeAglM, "flightAltitudeAglM");
  assertFiniteNumber(input.gcpRmseM, "gcpRmseM");

  if (
    input.sensorWidthMm <= 0 ||
    input.imageWidthPx <= 0 ||
    input.focalLengthMm <= 0 ||
    input.flightAltitudeAglM <= 0
  ) {
    throw new Error("sensorWidthMm, imageWidthPx, focalLengthMm, and flightAltitudeAglM must be > 0.");
  }
  if (input.gcpRmseM < 0) {
    throw new Error("gcpRmseM must be >= 0.");
  }
  if (input.gcpIds.length < 3) {
    throw new Error("Orthophoto GSD traceability requires at least 3 GCP IDs.");
  }

  const cleanGcps: string[] = [];
  const seenGcps = new Set<string>();
  for (let i = 0; i < input.gcpIds.length; i += 1) {
    const id = assertNonEmptyText(input.gcpIds[i], `gcpIds[${i}]`);
    if (seenGcps.has(id)) {
      throw new Error(`Duplicate GCP ID "${id}".`);
    }
    seenGcps.add(id);
    cleanGcps.push(id);
  }

  const gsdCmPerPx =
    (input.sensorWidthMm * input.flightAltitudeAglM * 100) / (input.focalLengthMm * input.imageWidthPx);
  const groundWidthM = (gsdCmPerPx / 100) * input.imageWidthPx;

  return {
    gsdCmPerPx,
    groundWidthM,
    gcpIds: cleanGcps,
    gcpCount: cleanGcps.length,
    gcpRmseM: input.gcpRmseM,
  };
}

// ---------------------------------------------------------------------------
// G-12: GIS layers and spatial queries
// ---------------------------------------------------------------------------

export interface GisLayerFeature {
  readonly id: string;
  readonly layer: string;
  readonly attributes: Readonly<Record<string, string | number>>;
  readonly coord: Point2D;
}

export interface GisLayerBbox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface GisLayerQuery {
  readonly layer?: string;
  readonly attrKey?: string;
  readonly attrValue?: string | number;
  readonly bbox?: GisLayerBbox;
}

export interface GisLayerQueryResult {
  readonly features: readonly GisLayerFeature[];
  readonly count: number;
}

export function queryGisLayerFeatures(
  features: readonly GisLayerFeature[],
  query: GisLayerQuery,
): GisLayerQueryResult {
  if (query.bbox !== undefined) {
    assertFiniteNumber(query.bbox.minX, "query.bbox.minX");
    assertFiniteNumber(query.bbox.minY, "query.bbox.minY");
    assertFiniteNumber(query.bbox.maxX, "query.bbox.maxX");
    assertFiniteNumber(query.bbox.maxY, "query.bbox.maxY");
    if (query.bbox.minX > query.bbox.maxX || query.bbox.minY > query.bbox.maxY) {
      throw new Error("query.bbox min coordinates must be <= max coordinates.");
    }
  }
  if (query.attrValue !== undefined && (query.attrKey === undefined || query.attrKey.trim() === "")) {
    throw new Error("query.attrKey is required when query.attrValue is specified.");
  }

  const seenIds = new Set<string>();
  const matched: GisLayerFeature[] = [];

  for (let i = 0; i < features.length; i += 1) {
    const feat = features[i];
    const id = assertNonEmptyText(feat.id, `features[${i}].id`);
    assertNonEmptyText(feat.layer, `features[${i}].layer`);
    assertFiniteNumber(feat.coord.x, `features[${i}].coord.x`);
    assertFiniteNumber(feat.coord.y, `features[${i}].coord.y`);
    if (seenIds.has(id)) {
      throw new Error(`Duplicate GIS feature id "${id}".`);
    }
    seenIds.add(id);

    if (query.layer !== undefined && feat.layer !== query.layer) {
      continue;
    }
    if (query.attrKey !== undefined) {
      if (!Object.prototype.hasOwnProperty.call(feat.attributes, query.attrKey)) {
        continue;
      }
      if (query.attrValue !== undefined && feat.attributes[query.attrKey] !== query.attrValue) {
        continue;
      }
    }
    if (query.bbox !== undefined) {
      const { minX, minY, maxX, maxY } = query.bbox;
      if (feat.coord.x < minX || feat.coord.x > maxX || feat.coord.y < minY || feat.coord.y > maxY) {
        continue;
      }
    }

    matched.push(feat);
  }

  return {
    features: matched,
    count: matched.length,
  };
}

// ---------------------------------------------------------------------------
// G-13: Stakeout and machine-control export
// ---------------------------------------------------------------------------

export interface StakeoutPoint {
  readonly id: string;
  readonly e: number;
  readonly n: number;
  readonly z: number;
  readonly code: string;
}

export interface StakeoutReadbackResult {
  readonly verified: boolean;
  readonly unit: SurveyLengthUnit | null;
  readonly pointCount: number;
  readonly mismatches: readonly string[];
  readonly rows: readonly StakeoutPoint[];
}

function assertSafeStakeoutToken(raw: string, label: string): string {
  const trimmed = assertNonEmptyText(raw, label);
  if (raw.includes(",") || raw.includes("\n") || raw.includes("\r") || trimmed.startsWith("#")) {
    throw new Error(`${label} ("${raw}") cannot contain commas, newlines, or leading '#'.`);
  }
  return trimmed;
}

export function exportStakeoutPoints(
  points: readonly StakeoutPoint[],
  unit: SurveyLengthUnit,
): string {
  if (unit !== "m" && unit !== "mm") {
    throw new Error(`Unsupported stakeout unit "${String(unit)}".`);
  }
  if (points.length === 0) {
    throw new Error("Stakeout export requires at least one point.");
  }

  const seenIds = new Set<string>();
  const lines = [`#UNIT=${unit}`, "ID,E,N,Z,CODE"];

  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const id = assertSafeStakeoutToken(pt.id, `points[${i}].id`);
    const code = assertSafeStakeoutToken(pt.code, `points[${i}].code`);
    if (seenIds.has(id)) {
      throw new Error(`Duplicate stakeout point id "${id}".`);
    }
    seenIds.add(id);

    assertFiniteNumber(pt.e, `points[${i}].e`);
    assertFiniteNumber(pt.n, `points[${i}].n`);
    assertFiniteNumber(pt.z, `points[${i}].z`);

    lines.push(`${id},${pt.e.toFixed(6)},${pt.n.toFixed(6)},${pt.z.toFixed(6)},${code}`);
  }

  return lines.join("\n");
}

export function verifyStakeoutReadback(
  exportedText: string,
  expectedPoints: readonly StakeoutPoint[],
  expectedUnit: SurveyLengthUnit,
): StakeoutReadbackResult {
  const lines = exportedText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim() !== "");

  const mismatches: string[] = [];
  if (lines.length < 2) {
    return {
      verified: false,
      unit: null,
      pointCount: 0,
      mismatches: ["Export text must include #UNIT header and column header line."],
      rows: [],
    };
  }

  const unitMatch = /^#UNIT=(m|mm)$/.exec(lines[0].trim());
  const parsedUnit: SurveyLengthUnit | null = unitMatch ? (unitMatch[1] as SurveyLengthUnit) : null;
  if (!parsedUnit) {
    mismatches.push(`Invalid unit header line "${lines[0]}".`);
  } else if (parsedUnit !== expectedUnit) {
    mismatches.push(`Unit mismatch: expected "${expectedUnit}", parsed "${parsedUnit}".`);
  }

  if (lines[1].trim() !== "ID,E,N,Z,CODE") {
    mismatches.push(`Invalid column header "${lines[1]}"; expected "ID,E,N,Z,CODE".`);
  }

  const rows: StakeoutPoint[] = [];
  const dataLines = lines.slice(2);
  for (let i = 0; i < dataLines.length; i += 1) {
    const cells = dataLines[i].split(",");
    if (cells.length !== 5) {
      mismatches.push(`Row ${i + 1}: expected 5 comma-separated columns, got ${cells.length}.`);
      continue;
    }
    const [id, rawE, rawN, rawZ, code] = cells;
    const e = rawE.trim() === "" ? NaN : Number(rawE);
    const n = rawN.trim() === "" ? NaN : Number(rawN);
    const z = rawZ.trim() === "" ? NaN : Number(rawZ);
    if (!Number.isFinite(e) || !Number.isFinite(n) || !Number.isFinite(z)) {
      mismatches.push(`Row ${i + 1} ("${id}"): non-finite coordinate value.`);
      continue;
    }
    rows.push({ id, e, n, z, code });
  }

  if (rows.length !== expectedPoints.length) {
    mismatches.push(`Row count mismatch: expected ${expectedPoints.length}, parsed ${rows.length}.`);
  }

  const compareCount = Math.min(rows.length, expectedPoints.length);
  for (let i = 0; i < compareCount; i += 1) {
    const actual = rows[i];
    const expected = expectedPoints[i];
    if (actual.id !== expected.id) {
      mismatches.push(`Row ${i + 1}: ID mismatch (expected "${expected.id}", got "${actual.id}").`);
    }
    if (actual.code !== expected.code) {
      mismatches.push(`Row ${i + 1}: code mismatch (expected "${expected.code}", got "${actual.code}").`);
    }
    if (
      Math.abs(actual.e - expected.e) > 1e-6 ||
      Math.abs(actual.n - expected.n) > 1e-6 ||
      Math.abs(actual.z - expected.z) > 1e-6
    ) {
      mismatches.push(`Row ${i + 1} ("${expected.id}"): coordinate tolerance (> 1e-6) exceeded.`);
    }
  }

  return {
    verified: mismatches.length === 0,
    unit: parsedUnit,
    pointCount: rows.length,
    mismatches,
    rows,
  };
}

// ---------------------------------------------------------------------------
// G-14: Change and deformation surveys
// ---------------------------------------------------------------------------

export interface DeformationEpochPoint {
  readonly id: string;
  readonly p: Point3D;
}

export interface DeformationEpochInput {
  readonly timestampIso: string;
  readonly regRmseM: number;
  readonly points: readonly DeformationEpochPoint[];
}

export interface DeformationComparisonPoint {
  readonly id: string;
  readonly dxM: number;
  readonly dyM: number;
  readonly dzM: number;
  readonly displacementM: number;
  readonly classification: "measurable-movement" | "within-registration-noise";
}

export interface DeformationSurveyResult {
  readonly epoch1Iso: string;
  readonly epoch2Iso: string;
  readonly elapsedHours: number;
  readonly combinedRegUncertaintyM: number;
  readonly confidenceK: number;
  readonly significanceThresholdM: number;
  readonly measurableMovementCount: number;
  readonly noiseCount: number;
  readonly comparisons: readonly DeformationComparisonPoint[];
}

function indexEpochPoints(epoch: DeformationEpochInput, label: string): Map<string, Point3D> {
  if (epoch.points.length === 0) {
    throw new Error(`${label}.points must contain at least one point.`);
  }
  const map = new Map<string, Point3D>();
  for (let i = 0; i < epoch.points.length; i += 1) {
    const pt = epoch.points[i];
    const id = assertNonEmptyText(pt.id, `${label}.points[${i}].id`);
    if (map.has(id)) {
      throw new Error(`Duplicate point id "${id}" in ${label}.`);
    }
    assertFiniteNumber(pt.p.x, `${label}.points[${i}].p.x`);
    assertFiniteNumber(pt.p.y, `${label}.points[${i}].p.y`);
    assertFiniteNumber(pt.p.z, `${label}.points[${i}].p.z`);
    map.set(id, pt.p);
  }
  return map;
}

export function compareDeformationEpochs(
  epoch1: DeformationEpochInput,
  epoch2: DeformationEpochInput,
  confidenceK = 2.0,
): DeformationSurveyResult {
  const t1 = Date.parse(epoch1.timestampIso);
  const t2 = Date.parse(epoch2.timestampIso);
  if (Number.isNaN(t1) || Number.isNaN(t2)) {
    throw new Error("Both epoch1.timestampIso and epoch2.timestampIso must be valid ISO timestamps.");
  }
  if (t2 <= t1) {
    throw new Error("epoch2.timestampIso must be strictly later than epoch1.timestampIso.");
  }

  assertFiniteNumber(epoch1.regRmseM, "epoch1.regRmseM");
  assertFiniteNumber(epoch2.regRmseM, "epoch2.regRmseM");
  assertFiniteNumber(confidenceK, "confidenceK");
  if (epoch1.regRmseM < 0 || epoch2.regRmseM < 0) {
    throw new Error("epoch1.regRmseM and epoch2.regRmseM must be >= 0.");
  }
  if (confidenceK <= 0) {
    throw new Error("confidenceK must be > 0.");
  }

  const map1 = indexEpochPoints(epoch1, "epoch1");
  const map2 = indexEpochPoints(epoch2, "epoch2");

  for (const id of map1.keys()) {
    if (!map2.has(id)) {
      throw new Error(`Point id "${id}" in epoch1 has no matching point in epoch2.`);
    }
  }
  for (const id of map2.keys()) {
    if (!map1.has(id)) {
      throw new Error(`Point id "${id}" in epoch2 has no matching point in epoch1.`);
    }
  }

  const combinedRegUncertaintyM = Math.hypot(epoch1.regRmseM, epoch2.regRmseM);
  const significanceThresholdM = confidenceK * combinedRegUncertaintyM;

  const comparisons: DeformationComparisonPoint[] = [];
  let measurableMovementCount = 0;
  let noiseCount = 0;

  for (const [id, p1] of map1.entries()) {
    const p2 = map2.get(id)!;
    const dxM = p2.x - p1.x;
    const dyM = p2.y - p1.y;
    const dzM = p2.z - p1.z;
    const displacementM = Math.hypot(dxM, dyM, dzM);
    const classification =
      displacementM > significanceThresholdM ? "measurable-movement" : "within-registration-noise";
    if (classification === "measurable-movement") {
      measurableMovementCount += 1;
    } else {
      noiseCount += 1;
    }
    comparisons.push({
      id,
      dxM,
      dyM,
      dzM,
      displacementM,
      classification,
    });
  }

  return {
    epoch1Iso: epoch1.timestampIso,
    epoch2Iso: epoch2.timestampIso,
    elapsedHours: (t2 - t1) / 3_600_000,
    combinedRegUncertaintyM,
    confidenceK,
    significanceThresholdM,
    measurableMovementCount,
    noiseCount,
    comparisons,
  };
}
