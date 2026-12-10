/**
 * Takeoff Sanity Check Guardrail (P0 #2).
 *
 * Blocks or flags impossible material quantities before they reach Project Material
 * Takeoff or Estimate — e.g. sloped slabs imported with vertical height difference as
 * thickness (> 600 mm), Revit site excavation pads counted as structural concrete,
 * residential material volumes exceeding 500 m³ or the building bounding box, or
 * > 10% discrepancy against explicit drawing-printed areas.
 */
import { designQuantities } from "./architect/geometry.ts";
import { area as polygonAreaMm2, type ArchitectProject } from "./architect/model.ts";
import { projectMaterialTotals, type ProjectMaterials } from "./construction/projectMaterials.ts";
import type { ParsedIfcModel } from "./formats/ifcImport.ts";

export type SanitySeverity = "blocker" | "warning";

export interface TakeoffSanityIssue {
  code:
    | "slab-too-thick"
    | "site-pad-in-slabs"
    | "volume-exceeds-envelope"
    | "volume-impossible-residential"
    | "area-mismatch-printed"
    | "duplicate-building-sources";
  severity: SanitySeverity;
  elementName?: string;
  message: string;
  measuredValue?: number;
  expectedLimit?: number;
  unit?: string;
}

export interface TakeoffSanityReport {
  ok: boolean;
  blockers: TakeoffSanityIssue[];
  warnings: TakeoffSanityIssue[];
  totalMaterialVolumeM3: number;
  scaledVolumeLimitM3?: number;
  overriddenByReason?: string;
  summary: string;
}

export interface TakeoffSanityOptions {
  /** Maximum non-footing slab thickness in mm before flagging a blocker (default: 600 mm). */
  maxSlabThicknessMm?: number;
  /** Optional explicit volume cap in m³; when omitted, scales automatically with building floor area & envelope. */
  maxResidentialVolumeM3?: number;
  /** Optional estimator override reason (min 8 chars) to record and bypass sanity blockers on verified heavy/commercial builds. */
  overrideReason?: string | null;
  /** Optional printed floor area from drawings (m²) to cross-check against measured floor area (10% tolerance). */
  printedFloorAreaM2?: number | null;
  /** Maximum allowed relative discrepancy against printed area (default: 0.10 = 10%). */
  printedAreaTolerance?: number;
}

/**
 * Scales the material volume sanity limit to the building size instead of applying a fixed 500 m³ ceiling:
 * - Known floor footprint: max(500 m³, floorAreaM2 × 3.0 m³/m²) — still blocks corrupted 583–701 m³ house takeoffs
 *   on a 122 m² house (500 m³ cap), while allowing genuine larger commercial / multi-storey buildings (e.g. 2,000 m² -> 6,000 m³).
 * - Unknown floor footprint but known 3D envelope: max(500 m³, envelopeVolM3 × 0.45).
 */
export function computeScaledVolumeLimitM3(
  floorAreaM2: number,
  envelopeVolM3 = 0,
  explicitMaxM3?: number,
): number {
  if (typeof explicitMaxM3 === "number" && Number.isFinite(explicitMaxM3) && explicitMaxM3 > 0) {
    return Math.round(explicitMaxM3);
  }
  if (floorAreaM2 > 0) {
    return Math.max(500, Math.round(floorAreaM2 * 3.0));
  }
  if (envelopeVolM3 > 0) {
    return Math.max(500, Math.round(envelopeVolM3 * 0.45));
  }
  return 500;
}

function finalizeSanityReport(
  blockers: TakeoffSanityIssue[],
  warnings: TakeoffSanityIssue[],
  totalMaterialVolumeM3: number,
  scaledVolumeLimitM3: number,
  passSummary: string,
  scopeLabel: string,
  overrideReason?: string | null,
): TakeoffSanityReport {
  const cleanOverride = (overrideReason ?? "").trim();
  if (blockers.length > 0 && cleanOverride.length >= 8) {
    const demoted: TakeoffSanityIssue[] = blockers.map((b) => ({
      ...b,
      severity: "warning",
      message: `[Overridden: "${cleanOverride}"] ${b.message}`,
    }));
    return {
      ok: true,
      blockers: [],
      warnings: [...warnings, ...demoted],
      totalMaterialVolumeM3,
      scaledVolumeLimitM3,
      overriddenByReason: cleanOverride,
      summary: `Sanity check overridden (${demoted.length} blocker${demoted.length === 1 ? "" : "s"} acknowledged · ${totalMaterialVolumeM3.toFixed(1)} m³). Reason: ${cleanOverride}`,
    };
  }
  const ok = blockers.length === 0;
  const summary = ok
    ? passSummary
    : `Blocked by ${blockers.length} ${scopeLabel} issue${blockers.length === 1 ? "" : "s"}: ${blockers[0]!.message}`;
  return { ok, blockers, warnings, totalMaterialVolumeM3, scaledVolumeLimitM3, summary };
}

