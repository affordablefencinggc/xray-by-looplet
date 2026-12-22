import { tableXlsx, XLSX_MIME } from "../tabularXlsx.ts";
import type { Table } from "../tabular.ts";
import type { ArchitectProject } from "./model.ts";
import { runAiqsCostPlan } from "./aiqsCostEngine.ts";
import {
  PIER_COLUMN_REACH_MM,
  runStructuralAnalysis,
  type SoilProfile,
  type TerrainCategory,
  type WindRegion,
} from "./structuralSolver.ts";
import { runEgressAndAccessAudit } from "./egressAndAccessSolver.ts";
import { runMepPhysicsSizing } from "./mepPhysicsSolver.ts";

export interface EnterpriseWorkbookOptions {
  occupancy?: "office" | "residential" | "mixed-use" | "hotel";
  windRegion?: WindRegion;
  terrainCategory?: TerrainCategory;
  soilProfile?: SoilProfile;
  region?: string;
}

export interface EnterpriseWorkbookResult {
  bytes: Uint8Array;
  mimeType: string;
  sheetNames: string[];
  gfaM2: number;
  nlaM2: number;
  totalIncGstAud: number;
  tradeLineCount: number;
  structuralStatus: "PASS" | "FAIL" | "INCOMPLETE";
  egressStatus: "PASS" | "FAIL";
  mepStatus: "PASS" | "FAIL";
}

function r2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** A measured distance, or an empty cell when there was nothing to measure (no exit). */
function measured(n: number): number | null {
  return Number.isFinite(n) ? r2(n) : null;
}

/**
 * Generates a real, multi-sheet AIQS Elemental Cost Plan & Engineering Audit Excel (.xlsx) workbook
 * directly from the live authored 2D/3D ArchitectProject geometry.
 */
