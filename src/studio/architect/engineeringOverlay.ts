import type { ArchitectProject } from "./model.ts";
import {
  runStructuralAnalysis,
  type SoilProfile,
  type StructuralAnalysisReport,
  type TerrainCategory,
  type WindRegion,
} from "./structuralSolver.ts";
import {
  runEgressAndAccessAudit,
  type EgressAndAccessReport,
  type FloorEgressResult,
} from "./egressAndAccessSolver.ts";
import { runMepPhysicsSizing, type MepPhysicsReport } from "./mepPhysicsSolver.ts";
import { runAiqsCostPlan, type AiqsCostPlanReport } from "./aiqsCostEngine.ts";

export interface EngineeringOverlayOptions {
  occupancy: "office" | "residential" | "mixed-use" | "hotel";
  windRegion: WindRegion;
  terrainCategory: TerrainCategory;
  soilProfile: SoilProfile;
}

export const DEFAULT_ENGINEERING_OVERLAY_OPTIONS: EngineeringOverlayOptions = {
  occupancy: "office",
  windRegion: "B",
  terrainCategory: "TC3",
  soilProfile: "greywacke-rock",
};

export interface DcrTone {
  band: "safe" | "warn" | "fail";
  color: string;
  bgTint: string;
  label: string;
}

/** Deterministic engineering traffic-light scale matching X-Ray's palette (forest green / amber / crimson). */
export function dcrTone(dcr: number, status?: "PASS" | "FAIL"): DcrTone {
  if (status === "FAIL" || dcr > 0.95) {
    return { band: "fail", color: "#dc2626", bgTint: "#fef2f2", label: dcr > 1.0 ? "FAIL" : "CRITICAL" };
  }
  if (dcr >= 0.7) {
    return { band: "warn", color: "#d97706", bgTint: "#fffbeb", label: "HIGH" };
  }
  return { band: "safe", color: "#15803d", bgTint: "#f0fdf4", label: "OK" };
}

export interface EngineeringMemberRow {
  id: string;
  kind: "Column" | "Beam" | "Transfer Beam" | "Bored Pier";
  name: string;
  levelId: string;
  levelName: string;
  section: string;
  demandText: string;
  capacityText: string;
  dcr: number;
  status: "PASS" | "FAIL";
  color: string;
  recommendation: string;
}

export interface EngineeringOverlayData {
  structural: StructuralAnalysisReport;
  egress: EgressAndAccessReport;
  mep: MepPhysicsReport;
  qs: AiqsCostPlanReport;
  dcrColorById: Map<string, string>;
  dcrById: Map<string, EngineeringMemberRow>;
  egressByLevelId: Map<string, FloorEgressResult>;
  membersSorted: EngineeringMemberRow[];
  counts: {
    safe: number;
    warn: number;
    fail: number;
    total: number;
  };
}

export function formatAudCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "AUD $0";
  if (amount >= 1_000_000) return `AUD $${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1_000) return `AUD $${Math.round(amount / 1_000).toLocaleString()}K`;
  return `AUD $${Math.round(amount).toLocaleString()}`;
}

export function buildEngineeringOverlayData(
  project: ArchitectProject,
  options: EngineeringOverlayOptions = DEFAULT_ENGINEERING_OVERLAY_OPTIONS,
): EngineeringOverlayData {
  const mep = runMepPhysicsSizing(project, { occupancy: options.occupancy });
  const qs = runAiqsCostPlan(project, { occupancy: options.occupancy, mepReport: mep });
  const structural = runStructuralAnalysis(project, {
    occupancy: options.occupancy,
    windRegion: options.windRegion,
    terrainCategory: options.terrainCategory,
    soilProfile: options.soilProfile,
  });
  const egress = runEgressAndAccessAudit(project, { occupancy: options.occupancy });

  const dcrColorById = new Map<string, string>();
  const dcrById = new Map<string, EngineeringMemberRow>();
  const membersSorted: EngineeringMemberRow[] = [];
  let safe = 0;
  let warn = 0;
  let fail = 0;

  const pushRow = (row: EngineeringMemberRow) => {
    const tone = dcrTone(row.dcr, row.status);
    if (tone.band === "fail") fail += 1;
    else if (tone.band === "warn") warn += 1;
    else safe += 1;
    dcrColorById.set(row.id, tone.color);
    dcrById.set(row.id, row);
    membersSorted.push(row);
  };

  for (const c of structural.columns) {
    const tone = dcrTone(c.dcr, c.status);
    pushRow({
      id: c.id,
      kind: "Column",
      name: c.name,
      levelId: c.levelId,
      levelName: c.levelName,
      section: `${c.widthMm}×${c.depthMm} mm (${c.concreteMpa} MPa)`,
      demandText: `N* ${Math.round(c.nStarKn).toLocaleString()} kN`,
      capacityText: `φNu ${Math.round(c.phiNuoKn).toLocaleString()} kN`,
      dcr: c.dcr,
      status: c.status,
      color: tone.color,
      recommendation: c.recommendedSizeMm ? `Upsize to ${c.recommendedSizeMm}×${c.recommendedSizeMm} mm` : "Pass (preliminary)",
    });
  }

  for (const b of structural.beams) {
    const tone = dcrTone(b.dcr, b.status);
    pushRow({
      id: b.id,
      kind: b.isTransfer ? "Transfer Beam" : "Beam",
      name: b.name,
      levelId: b.levelId,
      levelName: b.levelName,
      section: `${b.widthMm}×${b.depthMm} mm (L=${(b.spanMm / 1000).toFixed(1)} m)`,
      demandText: `M* ${Math.round(b.mStarKnm).toLocaleString()} kN·m`,
      capacityText: `φMu ${Math.round(b.phiMuKnm).toLocaleString()} kN·m`,
      dcr: b.dcr,
      status: b.status,
      color: tone.color,
      recommendation: b.recommendedDepthMm
        ? `Upsize to ${b.recommendedWidthMm ?? b.widthMm}×${b.recommendedDepthMm} mm`
        : "Pass (preliminary)",
    });
  }

  const lowestLevel = [...project.levels].sort((a, b) => a.elevation - b.elevation)[0];
  for (const pr of structural.piers) {
    const tone = dcrTone(pr.dcr, pr.status);
    pushRow({
      id: pr.id,
      kind: "Bored Pier",
      name: `${pr.tag} ${pr.name}`,
      levelId: lowestLevel?.id ?? "",
      levelName: lowestLevel?.name ?? "Foundation",
      section: `Ø${pr.diameterMm} × ${(pr.depthMm / 1000).toFixed(1)} m`,
      demandText: `N* ${Math.round(pr.nStarKn).toLocaleString()} kN`,
      capacityText: `φRg ${Math.round(pr.phiRgKn).toLocaleString()} kN`,
      dcr: pr.dcr,
      status: pr.status,
      color: tone.color,
      recommendation: pr.recommendedDiameterMm
        ? `Upsize to Ø${pr.recommendedDiameterMm} × ${((pr.recommendedDepthMm ?? pr.depthMm) / 1000).toFixed(1)} m`
        : "Pass (preliminary)",
    });
  }

  membersSorted.sort((a, b) => b.dcr - a.dcr);
  const egressByLevelId = new Map(egress.floors.map((f) => [f.levelId, f]));

  return {
    structural,
    egress,
    mep,
    qs,
    dcrColorById,
    dcrById,
    egressByLevelId,
    membersSorted,
    counts: { safe, warn, fail, total: membersSorted.length },
  };
}