const FOOTING_OR_PIER_RE = /\b(pier|footing|pile|stump|pad\s*footing|bored\s*pier)\b/i;
const SITE_PAD_RE = /(^pad\s*:\s*pad|\bsite\s*pad\b|topography\s*pad)/i;
const DRIVEWAY_OR_EXTERIOR_RE = /\b(driveway|carpark|paving|path|apron|crossover|sloped)\b/i;
const FINISH_OVERLAY_RE = /\b(tile|tiling|carpet|vinyl|finish\s*overlay)\b/i;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function checkArchitectTakeoffSanity(
  project: ArchitectProject,
  options: TakeoffSanityOptions = {},
): TakeoffSanityReport {
  const maxSlabMm = options.maxSlabThicknessMm ?? 600;
  const areaTol = options.printedAreaTolerance ?? 0.1;

  const blockers: TakeoffSanityIssue[] = [];
  const warnings: TakeoffSanityIssue[] = [];

  let floorSlabAreaM2 = 0;
  let totalSlabVolM3 = 0;
  const floorAreaByLevel = new Map<string, number>();
  const wallCountByLevel = new Map<string, number>();
  for (const w of project.walls) {
    wallCountByLevel.set(w.levelId, (wallCountByLevel.get(w.levelId) ?? 0) + 1);
  }
  let primaryWallLevelId: string | null = null;
  let maxWalls = 0;
  for (const [lid, cnt] of wallCountByLevel.entries()) {
    if (cnt > maxWalls) {
      maxWalls = cnt;
      primaryWallLevelId = lid;
    }
  }

  // Bounding box across walls, slabs, and roofs across ALL storeys to sanity-check total volume vs multi-storey envelope
  const levelElevById = new Map(project.levels.map((l) => [l.id, l.elevation]));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const w of project.walls) {
    minX = Math.min(minX, w.a[0], w.b[0]);
    maxX = Math.max(maxX, w.a[0], w.b[0]);
    minY = Math.min(minY, w.a[1], w.b[1]);
    maxY = Math.max(maxY, w.a[1], w.b[1]);
    const elev = levelElevById.get(w.levelId) ?? 0;
    minZ = Math.min(minZ, elev);
    maxZ = Math.max(maxZ, elev + w.height);
  }

  for (const slab of project.slabs) {
    const label = `${slab.name} ${slab.material}`;
    const isFooting = FOOTING_OR_PIER_RE.test(label);
    const isSitePad = SITE_PAD_RE.test(label);
    const areaM2 = polygonAreaMm2(slab.points) / 1_000_000;
    const volM3 = areaM2 * (slab.thickness / 1000);
    totalSlabVolM3 += volM3;

    for (const pt of slab.points) {
      minX = Math.min(minX, pt[0]);
      maxX = Math.max(maxX, pt[0]);
      minY = Math.min(minY, pt[1]);
      maxY = Math.max(maxY, pt[1]);
    }
    const slabElev = (levelElevById.get(slab.levelId) ?? 0) + slab.offset;
    minZ = Math.min(minZ, slabElev - slab.thickness);
    maxZ = Math.max(maxZ, slabElev);

    if (isSitePad) {
      blockers.push({
        code: "site-pad-in-slabs",
        severity: "blocker",
        elementName: slab.name,
        message: `"${slab.name}" (${round2(volM3)} m³) is a Revit site excavation pad marker, not a structural concrete slab. Exclude it before syncing to Takeoff or Estimate.`,
        measuredValue: round2(volM3),
        expectedLimit: 0,
        unit: "m³",
      });
    } else if (!isFooting && slab.thickness > maxSlabMm) {
      blockers.push({
        code: "slab-too-thick",
        severity: "blocker",
        elementName: slab.name,
        message: `Slab "${slab.name}" is ${slab.thickness} mm thick (${round2(volM3)} m³), exceeding the ${maxSlabMm} mm slab thickness sanity limit. Check that sloped slabs use structural depth instead of vertical slope rise.`,
        measuredValue: slab.thickness,
        expectedLimit: maxSlabMm,
        unit: "mm",
      });
    }

    const isThinFinish = slab.thickness <= 30 || FINISH_OVERLAY_RE.test(label);
    if (
      !isFooting &&
      !isSitePad &&
      !isThinFinish &&
      !DRIVEWAY_OR_EXTERIOR_RE.test(label) &&
      slab.slabType !== "timber-deck" &&
      slab.slabType !== "paving"
    ) {
      floorSlabAreaM2 += areaM2;
      floorAreaByLevel.set(slab.levelId, (floorAreaByLevel.get(slab.levelId) ?? 0) + areaM2);
    }
  }

  const dq = designQuantities(project);
  const dqVolM3 = dq.rows.reduce((sum, r) => sum + (r.materialVolumeM3 ?? 0), 0);
  const totalMaterialVolumeM3 = round2(Math.max(dqVolM3, totalSlabVolM3));

  const totalHeightMm = Number.isFinite(minZ) && maxZ > minZ ? maxZ - minZ : 0;
  const envelopeVolM3 =
    Number.isFinite(minX) && maxX > minX && maxY > minY && totalHeightMm > 0
      ? ((maxX - minX) / 1000) * ((maxY - minY) / 1000) * (totalHeightMm / 1000)
      : 0;

  const scaledLimitM3 = computeScaledVolumeLimitM3(floorSlabAreaM2, envelopeVolM3, options.maxResidentialVolumeM3);
  if (envelopeVolM3 > 10 && totalMaterialVolumeM3 > envelopeVolM3 * 1.05) {
    blockers.push({
      code: "volume-exceeds-envelope",
      severity: "blocker",
      message: `Total material volume (${totalMaterialVolumeM3.toFixed(1)} m³) exceeds the entire building bounding-box envelope (${envelopeVolM3.toFixed(1)} m³).`,
      measuredValue: totalMaterialVolumeM3,
      expectedLimit: round2(envelopeVolM3),
      unit: "m³",
    });
  } else if (totalMaterialVolumeM3 > scaledLimitM3) {
    blockers.push({
      code: "volume-impossible-residential",
      severity: "blocker",
      message: `Total material volume (${totalMaterialVolumeM3.toFixed(1)} m³) exceeds the building-scaled sanity limit (${scaledLimitM3} m³ for ${Math.max(floorSlabAreaM2, 1).toFixed(0)} m² floor area). Review slab depths and wall thicknesses, or record an override reason if this is a heavy commercial/concrete structure.`,
      measuredValue: totalMaterialVolumeM3,
      expectedLimit: scaledLimitM3,
      unit: "m³",
    });
  }

  if (options.printedFloorAreaM2 && options.printedFloorAreaM2 > 1 && floorSlabAreaM2 > 0) {
    const primaryLevelArea = primaryWallLevelId ? (floorAreaByLevel.get(primaryWallLevelId) ?? 0) : 0;
    const candidates = [floorSlabAreaM2, ...(primaryLevelArea > 1 ? [primaryLevelArea] : [])];
    let bestMeasured = floorSlabAreaM2;
    let bestRelErr = Infinity;
    for (const cand of candidates) {
      const err = Math.abs(cand - options.printedFloorAreaM2) / options.printedFloorAreaM2;
      if (err < bestRelErr) {
        bestRelErr = err;
        bestMeasured = cand;
      }
    }
    if (bestRelErr > areaTol) {
      blockers.push({
        code: "area-mismatch-printed",
        severity: "blocker",
        message: `Measured floor area (${bestMeasured.toFixed(2)} m²) differs by ${(bestRelErr * 100).toFixed(1)}% from the drawing's printed floor area (${options.printedFloorAreaM2.toFixed(2)} m²), exceeding the ${(areaTol * 100).toFixed(0)}% tolerance.`,
        measuredValue: round2(bestMeasured),
        expectedLimit: round2(options.printedFloorAreaM2),
        unit: "m²",
      });
    }
  }

  return finalizeSanityReport(
    blockers,
    warnings,
    totalMaterialVolumeM3,
    scaledLimitM3,
    `Passed takeoff sanity check (${totalMaterialVolumeM3.toFixed(1)} m³ total material volume, limit ${scaledLimitM3} m³, 0 blockers).`,
    "takeoff sanity",
    options.overrideReason,
  );
}

