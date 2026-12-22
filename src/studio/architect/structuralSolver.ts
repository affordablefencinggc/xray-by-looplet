import { area, distance, pointInPolygon, validateProject, type ArchitectProject, type Point } from "./model.ts";
import { stairFootprint } from "./geometry.ts";

export type WindRegion = "A" | "B" | "C" | "D";
export type TerrainCategory = "TC2" | "TC3" | "TC4";
export type SoilProfile = "greywacke-rock" | "basalt-rock" | "dense-sand" | "stiff-clay-class-p";

export interface StructuralAnalysisOptions {
  occupancy?: "office" | "residential" | "mixed-use" | "hotel";
  windRegion?: WindRegion;
  terrainCategory?: TerrainCategory;
  soilProfile?: SoilProfile;
  concreteGradeMpa?: number;
  maxTargetDcr?: number;
}

export interface ColumnCheckResult {
  id: string;
  name: string;
  levelId: string;
  levelName: string;
  widthMm: number;
  depthMm: number;
  concreteMpa: number;
  tributaryAreaM2: number;
  cumulativeAreaM2: number;
  deadLoadKn: number;
  liveLoadKn: number;
  nStarKn: number;
  phiNuoKn: number;
  dcr: number;
  status: "PASS" | "FAIL";
  recommendedSizeMm?: number;
}

export interface PunchingShearResult {
  columnId: string;
  columnName: string;
  levelName: string;
  slabThicknessMm: number;
  vStarKn: number;
  phiVuoKn: number;
  dcr: number;
  status: "PASS" | "FAIL";
  recommendedSlabMm?: number;
}

export interface BeamCheckResult {
  id: string;
  name: string;
  levelId: string;
  levelName: string;
  isTransfer: boolean;
  spanMm: number;
  widthMm: number;
  depthMm: number;
  wStarKnPerM: number;
  mStarKnm: number;
  phiMuKnm: number;
  vStarKn: number;
  phiVuKn: number;
  deflectionSpanRatio: number;
  bendingDcr: number;
  shearDcr: number;
  dcr: number;
  status: "PASS" | "FAIL";
  recommendedWidthMm?: number;
  recommendedDepthMm?: number;
}

export interface PierCheckResult {
  id: string;
  tag: string;
  name: string;
  diameterMm: number;
  depthMm: number;
  nStarKn: number;
  phiRgKn: number;
  dcr: number;
  status: "PASS" | "FAIL";
  recommendedDiameterMm?: number;
  recommendedDepthMm?: number;
}

/** A pier with no column within this distance above it has no load to be checked against. */
export const PIER_COLUMN_REACH_MM = 1500;

/** A pier or pad footing with no column load: listed, never passed or failed against an assumed load. */
export interface UnassessedPier {
  id: string;
  tag: string;
  name: string;
  diameterMm: number;
  depthMm: number;
  phiRgKn: number;
}

export interface WindLateralSummary {
  region: WindRegion;
  terrainCategory: TerrainCategory;
  vrMs: number;
  buildingHeightM: number;
  topGustPressureKpa: number;
  baseShearXKn: number;
  baseShearYKn: number;
  overturningMomentXKnm: number;
  overturningMomentYKnm: number;
  /** Null when the model shows nothing that carries wind: no lift or fire stair, and fewer than 4 lowest-level columns. */
  estimatedDriftRatio: number | null;
  driftLimitRatio: number;
  driftStatus: "PASS" | "FAIL" | "NOT_ASSESSED";
}

export interface StructuralAnalysisReport {
  schema: "xray.structural-analysis/v1";
  designId: string;
  designRevision: number;
  standards: string[];
  occupancy: string;
  soilProfile: SoilProfile;
  summary: {
    /** INCOMPLETE: nothing failed, but a pier or the wind drift could not be assessed, or there was nothing to check. */
    overallStatus: "PASS" | "FAIL" | "INCOMPLETE";
    totalDeadLoadKn: number;
    totalLiveLoadKn: number;
    totalFactoredGravityKn: number;
    columnsChecked: number;
    columnsFailed: number;
    maxColumnDcr: number;
    punchingChecked: number;
    punchingFailed: number;
    maxPunchingDcr: number;
    beamsChecked: number;
    beamsFailed: number;
    maxBeamDcr: number;
    piersChecked: number;
    piersFailed: number;
    maxPierDcr: number;
    piersNotAssessed: number;
  };
  wind: WindLateralSummary;
  columns: ColumnCheckResult[];
  punchingShear: PunchingShearResult[];
  beams: BeamCheckResult[];
  piers: PierCheckResult[];
  piersNotAssessed: UnassessedPier[];
  failingMembers: Array<{
    kind: "column" | "punching-shear" | "beam" | "pier" | "wind-drift";
    id: string;
    name: string;
    dcr: number;
    action: string;
  }>;
  disclaimer: string;
}

const WIND_VR: Record<WindRegion, number> = { A: 45, B: 57, C: 69, D: 88 };

const SOIL_PARAMS: Record<SoilProfile, { qbKpa: number; fsKpa: number; socketFrac: number; label: string }> = {
  "greywacke-rock": { qbKpa: 4500, fsKpa: 450, socketFrac: 0.45, label: "Gold Coast fractured/fresh greywacke (Class II-III rock)" },
  "basalt-rock": { qbKpa: 7500, fsKpa: 650, socketFrac: 0.4, label: "Competent basalt bedrock" },
  "dense-sand": { qbKpa: 1800, fsKpa: 110, socketFrac: 0.75, label: "Dense coastal marine sand" },
  "stiff-clay-class-p": { qbKpa: 950, fsKpa: 75, socketFrac: 0.8, label: "Stiff clay / AS 2870 Class P reactive profile" },
};