export function buildEnterpriseCostPlanWorkbook(
  project: ArchitectProject,
  options: EnterpriseWorkbookOptions = {},
): EnterpriseWorkbookResult {
  const occupancy = options.occupancy ?? "mixed-use";
  const windRegion = options.windRegion ?? "B";
  const terrainCategory = options.terrainCategory ?? "TC3";
  const soilProfile = options.soilProfile ?? "greywacke-rock";
  const mep = runMepPhysicsSizing(project, { occupancy });
  const qs = runAiqsCostPlan(project, {
    occupancy,
    region: options.region,
    mepReport: mep,
  });
  const struct = runStructuralAnalysis(project, {
    occupancy,
    windRegion,
    terrainCategory,
    soilProfile,
  });
  const egress = runEgressAndAccessAudit(project, { occupancy });
  const floorsWithoutExit = egress.floors.filter((f) => !Number.isFinite(f.maxTravelDistanceM)).length;

  const summaryTable: Table = {
    columns: [
      { header: "Category", type: "text" },
      { header: "Metric", type: "text" },
      { header: "Value", type: "number" },
      { header: "Unit / Status", type: "text" },
      { header: "Reference / Basis", type: "text" },
    ],
    rows: [
      ["Project", "Design revision", project.revision, "rev", project.name],
      ["Project", "Authored levels", project.levels.length, "levels", "Including basement & above-ground"],
      ["Areas (PCA)", "Gross Floor Area (GFA)", r2(qs.metrics.gfaM2), "m2", "PCA Method of Measurement"],
      ["Areas (PCA)", "Basement GFA", r2(qs.metrics.basementGfaM2), "m2", "Levels below RL 0.000"],
      ["Areas (PCA)", "Above-Ground GFA", r2(qs.metrics.aboveGroundGfaM2), "m2", "Podium + tower levels"],
      ["Areas (PCA)", "Net Lettable Area (NLA)", r2(qs.metrics.nlaM2), "m2", "GFA less vertical core & risers"],
      ["Areas (PCA)", "Net-to-Gross Efficiency", r2(qs.metrics.netToGrossPercent), "%", "Target commercial 78–85%"],
      ["Quantities", "Structural Concrete Volume", r2(qs.metrics.totalConcreteM3), "m3", "Slabs, columns, beams, piers, cores"],
      ["Quantities", "Steel Reinforcement Mass", r2(qs.metrics.totalReinforcementTonnes), "t", "Composite kg/m3 by element"],
      ["Quantities", "Formwork Contact Area", r2(qs.metrics.totalFormworkM2), "m2", "Soffits, edges, columns, beams"],
      ["Quantities", "Curtain Wall / Facade Area", r2(qs.metrics.curtainWallFacadeM2), "m2", "Unitised glazed facade"],
      ["AIQS Cost Plan", "Net Trade Cost (Ex GST)", Math.round(qs.totals.netTradeCostAud), "AUD", qs.region],
      ["AIQS Cost Plan", "Preliminaries", Math.round(qs.totals.preliminariesAud), `AUD (${qs.totals.preliminariesPct}%)`, "Site setup, cranes, hoists, supervision"],
      ["AIQS Cost Plan", "Builder Margin", Math.round(qs.totals.marginAud), `AUD (${qs.totals.marginPct}%)`, "Commercial contractor margin"],
      ["AIQS Cost Plan", "Design & Construction Contingency", Math.round(qs.totals.contingencyAud), `AUD (${qs.totals.contingencyPct}%)`, "Concept / schematic allowance"],
      ["AIQS Cost Plan", "Construction Total (Ex GST)", Math.round(qs.totals.constructionExGstAud), "AUD", "Subtotal before GST"],
      ["AIQS Cost Plan", "GST", Math.round(qs.totals.gstAud), `AUD (${qs.totals.gstPct}%)`, "Australian GST"],
      ["AIQS Cost Plan", "Grand Total (Inc GST)", Math.round(qs.totals.totalIncGstAud), "AUD", "Indicative concept cost plan"],
      ["AIQS Cost Plan", "Rate per m2 GFA (Ex GST)", Math.round(qs.metrics.costPerM2GfaExGst), "AUD/m2", "Construction ex GST / GFA"],
      ["AIQS Cost Plan", "Rate per m2 NLA (Ex GST)", Math.round(qs.metrics.costPerM2NlaExGst), "AUD/m2", "Construction ex GST / NLA"],
      ["Structural (AS/NZS)", "Factored Gravity Load", r2(struct.summary.totalFactoredGravityKn), `kN (${struct.summary.overallStatus})`, "AS/NZS 1170.0 / 1170.1"],
      ["Structural (AS/NZS)", "Wind Base Shear (X)", r2(struct.wind.baseShearXKn), `kN (Region ${struct.wind.region} ${struct.wind.terrainCategory})`, "AS/NZS 1170.2"],
      ["Structural (AS/NZS)", "Max Column DCR", r2(struct.summary.maxColumnDcr), `${struct.summary.columnsChecked} checked / ${struct.summary.columnsFailed} failed`, "AS 3600 / AS 4100"],
      ["Structural (AS/NZS)", "Max Punching Shear DCR", r2(struct.summary.maxPunchingDcr), `${struct.summary.punchingChecked} checked / ${struct.summary.punchingFailed} failed`, "AS 3600 Cl 9.2"],
      ["Structural (AS/NZS)", "Max Bored Pier DCR", struct.summary.piersChecked ? r2(struct.summary.maxPierDcr) : null, `${struct.summary.piersChecked} checked / ${struct.summary.piersFailed} failed${struct.summary.piersNotAssessed ? ` / ${struct.summary.piersNotAssessed} not assessed` : ""}`, `AS 2159 (${struct.soilProfile})`],
      ["NCC Code Audit", "Worst Egress Travel Distance", measured(egress.summary.worstTravelDistanceM), Number.isFinite(egress.summary.worstTravelDistanceM) ? `m (${egress.summary.overallStatus})` : `no exit on ${floorsWithoutExit} floor${floorsWithoutExit === 1 ? "" : "s"} (${egress.summary.overallStatus})`, "NCC D1.4 / D1.6 2D Dijkstra"],
      ["NCC Code Audit", "Floors Checked / Failed", egress.summary.floorsChecked, `${egress.summary.floorsFailed} failed`, `Accessibility issues: ${egress.summary.accessibilityIssues}`],
      ["MEP Physics", "Chiller Plant Capacity (N+1)", r2(mep.summary.chillerPlantKwWithN1), `kW (${mep.summary.overallStatus})`, "AS 1668 / AIRAH"],
      ["MEP Physics", "Electrical Maximum Demand", r2(mep.summary.electricalMaxDemandKva), `kVA (${mep.summary.mainSwitchboardAmps} A MSB)`, "AS/NZS 3000"],
      ["MEP Physics", "Fire Storage Tank Volume", r2(mep.summary.fireTankVolumeKl), `kL (${mep.summary.totalSprinklerHeads} heads)`, "AS 2118 / AS 2419"],
      ["Assumptions", "Analysis Basis", project.revision, `${occupancy} · Wind Region ${windRegion} ${terrainCategory} · ${soilProfile}`, qs.region],
      ["Authority & Disclaimers", "Structural Engineering", null, "PRELIMINARY ONLY — NOT RPEQ/CPEng CERTIFIED", struct.disclaimer],
      ["Authority & Disclaimers", "NCC Fire & Accessibility", null, "PRELIMINARY ONLY — NOT FIRE ENGINEER CERTIFIED", egress.disclaimer],
      ["Authority & Disclaimers", "MEP Building Services", null, "PRELIMINARY ONLY — NOT RPEQ MEP CERTIFIED", mep.disclaimer],
      ["Authority & Disclaimers", "AIQS Elemental Cost Plan", null, "SHELL & CORE INDICATIVE — NOT CHARTERED QS TENDER", qs.disclaimer],
    ],
  };

  const tradeRows: Table["rows"] = [];
  for (const pkg of qs.tradePackages) {
    for (const line of pkg.lines) {
      tradeRows.push([
        line.code,
        pkg.name,
        line.description,
        r2(line.quantity),
        line.unit,
        r2(line.rateAud),
        Math.round(line.subtotalAud),
        line.elementIds.length,
        line.elementIds.slice(0, 6).join(", "),
        line.basis,
      ]);
    }
  }
  const costTable: Table = {
    columns: [
      { header: "AIQS Code", type: "text" },
      { header: "Trade Package", type: "text" },
      { header: "Element Description", type: "text" },
      { header: "Quantity", type: "number" },
      { header: "Unit", type: "text" },
      { header: "Rate", type: "number", unit: "AUD" },
      { header: "Subtotal Ex GST", type: "number", unit: "AUD" },
      { header: "Linked Elements", type: "integer" },
      { header: "Sample Element IDs", type: "text" },
      { header: "Measurement Basis", type: "text" },
    ],
    rows: tradeRows,
  };

  const structRows: Table["rows"] = [];
  // H-04: Include Wind Lateral Drift (in consistent mm demand vs limit) and Punching Shear checks so Executive Summary and Structural Audit never disagree!
  const limitDeflMm = struct.wind.buildingHeightM > 0 ? r2((struct.wind.buildingHeightM * 1000) / struct.wind.driftLimitRatio) : 0;
  // Not assessed: the row keeps the limit and writes no deflection or ratio, as the unassessed piers do.
  const driftRatio = struct.wind.estimatedDriftRatio;
  const estDeflMm = driftRatio === null ? null : struct.wind.buildingHeightM > 0 ? r2((struct.wind.buildingHeightM * 1000) / Math.max(1, driftRatio)) : 0;
  structRows.push([
    "Wind Lateral Drift",
    project.id,
    `Core Lateral Stiffness (Region ${struct.wind.region} ${struct.wind.terrainCategory}, V=${r2(Math.max(struct.wind.baseShearXKn, struct.wind.baseShearYKn))} kN)`,
    "Whole Building",
    `H=${r2(struct.wind.buildingHeightM)} m`,
    `VR=${struct.wind.vrMs} m/s`,
    estDeflMm,
    limitDeflMm,
    "mm",
    estDeflMm === null ? null : limitDeflMm > 0 ? r2(estDeflMm / limitDeflMm) : 0,
    driftRatio === null ? "NOT ASSESSED" : struct.wind.driftStatus,
    driftRatio === null
      ? "No lift, fire stair or 4 lowest-level columns to carry wind: drift not calculated"
      : struct.wind.driftStatus === "FAIL"
        ? `Add/thicken concrete shear walls (H/${driftRatio} < H/${struct.wind.driftLimitRatio})`
        : `H/${driftRatio} >= H/${struct.wind.driftLimitRatio} OK`,
  ]);
  for (const c of struct.columns) {
    structRows.push([
      "Column",
      c.id,
      c.name,
      c.levelName,
      `${c.widthMm}x${c.depthMm}`,
      `${c.concreteMpa} MPa`,
      r2(c.nStarKn),
      r2(c.phiNuoKn),
      "kN",
      r2(c.dcr),
      c.status,
      c.recommendedSizeMm ? `Resize to ${c.recommendedSizeMm}x${c.recommendedSizeMm} mm` : "OK",
    ]);
  }
  for (const ps of struct.punchingShear) {
    structRows.push([
      "Punching Shear",
      ps.columnId,
      ps.columnName,
      ps.levelName,
      `Slab ${ps.slabThicknessMm} mm`,
      "AS 3600 Cl 9.2",
      r2(ps.vStarKn),
      r2(ps.phiVuoKn),
      "kN",
      r2(ps.dcr),
      ps.status,
      ps.recommendedSlabMm ? `Increase slab to ${ps.recommendedSlabMm} mm or add shear studs` : "OK",
    ]);
  }
  for (const b of struct.beams) {
    structRows.push([
      b.isTransfer ? "Transfer Beam" : "Beam",
      b.id,
      b.name,
      b.levelName,
      `${b.widthMm}x${b.depthMm} (L=${Math.round(b.spanMm)})`,
      "RC / Steel",
      r2(b.mStarKnm),
      r2(b.phiMuKnm),
      "kN.m",
      r2(b.dcr),
      b.status,
      b.recommendedDepthMm ? `Resize to ${b.recommendedWidthMm ?? b.widthMm}x${b.recommendedDepthMm} mm` : "OK",
    ]);
  }
  for (const p of struct.piers) {
    structRows.push([
      "Bored Pier",
      p.id,
      `${p.tag} ${p.name}`,
      "Foundation",
      `Ø${p.diameterMm} x ${p.depthMm}`,
      struct.soilProfile,
      r2(p.nStarKn),
      r2(p.phiRgKn),
      "kN",
      r2(p.dcr),
      p.status,
      p.recommendedDiameterMm ? `Resize to Ø${p.recommendedDiameterMm} x ${p.recommendedDepthMm ?? p.depthMm} mm` : "OK",
    ]);
  }
  for (const p of struct.piersNotAssessed) {
    structRows.push([
      "Bored Pier",
      p.id,
      `${p.tag} ${p.name}`,
      "Foundation",
      `Ø${p.diameterMm} x ${p.depthMm}`,
      struct.soilProfile,
      null,
      r2(p.phiRgKn),
      "kN",
      null,
      "NOT ASSESSED",
      `No column within ${PIER_COLUMN_REACH_MM / 1000} m above: load not calculated`,
    ]);
  }
  const structTable: Table = {
    columns: [
      { header: "Member Type", type: "text" },
      { header: "Element ID", type: "text" },
      { header: "Name", type: "text" },
      { header: "Level", type: "text" },
      { header: "Section", type: "text", unit: "mm" },
      { header: "Material / Soil", type: "text" },
      { header: "Demand", type: "number" },
      { header: "Capacity", type: "number" },
      { header: "Unit", type: "text" },
      { header: "DCR", type: "number" },
      { header: "Status", type: "text" },
      { header: "Action", type: "text" },
    ],
    rows: structRows,
  };

  const egressTable: Table = {
    columns: [
      { header: "Level", type: "text" },
      { header: "Floor Area", type: "number", unit: "m2" },
      { header: "Occupants", type: "integer" },
      { header: "Exits", type: "integer" },
      { header: "Max Travel", type: "number", unit: "m" },
      { header: "Travel Limit", type: "number", unit: "m" },
      { header: "Hydrant Reach", type: "number", unit: "m" },
      { header: "Exit Width", type: "number", unit: "mm" },
      { header: "Required Width", type: "number", unit: "mm" },
      { header: "Status", type: "text" },
      { header: "Findings", type: "text" },
    ],
    rows: egress.floors.map((f) => [
      f.levelName,
      r2(f.floorAreaM2),
      f.occupantLoad,
      f.exitCount,
      measured(f.maxTravelDistanceM),
      r2(f.travelLimitM),
      measured(f.hydrantMaxReachM),
      Math.round(f.aggregateExitWidthMm),
      Math.round(f.requiredExitWidthMm),
      f.status,
      f.issues.length ? f.issues.join("; ") : "Pass (preliminary)",
    ]),
  };

  const mepTable: Table = {
    columns: [
      { header: "Level / Riser", type: "text" },
      { header: "Trade / Scope", type: "text" },
      { header: "Cooling / Load", type: "number" },
      { header: "Airflow / Water", type: "number" },
      { header: "Duct / Pipe Size", type: "text" },
      { header: "Sprinklers / Length", type: "number" },
      { header: "Electrical", type: "number", unit: "kVA" },
      { header: "Status / Spec", type: "text" },
    ],
    rows: [
      ...mep.risers.map((r) => [
        r.label,
        `Vertical Riser (${r.trade.toUpperCase()})`,
        null,
        null,
        `${r.sizeMm[0]}x${r.sizeMm[1]} mm`,
        r2(r.lengthMm / 1000),
        null,
        r.engineeringSpec,
      ]),
      ...mep.floors.map((f) => [
        f.levelName,
        "Floor Distribution",
        r2(f.coolingLoadKw),
        r2(f.supplyAirflowLs),
        `${f.branchDuctMm[0]}x${f.branchDuctMm[1]} duct / DN${f.coldWaterDnMm} CW`,
        f.sprinklerHeads,
        r2(f.electricalDemandKva),
        `Gravity fall: ${f.gravityFallStatus} (${Math.round(f.gravityDropMm)} mm drop in ${Math.round(f.ceilingPlenumMm)} mm plenum)`,
      ]),
    ],
  };

  const sheets = [
    { name: "Executive Summary", table: summaryTable },
    { name: "AIQS Elemental Cost", table: costTable },
    { name: "Structural Audit", table: structTable },
    { name: "NCC Egress & Access", table: egressTable },
    { name: "MEP Physics & Risers", table: mepTable },
  ];

  const bytes = tableXlsx(sheets);
  return {
    bytes,
    mimeType: XLSX_MIME,
    sheetNames: sheets.map((s) => s.name),
    gfaM2: qs.metrics.gfaM2,
    nlaM2: qs.metrics.nlaM2,
    totalIncGstAud: qs.totals.totalIncGstAud,
    tradeLineCount: tradeRows.length,
    structuralStatus: struct.summary.overallStatus,
    egressStatus: egress.summary.overallStatus,
    mepStatus: mep.summary.overallStatus,
  };
}
