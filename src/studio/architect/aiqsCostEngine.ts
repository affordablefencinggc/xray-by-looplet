import { area, distance, wallThickness, type ArchitectProject } from "./model.ts";
import { elevatorFootprint, elevatorServedLevels, isFireIsolatedStair, stairFootprint } from "./geometry.ts";
import { runMepPhysicsSizing, type MepPhysicsReport } from "./mepPhysicsSolver.ts";

export interface AiqsTradeLine {
  code: string;
  trade: string;
  description: string;
  quantity: number;
  unit: string;
  rateAud: number;
  subtotalAud: number;
  /** Exact authored element IDs contributing to this line for bidirectional 3D/2D traceability. */
  elementIds: string[];
  basis: string;
}

export interface AiqsCostPlanReport {
  schema: "xray.aiqs-cost-plan/v1";
  designId: string;
  designRevision: number;
  currency: "AUD";
  region: string;
  standards: string[];
  metrics: {
    gfaM2: number;
    basementGfaM2: number;
    aboveGroundGfaM2: number;
    coreDeductionM2: number;
    nlaM2: number;
    netToGrossPercent: number;
    costPerM2GfaExGst: number;
    costPerM2NlaExGst: number;
    totalConcreteM3: number;
    totalReinforcementTonnes: number;
    totalFormworkM2: number;
    curtainWallFacadeM2: number;
  };
  tradePackages: Array<{
    code: string;
    name: string;
    subtotalAud: number;
    percentOfTradeCost: number;
    lines: AiqsTradeLine[];
  }>;
  totals: {
    netTradeCostAud: number;
    preliminariesPct: number;
    preliminariesAud: number;
    marginPct: number;
    marginAud: number;
    contingencyPct: number;
    contingencyAud: number;
    constructionExGstAud: number;
    gstPct: number;
    gstAud: number;
    totalIncGstAud: number;
  };
  disclaimer: string;
}