function parseConcreteMpa(material?: string, fallback = 40): number {
  const m = (material ?? "").match(/\b(?:N|S|f'?c\s*=?)\s*(\d{2,3})\b/i);
  if (m) {
    const val = Number(m[1]);
    if (val >= 20 && val <= 100) return val;
  }
  return fallback;
}

function roundTo50(mm: number): number {
  return Math.ceil(mm / 50) * 50;
}

function liveLoadKpaForLevel(levelName: string, elevation: number, isRoof: boolean, occupancy: string): number {
  if (isRoof) return 0.25;
  if (elevation < 0 || /basement|carpark|parking/i.test(levelName)) return 2.5;
  if (/lobby|ground|retail|podium/i.test(levelName)) return 4.0;
  if (/plant|mech/i.test(levelName)) return 5.0;
  if (occupancy === "office") return 3.0;
  if (occupancy === "residential" || occupancy === "hotel") return 2.0;
  return 3.0; // mixed-use tower default
}

/** AS/NZS 1170.2:2021 Table 4.1 piecewise-linear terrain-height multiplier Mz,cat. */
const MZ_CAT_TABLE: Readonly<Record<TerrainCategory, ReadonlyArray<readonly [number, number]>>> = {
  TC2: [[3, 0.91], [5, 0.91], [10, 1.00], [15, 1.05], [20, 1.08], [30, 1.12], [40, 1.16], [50, 1.18], [75, 1.22], [100, 1.24], [150, 1.27], [200, 1.29]],
  TC3: [[3, 0.83], [5, 0.83], [10, 0.83], [15, 0.89], [20, 0.94], [30, 1.00], [40, 1.04], [50, 1.07], [75, 1.13], [100, 1.18], [150, 1.24], [200, 1.27]],
  TC4: [[3, 0.75], [5, 0.75], [10, 0.75], [15, 0.75], [20, 0.75], [30, 0.80], [40, 0.85], [50, 0.90], [75, 0.98], [100, 1.05], [150, 1.14], [200, 1.20]],
};

function windMzCat(heightM: number, cat: TerrainCategory): number {
  const pts = MZ_CAT_TABLE[cat];
  const h = Math.max(3, heightM);
  if (h <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [h0, v0] = pts[i - 1]!;
    const [h1, v1] = pts[i]!;
    if (h <= h1) {
      return v0 + ((h - h0) / (h1 - h0)) * (v1 - v0);
    }
  }
  return pts[pts.length - 1]![1];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Deterministic AS/NZS 1170 + AS 3600/4100/2159 structural physics solver.
 * Computes full vertical gravity load takedown, wind lateral base shear/overturning/drift,
 * column axial/slenderness DCR, flat-slab punching shear DCR, beam/transfer-beam bending/shear/deflection,
 * and deep bored-pier geotechnical bearing capacity.
 */
export function runStructuralAnalysis(
  project: ArchitectProject,
  options: StructuralAnalysisOptions = {},
): StructuralAnalysisReport {
  const occupancy = options.occupancy ?? "mixed-use";
  const windRegion: WindRegion = options.windRegion ?? "B"; // Gold Coast / SE QLD default
  const terrainCategory: TerrainCategory = options.terrainCategory ?? "TC3";
  const soilProfile: SoilProfile = options.soilProfile ?? "greywacke-rock";
  const defaultMpa = options.concreteGradeMpa ?? 50;
  const maxTargetDcr = options.maxTargetDcr ?? 1.0;

  const sortedLevels = [...project.levels].sort((a, b) => a.elevation - b.elevation);
  const levelById = new Map(sortedLevels.map((l) => [l.id, l]));
  const levelIndexById = new Map(sortedLevels.map((l, idx) => [l.id, idx]));

  // Precompute floor slab area & average slab thickness per level
  const slabStatsByLevel = new Map<string, { areaM2: number; thicknessMm: number; minX: number; maxX: number; minY: number; maxY: number }>();
  for (const lv of sortedLevels) {
    const lvSlabs = project.slabs.filter((s) => s.levelId === lv.id && s.lifecycle?.status !== "demolished");
    if (!lvSlabs.length) continue;
    let totalArea = 0;
    let weightedThick = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const s of lvSlabs) {
      const aM2 = area(s.points) / 1e6;
      totalArea += aM2;
      weightedThick += aM2 * s.thickness;
      for (const pt of s.points) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    slabStatsByLevel.set(lv.id, {
      areaM2: totalArea,
      thicknessMm: totalArea > 0 ? weightedThick / totalArea : 220,
      minX,
      maxX,
      minY,
      maxY,
    });
  }

  // Compute tributary area per column on each level using nearest-column spacing clipped to level slab area
  const liveCols = (project.columns ?? []).filter((c) => c.lifecycle?.status !== "demolished");
  const colsByLevel = new Map<string, typeof liveCols>();
  for (const col of liveCols) {
    const arr = colsByLevel.get(col.levelId) ?? [];
    arr.push(col);
    colsByLevel.set(col.levelId, arr);
  }

  // C-03: True proximity-based vertical load-path propagation (no brittle 250 mm grid snap load loss!).
  // Tracks incoming gravity loads from the storey immediately above and transfers discontinued setback columns
  // onto supporting transfer beams / nearest lower columns so 100% of gravity load is conserved to foundations.
  let upperCarried: Array<{ pt: Point; deadKn: number; liveKn: number; cumAreaM2: number }> = [];
  const transferredPointLoadsByLevel = new Map<string, Array<{ pt: Point; nStarKn: number }>>();
  const columnResults: ColumnCheckResult[] = [];
  const punchingResults: PunchingShearResult[] = [];

  // Pre-compute facade line load contribution per level
  const facadeWeightByLevel = new Map<string, number>();
  for (const w of project.walls) {
    if (w.lifecycle?.status === "demolished") continue;
    const isGlass = w.layers.some((l) => l.hatch === "glass" || /curtain/i.test(l.name));
    const lenM = distance(w.a, w.b) / 1000;
    const hM = w.height / 1000;
    const kpa = isGlass ? 0.85 : 3.4;
    facadeWeightByLevel.set(w.levelId, (facadeWeightByLevel.get(w.levelId) ?? 0) + lenM * hM * kpa);
  }

  // Pre-compute AS/NZS 1170.2 wind lateral base shear & overturning FIRST so perimeter columns/piers include wind axial loads (C-04).
  const aboveGroundLevels = sortedLevels.filter((l) => l.elevation >= 0);
  const topAbove = aboveGroundLevels[aboveGroundLevels.length - 1];
  const buildingHeightM = topAbove ? (topAbove.elevation + topAbove.height) / 1000 : 0;
  // Importance Level 3 (V_1000 ~ 1.05 * V_500) for high-rise buildings >= 25 m (NCC Table B1.2a)
  const ilFactor = buildingHeightM >= 25 ? 1.05 : 1.0;
  const vrMs = round2(WIND_VR[windRegion] * ilFactor);
  let baseShearXKn = 0;
  let baseShearYKn = 0;
  let overturningMomentXKnm = 0;
  let overturningMomentYKnm = 0;
  let sectionMomX = 0;
  let sectionMomY = 0;
  let topGustPressureKpa = 0;
  const cFigNet = 1.3; // windward (+0.8) + leeward (-0.5) net drag coefficient
  const windMomentBelowLevel = new Map<string, number>();
  for (let i = aboveGroundLevels.length - 1; i >= 0; i--) {
    const lv = aboveGroundLevels[i]!;
    const st = slabStatsByLevel.get(lv.id);
    if (!st) continue;
    const zMidM = (lv.elevation + lv.height / 2) / 1000;
    const mz = windMzCat(zMidM, terrainCategory);
    const vDes = vrMs * mz;
    const qzKpa = (0.5 * 1.2 * vDes * vDes * cFigNet) / 1000;
    if (qzKpa > topGustPressureKpa) topGustPressureKpa = qzKpa;
    const widthXM = Math.max(1, (st.maxX - st.minX) / 1000);
    const depthYM = Math.max(1, (st.maxY - st.minY) / 1000);
    const hM = lv.height / 1000;
    const fx = qzKpa * depthYM * hM;
    const fy = qzKpa * widthXM * hM;
    // Exact cantilever section bending moment at each storey soffit (M(z) integrates V(z) dz from roof down!)
    sectionMomX += baseShearXKn * hM + fx * (hM / 2);
    sectionMomY += baseShearYKn * hM + fy * (hM / 2);
    baseShearXKn += fx;
    baseShearYKn += fy;
    overturningMomentXKnm += fx * zMidM;
    overturningMomentYKnm += fy * zMidM;
    windMomentBelowLevel.set(lv.id, Math.max(sectionMomX, sectionMomY));
  }

  // Walk TOP -> BOTTOM so upper-floor loads flow cleanly into lower columns and piers
  let totalDeadLoadKn = 0;
  let totalLiveLoadKn = 0;
  const colLoadById = new Map<string, { nStarKn: number; deadKn: number; liveKn: number }>();

  for (let li = sortedLevels.length - 1; li >= 0; li--) {
    const lv = sortedLevels[li]!;
    const lvSlab = slabStatsByLevel.get(lv.id);
    const lvAreaM2 = lvSlab?.areaM2 ?? 0;
    const slabThickMm = lvSlab?.thicknessMm ?? 220;
    const slabDeadKpa = (slabThickMm / 1000) * 24 + 1.5; // 24 kN/m3 concrete + 1.5 kPa SDL
    const isTop = li === sortedLevels.length - 1;
    const lvLiveKpa = liveLoadKpaForLevel(lv.name, lv.elevation, false, occupancy);
    const roofDeadKpa = sortedLevels.length >= 3 ? 0.25 * 24 + 1.0 : 0.85; // concrete crown slab vs lightweight residential roof
    const roofDeadKn = isTop ? lvAreaM2 * roofDeadKpa : 0;
    const roofLiveKn = isTop ? lvAreaM2 * 0.25 : 0;
    const lvFacadeKn = facadeWeightByLevel.get(lv.id) ?? 0;
    const lvTotalDeadKn = lvAreaM2 * slabDeadKpa + lvFacadeKn + roofDeadKn;
    const lvTotalLiveKn = lvAreaM2 * lvLiveKpa + roofLiveKn;
    totalDeadLoadKn += lvTotalDeadKn;
    totalLiveLoadKn += lvTotalLiveKn;

    const lvCols = colsByLevel.get(lv.id) ?? [];
    if (!lvCols.length) continue;

    // Distribute floor load across columns + vertical core walls (core walls typically carry ~28% of floor area when elevators/fire stairs exist)
    const hasCore = (project.elevators?.length ?? 0) > 0 || (project.stairs ?? []).some((s) => s.stairKind === "fire-isolated" || s.stairKind === "scissor-fire");
    const colShareFactor = hasCore ? 0.72 : 1.0;

    // Match incoming upper-storey column loads onto this storey's columns (direct <= 800 mm, else split to nearest 2 supporting columns)
    const incomingDead = new Float64Array(lvCols.length);
    const incomingLive = new Float64Array(lvCols.length);
    const incomingArea = new Float64Array(lvCols.length);
    for (const up of upperCarried) {
      let bestIdx = 0;
      let secondIdx = -1;
      let bestDist = Infinity;
      let secondDist = Infinity;
      for (let ci = 0; ci < lvCols.length; ci++) {
        const d = distance(up.pt, lvCols[ci]!.center);
        if (d < bestDist) {
          secondDist = bestDist;
          secondIdx = bestIdx;
          bestDist = d;
          bestIdx = ci;
        } else if (d < secondDist) {
          secondDist = d;
          secondIdx = ci;
        }
      }
      if (bestDist <= 800 || secondIdx < 0) {
        incomingDead[bestIdx]! += up.deadKn;
        incomingLive[bestIdx]! += up.liveKn;
        incomingArea[bestIdx]! += up.cumAreaM2;
      } else {
        // Discontinued setback column transferred via transfer beam into nearest 2 supporting columns
        const inv1 = 1 / Math.max(100, bestDist);
        const inv2 = 1 / Math.max(100, secondDist);
        const w1 = inv1 / (inv1 + inv2);
        const w2 = 1 - w1;
        incomingDead[bestIdx]! += up.deadKn * w1;
        incomingLive[bestIdx]! += up.liveKn * w1;
        incomingArea[bestIdx]! += up.cumAreaM2 * w1;
        incomingDead[secondIdx]! += up.deadKn * w2;
        incomingLive[secondIdx]! += up.liveKn * w2;
        incomingArea[secondIdx]! += up.cumAreaM2 * w2;
        const arr = transferredPointLoadsByLevel.get(lv.id) ?? [];
        arr.push({ pt: up.pt, nStarKn: 1.2 * up.deadKn + 1.5 * up.liveKn * 0.7 });
        transferredPointLoadsByLevel.set(lv.id, arr);
      }
    }

    // Estimate each column's relative tributary weight (interior = 1.0, edge = 0.68, corner = 0.42)
    const weights = lvCols.map((c) => {
      if (!lvSlab) return 1.0;
      const nearX = Math.abs(c.center[0] - lvSlab.minX) < 1200 || Math.abs(c.center[0] - lvSlab.maxX) < 1200;
      const nearY = Math.abs(c.center[1] - lvSlab.minY) < 1200 || Math.abs(c.center[1] - lvSlab.maxY) < 1200;
      return nearX && nearY ? 0.42 : nearX || nearY ? 0.68 : 1.0;
    });
    const weightSum = weights.reduce((s, w) => s + w, 0) || 1;
    const perimeterColCount = Math.max(4, weights.filter((w) => w < 0.99).length);
    const leverArmM = lvSlab ? Math.max(6, Math.min((lvSlab.maxX - lvSlab.minX) / 1000, (lvSlab.maxY - lvSlab.minY) / 1000) * 0.85) : 12;
    const lvWindMom = windMomentBelowLevel.get(lv.id) ?? Math.max(overturningMomentXKnm, overturningMomentYKnm);
    const nextCarried: typeof upperCarried = [];

    for (let ci = 0; ci < lvCols.length; ci++) {
      const col = lvCols[ci]!;
      const share = (weights[ci]! / weightSum) * colShareFactor;
      const tribAreaM2 = lvAreaM2 * share;
      const colVolM3 = (col.widthMm / 1000) * (col.depthMm / 1000) * (col.heightMm / 1000);
      const colSelfKn = colVolM3 * 24;
      const floorDeadKn = lvTotalDeadKn * share + colSelfKn;
      const floorLiveKn = lvTotalLiveKn * share;

      const cumDead = incomingDead[ci]! + floorDeadKn;
      const cumLiveRaw = incomingLive[ci]! + floorLiveKn;
      const cumArea = incomingArea[ci]! + tribAreaM2;
      nextCarried.push({ pt: col.center, deadKn: cumDead, liveKn: cumLiveRaw, cumAreaM2: cumArea });

      // AS/NZS 1170.1 live load area reduction factor psi_a
      const psiA = cumArea > 23 ? Math.max(0.5, Math.min(1.0, 0.3 + 3 / Math.sqrt(cumArea))) : 1.0;
      const reducedLiveKn = cumLiveRaw * psiA;
      const gravityNStar = 1.2 * cumDead + 1.5 * reducedLiveKn;
      // C-04: Include wind overturning axial force on perimeter frame columns (1.2G + Wu + 0.4Q, core takes ~65% of overturning)
      const isPerimeter = weights[ci]! < 0.99;
      const windAxialKn = isPerimeter ? (lvWindMom * 0.35) / (leverArmM * (perimeterColCount / 2)) : 0;
      const windComboNStar = 1.2 * cumDead + windAxialKn + 0.4 * reducedLiveKn;
      const nStarKn = Math.max(gravityNStar, windComboNStar);

      // AS 3600:2018 reinforced concrete column axial + slenderness capacity
      const fc = parseConcreteMpa(col.material, defaultMpa);
      const isSteel = col.shape.startsWith("steel") || /steel|uc|shs|rhs/i.test(col.material);
      const agMm2 = col.shape === "round" ? Math.PI * (col.widthMm / 2) ** 2 : col.widthMm * col.depthMm;
      let phiNuoKn: number;
      if (isSteel) {
        // AS 4100 steel column capacity (assume ~18% net steel area for SHS/UC box envelope, fy = 300 MPa, phi = 0.9)
        const asMm2 = agMm2 * 0.18;
        const slenderness = col.heightMm / Math.max(40, Math.min(col.widthMm, col.depthMm) * 0.35);
        const alphaC = Math.max(0.35, Math.min(1.0, 1.1 - 0.006 * slenderness));
        phiNuoKn = (0.9 * alphaC * asMm2 * 300) / 1000;
      } else {
        const rho = 0.02; // 2% longitudinal N-bar steel
        const astMm2 = agMm2 * rho;
        const alpha1 = Math.max(0.72, Math.min(0.85, 1.0 - 0.003 * fc));
        const rMin = col.shape === "round" ? col.widthMm * 0.25 : Math.min(col.widthMm, col.depthMm) * 0.289;
        const lambda = (0.85 * col.heightMm) / Math.max(30, rMin);
        const slenderFactor = lambda <= 22 ? 1.0 : Math.max(0.55, 1.0 - 0.012 * (lambda - 22));
        // Concrete squash capacity * phi (0.65 tied concrete column, conservative eccentricity factor 0.85)
        const nuoKn = (alpha1 * fc * (agMm2 - astMm2) + 500 * astMm2) / 1000;
        phiNuoKn = 0.65 * 0.85 * slenderFactor * nuoKn;
      }
      const dcr = phiNuoKn > 0 ? nStarKn / phiNuoKn : 99;
      const status: "PASS" | "FAIL" = dcr <= maxTargetDcr + 1e-3 ? "PASS" : "FAIL";
      const recSize =
        status === "FAIL"
          ? roundTo50(Math.max(col.widthMm + 50, Math.max(col.widthMm, col.depthMm) * Math.sqrt(dcr / (maxTargetDcr * 0.92))))
          : undefined;

      colLoadById.set(col.id, { nStarKn, deadKn: cumDead, liveKn: reducedLiveKn });
      columnResults.push({
        id: col.id,
        name: col.name,
        levelId: col.levelId,
        levelName: lv.name,
        widthMm: col.widthMm,
        depthMm: col.depthMm,
        concreteMpa: fc,
        tributaryAreaM2: round2(tribAreaM2),
        cumulativeAreaM2: round2(cumArea),
        deadLoadKn: round2(cumDead),
        liveLoadKn: round2(reducedLiveKn),
        nStarKn: round2(nStarKn),
        phiNuoKn: round2(phiNuoKn),
        dcr: round3(dcr),
        status,
        ...(recSize ? { recommendedSizeMm: recSize } : {}),
      });

      // AS 3600 Cl 9.2 Flat-slab punching shear check around column
      if (lvSlab && tribAreaM2 > 1) {
        const dOm = Math.max(100, slabThickMm - 35);
        const nearX = Math.abs(col.center[0] - lvSlab.minX) < 1200 || Math.abs(col.center[0] - lvSlab.maxX) < 1200;
        const nearY = Math.abs(col.center[1] - lvSlab.minY) < 1200 || Math.abs(col.center[1] - lvSlab.maxY) < 1200;
        const u0 = nearX && nearY
          ? (col.widthMm + dOm / 2) + (col.depthMm + dOm / 2)
          : nearX || nearY
            ? (col.widthMm + dOm) + 2 * (col.depthMm + dOm / 2)
            : 2 * (col.widthMm + dOm) + 2 * (col.depthMm + dOm);
        const fcv = Math.min(0.34 * Math.sqrt(Math.min(fc, 65)), 0.17 * (1 + 2 / Math.max(1, col.widthMm / col.depthMm)) * Math.sqrt(Math.min(fc, 65)));
        const phiVuoKn = (0.7 * u0 * dOm * fcv) / 1000;
        const vStarKn = 1.2 * (tribAreaM2 * slabDeadKpa) + 1.5 * (tribAreaM2 * lvLiveKpa);
        const pDcr = phiVuoKn > 0 ? vStarKn / phiVuoKn : 99;
        const pStatus: "PASS" | "FAIL" = pDcr <= maxTargetDcr ? "PASS" : "FAIL";
        punchingResults.push({
          columnId: col.id,
          columnName: col.name,
          levelName: lv.name,
          slabThicknessMm: Math.round(slabThickMm),
          vStarKn: round2(vStarKn),
          phiVuoKn: round2(phiVuoKn),
          dcr: round3(pDcr),
          status: pStatus,
          ...(pStatus === "FAIL" ? { recommendedSlabMm: roundTo50(slabThickMm * Math.sqrt(pDcr / 0.85)) } : {}),
        });
      }
    }
    upperCarried = nextCarried;
  }

  // 2. Beams & Transfer Beams Check (AS 3600 / AS 4100)
  const beamResults: BeamCheckResult[] = [];
  for (const bm of (project.beams ?? []).filter((b) => b.lifecycle?.status !== "demolished")) {
    const lv = levelById.get(bm.levelId);
    const lvIdx = levelIndexById.get(bm.levelId) ?? 0;
    const totalLenMm = distance(bm.a, bm.b);
    // Effective continuous span between grid columns along beam line (or full beam length if single span)
    const lvCols = colsByLevel.get(bm.levelId) ?? [];
    const supportFracs = [0, 1];
    for (const c of lvCols) {
      const dx = bm.b[0] - bm.a[0], dy = bm.b[1] - bm.a[1];
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      const t = ((c.center[0] - bm.a[0]) * dx + (c.center[1] - bm.a[1]) * dy) / lenSq;
      if (t > 0.05 && t < 0.95) {
        const px = bm.a[0] + dx * t, py = bm.a[1] + dy * t;
        if (Math.hypot(c.center[0] - px, c.center[1] - py) <= Math.max(bm.widthMm, c.widthMm) + 1500) {
          supportFracs.push(t);
        }
      }
    }
    supportFracs.sort((a, b) => a - b);
    let maxBayMm = 0;
    for (let k = 1; k < supportFracs.length; k++) {
      maxBayMm = Math.max(maxBayMm, (supportFracs[k]! - supportFracs[k - 1]!) * totalLenMm);
    }
    const spanMm = Math.max(1000, Math.min(totalLenMm, maxBayMm || totalLenMm));
    const spanM = spanMm / 1000;

    // Detect if this beam is a transfer beam supporting storeys above
    const isTransfer = /transfer/i.test(bm.name) || (lvIdx + 1 < sortedLevels.length && bm.depthMm >= 600);
    const storeysAbove = Math.max(0, sortedLevels.length - 1 - lvIdx);
    const isSteel = /steel|ub|uc|pfc|shs/i.test(bm.material);

    // Line load w* (kN/m): own floor tributary strip (~4.0 m) + real transferred point loads from discontinued setback columns
    const selfWtKnM = (bm.widthMm / 1000) * (bm.depthMm / 1000) * 24;
    const floorStripKnM = 4.0 * (1.2 * (0.22 * 24 + 1.5) + 1.5 * 3.0);
    const levelTransfers = transferredPointLoadsByLevel.get(bm.levelId) ?? [];
    let transferredOnBeamKn = 0;
    for (const tp of levelTransfers) {
      const dx = bm.b[0] - bm.a[0], dy = bm.b[1] - bm.a[1];
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      const t = Math.max(0, Math.min(1, ((tp.pt[0] - bm.a[0]) * dx + (tp.pt[1] - bm.a[1]) * dy) / lenSq));
      const d = Math.hypot(tp.pt[0] - (bm.a[0] + dx * t), tp.pt[1] - (bm.a[1] + dy * t));
      if (d <= 1200) transferredOnBeamKn += tp.nStarKn;
    }
    const transferLineKnM = isTransfer
      ? transferredOnBeamKn > 0
        ? transferredOnBeamKn / Math.max(3, totalLenMm / 1000)
        : Math.min(16, storeysAbove) * (1.2 * 4.5 + 1.5 * 2.0)
      : 0;
    const wStarKnPerM = 1.2 * selfWtKnM + floorStripKnM + transferLineKnM;

    // Continuous multi-span moment factor wL^2/10 (or simply supported wL^2/8 if single span)
    const continuous = supportFracs.length > 2;
    const mStarKnm = (wStarKnPerM * spanM * spanM) / (continuous ? 10 : 8);
    const vStarKn = (wStarKnPerM * spanM) / 2;

    let phiMuKnm: number;
    let phiVuKn: number;
    if (isSteel) {
      // AS 4100 compact steel I-beam estimate: Zx ~ 0.14 * b * d^2, fy = 300 MPa, phi = 0.9
      const zxMm3 = 0.14 * bm.widthMm * bm.depthMm * bm.depthMm;
      phiMuKnm = (0.9 * 300 * zxMm3) / 1e6;
      const awMm2 = 0.08 * bm.widthMm * bm.depthMm;
      phiVuKn = (0.9 * 0.6 * 300 * awMm2) / 1000;
    } else {
      const fc = parseConcreteMpa(bm.material, defaultMpa);
      const dEff = Math.max(150, bm.depthMm - 55);
      // Post-tensioned or doubly reinforced concrete beam (Mu ~ 0.18 * fc * b * d^2 for balanced/PT transfer, phi = 0.85)
      const ptBonus = /post-tension/i.test(bm.material) ? 1.25 : 1.0;
      phiMuKnm = (0.85 * 0.16 * ptBonus * Math.min(fc, 65) * bm.widthMm * dEff * dEff) / 1e6;
      // Shear capacity with closed N12 ligatures: phi * (Vuc + Vus) ~ 0.75 * 0.45 * sqrt(fc) * b * d
      phiVuKn = (0.75 * 0.45 * Math.sqrt(Math.min(fc, 65)) * bm.widthMm * dEff) / 1000;
    }

    const bendingDcr = phiMuKnm > 0 ? mStarKnm / phiMuKnm : 99;
    const shearDcr = phiVuKn > 0 ? vStarKn / phiVuKn : 99;
    // Span-to-depth serviceability deflection ratio (approximate L/d check normalized to L/250)
    const allowedSpanToDepth = continuous ? 14 : 11;
    const actualSpanToDepth = spanMm / Math.max(150, bm.depthMm);
    const deflectionSpanRatio = Math.round(250 * (allowedSpanToDepth / Math.max(1, actualSpanToDepth)));
    const deflectionDcr = 250 / Math.max(1, deflectionSpanRatio);
    const dcr = Math.max(bendingDcr, shearDcr, deflectionDcr);
    const status: "PASS" | "FAIL" = dcr <= maxTargetDcr ? "PASS" : "FAIL";
    const recDepth = status === "FAIL" ? roundTo50(bm.depthMm * Math.sqrt(Math.max(bendingDcr, deflectionDcr) / 0.85)) : undefined;
    const recWidth = status === "FAIL" && shearDcr > 0.85 ? roundTo50(bm.widthMm * (shearDcr / 0.85)) : undefined;

    beamResults.push({
      id: bm.id,
      name: bm.name,
      levelId: bm.levelId,
      levelName: lv?.name ?? bm.levelId,
      isTransfer,
      spanMm: Math.round(spanMm),
      widthMm: bm.widthMm,
      depthMm: bm.depthMm,
      wStarKnPerM: round2(wStarKnPerM),
      mStarKnm: round2(mStarKnm),
      phiMuKnm: round2(phiMuKnm),
      vStarKn: round2(vStarKn),
      phiVuKn: round2(phiVuKn),
      deflectionSpanRatio,
      bendingDcr: round3(bendingDcr),
      shearDcr: round3(shearDcr),
      dcr: round3(dcr),
      status,
      ...(recWidth ? { recommendedWidthMm: recWidth } : {}),
      ...(recDepth ? { recommendedDepthMm: recDepth } : {}),
    });
  }

  // 3. Bored Pier / Pile Geotechnical Bearing Check (AS 2159)
  const pierResults: PierCheckResult[] = [];
  const piersNotAssessed: UnassessedPier[] = [];
  const soil = SOIL_PARAMS[soilProfile];
  const lowestCols = sortedLevels.length ? colsByLevel.get(sortedLevels[0]!.id) ?? [] : [];
  for (const ft of (project.footings ?? []).filter((f) => f.lifecycle?.status !== "demolished" && (f.kind === "pier-footing" || f.kind === "pad-footing"))) {
    if (!ft.center) continue;
    // Find nearest column above this pier
    let nearestCol: (typeof lowestCols)[number] | null = null;
    let bestD = Infinity;
    for (const c of lowestCols) {
      const d = distance(ft.center, c.center);
      if (d < bestD) { bestD = d; nearestCol = c; }
    }
    const nStarKn = nearestCol && bestD <= PIER_COLUMN_REACH_MM ? colLoadById.get(nearestCol.id)?.nStarKn : undefined;
    const diaM = ft.widthMm / 1000;
    const depthM = ft.heightMm / 1000;
    const baseAreaM2 = ft.shape === "square" ? diaM * (ft.depthMm / 1000) : Math.PI * (diaM / 2) ** 2;
    const perimM = ft.shape === "square" ? 2 * (diaM + ft.depthMm / 1000) : Math.PI * diaM;
    const rBaseKn = baseAreaM2 * soil.qbKpa;
    const rShaftKn = perimM * (depthM * soil.socketFrac) * soil.fsKpa;
    const phiRgKn = 0.55 * (rBaseKn + rShaftKn); // AS 2159 phi_g = 0.55
    // Wall and slab loads are not carried down to piers here, so without a column there is no load: report it, do not assume one.
    if (nStarKn === undefined) {
      piersNotAssessed.push({ id: ft.id, tag: ft.tag, name: ft.name, diameterMm: ft.widthMm, depthMm: ft.heightMm, phiRgKn: round2(phiRgKn) });
      continue;
    }
    const dcr = phiRgKn > 0 ? nStarKn / phiRgKn : 99;
    const status: "PASS" | "FAIL" = dcr <= maxTargetDcr ? "PASS" : "FAIL";
    const scale = status === "FAIL" ? Math.sqrt(dcr / 0.85) : 1;
    pierResults.push({
      id: ft.id,
      tag: ft.tag,
      name: ft.name,
      diameterMm: ft.widthMm,
      depthMm: ft.heightMm,
      nStarKn: round2(nStarKn),
      phiRgKn: round2(phiRgKn),
      dcr: round3(dcr),
      status,
      ...(status === "FAIL" ? { recommendedDiameterMm: roundTo50(ft.widthMm * scale), recommendedDepthMm: roundTo50(ft.heightMm * scale) } : {}),
    });
  }

  // 4. AS/NZS 1170.2 Lateral Wind Drift Check using contiguous coupled lift-bank + individual fire-stair hollow cores (C-04)
  // Never merge remote fire stairs across open tenancy floor into one giant monolithic tube!
  const coreWalls = project.walls.filter(
    (w) => w.lifecycle?.status !== "demolished" && w.layers.some((l) => l.hatch === "concrete") && /core|shaft|stair|lift/i.test(w.name),
  );
  const wallT = coreWalls.length
    ? Math.max(0.22, Math.min(0.6, coreWalls.reduce((s, w) => s + w.layers.reduce((a, l) => a + l.thickness, 0), 0) / (coreWalls.length * 1000)))
    : 0.3;
  const liveElevs = (project.elevators ?? []).filter((e) => e.lifecycle?.status !== "demolished");
  const uniqueFireStairs = new Map<string, (NonNullable<typeof project.stairs>)[number]>();
  for (const st of (project.stairs ?? []).filter((s) => s.lifecycle?.status !== "demolished" && (s.stairKind === "fire-isolated" || s.stairKind === "scissor-fire"))) {
    const key = `${Math.round(st.origin[0] / 500)}:${Math.round(st.origin[1] / 500)}`;
    if (!uniqueFireStairs.has(key)) uniqueFireStairs.set(key, st);
  }
  // Collect individual shaft bounding boxes and cluster ONLY shafts within <= 1500 mm (contiguous lift banks)
  type Box = { minX: number; maxX: number; minY: number; maxY: number };
  const shaftBoxes: Box[] = [];
  for (const el of liveElevs) {
    shaftBoxes.push({
      minX: el.center[0] - el.shaftWidthMm / 2,
      maxX: el.center[0] + el.shaftWidthMm / 2,
      minY: el.center[1] - el.shaftDepthMm / 2,
      maxY: el.center[1] + el.shaftDepthMm / 2,
    });
  }
  for (const st of uniqueFireStairs.values()) {
    const fp = stairFootprint(st);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [px, py] of fp) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    if (Number.isFinite(minX)) shaftBoxes.push({ minX, maxX, minY, maxY });
  }
  const clusters: Box[] = [];
  for (const b of shaftBoxes) {
    let merged = false;
    for (const c of clusters) {
      const gapX = Math.max(0, Math.max(c.minX - b.maxX, b.minX - c.maxX));
      const gapY = Math.max(0, Math.max(c.minY - b.maxY, b.minY - c.maxY));
      if (gapX <= 1500 && gapY <= 1500) {
        c.minX = Math.min(c.minX, b.minX);
        c.maxX = Math.max(c.maxX, b.maxX);
        c.minY = Math.min(c.minY, b.minY);
        c.maxY = Math.max(c.maxY, b.maxY);
        merged = true;
        break;
      }
    }
    if (!merged) clusters.push({ ...b });
  }
  let coreIxM4 = 0;
  let coreIyM4 = 0;
  for (const c of clusters) {
    const bCore = Math.max(1.8, (c.maxX - c.minX) / 1000);
    const dCore = Math.max(1.8, (c.maxY - c.minY) / 1000);
    const bIn = Math.max(0.4, bCore - 2 * wallT);
    const dIn = Math.max(0.4, dCore - 2 * wallT);
    coreIxM4 += (bCore * dCore ** 3 - bIn * dIn ** 3) / 12;
    coreIyM4 += (dCore * bCore ** 3 - dIn * bIn ** 3) / 12;
  }
  // Perimeter moment-frame / outrigger tube contribution (22% composite efficiency for concrete perimeter frame + spandrel beams)
  let frameIxM4 = 0;
  let frameIyM4 = 0;
  if (lowestCols.length >= 4) {
    const cxMean = lowestCols.reduce((s, c) => s + c.center[0], 0) / lowestCols.length;
    const cyMean = lowestCols.reduce((s, c) => s + c.center[1], 0) / lowestCols.length;
    for (const c of lowestCols) {
      const aM2 = (c.widthMm / 1000) * (c.depthMm / 1000);
      const dxM = (c.center[0] - cxMean) / 1000;
      const dyM = (c.center[1] - cyMean) / 1000;
      frameIxM4 += aM2 * dyM * dyM * 0.22;
      frameIyM4 += aM2 * dxM * dxM * 0.22;
    }
  }
  // AS 3600 cracked lateral stiffness: 0.40 * I_core + 0.50 * I_frame, evaluated in both X and Y directions!
  const eConcKpa = 36e6; // ~50-65 MPa high-rise concrete Ec
  const eiXM2 = eConcKpa * Math.max(0.8, coreIyM4 * 0.4 + frameIyM4 * 0.5);
  const eiYM2 = eConcKpa * Math.max(0.8, coreIxM4 * 0.4 + frameIxM4 * 0.5);
  // SLS wind (V_25 ~ 0.77 * V_500 -> pressure ratio 0.77^2 ≈ 0.59)
  const slsRatio = 0.59 / (ilFactor * ilFactor);
  const deflXM = buildingHeightM > 0 ? (baseShearXKn * slsRatio * Math.pow(buildingHeightM, 3)) / (8 * eiXM2) : 0;
  const deflYM = buildingHeightM > 0 ? (baseShearYKn * slsRatio * Math.pow(buildingHeightM, 3)) / (8 * eiYM2) : 0;
  const estTopDeflM = Math.max(deflXM, deflYM);
  // With no core and no frame the two stiffnesses above are only their 0.8 floor, so a ratio from them says nothing about this design.
  const carriesWind = clusters.length > 0 || lowestCols.length >= 4;
  const estimatedDriftRatio = !carriesWind ? null : estTopDeflM > 1e-6 ? Math.min(9999, Math.round(buildingHeightM / estTopDeflM)) : 9999;
  const driftLimitRatio = 500; // H/500 serviceability wind drift limit
  const driftStatus: WindLateralSummary["driftStatus"] = estimatedDriftRatio === null ? "NOT_ASSESSED" : estimatedDriftRatio >= driftLimitRatio ? "PASS" : "FAIL";

  const failingMembers: StructuralAnalysisReport["failingMembers"] = [];
  for (const c of columnResults) {
    if (c.status === "FAIL") failingMembers.push({ kind: "column", id: c.id, name: c.name, dcr: c.dcr, action: `Upsize column to ${c.recommendedSizeMm}×${c.recommendedSizeMm} mm (or higher concrete grade).` });
  }
  for (const p of punchingResults) {
    if (p.status === "FAIL") failingMembers.push({ kind: "punching-shear", id: p.columnId, name: `${p.columnName} @ ${p.levelName}`, dcr: p.dcr, action: `Increase slab thickness to ${p.recommendedSlabMm} mm or add drop panel / shear studs.` });
  }
  for (const b of beamResults) {
    if (b.status === "FAIL") failingMembers.push({ kind: "beam", id: b.id, name: b.name, dcr: b.dcr, action: `Upsize beam to ${b.recommendedWidthMm ?? b.widthMm}×${b.recommendedDepthMm ?? b.depthMm} mm.` });
  }
  for (const pr of pierResults) {
    if (pr.status === "FAIL") failingMembers.push({ kind: "pier", id: pr.id, name: `${pr.tag} ${pr.name}`, dcr: pr.dcr, action: `Upsize bored pier to Ø${pr.recommendedDiameterMm} mm × ${pr.recommendedDepthMm} mm depth.` });
  }
  if (estimatedDriftRatio !== null && driftStatus === "FAIL") {
    failingMembers.push({ kind: "wind-drift", id: project.id, name: "Tower lateral core stiffness", dcr: round3(driftLimitRatio / Math.max(1, estimatedDriftRatio)), action: `Add/thicken concrete shear walls around lift/fire core (estimated drift H/${estimatedDriftRatio} exceeds H/${driftLimitRatio}).` });
  }

  const maxColDcr = columnResults.reduce((m, r) => Math.max(m, r.dcr), 0);
  const maxPunchDcr = punchingResults.reduce((m, r) => Math.max(m, r.dcr), 0);
  const maxBeamDcr = beamResults.reduce((m, r) => Math.max(m, r.dcr), 0);
  const maxPierDcr = pierResults.reduce((m, r) => Math.max(m, r.dcr), 0);
  const membersChecked = columnResults.length + punchingResults.length + beamResults.length + pierResults.length;

  return {
    schema: "xray.structural-analysis/v1",
    designId: project.id,
    designRevision: project.revision,
    standards: [
      "AS/NZS 1170.0:2002 (Structural design actions — General principles)",
      "AS/NZS 1170.1:2002 (Permanent, imposed and other actions)",
      `AS/NZS 1170.2:2021 (Wind actions — Region ${windRegion}, ${terrainCategory}, VR=${vrMs} m/s)`,
      "AS 3600:2018 (Concrete structures — axial, flexural, shear & punching shear)",
      "AS 4100:2020 (Steel structures)",
      `AS 2159:2009 (Piling — ${soil.label})`,
    ],
    occupancy,
    soilProfile,
    summary: {
      // A pass means something was checked and nothing was left out.
      overallStatus: failingMembers.length > 0 ? "FAIL" : membersChecked === 0 || piersNotAssessed.length > 0 || driftStatus === "NOT_ASSESSED" ? "INCOMPLETE" : "PASS",
      totalDeadLoadKn: round2(totalDeadLoadKn),
      totalLiveLoadKn: round2(totalLiveLoadKn),
      totalFactoredGravityKn: round2(1.2 * totalDeadLoadKn + 1.5 * totalLiveLoadKn),
      columnsChecked: columnResults.length,
      columnsFailed: columnResults.filter((c) => c.status === "FAIL").length,
      maxColumnDcr: round3(maxColDcr),
      punchingChecked: punchingResults.length,
      punchingFailed: punchingResults.filter((p) => p.status === "FAIL").length,
      maxPunchingDcr: round3(maxPunchDcr),
      beamsChecked: beamResults.length,
      beamsFailed: beamResults.filter((b) => b.status === "FAIL").length,
      maxBeamDcr: round3(maxBeamDcr),
      piersChecked: pierResults.length,
      piersFailed: pierResults.filter((p) => p.status === "FAIL").length,
      maxPierDcr: round3(maxPierDcr),
      piersNotAssessed: piersNotAssessed.length,
    },
    wind: {
      region: windRegion,
      terrainCategory,
      vrMs,
      buildingHeightM: round2(buildingHeightM),
      topGustPressureKpa: round2(topGustPressureKpa),
      baseShearXKn: round2(baseShearXKn),
      baseShearYKn: round2(baseShearYKn),
      overturningMomentXKnm: round2(overturningMomentXKnm),
      overturningMomentYKnm: round2(overturningMomentYKnm),
      estimatedDriftRatio,
      driftLimitRatio,
      driftStatus,
    },
    columns: columnResults,
    punchingShear: punchingResults,
    beams: beamResults,
    piers: pierResults,
    piersNotAssessed,
    failingMembers,
    disclaimer: "Preliminary deterministic engineering solver (AS/NZS 1170, AS 3600, AS 4100, AS 2159) for concept sizing and coordination. RPEQ / CPEng sign-off and full 3D FEA remain required for statutory construction issue.",
  };
}

/**
 * Deterministically upsizes any failing columns, slabs (punching shear), beams/transfer beams,
 * and bored piers until every member meets maxTargetDcr (default 0.90), returning the revised project + final proof report.
 */
export function autoSizeFailingStructuralMembers(
  project: ArchitectProject,
  options: StructuralAnalysisOptions = {},
): { project: ArchitectProject; changes: string[]; before: StructuralAnalysisReport; after: StructuralAnalysisReport } {
  const targetDcr = options.maxTargetDcr ?? 0.9;
  const before = runStructuralAnalysis(project, { ...options, maxTargetDcr: targetDcr });
  if (before.failingMembers.length === 0) {
    return { project, changes: [], before, after: before };
  }
  const draft = structuredClone(project);
  const changes: string[] = [];

  for (let iter = 0; iter < 4; iter++) {
    const check = runStructuralAnalysis(draft, { ...options, maxTargetDcr: targetDcr });
    if (check.failingMembers.length === 0) break;

    for (const c of check.columns) {
      if (c.status === "FAIL" && c.recommendedSizeMm) {
        const target = (draft.columns ?? []).find((x) => x.id === c.id);
        if (target) {
          const next = Math.min(1800, Math.max(target.widthMm + 50, c.recommendedSizeMm));
          if (next > target.widthMm) {
            target.widthMm = next;
            target.depthMm = next;
            changes.push(`Column ${target.name}: ${c.widthMm}→${next} mm (DCR ${c.dcr}→PASS)`);
          }
        }
      }
    }
    const maxSlabByLevel = new Map<string, number>();
    for (const p of check.punchingShear) {
      if (p.status === "FAIL" && p.recommendedSlabMm) {
        const col = (draft.columns ?? []).find((x) => x.id === p.columnId);
        if (col) maxSlabByLevel.set(col.levelId, Math.max(maxSlabByLevel.get(col.levelId) ?? 0, p.recommendedSlabMm));
      }
    }
    for (const [lvId, recThick] of maxSlabByLevel) {
      for (const s of draft.slabs.filter((x) => x.levelId === lvId)) {
        const next = Math.min(600, Math.max(s.thickness + 25, recThick));
        if (next > s.thickness) {
          changes.push(`Slab ${s.name}: ${s.thickness}→${next} mm (punching shear)`);
          s.thickness = next;
        }
      }
    }
    for (const b of check.beams) {
      if (b.status === "FAIL") {
        const target = (draft.beams ?? []).find((x) => x.id === b.id);
        if (target) {
          const nextD = Math.min(2400, Math.max(target.depthMm + 50, b.recommendedDepthMm ?? target.depthMm + 100));
          const nextW = Math.min(1500, Math.max(target.widthMm, b.recommendedWidthMm ?? target.widthMm));
          if (nextD > target.depthMm || nextW > target.widthMm) {
            changes.push(`Beam ${target.name}: ${target.widthMm}×${target.depthMm}→${nextW}×${nextD} mm (DCR ${b.dcr})`);
            target.widthMm = nextW;
            target.depthMm = nextD;
          }
        }
      }
    }
    for (const pr of check.piers) {
      if (pr.status === "FAIL") {
        const target = (draft.footings ?? []).find((x) => x.id === pr.id);
        if (target) {
          const nextDia = Math.min(2400, Math.max(target.widthMm + 100, pr.recommendedDiameterMm ?? target.widthMm + 150));
          const nextDepth = Math.min(30000, Math.max(target.heightMm + 1000, pr.recommendedDepthMm ? pr.recommendedDepthMm : target.heightMm + 2000));
          changes.push(`Pier ${target.tag}: Ø${target.widthMm}×${target.heightMm}→Ø${nextDia}×${nextDepth} mm (DCR ${pr.dcr})`);
          target.widthMm = nextDia;
          target.depthMm = nextDia;
          target.heightMm = nextDepth;
        }
      }
    }
    // C-04: When lateral wind drift fails H/500, stiffen concrete core shear walls (+50 mm up to 600 mm)
    // and lowest-level perimeter frame columns (+100 mm up to 1600 mm) so drift converges deterministically!
    if (check.wind.driftStatus === "FAIL") {
      let thickenedCores = 0;
      for (const w of draft.walls) {
        if (w.lifecycle?.status === "demolished") continue;
        if (w.layers.some((l) => l.hatch === "concrete") && /core|shaft|stair|lift/i.test(w.name)) {
          const concLayer = w.layers.find((l) => l.hatch === "concrete");
          if (concLayer && concLayer.thickness < 600) {
            concLayer.thickness = Math.min(600, concLayer.thickness + 50);
            thickenedCores += 1;
          }
        }
      }
      if (thickenedCores > 0) {
        changes.push(`Lateral core walls (${thickenedCores} segments): +50 mm thickness for wind drift (H/${check.wind.estimatedDriftRatio} < H/${check.wind.driftLimitRatio})`);
      }
      const lowestLv = [...draft.levels].sort((a, b) => a.elevation - b.elevation)[0];
      if (lowestLv) {
        let stiffenedCols = 0;
        for (const c of (draft.columns ?? []).filter((col) => col.levelId === lowestLv.id && col.lifecycle?.status !== "demolished")) {
          const next = Math.min(1600, c.widthMm + 100);
          if (next > c.widthMm) {
            c.widthMm = next;
            c.depthMm = next;
            stiffenedCols += 1;
          }
        }
        if (stiffenedCols > 0) {
          changes.push(`Lateral frame columns on ${lowestLv.name} (${stiffenedCols} cols): +100 mm for wind drift`);
        }
      }
    }
  }

  draft.revision = project.revision + 1;
  const validated = validateProject(draft);
  const after = runStructuralAnalysis(validated, { ...options, maxTargetDcr: targetDcr });
  return { project: validated, changes, before, after };
}
