import { area, type ArchitectProject, type Point } from "./model.ts";
import { elevatorFootprint } from "./geometry.ts";
import type { SavedStudy } from "./serviceStudy.ts";

export interface MepPhysicsOptions {
  occupancy?: "office" | "residential" | "mixed-use" | "hotel";
  /** Gold Coast 1-in-100-year 5-minute rainfall intensity (mm/hr, AS/NZS 3500.3). */
  rainfallIntensityMmHr?: number;
  /** Maximum duct velocity (m/s) target for acoustic sizing. */
  maxDuctVelocityMs?: number;
  /** Gravity drainage slope denominator (e.g. 60 -> 1:60 for DN100 sewer). */
  gravityFallRatio?: number;
}

export interface FloorMepSizing {
  levelId: string;
  levelName: string;
  floorAreaM2: number;
  coolingLoadKw: number;
  supplyAirflowLs: number;
  branchDuctMm: [number, number];
  fixtureUnits: number;
  waterFlowLs: number;
  coldWaterDnMm: number;
  gravityBranchRunMm: number;
  gravityDropMm: number;
  ceilingPlenumMm: number;
  gravityFallStatus: "PASS" | "FAIL";
  sprinklerHeads: number;
  electricalDemandKva: number;
}

export interface VerticalRiserSpec {
  id: string;
  trade: "hvac" | "plumbing" | "electrical" | "fire";
  label: string;
  sizeMm: [number, number, number];
  centerXyMm: Point;
  bottomZMm: number;
  topZMm: number;
  lengthMm: number;
  engineeringSpec: string;
}

