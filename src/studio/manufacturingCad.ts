import { sha256 } from "@noble/hashes/sha2.js";

// Manufacturing, mechanical design & fabrication engineering models (M-01..M-14).
// All calculations are deterministic draft engineering checks; not externally certified.

export interface Point3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function assertFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
  return value;
}

function assertPositiveFinite(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number.`);
  }
  return value;
}

function assertNonNegativeFinite(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a non-negative finite number.`);
  }
  return value;
}

function assertNonEmptyString(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must be non-empty.`);
  }
  return trimmed;
}

function assertPoint3D(pt: Point3D, label: string): Point3D {
  return {
    x: assertFinite(pt.x, `${label}.x`),
    y: assertFinite(pt.y, `${label}.y`),
    z: assertFinite(pt.z, `${label}.z`),
  };
}

function assertUniqueIds(ids: readonly string[], label: string): void {
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = assertNonEmptyString(raw, label);
    if (seen.has(id)) {
      throw new Error(`Duplicate ${label}: "${id}".`);
    }
    seen.add(id);
  }
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalValue(item));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = canonicalValue(record[key]);
    }
    return sorted;
  }
  return value;
}

function canonicalJson(payload: unknown): string {
  return JSON.stringify(canonicalValue(payload));
}

function sha256Hex(serialized: string): string {
  const bytes = new TextEncoder().encode(serialized);
  const digest = sha256(bytes);
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && (typeof value === "object" || typeof value === "function")) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      const child = (value as Record<string, unknown>)[key];
      if (child !== null && (typeof child === "object" || typeof child === "function") && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

function aabb3DClearance(
  minA: Point3D,
  maxA: Point3D,
  minB: Point3D,
  maxB: Point3D,
  eps = 1e-9,
): {
  readonly overlapping: boolean;
  readonly penetrationMm: readonly [number, number, number];
  readonly clearanceMm: number;
} {
  const overlapX = minA.x < maxB.x - eps && maxA.x > minB.x + eps;
  const overlapY = minA.y < maxB.y - eps && maxA.y > minB.y + eps;
  const overlapZ = minA.z < maxB.z - eps && maxA.z > minB.z + eps;
  const overlapping = overlapX && overlapY && overlapZ;

  const penX = overlapping ? Math.max(0, Math.min(maxA.x, maxB.x) - Math.max(minA.x, minB.x)) : 0;
  const penY = overlapping ? Math.max(0, Math.min(maxA.y, maxB.y) - Math.max(minA.y, minB.y)) : 0;
  const penZ = overlapping ? Math.max(0, Math.min(maxA.z, maxB.z) - Math.max(minA.z, minB.z)) : 0;

  const gapX = Math.max(0, minB.x - maxA.x, minA.x - maxB.x);
  const gapY = Math.max(0, minB.y - maxA.y, minA.y - maxB.y);
  const gapZ = Math.max(0, minB.z - maxA.z, minA.z - maxB.z);
  const clearanceMm = overlapping ? 0 : Math.hypot(gapX, gapY, gapZ);

  return {
    overlapping,
    penetrationMm: [penX, penY, penZ],
    clearanceMm,
  };
}

// ---------------------------------------------------------------------------
// M-01: Parametric parts and feature history
// ---------------------------------------------------------------------------

export interface ParametricPlateParams {
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly thicknessMm: number;
  readonly holeDiameterMm: number;
  readonly edgeMarginMm: number;
  readonly filletRadiusMm: number;
}

export type ParametricPlateResult =
  | {
      readonly ok: true;
      readonly featureHistory: readonly ["base-plate", "through-hole", "corner-fillet"];
      readonly netAreaMm2: number;
      readonly volumeMm3: number;
      readonly massKg: number;
    }
  | {
      readonly ok: false;
      readonly failedFeature: "through-hole" | "corner-fillet";
      readonly reason: string;
      readonly featureHistory: readonly string[];
    };

const STEEL_DENSITY_KG_PER_M3 = 7850;

export function regenerateParametricPlate(params: ParametricPlateParams): ParametricPlateResult {
  const lengthMm = assertPositiveFinite(params.lengthMm, "lengthMm");
  const widthMm = assertPositiveFinite(params.widthMm, "widthMm");
  const thicknessMm = assertPositiveFinite(params.thicknessMm, "thicknessMm");
  const holeDiameterMm = assertPositiveFinite(params.holeDiameterMm, "holeDiameterMm");
  const edgeMarginMm = assertPositiveFinite(params.edgeMarginMm, "edgeMarginMm");
  const filletRadiusMm = assertPositiveFinite(params.filletRadiusMm, "filletRadiusMm");

  const minSpanMm = Math.min(lengthMm, widthMm);

  if (holeDiameterMm + 2 * edgeMarginMm > minSpanMm) {
    return {
      ok: false,
      failedFeature: "through-hole",
      reason: `Hole diameter (${holeDiameterMm} mm) plus 2x edge margin (${2 * edgeMarginMm} mm) exceeds minimum plate span (${minSpanMm} mm).`,
      featureHistory: ["base-plate"],
    };
  }

  if (2 * filletRadiusMm >= minSpanMm) {
    return {
      ok: false,
      failedFeature: "corner-fillet",
      reason: `2x corner fillet radius (${2 * filletRadiusMm} mm) must be strictly less than minimum plate span (${minSpanMm} mm).`,
      featureHistory: ["base-plate", "through-hole"],
    };
  }

  const grossAreaMm2 = lengthMm * widthMm;
  const cornerLossMm2 = (4 - Math.PI) * filletRadiusMm * filletRadiusMm;
  const holeRadiusMm = holeDiameterMm / 2;
  const holeAreaMm2 = Math.PI * holeRadiusMm * holeRadiusMm;
  const netAreaMm2 = grossAreaMm2 - cornerLossMm2 - holeAreaMm2;

  if (netAreaMm2 <= 0) {
    return {
      ok: false,
      failedFeature: "through-hole",
      reason: "Net plate cross-section area collapsed to zero or negative after subtracting fillets and hole.",
      featureHistory: ["base-plate"],
    };
  }

  const volumeMm3 = netAreaMm2 * thicknessMm;
  const massKg = (volumeMm3 / 1e9) * STEEL_DENSITY_KG_PER_M3;

  return {
    ok: true,
    featureHistory: ["base-plate", "through-hole", "corner-fillet"],
    netAreaMm2,
    volumeMm3,
    massKg,
  };
}

// ---------------------------------------------------------------------------
// M-02: Assemblies, mates and interference
// ---------------------------------------------------------------------------

export interface AssemblyStaticPart {
  readonly id: string;
  readonly size: Point3D;
  readonly origin: Point3D;
}

export interface AssemblySlidingPart {
  readonly id: string;
  readonly size: Point3D;
  readonly baseOrigin: Point3D;
  readonly slideAxis: "x" | "y" | "z";
  readonly slideTravelMm: number;
}

export interface AssemblyInterferenceResult {
  readonly partAId: string;
  readonly partBId: string;
  readonly translatedOriginB: Point3D;
  readonly colliding: boolean;
  readonly penetrationMm: readonly [number, number, number];
  readonly clearanceMm: number;
}

export function evaluateAssemblyMotionAndInterference(
  partA: AssemblyStaticPart,
  partB: AssemblySlidingPart,
): AssemblyInterferenceResult {
  const partAId = assertNonEmptyString(partA.id, "partA.id");
  const partBId = assertNonEmptyString(partB.id, "partB.id");
  if (partAId === partBId) {
    throw new Error(`Assembly parts must have distinct IDs (received "${partAId}").`);
  }

  const sizeA: Point3D = {
    x: assertPositiveFinite(partA.size.x, "partA.size.x"),
    y: assertPositiveFinite(partA.size.y, "partA.size.y"),
    z: assertPositiveFinite(partA.size.z, "partA.size.z"),
  };
  const originA = assertPoint3D(partA.origin, "partA.origin");

  const sizeB: Point3D = {
    x: assertPositiveFinite(partB.size.x, "partB.size.x"),
    y: assertPositiveFinite(partB.size.y, "partB.size.y"),
    z: assertPositiveFinite(partB.size.z, "partB.size.z"),
  };
  const baseOriginB = assertPoint3D(partB.baseOrigin, "partB.baseOrigin");
  const slideTravelMm = assertFinite(partB.slideTravelMm, "partB.slideTravelMm");

  const translatedOriginB: Point3D = {
    x: baseOriginB.x + (partB.slideAxis === "x" ? slideTravelMm : 0),
    y: baseOriginB.y + (partB.slideAxis === "y" ? slideTravelMm : 0),
    z: baseOriginB.z + (partB.slideAxis === "z" ? slideTravelMm : 0),
  };

  const minA = originA;
  const maxA: Point3D = {
    x: originA.x + sizeA.x,
    y: originA.y + sizeA.y,
    z: originA.z + sizeA.z,
  };

  const minB = translatedOriginB;
  const maxB: Point3D = {
    x: translatedOriginB.x + sizeB.x,
    y: translatedOriginB.y + sizeB.y,
    z: translatedOriginB.z + sizeB.z,
  };

  const { overlapping, penetrationMm, clearanceMm } = aabb3DClearance(minA, maxA, minB, maxB);

  return {
    partAId,
    partBId,
    translatedOriginB,
    colliding: overlapping,
    penetrationMm,
    clearanceMm,
  };
}

// ---------------------------------------------------------------------------
// M-03: Tolerances and GD&T
// ---------------------------------------------------------------------------

export type GdtSymbol = "flatness" | "perpendicularity" | "position" | "concentricity";
export type GdtMaterialCondition = "MMC" | "LMC" | "RFS";

export interface GdtCalloutInput {
  readonly calloutId: string;
  readonly featureId: string;
  readonly symbol: GdtSymbol;
  readonly toleranceMm: number;
  readonly datumRefs: readonly string[];
  readonly materialCondition: GdtMaterialCondition;
}

export interface GdtCalloutCheck {
  readonly calloutId: string;
  readonly featureId: string;
  readonly symbol: GdtSymbol;
  readonly toleranceMm: number;
  readonly datumRefs: readonly string[];
  readonly materialCondition: GdtMaterialCondition;
  readonly valid: boolean;
  readonly issues: readonly string[];
}

export interface GdtValidationReport {
  readonly valid: boolean;
  readonly validCount: number;
  readonly invalidCount: number;
  readonly results: readonly GdtCalloutCheck[];
}

export function validateGdtCallout(
  callouts: readonly GdtCalloutInput[],
  featureIds: readonly string[],
  datumLabels: readonly string[],
): GdtValidationReport {
  assertUniqueIds(
    callouts.map((c) => c.calloutId),
    "calloutId",
  );

  const featureSet = new Set(featureIds.map((f) => assertNonEmptyString(f, "featureId")));
  const datumSet = new Set(datumLabels.map((d) => assertNonEmptyString(d, "datumLabel")));

  const results: GdtCalloutCheck[] = [];

  for (const c of callouts) {
    const calloutId = assertNonEmptyString(c.calloutId, "calloutId");
    const featureId = assertNonEmptyString(c.featureId, "featureId");
    const toleranceMm = assertPositiveFinite(c.toleranceMm, `toleranceMm (${calloutId})`);

    const issues: string[] = [];
    if (!featureSet.has(featureId)) {
      issues.push(`Feature "${featureId}" does not exist in featureIds.`);
    }

    const cleanedDatums = c.datumRefs.map((d) => d.trim());
    if (c.symbol === "flatness") {
      if (cleanedDatums.length > 0) {
        issues.push(`Form symbol "flatness" must not reference datums (got ${cleanedDatums.join(", ")}).`);
      }
    } else {
      if (cleanedDatums.length === 0) {
        issues.push(`Symbol "${c.symbol}" requires at least 1 datum reference.`);
      }
      const seenDatums = new Set<string>();
      for (const d of cleanedDatums) {
        if (!d) {
          issues.push("Datum reference must not be empty.");
          continue;
        }
        if (seenDatums.has(d)) {
          issues.push(`Duplicate datum reference "${d}" on callout "${calloutId}".`);
        }
        seenDatums.add(d);
        if (!datumSet.has(d)) {
          issues.push(`Datum "${d}" does not exist in datumLabels.`);
        }
        if (d === featureId) {
          issues.push(`Datum reference "${d}" cannot equal target featureId "${featureId}".`);
        }
      }
    }

    results.push({
      calloutId,
      featureId,
      symbol: c.symbol,
      toleranceMm,
      datumRefs: cleanedDatums,
      materialCondition: c.materialCondition,
      valid: issues.length === 0,
      issues,
    });
  }

  const validCount = results.filter((r) => r.valid).length;
  return {
    valid: validCount === results.length,
    validCount,
    invalidCount: results.length - validCount,
    results,
  };
}

// ---------------------------------------------------------------------------
// M-04: Sheet metal and flat patterns
// ---------------------------------------------------------------------------

export interface SheetMetalBendInput {
  readonly leg1OutsideMm: number;
  readonly leg2OutsideMm: number;
  readonly thicknessMm: number;
  readonly insideRadiusMm: number;
  readonly bendAngleDeg: number;
  readonly kFactor: number;
}

export interface SheetMetalFlatPatternResult {
  readonly leg1OutsideMm: number;
  readonly leg2OutsideMm: number;
  readonly thicknessMm: number;
  readonly insideRadiusMm: number;
  readonly bendAngleDeg: number;
  readonly kFactor: number;
  readonly outsideSetbackMm: number;
  readonly bendAllowanceMm: number;
  readonly bendDeductionMm: number;
  readonly leg1FlatMm: number;
  readonly leg2FlatMm: number;
  readonly flatPatternLengthMm: number;
}

export function calculateSheetMetalFlatPattern(
  input: SheetMetalBendInput,
): SheetMetalFlatPatternResult {
  const leg1OutsideMm = assertPositiveFinite(input.leg1OutsideMm, "leg1OutsideMm");
  const leg2OutsideMm = assertPositiveFinite(input.leg2OutsideMm, "leg2OutsideMm");
  const thicknessMm = assertPositiveFinite(input.thicknessMm, "thicknessMm");
  const insideRadiusMm = assertNonNegativeFinite(input.insideRadiusMm, "insideRadiusMm");
  const bendAngleDeg = assertFinite(input.bendAngleDeg, "bendAngleDeg");
  const kFactor = assertFinite(input.kFactor, "kFactor");

  if (bendAngleDeg <= 0 || bendAngleDeg >= 180) {
    throw new Error(`bendAngleDeg must satisfy 0 < bendAngleDeg < 180 (got ${bendAngleDeg}).`);
  }
  if (kFactor <= 0 || kFactor > 0.5) {
    throw new Error(`kFactor must satisfy 0 < kFactor <= 0.5 (got ${kFactor}).`);
  }

  const rad = (bendAngleDeg * Math.PI) / 180;
  const outsideSetbackMm = Math.tan(rad / 2) * (insideRadiusMm + thicknessMm);

  if (leg1OutsideMm <= outsideSetbackMm) {
    throw new Error(
      `leg1OutsideMm (${leg1OutsideMm} mm) must exceed outsideSetbackMm (${outsideSetbackMm.toFixed(4)} mm) for ${bendAngleDeg}° bend.`,
    );
  }
  if (leg2OutsideMm <= outsideSetbackMm) {
    throw new Error(
      `leg2OutsideMm (${leg2OutsideMm} mm) must exceed outsideSetbackMm (${outsideSetbackMm.toFixed(4)} mm) for ${bendAngleDeg}° bend.`,
    );
  }

  const bendAllowanceMm = rad * (insideRadiusMm + kFactor * thicknessMm);
  const bendDeductionMm = 2 * outsideSetbackMm - bendAllowanceMm;
  const flatPatternLengthMm = leg1OutsideMm + leg2OutsideMm - bendDeductionMm;

  return {
    leg1OutsideMm,
    leg2OutsideMm,
    thicknessMm,
    insideRadiusMm,
    bendAngleDeg,
    kFactor,
    outsideSetbackMm,
    bendAllowanceMm,
    bendDeductionMm,
    leg1FlatMm: leg1OutsideMm - outsideSetbackMm,
    leg2FlatMm: leg2OutsideMm - outsideSetbackMm,
    flatPatternLengthMm,
  };
}

// ---------------------------------------------------------------------------
// M-05: Weldments and structural frames
// ---------------------------------------------------------------------------

export interface WeldmentMemberInput {
  readonly memberId: string;
  readonly profile: string;
  readonly centerLengthMm: number;
  readonly startAngleDeg: number;
  readonly endAngleDeg: number;
  readonly profileDepthMm: number;
}

export interface WeldmentCutMember {
  readonly memberId: string;
  readonly profile: string;
  readonly centerLengthMm: number;
  readonly startAngleDeg: number;
  readonly endAngleDeg: number;
  readonly profileDepthMm: number;
  readonly mitreAllowanceMm: number;
  readonly cutLengthMm: number;
}

export interface WeldmentBomGroup {
  readonly bomKey: string;
  readonly profile: string;
  readonly cutLengthMm: number;
  readonly startAngleDeg: number;
  readonly endAngleDeg: number;
  readonly qty: number;
  readonly totalCutLengthMm: number;
  readonly memberIds: readonly string[];
}

export interface WeldmentCutListResult {
  readonly members: readonly WeldmentCutMember[];
  readonly consolidatedBom: readonly WeldmentBomGroup[];
  readonly totalMembers: number;
  readonly totalCutLengthMm: number;
}

export function buildWeldmentCutList(
  members: readonly WeldmentMemberInput[],
): WeldmentCutListResult {
  assertUniqueIds(
    members.map((m) => m.memberId),
    "memberId",
  );

  const computed: WeldmentCutMember[] = [];
  const groups = new Map<
    string,
    {
      profile: string;
      cutLengthMm: number;
      startAngleDeg: number;
      endAngleDeg: number;
      memberIds: string[];
      totalCutLengthMm: number;
    }
  >();

  let totalCutLengthMm = 0;

  for (const m of members) {
    const memberId = assertNonEmptyString(m.memberId, "memberId");
    const profile = assertNonEmptyString(m.profile, `profile (${memberId})`);
    const centerLengthMm = assertPositiveFinite(m.centerLengthMm, `centerLengthMm (${memberId})`);
    const startAngleDeg = assertFinite(m.startAngleDeg, `startAngleDeg (${memberId})`);
    const endAngleDeg = assertFinite(m.endAngleDeg, `endAngleDeg (${memberId})`);
    const profileDepthMm = assertPositiveFinite(m.profileDepthMm, `profileDepthMm (${memberId})`);

    if (startAngleDeg < 0 || startAngleDeg > 60) {
      throw new Error(`startAngleDeg (${startAngleDeg}) on "${memberId}" must be within [0, 60] deg.`);
    }
    if (endAngleDeg < 0 || endAngleDeg > 60) {
      throw new Error(`endAngleDeg (${endAngleDeg}) on "${memberId}" must be within [0, 60] deg.`);
    }

    const startRad = (startAngleDeg * Math.PI) / 180;
    const endRad = (endAngleDeg * Math.PI) / 180;
    const mitreAllowanceMm = 0.5 * profileDepthMm * (Math.tan(startRad) + Math.tan(endRad));
    const cutLengthMm = centerLengthMm + mitreAllowanceMm;
    totalCutLengthMm += cutLengthMm;

    computed.push({
      memberId,
      profile,
      centerLengthMm,
      startAngleDeg,
      endAngleDeg,
      profileDepthMm,
      mitreAllowanceMm,
      cutLengthMm,
    });

    const keyCut = (Math.round(cutLengthMm * 1e6) / 1e6).toFixed(6);
    const bomKey = `${profile}|${keyCut}|${startAngleDeg}|${endAngleDeg}`;
    const existing = groups.get(bomKey);
    if (existing) {
      existing.memberIds.push(memberId);
      existing.totalCutLengthMm += cutLengthMm;
    } else {
      groups.set(bomKey, {
        profile,
        cutLengthMm,
        startAngleDeg,
        endAngleDeg,
        memberIds: [memberId],
        totalCutLengthMm: cutLengthMm,
      });
    }
  }

  const consolidatedBom: WeldmentBomGroup[] = Array.from(groups.entries()).map(([bomKey, g]) => ({
    bomKey,
    profile: g.profile,
    cutLengthMm: g.cutLengthMm,
    startAngleDeg: g.startAngleDeg,
    endAngleDeg: g.endAngleDeg,
    qty: g.memberIds.length,
    totalCutLengthMm: g.totalCutLengthMm,
    memberIds: g.memberIds,
  }));

  return {
    members: computed,
    consolidatedBom,
    totalMembers: computed.length,
    totalCutLengthMm,
  };
}

// ---------------------------------------------------------------------------
// M-06: Joinery and cabinet manufacture
// ---------------------------------------------------------------------------

export interface CabinetManufactureSpec {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly depthMm: number;
  readonly boardThickMm: number;
  readonly shelfCount: number;
  readonly doorCount: 0 | 1 | 2;
}

export interface CabinetPanelLine {
  readonly partName: "gable" | "top" | "bottom" | "back" | "shelf" | "door";
  readonly qty: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly thicknessMm: number;
  readonly edgeTapePerPanelMm: number;
  readonly totalEdgeTapeMm: number;
}

export interface CabinetDrillingPoint {
  readonly side: "left" | "right";
  readonly column: "front" | "rear";
  readonly xFromFrontMm: number;
  readonly yFromBottomMm: number;
  readonly diameterMm: number;
  readonly depthMm: number;
}

export interface CabinetManufacturePackage {
  readonly panels: readonly CabinetPanelLine[];
  readonly totalPanelCount: number;
  readonly totalEdgeTapeLengthMm: number;
  readonly hardware: {
    readonly hinges: number;
    readonly shelfPins: number;
    readonly camLocks: number;
  };
  readonly drillingPoints32mm: readonly CabinetDrillingPoint[];
}

export function generateCabinetManufacturePackage(
  spec: CabinetManufactureSpec,
): CabinetManufacturePackage {
  const widthMm = assertPositiveFinite(spec.widthMm, "widthMm");
  const heightMm = assertPositiveFinite(spec.heightMm, "heightMm");
  const depthMm = assertPositiveFinite(spec.depthMm, "depthMm");
  const boardThickMm = assertPositiveFinite(spec.boardThickMm, "boardThickMm");

  if (!Number.isInteger(spec.shelfCount) || spec.shelfCount < 0) {
    throw new Error("shelfCount must be a non-negative integer.");
  }
  if (spec.doorCount !== 0 && spec.doorCount !== 1 && spec.doorCount !== 2) {
    throw new Error("doorCount must be 0, 1, or 2.");
  }
  if (widthMm <= 2 * boardThickMm) {
    throw new Error("widthMm must exceed 2 * boardThickMm.");
  }
  if (heightMm <= 2 * boardThickMm) {
    throw new Error("heightMm must exceed 2 * boardThickMm.");
  }
  if (depthMm <= boardThickMm) {
    throw new Error("depthMm must exceed boardThickMm.");
  }

  const internalWidthMm = widthMm - 2 * boardThickMm;
  const internalHeightMm = heightMm - 2 * boardThickMm;
  const internalDepthMm = depthMm - boardThickMm;

  const panels: CabinetPanelLine[] = [
    {
      partName: "gable",
      qty: 2,
      lengthMm: heightMm,
      widthMm: depthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: heightMm,
      totalEdgeTapeMm: 2 * heightMm,
    },
    {
      partName: "top",
      qty: 1,
      lengthMm: internalWidthMm,
      widthMm: depthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: internalWidthMm,
      totalEdgeTapeMm: internalWidthMm,
    },
    {
      partName: "bottom",
      qty: 1,
      lengthMm: internalWidthMm,
      widthMm: depthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: internalWidthMm,
      totalEdgeTapeMm: internalWidthMm,
    },
    {
      partName: "back",
      qty: 1,
      lengthMm: internalHeightMm,
      widthMm: internalWidthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: 0,
      totalEdgeTapeMm: 0,
    },
  ];

  if (spec.shelfCount > 0) {
    panels.push({
      partName: "shelf",
      qty: spec.shelfCount,
      lengthMm: internalWidthMm,
      widthMm: internalDepthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: internalWidthMm,
      totalEdgeTapeMm: spec.shelfCount * internalWidthMm,
    });
  }

  if (spec.doorCount > 0) {
    const doorWidthMm = widthMm / spec.doorCount;
    const perDoorEdgeMm = 2 * (heightMm + doorWidthMm);
    panels.push({
      partName: "door",
      qty: spec.doorCount,
      lengthMm: heightMm,
      widthMm: doorWidthMm,
      thicknessMm: boardThickMm,
      edgeTapePerPanelMm: perDoorEdgeMm,
      totalEdgeTapeMm: spec.doorCount * perDoorEdgeMm,
    });
  }

  const totalPanelCount = panels.reduce((sum, p) => sum + p.qty, 0);
  const totalEdgeTapeLengthMm = panels.reduce((sum, p) => sum + p.totalEdgeTapeMm, 0);

  const hinges = spec.doorCount * (heightMm > 1200 ? 3 : 2);
  const shelfPins = spec.shelfCount * 4;
  const camLocks = 8;

  const frontX = Math.min(37, internalDepthMm / 2);
  const rearX = Math.max(frontX + 32, internalDepthMm - 37);
  const yStart = boardThickMm + 32;
  const yMax = heightMm - boardThickMm - 32;

  const drillingPoints32mm: CabinetDrillingPoint[] = [];
  for (let y = yStart; y <= yMax + 1e-9; y += 32) {
    for (const side of ["left", "right"] as const) {
      drillingPoints32mm.push({
        side,
        column: "front",
        xFromFrontMm: frontX,
        yFromBottomMm: y,
        diameterMm: 5,
        depthMm: 12,
      });
      if (rearX > frontX) {
        drillingPoints32mm.push({
          side,
          column: "rear",
          xFromFrontMm: rearX,
          yFromBottomMm: y,
          diameterMm: 5,
          depthMm: 12,
        });
      }
    }
  }

  return {
    panels,
    totalPanelCount,
    totalEdgeTapeLengthMm,
    hardware: {
      hinges,
      shelfPins,
      camLocks,
    },
    drillingPoints32mm,
  };
}

// ---------------------------------------------------------------------------
// M-07: Part numbers, BOM and configurations
// ---------------------------------------------------------------------------

export interface VariantBomCatalogEntry {
  readonly partNumber: string;
  readonly name: string;
  readonly qty: number;
  readonly optionGroup: string;
  readonly optionValue: string | null;
}

export interface ResolvedBomItem {
  readonly partNumber: string;
  readonly name: string;
  readonly qty: number;
  readonly optionGroup: string;
  readonly optionValue: string | null;
}

export interface ResolvedVariantBom {
  readonly items: readonly ResolvedBomItem[];
  readonly excludedCount: number;
  readonly totalLines: number;
  readonly totalQuantity: number;
  readonly selectedOptions: Readonly<Record<string, string>>;
}

export function resolveVariantBom(
  catalog: readonly VariantBomCatalogEntry[],
  selectedOptions: Readonly<Record<string, string>>,
): ResolvedVariantBom {
  const seenCatalogSignatures = new Set<string>();
  const seenResolvedPartNumbers = new Set<string>();
  const items: ResolvedBomItem[] = [];
  let excludedCount = 0;

  for (const entry of catalog) {
    const partNumber = assertNonEmptyString(entry.partNumber, "partNumber");
    const name = assertNonEmptyString(entry.name, `name (${partNumber})`);
    const qty = assertPositiveFinite(entry.qty, `qty (${partNumber})`);
    const optionGroup = assertNonEmptyString(entry.optionGroup, `optionGroup (${partNumber})`);
    const optionValue = entry.optionValue === null ? null : assertNonEmptyString(entry.optionValue, `optionValue (${partNumber})`);

    const sig = `${partNumber}|${optionGroup}|${optionValue ?? "<base>"}`;
    if (seenCatalogSignatures.has(sig)) {
      throw new Error(`Duplicate catalog entry for partNumber "${partNumber}" in ${optionGroup}=${optionValue ?? "base"}.`);
    }
    seenCatalogSignatures.add(sig);

    const included =
      optionValue === null ||
      (Object.prototype.hasOwnProperty.call(selectedOptions, optionGroup) &&
        selectedOptions[optionGroup] === optionValue);

    if (!included) {
      excludedCount += 1;
      continue;
    }

    if (seenResolvedPartNumbers.has(partNumber)) {
      throw new Error(`Duplicate resolved partNumber "${partNumber}" in selected configuration.`);
    }
    seenResolvedPartNumbers.add(partNumber);

    items.push({
      partNumber,
      name,
      qty,
      optionGroup,
      optionValue,
    });
  }

  return {
    items,
    excludedCount,
    totalLines: items.length,
    totalQuantity: items.reduce((sum, i) => sum + i.qty, 0),
    selectedOptions: { ...selectedOptions },
  };
}

// ---------------------------------------------------------------------------
// M-08: Nesting and stock optimization
// ---------------------------------------------------------------------------

export interface NestPartInput {
  readonly id: string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly grainLocked: boolean;
}

export interface NestSheetSpec {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly kerfMm: number;
  readonly minRemnantAreaMm2: number;
}

export interface NestPlacement {
  readonly partId: string;
  readonly sheetIndex: number;
  readonly rowIndex: number;
  readonly xMm: number;
  readonly yMm: number;
  readonly placedWidthMm: number;
  readonly placedHeightMm: number;
  readonly rotated90: boolean;
  readonly areaMm2: number;
}

export interface NestSheetSummary {
  readonly sheetIndex: number;
  readonly partCount: number;
  readonly partAreaMm2: number;
  readonly kerfAreaMm2: number;
  readonly reusableRemnantMm2: number;
  readonly scrapMm2: number;
}

export interface NestingResult {
  readonly sheetCount: number;
  readonly sheetAreaMm2: number;
  readonly placements: readonly NestPlacement[];
  readonly sheets: readonly NestSheetSummary[];
  readonly totalPartAreaMm2: number;
  readonly kerfAreaMm2: number;
  readonly reusableRemnantMm2: number;
  readonly scrapMm2: number;
  readonly yieldPct: number;
  readonly areaConservationDeltaMm2: number;
}

interface ActiveShelf {
  readonly rowIndex: number;
  readonly yMm: number;
  rowHeightMm: number;
  usedWidthMm: number;
  readonly placed: Array<{
    partId: string;
    xMm: number;
    wMm: number;
    hMm: number;
    rotated90: boolean;
  }>;
}

interface ActiveSheet {
  readonly sheetIndex: number;
  readonly shelves: ActiveShelf[];
  usedHeightMm: number;
}

export function nestSheetPartsWithGrain(
  parts: readonly NestPartInput[],
  sheet: NestSheetSpec,
): NestingResult {
  const sheetW = assertPositiveFinite(sheet.widthMm, "sheet.widthMm");
  const sheetH = assertPositiveFinite(sheet.heightMm, "sheet.heightMm");
  const kerf = assertNonNegativeFinite(sheet.kerfMm, "sheet.kerfMm");
  const minRemnantAreaMm2 = assertNonNegativeFinite(sheet.minRemnantAreaMm2, "sheet.minRemnantAreaMm2");
  const sheetAreaMm2 = sheetW * sheetH;

  assertUniqueIds(
    parts.map((p) => p.id),
    "part.id",
  );

  interface PreparedPart {
    readonly id: string;
    readonly w0: number;
    readonly h0: number;
    readonly grainLocked: boolean;
    readonly canUnrotated: boolean;
    readonly canRotated: boolean;
    readonly sortKey: number;
  }

  const prepared: PreparedPart[] = parts.map((raw) => {
    const id = assertNonEmptyString(raw.id, "part.id");
    const w0 = assertPositiveFinite(raw.widthMm, `part.widthMm (${id})`);
    const h0 = assertPositiveFinite(raw.heightMm, `part.heightMm (${id})`);
    const canUnrotated = w0 <= sheetW && h0 <= sheetH;
    const canRotated = !raw.grainLocked && h0 <= sheetW && w0 <= sheetH;

    if (!canUnrotated && !canRotated) {
      throw new Error(
        `Part "${id}" (${w0}x${h0} mm, grainLocked=${raw.grainLocked}) exceeds sheet bounds (${sheetW}x${sheetH} mm).`,
      );
    }

    const defaultH = canUnrotated ? h0 : w0;
    return {
      id,
      w0,
      h0,
      grainLocked: raw.grainLocked,
      canUnrotated,
      canRotated,
      sortKey: Math.max(w0, h0) * 1e6 + defaultH,
    };
  });

  if (prepared.length === 0) {
    return {
      sheetCount: 0,
      sheetAreaMm2,
      placements: [],
      sheets: [],
      totalPartAreaMm2: 0,
      kerfAreaMm2: 0,
      reusableRemnantMm2: 0,
      scrapMm2: 0,
      yieldPct: 0,
      areaConservationDeltaMm2: 0,
    };
  }

  prepared.sort((a, b) => b.sortKey - a.sortKey);

  const activeSheets: ActiveSheet[] = [];

  const getOrientations = (p: PreparedPart): readonly { w: number; h: number; rotated90: boolean }[] => {
    const opts: Array<{ w: number; h: number; rotated90: boolean }> = [];
    if (p.canUnrotated) opts.push({ w: p.w0, h: p.h0, rotated90: false });
    if (p.canRotated) opts.push({ w: p.h0, h: p.w0, rotated90: true });
    // Prefer orientation with smaller height so shelves stay compact, while preferring unrotated on tie
    opts.sort((a, b) => a.h - b.h || (a.rotated90 ? 1 : 0) - (b.rotated90 ? 1 : 0));
    return opts;
  };

  for (const part of prepared) {
    const orientations = getOrientations(part);
    let placed = false;

    // 1. Try existing shelf where height <= shelf.rowHeightMm (or can grow shelf without overflowing sheet)
    for (const st of activeSheets) {
      for (const shelf of st.shelves) {
        const prefixX = shelf.placed.length === 0 ? 0 : shelf.usedWidthMm + kerf;
        for (const opt of orientations) {
          if (prefixX + opt.w <= sheetW + 1e-9) {
            const extraHeight = Math.max(0, opt.h - shelf.rowHeightMm);
            if (st.usedHeightMm + extraHeight <= sheetH + 1e-9) {
              // Check if growing this shelf leaves room (we only grow the last shelf on a sheet)
              const isLastShelf = shelf.rowIndex === st.shelves.length - 1;
              if (extraHeight === 0 || isLastShelf) {
                shelf.placed.push({
                  partId: part.id,
                  xMm: prefixX,
                  wMm: opt.w,
                  hMm: opt.h,
                  rotated90: opt.rotated90,
                });
                shelf.usedWidthMm = prefixX + opt.w;
                if (extraHeight > 0) {
                  shelf.rowHeightMm += extraHeight;
                  st.usedHeightMm += extraHeight;
                }
                placed = true;
                break;
              }
            }
          }
        }
        if (placed) break;
      }
      if (placed) break;

      // 2. Try opening a new shelf on this sheet
      const nextY = st.shelves.length === 0 ? 0 : st.usedHeightMm + kerf;
      for (const opt of orientations) {
        if (opt.w <= sheetW + 1e-9 && nextY + opt.h <= sheetH + 1e-9) {
          const newShelf: ActiveShelf = {
            rowIndex: st.shelves.length,
            yMm: nextY,
            rowHeightMm: opt.h,
            usedWidthMm: opt.w,
            placed: [
              {
                partId: part.id,
                xMm: 0,
                wMm: opt.w,
                hMm: opt.h,
                rotated90: opt.rotated90,
              },
            ],
          };
          st.shelves.push(newShelf);
          st.usedHeightMm = nextY + opt.h;
          placed = true;
          break;
        }
      }
      if (placed) break;
    }

    // 3. Open a fresh stock sheet
    if (!placed) {
      const opt = orientations[0];
      const newSheet: ActiveSheet = {
        sheetIndex: activeSheets.length,
        usedHeightMm: opt.h,
        shelves: [
          {
            rowIndex: 0,
            yMm: 0,
            rowHeightMm: opt.h,
            usedWidthMm: opt.w,
            placed: [
              {
                partId: part.id,
                xMm: 0,
                wMm: opt.w,
                hMm: opt.h,
                rotated90: opt.rotated90,
              },
            ],
          },
        ],
      };
      activeSheets.push(newSheet);
    }
  }

  const placements: NestPlacement[] = [];
  const sheets: NestSheetSummary[] = [];

  let totalPartAreaMm2 = 0;
  let totalKerfAreaMm2 = 0;
  let totalReusableRemnantMm2 = 0;
  let totalScrapMm2 = 0;

  for (const st of activeSheets) {
    let sheetPartArea = 0;
    let sheetKerfArea = 0;
    let sheetReusable = 0;
    let sheetScrap = 0;
    let sheetPartCount = 0;

    const classifyOffcut = (area: number): void => {
      if (area <= 0) return;
      if (area >= minRemnantAreaMm2) {
        sheetReusable += area;
      } else {
        sheetScrap += area;
      }
    };

    for (let r = 0; r < st.shelves.length; r++) {
      const shelf = st.shelves[r];
      if (r > 0) {
        sheetKerfArea += sheetW * kerf;
      }
      if (shelf.placed.length > 1) {
        sheetKerfArea += (shelf.placed.length - 1) * kerf * shelf.rowHeightMm;
      }

      for (const item of shelf.placed) {
        const pArea = item.wMm * item.hMm;
        sheetPartArea += pArea;
        sheetPartCount += 1;
        placements.push({
          partId: item.partId,
          sheetIndex: st.sheetIndex,
          rowIndex: shelf.rowIndex,
          xMm: item.xMm,
          yMm: shelf.yMm,
          placedWidthMm: item.wMm,
          placedHeightMm: item.hMm,
          rotated90: item.rotated90,
          areaMm2: pArea,
        });

        const topWaste = item.wMm * (shelf.rowHeightMm - item.hMm);
        classifyOffcut(topWaste);
      }

      const rightOffcut = (sheetW - shelf.usedWidthMm) * shelf.rowHeightMm;
      classifyOffcut(rightOffcut);
    }

    const bottomOffcut = sheetW * (sheetH - st.usedHeightMm);
    classifyOffcut(bottomOffcut);

    totalPartAreaMm2 += sheetPartArea;
    totalKerfAreaMm2 += sheetKerfArea;
    totalReusableRemnantMm2 += sheetReusable;
    totalScrapMm2 += sheetScrap;

    sheets.push({
      sheetIndex: st.sheetIndex,
      partCount: sheetPartCount,
      partAreaMm2: sheetPartArea,
      kerfAreaMm2: sheetKerfArea,
      reusableRemnantMm2: sheetReusable,
      scrapMm2: sheetScrap,
    });
  }

  const totalAccounted =
    totalPartAreaMm2 + totalKerfAreaMm2 + totalReusableRemnantMm2 + totalScrapMm2;
  const expectedTotal = activeSheets.length * sheetAreaMm2;
  const areaConservationDeltaMm2 = Math.abs(totalAccounted - expectedTotal);

  if (areaConservationDeltaMm2 > 1e-5) {
    throw new Error(
      `Nesting area conservation violated: accounted ${totalAccounted} vs expected ${expectedTotal}.`,
    );
  }

  const yieldPct = expectedTotal > 0 ? (totalPartAreaMm2 / expectedTotal) * 100 : 0;

  return {
    sheetCount: activeSheets.length,
    sheetAreaMm2,
    placements,
    sheets,
    totalPartAreaMm2,
    kerfAreaMm2: totalKerfAreaMm2,
    reusableRemnantMm2: totalReusableRemnantMm2,
    scrapMm2: totalScrapMm2,
    yieldPct,
    areaConservationDeltaMm2,
  };
}

// ---------------------------------------------------------------------------
// M-09: CAM toolpaths and posts
// ---------------------------------------------------------------------------

export interface CamMoveInput {
  readonly type: "rapid" | "feed";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly feedMmMin?: number;
}

export interface CamStockBounds {
  readonly minX?: number;
  readonly minY?: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly minZ: number;
}

export interface CamPostConfig {
  readonly machineId: string;
  readonly safeZMm: number;
  readonly maxFeedMmMin: number;
  readonly stockBounds: CamStockBounds;
}

export interface GcodeSimulationReport {
  readonly ok: boolean;
  readonly machineIdFound: boolean;
  readonly lineCount: number;
  readonly moveCount: number;
  readonly cutDistanceMm: number;
  readonly rapidDistanceMm: number;
  readonly cycleTimeMin: number;
  readonly maxFeedUsedMmMin: number;
  readonly violations: readonly string[];
}

function resolvePostConfig(postConfig: CamPostConfig) {
  const machineId = assertNonEmptyString(postConfig.machineId, "postConfig.machineId");
  const safeZMm = assertFinite(postConfig.safeZMm, "postConfig.safeZMm");
  const maxFeedMmMin = assertPositiveFinite(postConfig.maxFeedMmMin, "postConfig.maxFeedMmMin");

  const minX = assertFinite(postConfig.stockBounds.minX ?? 0, "stockBounds.minX");
  const minY = assertFinite(postConfig.stockBounds.minY ?? 0, "stockBounds.minY");
  const maxX = assertFinite(postConfig.stockBounds.maxX, "stockBounds.maxX");
  const maxY = assertFinite(postConfig.stockBounds.maxY, "stockBounds.maxY");
  const minZ = assertFinite(postConfig.stockBounds.minZ, "stockBounds.minZ");

  if (minX > maxX || minY > maxY) {
    throw new Error("stockBounds minX/minY must not exceed maxX/maxY.");
  }
  if (minZ > safeZMm) {
    throw new Error("stockBounds.minZ must not exceed safeZMm.");
  }

  return {
    machineId,
    safeZMm,
    maxFeedMmMin,
    minX,
    minY,
    maxX,
    maxY,
    minZ,
  };
}

export function generateFanucGcode(
  moves: readonly CamMoveInput[],
  postConfig: CamPostConfig,
): string {
  const cfg = resolvePostConfig(postConfig);
  const lines: string[] = [
    "%",
    `O0001 (${cfg.machineId})`,
    "G21 G90 G94",
    `G00 Z${cfg.safeZMm.toFixed(3)}`,
  ];

  let activeFeed: number | null = null;

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const x = assertFinite(move.x, `moves[${i}].x`);
    const y = assertFinite(move.y, `moves[${i}].y`);
    const z = assertFinite(move.z, `moves[${i}].z`);

    if (move.type === "rapid") {
      lines.push(`G00 X${x.toFixed(3)} Y${y.toFixed(3)} Z${z.toFixed(3)}`);
    } else {
      let feedSuffix = "";
      if (move.feedMmMin !== undefined) {
        const f = assertPositiveFinite(move.feedMmMin, `moves[${i}].feedMmMin`);
        if (f > cfg.maxFeedMmMin) {
          throw new Error(`moves[${i}].feedMmMin (${f}) exceeds maxFeedMmMin (${cfg.maxFeedMmMin}).`);
        }
        activeFeed = f;
        feedSuffix = ` F${f.toFixed(1)}`;
      } else if (activeFeed === null || activeFeed <= 0) {
        throw new Error(`moves[${i}] G01 feed move requires active modal F > 0.`);
      }
      lines.push(`G01 X${x.toFixed(3)} Y${y.toFixed(3)} Z${z.toFixed(3)}${feedSuffix}`);
    }
  }

  lines.push(`G00 Z${cfg.safeZMm.toFixed(3)}`);
  lines.push("M30");
  lines.push("%");

  return lines.join("\n");
}

function pointInStockXY(
  x: number,
  y: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  eps = 1e-9,
): boolean {
  return (
    x >= bounds.minX - eps &&
    x <= bounds.maxX + eps &&
    y >= bounds.minY - eps &&
    y <= bounds.maxY + eps
  );
}

function segmentIntersectsBoxXY(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  if (pointInStockXY(x0, y0, bounds) || pointInStockXY(x1, y1, bounds)) {
    return true;
  }
  // Liang-Barsky slab check
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const p = [-dx, dx, -dy, dy];
  const q = [x0 - bounds.minX, bounds.maxX - x0, y0 - bounds.minY, bounds.maxY - y0];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-12) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export function simulateAndVerifyGcode(
  gcodeText: string,
  postConfig: CamPostConfig,
): GcodeSimulationReport {
  const cfg = resolvePostConfig(postConfig);
  const rawLines = gcodeText.split(/\r?\n/);
  const violations: string[] = [];

  let machineIdFound = false;
  let motionMode: "G00" | "G01" | null = null;
  let activeFeed: number | null = null;

  let curX: number | null = null;
  let curY: number | null = null;
  let curZ: number | null = null;

  let moveCount = 0;
  let cutDistanceMm = 0;
  let rapidDistanceMm = 0;
  let cycleTimeMin = 0;
  let maxFeedUsedMmMin = 0;

  for (let idx = 0; idx < rawLines.length; idx++) {
    const lineNo = idx + 1;
    const raw = rawLines[idx].trim();
    if (!raw || raw === "%") continue;

    // Inspect comments for machineId
    for (const m of raw.matchAll(/\(([^)]*)\)/g)) {
      if (m[1].includes(cfg.machineId)) {
        machineIdFound = true;
      }
    }

    const codeOnly = raw.replace(/\([^)]*\)/g, "").trim().toUpperCase();
    if (!codeOnly) continue;

    if (/\bG0?0\b/.test(codeOnly)) {
      motionMode = "G00";
    }
    if (/\bG0?1\b/.test(codeOnly)) {
      motionMode = "G01";
    }

    const fMatch = /\bF([+-]?(?:\d+(?:\.\d*)?|\.\d+))/.exec(codeOnly);
    if (fMatch) {
      const fVal = Number(fMatch[1]);
      if (!Number.isFinite(fVal) || fVal <= 0) {
        violations.push(`Line ${lineNo}: Feed rate F must be > 0 (got ${fMatch[1]}).`);
      } else {
        activeFeed = fVal;
        if (fVal > maxFeedUsedMmMin) maxFeedUsedMmMin = fVal;
        if (fVal > cfg.maxFeedMmMin) {
          violations.push(`Line ${lineNo}: Feed rate F${fVal} exceeds maxFeedMmMin (${cfg.maxFeedMmMin}).`);
        }
      }
    }

    const xMatch = /\bX([+-]?(?:\d+(?:\.\d*)?|\.\d+))/.exec(codeOnly);
    const yMatch = /\bY([+-]?(?:\d+(?:\.\d*)?|\.\d+))/.exec(codeOnly);
    const zMatch = /\bZ([+-]?(?:\d+(?:\.\d*)?|\.\d+))/.exec(codeOnly);

    const hasAxisMove = xMatch !== null || yMatch !== null || zMatch !== null;
    if (!hasAxisMove) continue;

    const nextX: number = xMatch ? Number(xMatch[1]) : (curX ?? cfg.minX);
    const nextY: number = yMatch ? Number(yMatch[1]) : (curY ?? cfg.minY);
    const nextZ: number = zMatch ? Number(zMatch[1]) : (curZ ?? cfg.safeZMm);

    if (!Number.isFinite(nextX) || !Number.isFinite(nextY) || !Number.isFinite(nextZ)) {
      violations.push(`Line ${lineNo}: Non-finite axis coordinate.`);
      continue;
    }

    if (motionMode === null) {
      violations.push(`Line ${lineNo}: Axis motion without active G00/G01 mode.`);
      continue;
    }

    // Bounds check
    if (nextX < cfg.minX - 1e-9 || nextX > cfg.maxX + 1e-9) {
      violations.push(`Line ${lineNo}: X=${nextX} outside stock bounds [${cfg.minX}, ${cfg.maxX}].`);
    }
    if (nextY < cfg.minY - 1e-9 || nextY > cfg.maxY + 1e-9) {
      violations.push(`Line ${lineNo}: Y=${nextY} outside stock bounds [${cfg.minY}, ${cfg.maxY}].`);
    }
    if (nextZ < cfg.minZ - 1e-9) {
      violations.push(`Line ${lineNo}: Z=${nextZ} below stock minZ (${cfg.minZ}).`);
    }

    const prevX = curX ?? nextX;
    const prevY = curY ?? nextY;
    const prevZ = curZ ?? nextZ;
    const dx = nextX - prevX;
    const dy = nextY - prevY;
    const dz = nextZ - prevZ;
    const dist = Math.hypot(dx, dy, dz);
    moveCount += 1;

    if (motionMode === "G00") {
      rapidDistanceMm += dist;
      cycleTimeMin += dist / cfg.maxFeedMmMin;

      const horizontalMove = Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9;
      const eitherBelowSafeZ = prevZ < cfg.safeZMm - 1e-9 || nextZ < cfg.safeZMm - 1e-9;
      const endsBelowSafeZ = nextZ < cfg.safeZMm - 1e-9;
      const overStock = segmentIntersectsBoxXY(prevX, prevY, nextX, nextY, cfg);

      if (overStock && (endsBelowSafeZ || (horizontalMove && eitherBelowSafeZ))) {
        violations.push(
          `Line ${lineNo}: Unsafe G00 rapid move (${prevX.toFixed(2)},${prevY.toFixed(2)},${prevZ.toFixed(2)}) -> (${nextX.toFixed(2)},${nextY.toFixed(2)},${nextZ.toFixed(2)}) below safeZMm (${cfg.safeZMm}) inside stock footprint.`,
        );
      }
    } else {
      if (activeFeed === null || activeFeed <= 0) {
        violations.push(`Line ${lineNo}: G01 feed move executed without active modal F > 0.`);
      } else {
        cutDistanceMm += dist;
        cycleTimeMin += dist / activeFeed;
      }
    }

    curX = nextX;
    curY = nextY;
    curZ = nextZ;
  }

  if (!machineIdFound) {
    violations.push(`Header comment missing expected machineId "${cfg.machineId}".`);
  }

  return {
    ok: violations.length === 0,
    machineIdFound,
    lineCount: rawLines.length,
    moveCount,
    cutDistanceMm,
    rapidDistanceMm,
    cycleTimeMin,
    maxFeedUsedMmMin,
    violations,
  };
}

// ---------------------------------------------------------------------------
// M-10: Additive manufacturing preparation
// ---------------------------------------------------------------------------

export interface AdditivePartSpec {
  readonly xMm: number;
  readonly yMm: number;
  readonly zMm: number;
  readonly minWallMm: number;
  readonly maxOverhangDeg: number;
  readonly buildOrientation: "flat-XY" | "upright-Z";
}

export interface AdditivePrinterSpec {
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
  readonly processMinWallMm: number;
  readonly supportThresholdDeg: number;
}

export interface AdditiveBuildPrepReport {
  readonly buildOrientation: "flat-XY" | "upright-Z";
  readonly orientedSizeMm: { readonly x: number; readonly y: number; readonly z: number };
  readonly fitsVolume: boolean;
  readonly wallThicknessOk: boolean;
  readonly supportsRequired: boolean;
  readonly printable: boolean;
  readonly minWallMm: number;
  readonly processMinWallMm: number;
  readonly maxOverhangDeg: number;
  readonly supportThresholdDeg: number;
}

export function validateAdditiveBuildPrep(
  part: AdditivePartSpec,
  printer: AdditivePrinterSpec,
): AdditiveBuildPrepReport {
  const xMm = assertPositiveFinite(part.xMm, "part.xMm");
  const yMm = assertPositiveFinite(part.yMm, "part.yMm");
  const zMm = assertPositiveFinite(part.zMm, "part.zMm");
  const minWallMm = assertPositiveFinite(part.minWallMm, "part.minWallMm");
  const maxOverhangDeg = assertFinite(part.maxOverhangDeg, "part.maxOverhangDeg");
  if (maxOverhangDeg < 0 || maxOverhangDeg > 90) {
    throw new Error("part.maxOverhangDeg must be within [0, 90].");
  }

  const maxX = assertPositiveFinite(printer.maxX, "printer.maxX");
  const maxY = assertPositiveFinite(printer.maxY, "printer.maxY");
  const maxZ = assertPositiveFinite(printer.maxZ, "printer.maxZ");
  const processMinWallMm = assertPositiveFinite(printer.processMinWallMm, "printer.processMinWallMm");
  const supportThresholdDeg = assertFinite(printer.supportThresholdDeg, "printer.supportThresholdDeg");
  if (supportThresholdDeg < 0 || supportThresholdDeg > 90) {
    throw new Error("printer.supportThresholdDeg must be within [0, 90].");
  }

  const orientedSizeMm =
    part.buildOrientation === "flat-XY"
      ? { x: xMm, y: yMm, z: zMm }
      : { x: xMm, y: zMm, z: yMm };

  const fitsVolume =
    orientedSizeMm.x <= maxX && orientedSizeMm.y <= maxY && orientedSizeMm.z <= maxZ;
  const wallThicknessOk = minWallMm >= processMinWallMm;
  const supportsRequired = maxOverhangDeg > supportThresholdDeg;

  return {
    buildOrientation: part.buildOrientation,
    orientedSizeMm,
    fitsVolume,
    wallThicknessOk,
    supportsRequired,
    printable: fitsVolume && wallThicknessOk,
    minWallMm,
    processMinWallMm,
    maxOverhangDeg,
    supportThresholdDeg,
  };
}

// ---------------------------------------------------------------------------
// M-11: Tooling, jigs and fixtures
// ---------------------------------------------------------------------------

export interface FixtureClampInput {
  readonly id: string;
  readonly boxMin: Point3D;
  readonly boxMax: Point3D;
}

export interface FixtureSetupInput {
  readonly fixtureId: string;
  readonly datumPoints: readonly Point3D[];
  readonly clamps: readonly FixtureClampInput[];
  readonly toolSweptBox: { readonly min: Point3D; readonly max: Point3D };
  readonly minClearanceMm: number;
}

export interface FixtureClampClearanceResult {
  readonly id: string;
  readonly boxMin: Point3D;
  readonly boxMax: Point3D;
  readonly overlapping: boolean;
  readonly clearanceMm: number;
  readonly clear: boolean;
}

export interface FixtureSetupValidationResult {
  readonly fixtureId: string;
  readonly ok: boolean;
  readonly datumPlaneValid: boolean;
  readonly datumTriangleAreaMm2: number;
  readonly datumPoints: readonly Point3D[];
  readonly clampResults: readonly FixtureClampClearanceResult[];
  readonly minClearanceMm: number;
}

function assertBoxMinMax(min: Point3D, max: Point3D, label: string): { min: Point3D; max: Point3D } {
  const bMin = assertPoint3D(min, `${label}.min`);
  const bMax = assertPoint3D(max, `${label}.max`);
  if (bMin.x > bMax.x || bMin.y > bMax.y || bMin.z > bMax.z) {
    throw new Error(`${label} boxMin must not exceed boxMax on any axis.`);
  }
  return { min: bMin, max: bMax };
}

export function validateFixtureSetup(setup: FixtureSetupInput): FixtureSetupValidationResult {
  const fixtureId = assertNonEmptyString(setup.fixtureId, "setup.fixtureId");
  const minClearanceMm = assertNonNegativeFinite(setup.minClearanceMm, "setup.minClearanceMm");

  if (setup.datumPoints.length < 3) {
    throw new Error("Fixture setup requires at least 3 datumPoints for 3-2-1 location.");
  }

  const datumPoints = setup.datumPoints.map((p, idx) => assertPoint3D(p, `datumPoints[${idx}]`));
  assertUniqueIds(
    setup.clamps.map((c) => c.id),
    "clamp.id",
  );

  const swept = assertBoxMinMax(setup.toolSweptBox.min, setup.toolSweptBox.max, "toolSweptBox");

  const p0 = datumPoints[0];
  const p1 = datumPoints[1];
  const p2 = datumPoints[2];
  const ux = p1.x - p0.x;
  const uy = p1.y - p0.y;
  const uz = p1.z - p0.z;
  const vx = p2.x - p0.x;
  const vy = p2.y - p0.y;
  const vz = p2.z - p0.z;

  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  const datumTriangleAreaMm2 = 0.5 * Math.hypot(cx, cy, cz);
  const datumPlaneValid = datumTriangleAreaMm2 > 1e-6;

  const clampResults: FixtureClampClearanceResult[] = setup.clamps.map((c) => {
    const id = assertNonEmptyString(c.id, "clamp.id");
    const box = assertBoxMinMax(c.boxMin, c.boxMax, `clamp(${id})`);
    const { overlapping, clearanceMm } = aabb3DClearance(box.min, box.max, swept.min, swept.max);
    const clear = !overlapping && clearanceMm >= minClearanceMm - 1e-9;
    return {
      id,
      boxMin: box.min,
      boxMax: box.max,
      overlapping,
      clearanceMm,
      clear,
    };
  });

  const ok = datumPlaneValid && clampResults.every((c) => c.clear);

  return {
    fixtureId,
    ok,
    datumPlaneValid,
    datumTriangleAreaMm2,
    datumPoints,
    clampResults,
    minClearanceMm,
  };
}

// ---------------------------------------------------------------------------
// M-12: Weld maps and traceability
// ---------------------------------------------------------------------------

export interface WeldTraceabilityInput {
  readonly weldId: string;
  readonly wpsNumber: string;
  readonly welderStamp: string;
  readonly materialHeatNo: string;
  readonly serialNo: string;
  readonly ndtMethod: "VT" | "UT" | "RT" | "MT";
  readonly ndtStatus: "accepted" | "rejected" | "pending";
}

export interface WeldTraceabilityReport {
  readonly totalWelds: number;
  readonly acceptedCount: number;
  readonly rejectedWeldIds: readonly string[];
  readonly pendingWeldIds: readonly string[];
  readonly releaseAllowed: boolean;
  readonly welds: readonly WeldTraceabilityInput[];
}

export function verifyWeldMapTraceability(
  welds: readonly WeldTraceabilityInput[],
): WeldTraceabilityReport {
  if (welds.length === 0) {
    throw new Error("Weld map requires at least one weld record.");
  }

  assertUniqueIds(
    welds.map((w) => w.weldId),
    "weldId",
  );

  const normalized: WeldTraceabilityInput[] = [];
  const rejectedWeldIds: string[] = [];
  const pendingWeldIds: string[] = [];
  let acceptedCount = 0;

  for (const w of welds) {
    const weldId = assertNonEmptyString(w.weldId, "weldId");
    const wpsNumber = assertNonEmptyString(w.wpsNumber, `wpsNumber (${weldId})`);
    const welderStamp = assertNonEmptyString(w.welderStamp, `welderStamp (${weldId})`);
    const materialHeatNo = assertNonEmptyString(w.materialHeatNo, `materialHeatNo (${weldId})`);
    const serialNo = assertNonEmptyString(w.serialNo, `serialNo (${weldId})`);

    if (w.ndtStatus === "accepted") {
      acceptedCount += 1;
    } else if (w.ndtStatus === "rejected") {
      rejectedWeldIds.push(weldId);
    } else {
      pendingWeldIds.push(weldId);
    }

    normalized.push({
      weldId,
      wpsNumber,
      welderStamp,
      materialHeatNo,
      serialNo,
      ndtMethod: w.ndtMethod,
      ndtStatus: w.ndtStatus,
    });
  }

  return {
    totalWelds: normalized.length,
    acceptedCount,
    rejectedWeldIds,
    pendingWeldIds,
    releaseAllowed: rejectedWeldIds.length === 0 && pendingWeldIds.length === 0,
    welds: normalized,
  };
}

// ---------------------------------------------------------------------------
// M-13: Quality inspection and metrology
// ---------------------------------------------------------------------------

export interface MetrologyFeatureInput {
  readonly featureId: string;
  readonly nominalMm: number;
  readonly lowerTolMm: number;
  readonly upperTolMm: number;
  readonly measuredMm: number;
}

export interface MetrologyFeatureResult extends MetrologyFeatureInput {
  readonly deviationMm: number;
  readonly pass: boolean;
}

export interface MetrologyInspectionReport {
  readonly totalFeatures: number;
  readonly passCount: number;
  readonly failCount: number;
  readonly allPassed: boolean;
  readonly maxAbsDeviationMm: number;
  readonly features: readonly MetrologyFeatureResult[];
}

export function evaluateMetrologyInspection(
  features: readonly MetrologyFeatureInput[],
): MetrologyInspectionReport {
  if (features.length === 0) {
    throw new Error("Metrology inspection requires at least one feature.");
  }

  assertUniqueIds(
    features.map((f) => f.featureId),
    "featureId",
  );

  const results: MetrologyFeatureResult[] = [];
  let passCount = 0;
  let maxAbsDeviationMm = 0;

  for (const f of features) {
    const featureId = assertNonEmptyString(f.featureId, "featureId");
    const nominalMm = assertFinite(f.nominalMm, `nominalMm (${featureId})`);
    const lowerTolMm = assertFinite(f.lowerTolMm, `lowerTolMm (${featureId})`);
    const upperTolMm = assertFinite(f.upperTolMm, `upperTolMm (${featureId})`);
    const measuredMm = assertFinite(f.measuredMm, `measuredMm (${featureId})`);

    if (lowerTolMm > upperTolMm) {
      throw new Error(`lowerTolMm (${lowerTolMm}) must not exceed upperTolMm (${upperTolMm}) on "${featureId}".`);
    }

    const deviationMm = measuredMm - nominalMm;
    const pass = deviationMm >= lowerTolMm - 1e-9 && deviationMm <= upperTolMm + 1e-9;
    if (pass) passCount += 1;
    maxAbsDeviationMm = Math.max(maxAbsDeviationMm, Math.abs(deviationMm));

    results.push({
      featureId,
      nominalMm,
      lowerTolMm,
      upperTolMm,
      measuredMm,
      deviationMm,
      pass,
    });
  }

  return {
    totalFeatures: results.length,
    passCount,
    failCount: results.length - passCount,
    allPassed: passCount === results.length,
    maxAbsDeviationMm,
    features: results,
  };
}

// ---------------------------------------------------------------------------
// M-14: Engineering change and release
// ---------------------------------------------------------------------------

export interface ReleaseBomItem {
  readonly partNumber: string;
  readonly qty: number;
}

export interface ReleasedManufacturingPackage {
  readonly partRev: string;
  readonly bomItems: readonly ReleaseBomItem[];
  readonly gcode: string;
  readonly serializedManifest: string;
  readonly packageDigest: string;
}

export interface ReleasedPackageVerification {
  readonly valid: boolean;
  readonly partRev: string;
  readonly expectedDigest: string;
  readonly actualDigest: string;
}

export function releaseManufacturingPackage(
  partRev: string,
  bomItems: readonly ReleaseBomItem[],
  gcode: string,
): ReleasedManufacturingPackage {
  const rev = assertNonEmptyString(partRev, "partRev");
  const cleanGcode = assertNonEmptyString(gcode, "gcode");

  assertUniqueIds(
    bomItems.map((b) => b.partNumber),
    "bomItems.partNumber",
  );

  const clonedBom: ReleaseBomItem[] = bomItems.map((b) => ({
    partNumber: assertNonEmptyString(b.partNumber, "bomItems.partNumber"),
    qty: assertPositiveFinite(b.qty, `qty (${b.partNumber})`),
  }));

  const payload = {
    partRev: rev,
    bomItems: clonedBom,
    gcode: cleanGcode,
  };

  const serializedManifest = canonicalJson(payload);
  const packageDigest = sha256Hex(serializedManifest);

  return deepFreeze({
    partRev: rev,
    bomItems: clonedBom,
    gcode: cleanGcode,
    serializedManifest,
    packageDigest,
  });
}

export function verifyReleasedPackage(
  pkg: ReleasedManufacturingPackage,
): ReleasedPackageVerification {
  const serialized = canonicalJson({
    partRev: pkg.partRev,
    bomItems: pkg.bomItems,
    gcode: pkg.gcode,
  });
  const actualDigest = sha256Hex(serialized);
  const valid =
    actualDigest === pkg.packageDigest && serialized === pkg.serializedManifest;

  return {
    valid,
    partRev: pkg.partRev,
    expectedDigest: pkg.packageDigest,
    actualDigest,
  };
}