export function checkIfcTakeoffSanity(
  parsed: ParsedIfcModel,
  options: TakeoffSanityOptions = {},
): TakeoffSanityReport {
  const maxSlabMm = options.maxSlabThicknessMm ?? 600;
  const areaTol = options.printedAreaTolerance ?? 0.1;

  const blockers: TakeoffSanityIssue[] = [];
  const warnings: TakeoffSanityIssue[] = [];

  const totalMaterialVolumeM3 = round2(parsed.totalVolumeM3);
  const bx = Math.max(0, parsed.bounds.max[0] - parsed.bounds.min[0]);
  const by = Math.max(0, parsed.bounds.max[1] - parsed.bounds.min[1]);
  const bz = Math.max(0, parsed.bounds.max[2] - parsed.bounds.min[2]);
  const envelopeVolM3 = bx * by * bz;

  if (envelopeVolM3 > 10 && totalMaterialVolumeM3 > envelopeVolM3 * 1.05) {
    blockers.push({
      code: "volume-exceeds-envelope",
      severity: "blocker",
      message: `IFC takeoff volume (${totalMaterialVolumeM3.toFixed(1)} m³) exceeds the entire model bounding box (${envelopeVolM3.toFixed(1)} m³).`,
      measuredValue: totalMaterialVolumeM3,
      expectedLimit: round2(envelopeVolM3),
      unit: "m³",
    });
  }

  let floorAreaM2 = 0;
  const wallCountByStorey = new Map<string, number>();
  for (const part of parsed.parts) {
    if (part.ifcClass === "IfcWall") {
      wallCountByStorey.set(part.storey, (wallCountByStorey.get(part.storey) ?? 0) + 1);
    }
  }
  let primaryWallStorey: string | null = null;
  let maxStoreyWalls = 0;
  for (const [st, cnt] of wallCountByStorey.entries()) {
    if (cnt > maxStoreyWalls) {
      maxStoreyWalls = cnt;
      primaryWallStorey = st;
    }
  }
  const floorAreaByStorey = new Map<string, number>();

  for (const part of parsed.parts) {
    if (part.ifcClass === "IfcSlab") {
      const thickMm = Math.round((part.thicknessM ?? 0) * 1000);
      if (thickMm > maxSlabMm) {
        blockers.push({
          code: "slab-too-thick",
          severity: "blocker",
          elementName: part.name,
          message: `IFC slab "${part.name}" has thickness ${thickMm} mm, exceeding the ${maxSlabMm} mm slab sanity limit.`,
          measuredValue: thickMm,
          expectedLimit: maxSlabMm,
          unit: "mm",
        });
      }
      const isSloped = (part.slopeDeg ?? 0) > 2;
      const isThinFinish = (part.thicknessM ?? 0.1) <= 0.03 || FINISH_OVERLAY_RE.test(part.typeName + " " + part.name);
      if (!isSloped && !isThinFinish && !/deck|driveway|carpark|paving|generic\s*150/i.test(part.typeName + " " + part.name)) {
        floorAreaM2 += part.takeoffAreaM2;
        floorAreaByStorey.set(part.storey, (floorAreaByStorey.get(part.storey) ?? 0) + part.takeoffAreaM2);
      }
    }
  }

  const scaledLimitM3 = computeScaledVolumeLimitM3(floorAreaM2, envelopeVolM3, options.maxResidentialVolumeM3);
  if (totalMaterialVolumeM3 > scaledLimitM3 && blockers.every((b) => b.code !== "volume-exceeds-envelope")) {
    blockers.push({
      code: "volume-impossible-residential",
      severity: "blocker",
      message: `IFC takeoff volume (${totalMaterialVolumeM3.toFixed(1)} m³) exceeds the building-scaled sanity limit (${scaledLimitM3} m³${floorAreaM2 > 0 ? ` for ${floorAreaM2.toFixed(0)} m² floor area` : ""}). Review quantities or override with a reason.`,
      measuredValue: totalMaterialVolumeM3,
      expectedLimit: scaledLimitM3,
      unit: "m³",
    });
  }

  if (options.printedFloorAreaM2 && options.printedFloorAreaM2 > 1 && floorAreaM2 > 0) {
    const primaryStoreyArea = primaryWallStorey ? (floorAreaByStorey.get(primaryWallStorey) ?? 0) : 0;
    const candidates = [floorAreaM2, ...(primaryStoreyArea > 1 ? [primaryStoreyArea] : [])];
    let bestMeasured = floorAreaM2;
    let bestRelErr = Infinity;
    for (const cand of candidates) {
      const err = Math.abs(cand - options.printedFloorAreaM2) / options.printedFloorAreaM2;
      if (err < bestRelErr) {
        bestRelErr = err;
        bestMeasured = cand;
      }
    }
    if (bestRelErr > areaTol) {
      blockers.push({
        code: "area-mismatch-printed",
        severity: "blocker",
        message: `IFC floor area (${bestMeasured.toFixed(2)} m²) differs by ${(bestRelErr * 100).toFixed(1)}% from the printed drawing area (${options.printedFloorAreaM2.toFixed(2)} m²), exceeding ${(areaTol * 100).toFixed(0)}%.`,
        measuredValue: round2(bestMeasured),
        expectedLimit: round2(options.printedFloorAreaM2),
        unit: "m²",
      });
    }
  }

  return finalizeSanityReport(
    blockers,
    warnings,
    totalMaterialVolumeM3,
    scaledLimitM3,
    `Passed takeoff sanity check (${totalMaterialVolumeM3.toFixed(1)} m³ total, limit ${scaledLimitM3} m³, 0 blockers).`,
    "takeoff sanity",
    options.overrideReason,
  );
}