export interface MepPhysicsReport {
  schema: "xray.mep-physics-sizing/v1";
  designId: string;
  designRevision: number;
  standards: string[];
  summary: {
    overallStatus: "PASS" | "FAIL";
    totalFloorAreaM2: number;
    totalCoolingLoadKw: number;
    chillerPlantKwWithN1: number;
    mainRiserDuctMm: [number, number];
    totalFixtureUnits: number;
    peakWaterFlowLs: number;
    coldWaterRiserDnMm: number;
    gravitySewerStackDnMm: number;
    gravityFallFailures: number;
    roofCatchmentRunoffLs: number;
    requiredDownpipesDn150: number;
    installedDownpipes: number;
    stormwaterStatus: "PASS" | "FAIL";
    totalSprinklerHeads: number;
    firePumpDutyLpm: number;
    firePumpHeadKpa: number;
    fireTankVolumeKl: number;
    electricalMaxDemandKva: number;
    mainSwitchboardAmps: number;
    emergencyGeneratorKva: number;
  };
  risers: VerticalRiserSpec[];
  floors: FloorMepSizing[];
  issues: string[];
  disclaimer: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function roundTo50(n: number): number {
  return Math.max(150, Math.ceil(n / 50) * 50);
}

const STANDARD_DN = [25, 32, 40, 50, 65, 80, 100, 125, 150, 200, 250, 300] as const;
function pickStandardDn(minDiameterMm: number): number {
  return STANDARD_DN.find((d) => d >= minDiameterMm) ?? 300;
}

/** Locate the vertical MEP riser shaft anchor (from room tag "MEP Vertical Riser Shaft", or cleanly behind lift core). */
export function locateMepRiserAnchor(project: ArchitectProject): Point {
  const riserTag = project.roomTags.find((rt) => /mep|riser|service\s*shaft/i.test(rt.name));
  if (riserTag) return [Math.round(riserTag.point[0]), Math.round(riserTag.point[1])];
  const lifts = project.elevators ?? [];
  if (lifts.length > 0) {
    const avgX = lifts.reduce((s, e) => s + e.center[0], 0) / lifts.length;
    const maxY = Math.max(...lifts.map((e) => e.center[1] + e.shaftDepthMm / 2));
    return [Math.round(avgX), Math.round(maxY + 1400)];
  }
  const allPts = project.slabs.flatMap((s) => s.points);
  if (allPts.length) {
    const cx = (Math.min(...allPts.map((p) => p[0])) + Math.max(...allPts.map((p) => p[0]))) / 2;
    const cy = (Math.min(...allPts.map((p) => p[1])) + Math.max(...allPts.map((p) => p[1]))) / 2;
    return [Math.round(cx), Math.round(cy)];
  }
  return [4000, 4000];
}

/**
 * Real multi-discipline MEP physics sizing solver (HVAC, Hydraulic + gravity drainage falls,
 * Fire Protection AS 2118/2419, Electrical AS/NZS 3000) + continuous vertical riser shaft geometry.
 */
export function runMepPhysicsSizing(
  project: ArchitectProject,
  options: MepPhysicsOptions = {},
): MepPhysicsReport {
  const occupancy = options.occupancy ?? "mixed-use";
  const rainfallMmHr = options.rainfallIntensityMmHr ?? 240; // Gold Coast 1% AEP 5-min storm
  const maxDuctVelMs = options.maxDuctVelocityMs ?? 6.0;
  const gravityFallRatio = options.gravityFallRatio ?? 60; // 1:60 for DN100 sewer

  const sortedLevels = [...project.levels].sort((a, b) => a.elevation - b.elevation);
  const floors: FloorMepSizing[] = [];
  const issues: string[] = [];

  let totalFloorAreaM2 = 0;
  let totalCoolingLoadKw = 0;
  let totalFixtureUnits = 0;
  let totalSprinklerHeads = 0;
  let rawElectricalKva = 0;
  let gravityFallFailures = 0;

  for (const lv of sortedLevels) {
    const lvSlabs = project.slabs.filter((s) => s.levelId === lv.id && s.lifecycle?.status !== "demolished");
    const floorAreaM2 = lvSlabs.reduce((sum, s) => sum + area(s.points) / 1e6, 0);
    if (floorAreaM2 < 1) continue;
    totalFloorAreaM2 += floorAreaM2;

    const isBasement = lv.elevation < 0 || /basement|carpark/i.test(lv.name);
    const isLobby = lv.elevation === 0 || /lobby|ground|retail/i.test(lv.name);

    // 1. HVAC load (W/m²) & duct sizing (m³/s = L/s / 1000, A = Q / v)
    const wPerM2 = isBasement ? 15 : isLobby ? 140 : occupancy === "office" ? 120 : 95;
    const coolingLoadKw = (floorAreaM2 * wPerM2) / 1000;
    // Supply airflow at ΔT = 10 K: L/s = Q_kW / (1.2 * 1.005 * 10) * 1000 ≈ 83 * Q_kW (or 6 L/s·m² carpark exhaust)
    const supplyAirflowLs = isBasement ? floorAreaM2 * 6.0 : coolingLoadKw * 83;
    const ductAreaM2 = (supplyAirflowLs / 1000) / maxDuctVelMs;
    const ductH = Math.min(450, Math.max(200, roundTo50(Math.sqrt(ductAreaM2 / 2) * 1000)));
    const ductW = Math.min(1200, Math.max(250, roundTo50((ductAreaM2 / (ductH / 1000)) * 1000)));
    totalCoolingLoadKw += coolingLoadKw;

    // 2. Hydraulic fixture units, water flow (AS/NZS 3500.1) & gravity drainage fall check (AS/NZS 3500.2)
    const fixtureUnits = isBasement ? 4 : Math.max(12, Math.round((floorAreaM2 / 100) * (occupancy === "residential" ? 8 : 5)));
    totalFixtureUnits += fixtureUnits;
    const waterFlowLs = 0.25 * Math.sqrt(fixtureUnits);
    const coldWaterDnMm = pickStandardDn(Math.sqrt((4 * (waterFlowLs / 1000)) / (Math.PI * 1.8)) * 1000);

    // Longest wet-zone gravity branch to vertical stack (estimate ~30% of floor width, capped at 12 m)
    const xs = lvSlabs.flatMap((s) => s.points.map((p) => p[0]));
    const ys = lvSlabs.flatMap((s) => s.points.map((p) => p[1]));
    const floorSpanMm = Math.max(3000, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const gravityBranchRunMm = Math.min(12000, Math.round(floorSpanMm * 0.28));
    const gravityDropMm = Math.round(gravityBranchRunMm / gravityFallRatio) + 110; // fall + DN100 pipe OD
    const slabThick = lvSlabs[0]?.thickness ?? 220;
    const clearCeilingTarget = isBasement ? 2400 : 2700;
    const ceilingPlenumMm = Math.max(150, lv.height - slabThick - clearCeilingTarget);
    // H-02: Slab-on-ground floors (lowest level at RL 0 with no basement beneath) route sewer drains in-ground, not in ceiling plenums.
    const isSlabOnGround = lv.elevation === 0 && !sortedLevels.some((other) => other.elevation < 0);
    const gravityFallStatus: "PASS" | "FAIL" = isSlabOnGround || gravityDropMm <= ceilingPlenumMm ? "PASS" : "FAIL";
    if (gravityFallStatus === "FAIL") {
      gravityFallFailures += 1;
      issues.push(`${lv.name}: Gravity sewer branch (${gravityBranchRunMm} mm @ 1:${gravityFallRatio} needs ${gravityDropMm} mm vertical zone) exceeds available ceiling plenum (${ceilingPlenumMm} mm).`);
    }

    // 3. Fire sprinkler head count (AS 2118.1 Ordinary Hazard: 1 head / 12 m²)
    const sprinklerHeads = Math.max(4, Math.ceil(floorAreaM2 / 12));
    totalSprinklerHeads += sprinklerHeads;

    // 4. Electrical demand (AS/NZS 3000 Table C1/C2 VA/m²)
    const vaPerM2 = isBasement ? 15 : isLobby ? 85 : occupancy === "office" ? 75 : 55;
    const electricalDemandKva = (floorAreaM2 * vaPerM2) / 1000;
    rawElectricalKva += electricalDemandKva;

    floors.push({
      levelId: lv.id,
      levelName: lv.name,
      floorAreaM2: round2(floorAreaM2),
      coolingLoadKw: round2(coolingLoadKw),
      supplyAirflowLs: Math.round(supplyAirflowLs),
      branchDuctMm: [ductW, ductH],
      fixtureUnits,
      waterFlowLs: round2(waterFlowLs),
      coldWaterDnMm,
      gravityBranchRunMm,
      gravityDropMm,
      ceilingPlenumMm,
      gravityFallStatus,
      sprinklerHeads,
      electricalDemandKva: round2(electricalDemandKva),
    });
  }

  // Whole-building plant, main vertical risers, stormwater catchment, fire pump head, switchboard sizing
  const diversity = sortedLevels.length >= 10 ? 0.72 : 0.85;
  const chillerPlantKwWithN1 = round2(totalCoolingLoadKw * diversity * 1.25); // N+1 chiller margin
  const totalAirflowM3s = (totalCoolingLoadKw * diversity * 83) / 1000;
  const riserAreaM2 = Math.min(2.4, totalAirflowM3s / 9.0); // main shaft riser up to 9 m/s
  const riserSide = Math.min(1400, Math.max(400, roundTo50(Math.sqrt(riserAreaM2) * 1000)));
  const mainRiserDuctMm: [number, number] = [riserSide, Math.max(400, Math.round(riserSide * 0.75 / 50) * 50)];

  const peakWaterFlowLs = round2(0.28 * Math.sqrt(Math.max(1, totalFixtureUnits)));
  const coldWaterRiserDnMm = pickStandardDn(Math.sqrt((4 * (peakWaterFlowLs / 1000)) / (Math.PI * 2.0)) * 1000);
  const gravitySewerStackDnMm = totalFixtureUnits > 400 ? 150 : 100;

  // Roof stormwater catchment runoff: Q (L/s) = (C * I * A) / 3600 (C = 1.0 impervious roof; exclude demolished roofs)
  const liveRoofs = project.roofs.filter((r) => r.lifecycle?.status !== "demolished");
  const roofAreaM2 = liveRoofs.reduce((s, r) => s + area(r.points) / 1e6, 0) || (floors.at(-1)?.floorAreaM2 ?? 0);
  const roofCatchmentRunoffLs = round2((1.0 * rainfallMmHr * roofAreaM2) / 3600);
  const dn150CapacityLs = 22.0; // AS/NZS 3500.3 conservative DN150 vertical downpipe capacity
  const requiredDownpipesDn150 = roofAreaM2 > 0 ? Math.max(2, Math.ceil(roofCatchmentRunoffLs / dn150CapacityLs)) : 0;
  const installedDownpipes = (project.servicePoints ?? []).filter((sp) => sp.type === "downpipe" && sp.lifecycle?.status !== "demolished").length;
  const stormwaterStatus: "PASS" | "FAIL" = totalFloorAreaM2 === 0 && roofAreaM2 === 0 ? "PASS" : installedDownpipes >= requiredDownpipesDn150 ? "PASS" : "FAIL";
  if (stormwaterStatus === "FAIL") {
    issues.push(`Stormwater roof runoff (${roofCatchmentRunoffLs} L/s @ ${rainfallMmHr} mm/hr) requires ${requiredDownpipesDn150}×DN150 downpipes, but only ${installedDownpipes} installed.`);
  }

  // Fire pump head (AS 2118 / AS 2419): static head + 350 kPa residual + 15% friction (multi-storey commercial only!)
  const lowestElev = sortedLevels[0]?.elevation ?? 0;
  const highestTop = sortedLevels.length ? sortedLevels[sortedLevels.length - 1]!.elevation + sortedLevels[sortedLevels.length - 1]!.height : 0;
  const totalHeightM = totalFloorAreaM2 > 0 ? Math.max(3, (highestTop - lowestElev) / 1000) : 0;
  const isMultiStorey = totalFloorAreaM2 > 0 && (sortedLevels.length >= 4 || totalHeightM >= 12);
  const firePumpDutyLpm = !isMultiStorey ? 0 : sortedLevels.length >= 8 ? 2400 : 1200;
  const firePumpHeadKpa = !isMultiStorey ? 0 : Math.round((9.81 * totalHeightM + 350) * 1.15);
  const fireTankVolumeKl = !isMultiStorey ? 0 : Math.ceil((firePumpDutyLpm * 90) / 1000);

  // Electrical main switchboard (415V 3-phase) + life-safety generator
  const electricalMaxDemandKva = round2(rawElectricalKva * diversity);
  const rawAmps = (electricalMaxDemandKva * 1000) / (Math.sqrt(3) * 415);
  const mainSwitchboardAmps = totalFloorAreaM2 === 0 ? 0 : Math.max(63, Math.ceil(rawAmps / 100) * 100);
  const liftCount = (project.elevators ?? []).filter((e) => e.lifecycle?.status !== "demolished").length;
  const emergencyGeneratorKva = !isMultiStorey
    ? 0
    : Math.max(100, Math.ceil((firePumpDutyLpm * firePumpHeadKpa / 45000 + liftCount * 35 + sortedLevels.length * 6) / 25) * 25);

  // Build continuous full-height 3D Vertical Riser Shaft geometry inside the aligned MEP Riser Shaft (multi-storey only)
  const [rx, ry] = locateMepRiserAnchor(project);
  const riserBottomZ = Math.round(lowestElev + 400);
  const riserTopZ = Math.max(riserBottomZ + 1000, Math.round(highestTop - 200));
  const riserLenMm = riserTopZ - riserBottomZ;
  const risers: VerticalRiserSpec[] = totalFloorAreaM2 === 0 ? [] : [
    {
      id: "RISER-HVAC",
      trade: "hvac",
      label: "Main HVAC Supply/Chilled-Water Riser",
      sizeMm: [Math.min(500, mainRiserDuctMm[0]), Math.min(400, mainRiserDuctMm[1]), 300],
      centerXyMm: [rx - 550, ry - 250],
      bottomZMm: riserBottomZ,
      topZMm: riserTopZ,
      lengthMm: riserLenMm,
      engineeringSpec: `${mainRiserDuctMm[0]}×${mainRiserDuctMm[1]} mm riser · ${chillerPlantKwWithN1} kW N+1 plant`,
    },
    {
      id: "RISER-CW",
      trade: "plumbing",
      label: "Domestic Cold Water & Gravity Sewer Stack",
      sizeMm: [Math.max(150, gravitySewerStackDnMm), Math.max(150, coldWaterRiserDnMm), 150],
      centerXyMm: [rx, ry - 250],
      bottomZMm: riserBottomZ,
      topZMm: riserTopZ,
      lengthMm: riserLenMm,
      engineeringSpec: `DN${coldWaterRiserDnMm} CW + DN${gravitySewerStackDnMm} gravity stack @ 1:${gravityFallRatio}`,
    },
    {
      id: "RISER-FIRE",
      trade: "fire",
      label: "Fire Hydrant & Sprinkler Booster Riser",
      sizeMm: [150, 150, 150],
      centerXyMm: [rx + 500, ry - 250],
      bottomZMm: riserBottomZ,
      topZMm: riserTopZ,
      lengthMm: riserLenMm,
      engineeringSpec: `DN150 fire main · ${firePumpDutyLpm} L/min @ ${firePumpHeadKpa} kPa (${fireTankVolumeKl} kL tank)`,
    },
    {
      id: "RISER-ELEC",
      trade: "electrical",
      label: "Rising Main Busduct & Life-Safety Sub-Mains",
      sizeMm: [250, 120, 120],
      centerXyMm: [rx, ry + 300],
      bottomZMm: riserBottomZ,
      topZMm: riserTopZ,
      lengthMm: riserLenMm,
      engineeringSpec: `${mainSwitchboardAmps} A 415 V 3ph rising main · ${emergencyGeneratorKva} kVA backup gen`,
    },
  ];

  return {
    schema: "xray.mep-physics-sizing/v1",
    designId: project.id,
    designRevision: project.revision,
    standards: [
      "NCC 2022 Section J / AIRAH DA09 (HVAC load & acoustic duct velocity <= 6 m/s)",
      `AS/NZS 3500.1 / 3500.2 / 3500.3 (Water supply, 1:${gravityFallRatio} gravity drainage falls & ${rainfallMmHr} mm/hr stormwater)`,
      "AS 2118.1 / AS 2419.1 (Automatic fire sprinkler & hydrant booster sizing)",
      "AS/NZS 3000:2018 (Electrical maximum demand, main switchboard & life-safety generator)",
    ],
    summary: {
      overallStatus: issues.length === 0 ? "PASS" : "FAIL",
      totalFloorAreaM2: round2(totalFloorAreaM2),
      totalCoolingLoadKw: round2(totalCoolingLoadKw),
      chillerPlantKwWithN1,
      mainRiserDuctMm,
      totalFixtureUnits,
      peakWaterFlowLs,
      coldWaterRiserDnMm,
      gravitySewerStackDnMm,
      gravityFallFailures,
      roofCatchmentRunoffLs,
      requiredDownpipesDn150,
      installedDownpipes,
      stormwaterStatus,
      totalSprinklerHeads,
      firePumpDutyLpm,
      firePumpHeadKpa,
      fireTankVolumeKl,
      electricalMaxDemandKva,
      mainSwitchboardAmps,
      emergencyGeneratorKva,
    },
    risers,
    floors,
    issues,
    disclaimer: "Preliminary deterministic MEP physics sizing solver (AIRAH, AS/NZS 3500, AS 2118/2419, AS/NZS 3000) — does not provide engineering certification; registered RPEQ/CPEng hydraulic, mechanical, fire, and electrical sign-off remains required.",
  };
}

/** Converts vertical riser specs into route entries that can be merged directly into SavedStudy for full-height 3D visualization. */
export function verticalRisersToStudyRoutes(risers: readonly VerticalRiserSpec[]): SavedStudy["routes"] {
  return risers
    .filter((r) => r.topZMm > r.bottomZMm)
    .map((r) => ({
      id: r.id,
      trade: r.trade,
      size: [r.sizeMm[0], r.sizeMm[1], r.sizeMm[2]],
      points: [
        [Math.round(r.centerXyMm[0]), Math.round(r.centerXyMm[1]), r.bottomZMm],
        [Math.round(r.centerXyMm[0]), Math.round(r.centerXyMm[1]), r.topZMm],
      ],
      lengthMm: r.topZMm - r.bottomZMm,
      bends: 0,
    }));
}