export interface AiqsCostDeltaReport {
  fromRevision: number;
  toRevision: number;
  deltaExGstAud: number;
  deltaIncGstAud: number;
  deltaGfaM2: number;
  deltaNlaM2: number;
  deltaCostPerM2GfaAud: number;
  tradeChanges: Array<{ code: string; name: string; beforeAud: number; afterAud: number; deltaAud: number }>;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function roundAud(n: number): number {
  return Math.round(n);
}

/**
 * Composite AIQS / NRM Elemental Cost Plan Engine (AUD 2026 SE QLD / Gold Coast commercial rates).
 * Breaks structure into concrete + formwork + reinforcement (kg/m³), unitised facade, vertical transport,
 * basement excavation/shoring, and physics-sized MEP, with full element ID traceability & NLA efficiency.
 */
export function runAiqsCostPlan(
  project: ArchitectProject,
  options: {
    occupancy?: "office" | "residential" | "mixed-use" | "hotel";
    region?: string;
    preliminariesPct?: number;
    marginPct?: number;
    contingencyPct?: number;
    mepReport?: MepPhysicsReport;
  } = {},
): AiqsCostPlanReport {
  const occupancy = options.occupancy ?? "mixed-use";
  const region = options.region ?? "Gold Coast / SE QLD (AUD 2026)";
  const prelimPct = options.preliminariesPct ?? 12;
  const marginPct = options.marginPct ?? 6;
  const contingencyPct = options.contingencyPct ?? 5;
  const mep = options.mepReport ?? runMepPhysicsSizing(project, { occupancy });

  const levelById = new Map(project.levels.map((l) => [l.id, l]));
  const liveSlabs = project.slabs.filter((s) => s.lifecycle?.status !== "demolished");
  const liveWalls = project.walls.filter((w) => w.lifecycle?.status !== "demolished");
  const liveCols = (project.columns ?? []).filter((c) => c.lifecycle?.status !== "demolished");
  const liveBeams = (project.beams ?? []).filter((b) => b.lifecycle?.status !== "demolished");
  const liveFootings = (project.footings ?? []).filter((f) => f.lifecycle?.status !== "demolished");
  const liveElevators = (project.elevators ?? []).filter((e) => e.lifecycle?.status !== "demolished");
  const liveStairs = (project.stairs ?? []).filter((s) => s.lifecycle?.status !== "demolished");
  const liveRoofs = project.roofs.filter((r) => r.lifecycle?.status !== "demolished");
  const liveOpenings = project.openings.filter((o) => o.lifecycle?.status !== "demolished" && o.kind !== "void");

  // 1. GFA / Basement / Core / NLA geometry measurements
  let gfaM2 = 0;
  let basementGfaM2 = 0;
  let basementExcavationM3 = 0;
  let slabConcreteM3 = 0;
  let slabFormworkM2 = 0;
  const slabIds: string[] = [];
  const basementSlabIds: string[] = [];

  const sortedLevelElevs = [...project.levels].map((l) => l.elevation).sort((a, b) => a - b);
  const lowestElevMm = sortedLevelElevs[0] ?? 0;
  for (const s of liveSlabs) {
    const lv = levelById.get(s.levelId);
    const aM2 = area(s.points) / 1e6;
    gfaM2 += aM2;
    slabConcreteM3 += aM2 * (s.thickness / 1000);
    // H-02: Only suspended slabs (above the lowest slab-on-ground level) require soffit formwork; lowest slab only needs edge formwork!
    let perimM = 0;
    for (let i = 0; i < s.points.length; i++) perimM += distance(s.points[i]!, s.points[(i + 1) % s.points.length]!) / 1000;
    const isSuspended = lv ? lv.elevation > lowestElevMm + 50 : false;
    slabFormworkM2 += (isSuspended ? aM2 : 0) + perimM * (s.thickness / 1000);
    slabIds.push(s.id);
    if (lv && lv.elevation < 0) {
      basementGfaM2 += aM2;
      basementExcavationM3 += aM2 * (lv.height / 1000);
      basementSlabIds.push(s.id);
    }
  }
  const aboveGroundGfaM2 = Math.max(0, gfaM2 - basementGfaM2);
  const hasBasementLevels = project.levels.some((l) => l.elevation < 0);
  const highestAboveMm = Math.max(...project.levels.map((l) => l.elevation + l.height), 0);
  const isHighRiseOrMultiStorey = project.levels.length >= 4 || highestAboveMm >= 12000;

  // Core & vertical shaft deductions for Net Lettable Area (NLA)
  let coreDeductionM2 = 0;
  for (const el of liveElevators) {
    const served = elevatorServedLevels(project, el).filter((l) => l.elevation >= 0);
    coreDeductionM2 += (area(elevatorFootprint(el, 0)) / 1e6) * served.length;
  }
  for (const st of liveStairs) {
    const lv = levelById.get(st.levelId);
    if (lv && lv.elevation >= 0) coreDeductionM2 += area(stairFootprint(st)) / 1e6;
  }
  // Allow 6% for vertical service risers, lobbies & accessible amenities on above-ground floors
  coreDeductionM2 += aboveGroundGfaM2 * 0.06;
  const nlaM2 = Math.max(0, aboveGroundGfaM2 - coreDeductionM2);
  const netToGrossPercent = aboveGroundGfaM2 > 0 ? round2((nlaM2 / aboveGroundGfaM2) * 100) : 0;

  // 2. Trade 01: Substructure, Basement Excavation, Shoring & Bored Piers
  // H-02: Separate perimeter basement retaining walls from internal basement partitions
  const basementSlabBoundsByLevel = new Map<string, { minX: number; maxX: number; minY: number; maxY: number }>();
  for (const s of liveSlabs) {
    if ((levelById.get(s.levelId)?.elevation ?? 0) >= 0) continue;
    const prev = basementSlabBoundsByLevel.get(s.levelId) ?? { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    for (const pt of s.points) {
      if (pt[0] < prev.minX) prev.minX = pt[0];
      if (pt[0] > prev.maxX) prev.maxX = pt[0];
      if (pt[1] < prev.minY) prev.minY = pt[1];
      if (pt[1] > prev.maxY) prev.maxY = pt[1];
    }
    basementSlabBoundsByLevel.set(s.levelId, prev);
  }
  const basementRetainingWalls = liveWalls.filter((w) => {
    if ((levelById.get(w.levelId)?.elevation ?? 0) >= 0) return false;
    const b = basementSlabBoundsByLevel.get(w.levelId);
    if (!b) return true;
    const mx = (w.a[0] + w.b[0]) / 2;
    const my = (w.a[1] + w.b[1]) / 2;
    return Math.abs(mx - b.minX) <= 450 || Math.abs(mx - b.maxX) <= 450 || Math.abs(my - b.minY) <= 450 || Math.abs(my - b.maxY) <= 450;
  });
  const shoringAreaM2 = basementRetainingWalls.reduce((sum, w) => sum + (distance(w.a, w.b) / 1000) * (w.height / 1000), 0);
  let pierConcreteM3 = 0;
  let pierLinearM = 0;
  for (const ft of liveFootings) {
    if (ft.kind === "pier-footing" || ft.kind === "pad-footing") {
      const aM2 = ft.shape === "square" ? (ft.widthMm / 1000) * (ft.depthMm / 1000) : Math.PI * (ft.widthMm / 2000) ** 2;
      pierConcreteM3 += aM2 * (ft.heightMm / 1000);
      pierLinearM += ft.heightMm / 1000;
    } else if (ft.a && ft.b) {
      pierConcreteM3 += (distance(ft.a, ft.b) / 1000) * (ft.widthMm / 1000) * (ft.heightMm / 1000);
    }
  }
  const pierRebarKg = pierConcreteM3 * 140;
  const lowestBasementAreaM2 = project.levels.some((l) => l.elevation < 0)
    ? Math.max(...liveSlabs.filter((s) => (levelById.get(s.levelId)?.elevation ?? 0) < 0).map((s) => area(s.points) / 1e6), 0)
    : 0;
  const tankingAreaM2 = lowestBasementAreaM2 + shoringAreaM2;

  const subLines: AiqsTradeLine[] = [];
  if (basementExcavationM3 > 0) {
    subLines.push({
      code: "01.01", trade: "Substructure", description: "Bulk basement excavation, rock ripping & off-site spoil disposal",
      quantity: round2(basementExcavationM3), unit: "m³", rateAud: 85, subtotalAud: roundAud(basementExcavationM3 * 85),
      elementIds: basementSlabIds, basis: "Basement slab footprints × basement floor-to-floor depths.",
    });
  }
  if (shoringAreaM2 > 0) {
    subLines.push({
      code: "01.02", trade: "Substructure", description: "Secant/soldier pile perimeter shoring, ground anchors & shotcrete lining",
      quantity: round2(shoringAreaM2), unit: "m²", rateAud: 720, subtotalAud: roundAud(shoringAreaM2 * 720),
      elementIds: basementRetainingWalls.map((w) => w.id), basis: "Basement perimeter retaining wall elevations.",
    });
  }
  if (pierConcreteM3 > 0) {
    const pierSubtotal = roundAud(pierConcreteM3 * 360 + pierRebarKg * 3.85 + pierLinearM * 380);
    const pierQty = round2(pierConcreteM3);
    // H-02: Derive composite rateAud directly from subtotal / quantity so Qty × Rate cross-casts accurately in Excel!
    const pierCompositeRate = pierQty > 0 ? round2(pierSubtotal / pierQty) : 0;
    subLines.push({
      code: "01.03", trade: "Substructure", description: "Bored piers / deep foundation piles (boring, N50 concrete & 140 kg/m³ cages)",
      quantity: pierQty, unit: "m³", rateAud: pierCompositeRate, subtotalAud: pierSubtotal,
      elementIds: liveFootings.map((f) => f.id), basis: `${liveFootings.length} footings/piers (${round2(pierLinearM)} lm bored, ${round2(pierRebarKg / 1000)} t steel).`,
    });
  }
  if (tankingAreaM2 > 0) {
    subLines.push({
      code: "01.04", trade: "Substructure", description: "Basement hydrostatic tanking membrane & subsoil perimeter drainage",
      quantity: round2(tankingAreaM2), unit: "m²", rateAud: 95, subtotalAud: roundAud(tankingAreaM2 * 95),
      elementIds: basementSlabIds, basis: "Lowest basement underslab + retaining wall area.",
    });
  }

  // 3. Trade 02: Superstructure Concrete, Formwork & Reinforcement (Slabs, Columns, Transfer Beams, Jumpform Cores)
  let colConcreteM3 = 0, colFormworkM2 = 0;
  for (const c of liveCols) {
    const aM2 = c.shape === "round" ? Math.PI * (c.widthMm / 2000) ** 2 : (c.widthMm / 1000) * (c.depthMm / 1000);
    const pM = c.shape === "round" ? Math.PI * (c.widthMm / 1000) : 2 * (c.widthMm / 1000 + c.depthMm / 1000);
    colConcreteM3 += aM2 * (c.heightMm / 1000);
    colFormworkM2 += pM * (c.heightMm / 1000);
  }
  let beamConcreteM3 = 0, beamFormworkM2 = 0;
  for (const b of liveBeams) {
    const lenM = distance(b.a, b.b) / 1000;
    beamConcreteM3 += lenM * (b.widthMm / 1000) * (b.depthMm / 1000);
    beamFormworkM2 += lenM * (b.widthMm / 1000 + 2 * (b.depthMm / 1000));
  }
  let coreConcreteM3 = 0, coreFormworkM2 = 0;
  for (const el of liveElevators) {
    const served = elevatorServedLevels(project, el);
    const totalH = served.reduce((s, l) => s + l.height, 0) + (el.pitDepthMm ?? 1500) + (el.overrunMm ?? 3800);
    const perimM = 2 * ((el.shaftWidthMm + el.shaftDepthMm) / 1000);
    const tM = (el.wallThicknessMm ?? 200) / 1000;
    coreConcreteM3 += perimM * tM * (totalH / 1000);
    coreFormworkM2 += perimM * 2 * (totalH / 1000);
  }
  const fireStairs = liveStairs.filter((s) => isFireIsolatedStair(s));
  for (const st of fireStairs) {
    const fp = stairFootprint(st);
    let perimM = 0;
    for (let i = 0; i < fp.length; i++) perimM += distance(fp[i]!, fp[(i + 1) % fp.length]!) / 1000;
    const tM = (st.enclosureWallThicknessMm ?? 200) / 1000;
    const hM = st.riseMm / 1000;
    coreConcreteM3 += perimM * tM * hM;
    coreFormworkM2 += perimM * 2 * hM;
  }

  const slabRebarKg = slabConcreteM3 * 115;
  const colRebarKg = colConcreteM3 * 185;
  const beamRebarKg = beamConcreteM3 * 210;
  const coreRebarKg = coreConcreteM3 * 160;
  const totalConcreteM3 = round2(pierConcreteM3 + slabConcreteM3 + colConcreteM3 + beamConcreteM3 + coreConcreteM3);
  const totalReinforcementTonnes = round2((pierRebarKg + slabRebarKg + colRebarKg + beamRebarKg + coreRebarKg) / 1000);
  const totalFormworkM2 = round2(slabFormworkM2 + colFormworkM2 + beamFormworkM2 + coreFormworkM2);

  const structLines: AiqsTradeLine[] = [
    {
      code: "02.01", trade: "Superstructure", description: "Suspended concrete slabs (supply/pump N50 concrete, soffit/edge formwork & 115 kg/m³ reinforcement)",
      quantity: round2(slabConcreteM3), unit: "m³", rateAud: round2((slabConcreteM3 * 340 + slabFormworkM2 * 135 + slabRebarKg * 3.85) / Math.max(0.01, slabConcreteM3)),
      subtotalAud: roundAud(slabConcreteM3 * 340 + slabFormworkM2 * 135 + slabRebarKg * 3.85),
      elementIds: slabIds, basis: `${round2(slabConcreteM3)} m³ concrete + ${round2(slabFormworkM2)} m² formwork + ${round2(slabRebarKg / 1000)} t steel.`,
    },
    ...(colConcreteM3 > 0 ? [{
      code: "02.02", trade: "Superstructure", description: "Structural columns (high-strength concrete, column formwork & 185 kg/m³ cages)",
      quantity: round2(colConcreteM3), unit: "m³", rateAud: round2((colConcreteM3 * 420 + colFormworkM2 * 165 + colRebarKg * 3.85) / colConcreteM3),
      subtotalAud: roundAud(colConcreteM3 * 420 + colFormworkM2 * 165 + colRebarKg * 3.85),
      elementIds: liveCols.map((c) => c.id), basis: `${liveCols.length} columns (${round2(colConcreteM3)} m³, ${round2(colFormworkM2)} m² formwork, ${round2(colRebarKg / 1000)} t steel).`,
    }] : []),
    ...(beamConcreteM3 > 0 ? [{
      code: "02.03", trade: "Superstructure", description: "Structural & post-tensioned transfer beams (concrete, formwork & 210 kg/m³ PT/rebar)",
      quantity: round2(beamConcreteM3), unit: "m³", rateAud: round2((beamConcreteM3 * 440 + beamFormworkM2 * 180 + beamRebarKg * 4.4) / beamConcreteM3),
      subtotalAud: roundAud(beamConcreteM3 * 440 + beamFormworkM2 * 180 + beamRebarKg * 4.4),
      elementIds: liveBeams.map((b) => b.id), basis: `${liveBeams.length} beams (${round2(beamConcreteM3)} m³, ${round2(beamRebarKg / 1000)} t steel/PT).`,
    }] : []),
    ...(coreConcreteM3 > 0 ? [{
      code: "02.04", trade: "Superstructure", description: "Jumpform concrete lift shafts & fire-isolated stair core walls (FRL 120/120/120, 160 kg/m³ rebar)",
      quantity: round2(coreConcreteM3), unit: "m³", rateAud: round2((coreConcreteM3 * 410 + coreFormworkM2 * 145 + coreRebarKg * 3.85) / coreConcreteM3),
      subtotalAud: roundAud(coreConcreteM3 * 410 + coreFormworkM2 * 145 + coreRebarKg * 3.85),
      elementIds: [...liveElevators.map((e) => e.id), ...fireStairs.map((s) => s.id)], basis: `${liveElevators.length} lift shafts + ${fireStairs.length} fire-stair flights (${round2(coreConcreteM3)} m³ concrete).`,
    }] : []),
    ...(liveStairs.length > 0 ? [{
      code: "02.05", trade: "Superstructure", description: "Precast concrete stair flights, landings, handrails & self-closing fire doors",
      quantity: liveStairs.length, unit: "flight", rateAud: 16500, subtotalAud: roundAud(liveStairs.length * 16500),
      elementIds: liveStairs.map((s) => s.id), basis: `${liveStairs.length} storey-to-storey stair flights.`,
    }] : []),
  ];

  // 4. Trade 03: Facade, Envelope, Partitions, Doors & Crown Roof (deducting hosted openings!)
  const openingAreaByWallId = new Map<string, number>();
  for (const op of liveOpenings) {
    openingAreaByWallId.set(op.wallId, (openingAreaByWallId.get(op.wallId) ?? 0) + (op.width / 1000) * (op.height / 1000));
  }
  const retainingWallIdSet = new Set(basementRetainingWalls.map((w) => w.id));
  let curtainWallM2 = 0, concreteWallM2 = 0, blockWallM2 = 0, partitionM2 = 0;
  const curtainIds: string[] = [], solidWallIds: string[] = [], partIds: string[] = [];
  for (const w of liveWalls) {
    if (retainingWallIdSet.has(w.id)) continue; // basement perimeter retaining already in Trade 01
    const grossM2 = (distance(w.a, w.b) / 1000) * (w.height / 1000);
    const netM2 = Math.max(0, grossM2 - (openingAreaByWallId.get(w.id) ?? 0));
    if (netM2 <= 1e-4) continue;
    const isGlass = w.layers.some((l) => l.hatch === "glass" || /curtain/i.test(l.name));
    if (isGlass) { curtainWallM2 += netM2; curtainIds.push(w.id); }
    else if (w.layers.some((l) => l.hatch === "concrete") && wallThickness(w) >= 180) { concreteWallM2 += netM2; solidWallIds.push(w.id); }
    else if (w.layers.some((l) => l.hatch === "concrete" || l.hatch === "brick")) { blockWallM2 += netM2; solidWallIds.push(w.id); }
    else { partitionM2 += netM2; partIds.push(w.id); }
  }
  const roofAreaM2 = liveRoofs.reduce((s, r) => s + area(r.points) / 1e6, 0);
  const facadeLines: AiqsTradeLine[] = [
    ...(curtainWallM2 > 0 ? [{
      code: "03.01", trade: "Facade & Envelope", description: "Unitised double-glazed curtain wall facade, thermally broken mullions & spandrel panels",
      quantity: round2(curtainWallM2), unit: "m²", rateAud: 1180, subtotalAud: roundAud(curtainWallM2 * 1180),
      elementIds: curtainIds, basis: `${curtainIds.length} glazed curtain-wall segments.`,
    }] : []),
    ...(concreteWallM2 + blockWallM2 > 0 ? [{
      code: "03.02", trade: "Facade & Envelope", description: "Precast concrete podium facade & core-filled blockwork walls",
      quantity: round2(concreteWallM2 + blockWallM2), unit: "m²", rateAud: round2((concreteWallM2 * 385 + blockWallM2 * 240) / (concreteWallM2 + blockWallM2)),
      subtotalAud: roundAud(concreteWallM2 * 385 + blockWallM2 * 240),
      elementIds: solidWallIds, basis: `${round2(concreteWallM2)} m² concrete + ${round2(blockWallM2)} m² blockwork.`,
    }] : []),
    ...(partitionM2 > 0 ? [{
      code: "03.03", trade: "Facade & Envelope", description: "Internal acoustic/fire stud partitions & linings",
      quantity: round2(partitionM2), unit: "m²", rateAud: 145, subtotalAud: roundAud(partitionM2 * 145),
      elementIds: partIds, basis: `${partIds.length} internal partition runs.`,
    }] : []),
    ...(liveOpenings.length > 0 ? [{
      code: "03.04", trade: "Facade & Envelope", description: "Commercial doors, hardware sets, lobby glazed stackers & fire/acoustic seals",
      quantity: liveOpenings.length, unit: "no.", rateAud: 3200, subtotalAud: roundAud(liveOpenings.length * 3200),
      elementIds: liveOpenings.map((o) => o.id), basis: `${liveOpenings.length} scheduled doors/openings.`,
    }] : []),
    ...(roofAreaM2 > 0 ? [{
      code: "03.05", trade: "Facade & Envelope", description: "Crown roof membrane waterproofing, insulation, parapet capping & box gutters",
      quantity: round2(roofAreaM2), unit: "m²", rateAud: 260, subtotalAud: roundAud(roofAreaM2 * 260),
      elementIds: liveRoofs.map((r) => r.id), basis: `${round2(roofAreaM2)} m² crown roof footprint.`,
    }] : []),
  ];

  // 5. Trade 04: Vertical Transportation (AS 1735 / NCC E3)
  const vtLines: AiqsTradeLine[] = [];
  for (const el of liveElevators) {
    const stops = Math.max(2, elevatorServedLevels(project, el).length);
    const isFire = el.kind === "fire-fighter" || el.kind === "stretcher";
    const cost = (isFire ? 245000 : 185000) + stops * (isFire ? 21000 : 18500) + 45000;
    vtLines.push({
      code: `04.${String(vtLines.length + 1).padStart(2, "0")}`,
      trade: "Vertical Transport",
      description: `${el.tag} ${el.name} (${stops} stops, ${el.kind}, 3.8 m overrun, AS 1735)`,
      quantity: stops,
      unit: "stops",
      rateAud: roundAud(cost / stops),
      subtotalAud: roundAud(cost),
      elementIds: [el.id],
      basis: `${isFire ? "Firefighter/stretcher emergency" : "High-speed passenger"} gearless traction lift serving ${stops} storeys.`,
    });
  }

  // 6. Trade 05: Building Services / MEP (Directly driven by EP-03 physics solver outputs; $0 on empty projects!)
  const spIds = (project.servicePoints ?? []).map((sp) => sp.id);
  const mepLines: AiqsTradeLine[] = [];
  if (gfaM2 > 0) {
    const hvacCost = roundAud(mep.summary.chillerPlantKwWithN1 * 1650 + gfaM2 * (isHighRiseOrMultiStorey ? 195 : 110));
    const hydCost = roundAud(mep.summary.totalFixtureUnits * 1850 + gfaM2 * 42);
    const fireStairCoreCount = new Set(fireStairs.map((s) => `${Math.round(s.origin[0] / 500)}:${Math.round(s.origin[1] / 500)}`)).size;
    // H-02: Only include high-rise fire booster pump/tank/stair pressurisation and diesel generator on multi-storey commercial buildings
    const fireFixedAllow = isHighRiseOrMultiStorey ? 240000 + fireStairCoreCount * 65000 : 0;
    const fireCost = isHighRiseOrMultiStorey
      ? roundAud(mep.summary.totalSprinklerHeads * 280 + fireFixedAllow)
      : roundAud(gfaM2 * 18); // smoke detection / extinguishers for low-rise/residential
    const elecFixedAllow = isHighRiseOrMultiStorey
      ? mep.summary.mainSwitchboardAmps * 145 + mep.summary.emergencyGeneratorKva * 680
      : Math.min(25000, mep.summary.mainSwitchboardAmps * 85);
    const elecCost = roundAud(elecFixedAllow + gfaM2 * (isHighRiseOrMultiStorey ? 175 : 95));
    mepLines.push(
      {
        code: "05.01", trade: "MEP Services", description: `HVAC mechanical plant (${mep.summary.chillerPlantKwWithN1} kW N+1 chillers, ${mep.summary.mainRiserDuctMm.join("×")} mm riser & floor ducting)`,
        quantity: round2(gfaM2), unit: "m²", rateAud: round2(hvacCost / Math.max(1, gfaM2)), subtotalAud: hvacCost,
        elementIds: spIds, basis: "Sized from EP-03 AIRAH/NCC Sec J thermal load & airflow solver.",
      },
      {
        code: "05.02", trade: "MEP Services", description: `Hydraulic & stormwater (${mep.summary.totalFixtureUnits} FU, DN${mep.summary.coldWaterRiserDnMm} CW, DN${mep.summary.gravitySewerStackDnMm} gravity stack, ${mep.summary.installedDownpipes} downpipes)`,
        quantity: mep.summary.totalFixtureUnits, unit: "FU", rateAud: round2(hydCost / Math.max(1, mep.summary.totalFixtureUnits)), subtotalAud: hydCost,
        elementIds: spIds, basis: "Sized from EP-03 AS/NZS 3500 hydraulic & roof catchment solver.",
      },
      {
        code: "05.03", trade: "MEP Services", description: isHighRiseOrMultiStorey
          ? `Fire protection (${mep.summary.totalSprinklerHeads} sprinklers, ${mep.summary.firePumpDutyLpm} L/min @ ${mep.summary.firePumpHeadKpa} kPa pump, ${mep.summary.fireTankVolumeKl} kL tank & stair pressurisation)`
          : "Fire detection, smoke alarms & portable extinguishers (low-rise / residential allowance)",
        quantity: isHighRiseOrMultiStorey ? mep.summary.totalSprinklerHeads : round2(gfaM2),
        unit: isHighRiseOrMultiStorey ? "heads" : "m²",
        rateAud: round2(fireCost / Math.max(1, isHighRiseOrMultiStorey ? mep.summary.totalSprinklerHeads : gfaM2)),
        subtotalAud: fireCost,
        elementIds: [...spIds, ...fireStairs.map((s) => s.id)], basis: "Sized from EP-03 AS 2118 / AS 2419 fire protection solver.",
      },
      {
        code: "05.04", trade: "MEP Services", description: isHighRiseOrMultiStorey
          ? `Electrical & comms (${mep.summary.mainSwitchboardAmps} A MSB, ${mep.summary.emergencyGeneratorKva} kVA life-safety generator, rising mains & lighting)`
          : `Electrical switchboard, power & lighting (${mep.summary.mainSwitchboardAmps} A board, low-rise allowance)`,
        quantity: round2(Math.max(1, mep.summary.electricalMaxDemandKva)), unit: "kVA", rateAud: round2(elecCost / Math.max(1, mep.summary.electricalMaxDemandKva)), subtotalAud: elecCost,
        elementIds: spIds, basis: "Sized from EP-03 AS/NZS 3000 maximum demand solver.",
      },
    );
  }
  void hasBasementLevels;

  const rawPackages = [
    { code: "01", name: "Substructure, Excavation & Shoring", lines: subLines.filter((l) => l.quantity > 0 || l.subtotalAud > 0) },
    { code: "02", name: "Superstructure Concrete, Formwork & Rebar", lines: structLines.filter((l) => l.quantity > 0 || l.subtotalAud > 0) },
    { code: "03", name: "Facade, Envelope & Internal Partitions", lines: facadeLines.filter((l) => l.quantity > 0 || l.subtotalAud > 0) },
    { code: "04", name: "Vertical Transportation (Lifts)", lines: vtLines.filter((l) => l.quantity > 0 || l.subtotalAud > 0) },
    { code: "05", name: "MEP Building Services (Physics-Sized)", lines: mepLines.filter((l) => l.quantity > 0 || l.subtotalAud > 0) },
  ].filter((pkg) => pkg.lines.length > 0);

  const netTradeCostAud = rawPackages.reduce((sum, pkg) => sum + pkg.lines.reduce((s, l) => s + l.subtotalAud, 0), 0);
  const tradePackages = rawPackages.map((pkg) => {
    const subtotalAud = pkg.lines.reduce((s, l) => s + l.subtotalAud, 0);
    return {
      code: pkg.code,
      name: pkg.name,
      subtotalAud,
      percentOfTradeCost: netTradeCostAud > 0 ? round2((subtotalAud / netTradeCostAud) * 100) : 0,
      lines: pkg.lines,
    };
  });

  const preliminariesAud = roundAud(netTradeCostAud * (prelimPct / 100));
  const marginAud = roundAud((netTradeCostAud + preliminariesAud) * (marginPct / 100));
  const contingencyAud = roundAud((netTradeCostAud + preliminariesAud + marginAud) * (contingencyPct / 100));
  const constructionExGstAud = netTradeCostAud + preliminariesAud + marginAud + contingencyAud;
  const gstAud = roundAud(constructionExGstAud * 0.1);
  const totalIncGstAud = constructionExGstAud + gstAud;

  return {
    schema: "xray.aiqs-cost-plan/v1",
    designId: project.id,
    designRevision: project.revision,
    currency: "AUD",
    region,
    standards: [
      "AIQS Australian Cost Management Manual (Elemental Cost Planning)",
      "PCA Method of Measurement for Lettable Area (GFA / NLA)",
      "Q1 2026 SE QLD / Gold Coast Commercial Benchmark Rates (Concept / Schematic Stage)",
    ],
    metrics: {
      gfaM2: round2(gfaM2),
      basementGfaM2: round2(basementGfaM2),
      aboveGroundGfaM2: round2(aboveGroundGfaM2),
      coreDeductionM2: round2(coreDeductionM2),
      nlaM2: round2(nlaM2),
      netToGrossPercent,
      costPerM2GfaExGst: gfaM2 > 0 ? roundAud(constructionExGstAud / gfaM2) : 0,
      costPerM2NlaExGst: nlaM2 > 0 ? roundAud(constructionExGstAud / nlaM2) : 0,
      totalConcreteM3,
      totalReinforcementTonnes,
      totalFormworkM2,
      curtainWallFacadeM2: round2(curtainWallM2),
    },
    tradePackages,
    totals: {
      netTradeCostAud,
      preliminariesPct: prelimPct,
      preliminariesAud,
      marginPct,
      marginAud,
      contingencyPct,
      contingencyAud,
      constructionExGstAud,
      gstPct: 10,
      gstAud,
      totalIncGstAud,
    },
    disclaimer: "Preliminary Shell & Core + Base Building Services AIQS elemental cost plan (excludes internal tenant fitout, loose FF&E, land, authority fees, and escalation) derived deterministically from authored 3D geometry and physics-sized MEP/structural quantities. Benchmark unit rates are illustrative SE QLD 2026 commercial allowances; chartered QS (AIQS) market pricing and trade tenders remain required.",
  };
}

/** Computes exact live dollar & NLA delta between two project revisions. */
export function compareAiqsCostPlans(before: AiqsCostPlanReport, after: AiqsCostPlanReport): AiqsCostDeltaReport {
  const beforeMap = new Map(before.tradePackages.map((p) => [p.code, p]));
  const afterMap = new Map(after.tradePackages.map((p) => [p.code, p]));
  const codes = [...new Set([...beforeMap.keys(), ...afterMap.keys()])].sort();
  return {
    fromRevision: before.designRevision,
    toRevision: after.designRevision,
    deltaExGstAud: after.totals.constructionExGstAud - before.totals.constructionExGstAud,
    deltaIncGstAud: after.totals.totalIncGstAud - before.totals.totalIncGstAud,
    deltaGfaM2: round2(after.metrics.gfaM2 - before.metrics.gfaM2),
    deltaNlaM2: round2(after.metrics.nlaM2 - before.metrics.nlaM2),
    deltaCostPerM2GfaAud: after.metrics.costPerM2GfaExGst - before.metrics.costPerM2GfaExGst,
    tradeChanges: codes.map((code) => {
      const b = beforeMap.get(code), a = afterMap.get(code);
      return {
        code,
        name: a?.name ?? b?.name ?? code,
        beforeAud: b?.subtotalAud ?? 0,
        afterAud: a?.subtotalAud ?? 0,
        deltaAud: (a?.subtotalAud ?? 0) - (b?.subtotalAud ?? 0),
      };
    }),
  };
}