/**
 * Whole-register Takeoff Sanity Check (#176 / #196).
 *
 * Audits the ENTIRE project material register (not just the latest import batch) so stale
 * multi-hundred-m³ lines, site excavation pads, > 600 mm slabs, or mixed IFC + Design
 * double-counted building lines are always blocked with plain-English reasons.
 */
export function checkProjectMaterialRegisterSanity(
  register: ProjectMaterials,
  options: TakeoffSanityOptions = {},
): TakeoffSanityReport {
  const maxSlabMm = options.maxSlabThicknessMm ?? 600;
  const areaTol = options.printedAreaTolerance ?? 0.1;

  const blockers: TakeoffSanityIssue[] = [];
  const warnings: TakeoffSanityIssue[] = [];

  const active = register.materials.filter((m) => m.stock.quantity !== 0);
  const totals = projectMaterialTotals(register);
  const totalMaterialVolumeM3 = round2(totals.materialVolume.value ?? 0);

  let floorAreaM2 = 0;
  let activeIfcCount = 0;
  let activeDesignCount = 0;

  for (const m of active) {
    if (m.physicalKey.startsWith("ifc:")) activeIfcCount += 1;
    else if (m.physicalKey.startsWith("design:")) activeDesignCount += 1;

    const label = `${m.stock.description} ${m.specification} ${m.location} ${m.category}`;
    const isFooting = FOOTING_OR_PIER_RE.test(label);
    const isSitePad = SITE_PAD_RE.test(label) || m.category === "IfcSlab (Site Pad)";
    const qty = m.stock.quantity ?? 0;
    const volM3 =
      m.stock.unit === "m3"
        ? qty
        : m.materialVolumePerUnitM3 !== null
          ? qty * m.materialVolumePerUnitM3
          : 0;

    if (isSitePad) {
      blockers.push({
        code: "site-pad-in-slabs",
        severity: "blocker",
        elementName: m.stock.description,
        message: `"${m.stock.description}" (${round2(volM3)} m³) is a Revit site excavation pad marker in the material register, not structural concrete. Retire stale model lines before quoting.`,
        measuredValue: round2(volM3),
        expectedLimit: 0,
        unit: "m³",
      });
      continue;
    }

    const isSlabLike =
      m.category === "IfcSlab" ||
      m.category === "Slab" ||
      /\b(slab|floor|driveway|decking)\b/i.test(label);
    if (
      isSlabLike &&
      !isFooting &&
      m.stock.unit === "m2" &&
      m.materialVolumePerUnitM3 !== null
    ) {
      const impliedThickMm = Math.round(m.materialVolumePerUnitM3 * 1000);
      if (impliedThickMm > maxSlabMm) {
        blockers.push({
          code: "slab-too-thick",
          severity: "blocker",
          elementName: m.stock.description,
          message: `Register line "${m.stock.description}" implies a ${impliedThickMm} mm slab thickness (${round2(volM3)} m³), exceeding the ${maxSlabMm} mm sanity limit. Retire or replace stale model lines before quoting.`,
          measuredValue: impliedThickMm,
          expectedLimit: maxSlabMm,
          unit: "mm",
        });
      }
      const isThinFinish = impliedThickMm <= 30 || FINISH_OVERLAY_RE.test(label);
      if (
        !isThinFinish &&
        !DRIVEWAY_OR_EXTERIOR_RE.test(label) &&
        !/deck|verandah|alfresco|patio|generic\s*150/i.test(label) &&
        qty > 0
      ) {
        floorAreaM2 += qty;
      }
    }
  }

  if (activeIfcCount > 0 && activeDesignCount > 0) {
    blockers.push({
      code: "duplicate-building-sources",
      severity: "blocker",
      message: `Material register mixes ${activeIfcCount} IFC Viewer assembly lines with ${activeDesignCount} Design/CAD building lines (${totalMaterialVolumeM3.toFixed(1)} m³ combined), which double-counts the same building. Retire stale model lines or re-import the IFC to keep one source of truth.`,
      measuredValue: activeIfcCount + activeDesignCount,
      expectedLimit: Math.max(activeIfcCount, activeDesignCount),
      unit: "lines",
    });
  }

  const scaledLimitM3 = computeScaledVolumeLimitM3(floorAreaM2, 0, options.maxResidentialVolumeM3);
  if (totalMaterialVolumeM3 > scaledLimitM3) {
    blockers.push({
      code: "volume-impossible-residential",
      severity: "blocker",
      message: `Whole project material register volume (${totalMaterialVolumeM3.toFixed(1)} m³ across ${active.length} active lines) exceeds the building-scaled sanity limit (${scaledLimitM3} m³${floorAreaM2 > 0 ? ` for ${floorAreaM2.toFixed(0)} m² floor area` : ""}). Retire stale building-model lines or record an override reason before quoting.`,
      measuredValue: totalMaterialVolumeM3,
      expectedLimit: scaledLimitM3,
      unit: "m³",
    });
  }

  if (options.printedFloorAreaM2 && options.printedFloorAreaM2 > 1 && floorAreaM2 > 0) {
    const relErr = Math.abs(floorAreaM2 - options.printedFloorAreaM2) / options.printedFloorAreaM2;
    if (relErr > areaTol) {
      blockers.push({
        code: "area-mismatch-printed",
        severity: "blocker",
        message: `Register floor area (${floorAreaM2.toFixed(2)} m²) differs by ${(relErr * 100).toFixed(1)}% from the printed drawing area (${options.printedFloorAreaM2.toFixed(2)} m²), exceeding ${(areaTol * 100).toFixed(0)}%.`,
        measuredValue: round2(floorAreaM2),
        expectedLimit: round2(options.printedFloorAreaM2),
        unit: "m²",
      });
    }
  }

  return finalizeSanityReport(
    blockers,
    warnings,
    totalMaterialVolumeM3,
    scaledLimitM3,
    `Passed whole-register takeoff sanity check (${active.length} active lines, ${totalMaterialVolumeM3.toFixed(1)} m³ total, limit ${scaledLimitM3} m³, 0 blockers).`,
    "whole-register takeoff sanity",
    options.overrideReason,
  );
}

/** Alias for whole-register sanity checks across the entire project material register. */
export const runTakeoffSanityCheck = checkProjectMaterialRegisterSanity;
