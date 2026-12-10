import type { SourceBuilding } from "../sourceBuilding";
import type { JurisdictionCode } from "../engineering/standardsLawPack";

export interface TakeoffLineItem {
  code: string;
  discipline: string;
  item: string;
  quantity: number;
  unit: string;
  formulaBasis: string;
  standardRef: string;
}

export interface CategoryMeshBreakdown {
  category: string;
  label: string;
  meshCount: number;
  surfaceAreaM2: number;
  volumeM3: number;
  planFootprintM2: number;
}

export interface SourceBuildingTakeoffSummary {
  title: string;
  totalMeshes: number;
  storeyCount: number;
  boundsWidthM: number;
  boundsDepthM: number;
  boundsHeightM: number;
  totalSurfaceAreaM2: number;
  totalClosedVolumeM3: number;
  categories: CategoryMeshBreakdown[];
  derivedItems: TakeoffLineItem[];
  basisNotice: string;
}

function round(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

function categoryDisplayName(category: string): string {
  const labels: Record<string, string> = {
    slab: "Structural Concrete Slabs & Balconies",
    column: "Structural Columns & Piers",
    wall: "Walls & Structural Core Elements",
    roof: "Roof Planes & Cladding",
    "roof-trim": "Roof Flashings, Fascia & Eaves Trim",
    window: "Glazed Windows & Curtain Glazing",
    door: "Doors & Access Frames",
    opening: "Structural / Architectural Openings",
    stair: "Stair Flights & Landings",
    solar: "Rooftop Solar PV Arrays",
    skylight: "Skylights & Roof Glazing",
    room: "Enclosed Floor Zones / Rooms",
    fixture: "Sanitary & Built-in Fixtures",
    trim: "Architectural Trim & Balustrades",
    fence: "Site Boundary & Retaining Fences",
  };
  return labels[category] ?? category.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * Computes exact triangle surface area, signed closed-mesh volume, and plan footprint
 * straight from every mesh in a SourceBuilding demonstration reconstruction (Illustrative 28F Tower Demo, Caroline, Ruffles).
 * DEMO ONLY — Synthetic sample, not for construction or customer output.
 */
export function computeSourceBuildingTakeoff(
  model: SourceBuilding,
  jurisdiction: JurisdictionCode = "AU",
): SourceBuildingTakeoffSummary {
  const byCat = new Map<string, { count: number; area: number; volume: number; footprint: number }>();
  let totalArea = 0;
  let totalVol = 0;

  for (const part of model.objects) {
    const pos = part.positions;
    const idx = part.indices;
    let meshArea = 0;
    let signedVol = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i]!;
      const z = pos[i + 2]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }

    for (let i = 0; i + 2 < idx.length; i += 3) {
      const ia = idx[i]! * 3;
      const ib = idx[i + 1]! * 3;
      const ic = idx[i + 2]! * 3;
      const ax = pos[ia]!, ay = pos[ia + 1]!, az = pos[ia + 2]!;
      const bx = pos[ib]!, by = pos[ib + 1]!, bz = pos[ib + 2]!;
      const cx = pos[ic]!, cy = pos[ic + 1]!, cz = pos[ic + 2]!;

      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const crossX = aby * acz - abz * acy;
      const crossY = abz * acx - abx * acz;
      const crossZ = abx * acy - aby * acx;
      meshArea += 0.5 * Math.hypot(crossX, crossY, crossZ);

      // Signed volume of tetrahedron (O, A, B, C)
      const v6 =
        ax * (by * cz - bz * cy) +
        ay * (bz * cx - bx * cz) +
        az * (bx * cy - by * cx);
      signedVol += v6 / 6;
    }

    const absVol = Math.abs(signedVol);
    const footprint =
      Number.isFinite(minX) && Number.isFinite(minZ)
        ? Math.max(0, (maxX - minX) * (maxZ - minZ))
        : 0;

    totalArea += meshArea;
    totalVol += absVol;

    const current = byCat.get(part.category) ?? { count: 0, area: 0, volume: 0, footprint: 0 };
    current.count += 1;
    current.area += meshArea;
    current.volume += absVol;
    current.footprint += footprint;
    byCat.set(part.category, current);
  }

  const categories: CategoryMeshBreakdown[] = Array.from(byCat.entries())
    .map(([category, stats]) => ({
      category,
      label: categoryDisplayName(category),
      meshCount: stats.count,
      surfaceAreaM2: round(stats.area, 1),
      volumeM3: round(stats.volume, 1),
      planFootprintM2: round(stats.footprint, 1),
    }))
    .sort((a, b) => b.volumeM3 - a.volumeM3 || b.surfaceAreaM2 - a.surfaceAreaM2);

  const boundsWidthM = round(Math.abs(model.bounds.max[0] - model.bounds.min[0]), 2);
  const boundsHeightM = round(Math.abs(model.bounds.max[1] - model.bounds.min[1]), 2);
  const boundsDepthM = round(Math.abs(model.bounds.max[2] - model.bounds.min[2]), 2);
  const storeyCount = model.storeys?.length ?? (boundsHeightM > 15 ? Math.max(1, Math.round(boundsHeightM / 3.1)) : boundsHeightM > 5 ? 2 : 1);

  const isNz = jurisdiction === "NZ";
  const concreteStd = isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)";
  const timberStd = isNz ? "NZS 3604:2011 (NZ)" : "AS 1684.2:2021 (AU)";
  const roofStd = isNz ? "NZBC E2/AS1 4th Ed 2025 (NZ)" : "AS 1562.1:2018 (AU)";

  const slabStats = byCat.get("slab");
  const colStats = byCat.get("column");
  const wallStats = byCat.get("wall");
  const roofStats = byCat.get("roof");
  const winStats = byCat.get("window");
  const doorStats = byCat.get("door");
  const solarStats = byCat.get("solar");

  const derivedItems: TakeoffLineItem[] = [];
  if (slabStats && slabStats.count > 0) {
    const slabPlanM2 = round(slabStats.area * 0.44, 1);
    const slabConcreteM3 = round(slabStats.volume, 1);
    derivedItems.push({
      code: "STR-SLB",
      discipline: "Structural",
      item: `Floor & Balcony Slabs (${slabStats.count} meshes)`,
      quantity: slabConcreteM3,
      unit: "m³",
      formulaBasis: `Closed-mesh volume across ${slabStats.count} traced slabs · soffit formwork ≈ ${slabPlanM2} m²`,
      standardRef: concreteStd,
    });
    derivedItems.push({
      code: "STR-FRM",
      discipline: "Structural",
      item: "Slab Soffit & Edge Formwork Area",
      quantity: slabPlanM2,
      unit: "m²",
      formulaBasis: "0.44 × total slab mesh envelope (top/bottom face split + edge band)",
      standardRef: isNz ? "NZS 3109:1997 (NZ)" : "AS 3610:1995 (AU)",
    });
  }
  if (colStats && colStats.count > 0) {
    derivedItems.push({
      code: "STR-COL",
      discipline: "Structural",
      item: `Structural Columns (${colStats.count} elements)`,
      quantity: round(colStats.volume, 1),
      unit: "m³",
      formulaBasis: `Direct mesh volume of ${colStats.count} vertical columns · surface ≈ ${round(colStats.area, 1)} m²`,
      standardRef: concreteStd,
    });
  }
  if (wallStats && wallStats.count > 0) {
    const wallElevationM2 = round(wallStats.area * 0.45, 1);
    derivedItems.push({
      code: "ARC-WAL",
      discipline: storeyCount >= 5 ? "Structural Core" : "Architectural",
      item: storeyCount >= 5 ? `RC Core & Shear Walls (${wallStats.count} meshes)` : `External & Internal Wall Area (${wallStats.count} meshes)`,
      quantity: storeyCount >= 5 ? round(wallStats.volume, 1) : wallElevationM2,
      unit: storeyCount >= 5 ? "m³" : "m²",
      formulaBasis:
        storeyCount >= 5
          ? `Mesh core volume ${round(wallStats.volume, 1)} m³ · wall face area ≈ ${wallElevationM2} m²`
          : `Single-side elevation face area (0.45 × ${round(wallStats.area, 1)} m² mesh surface)`,
      standardRef: storeyCount >= 5 ? concreteStd : timberStd,
    });
  }
  if (storeyCount >= 5 && (slabStats || colStats)) {
    const totalConcreteM3 = round((slabStats?.volume ?? 0) + (colStats?.volume ?? 0) + (wallStats?.volume ?? 0), 1);
    derivedItems.push({
      code: "STR-REB",
      discipline: "Structural",
      item: "Estimated Reinforcing Steel (High-Rise Allowance)",
      quantity: round((totalConcreteM3 * 125) / 1000, 1),
      unit: "t",
      formulaBasis: `${totalConcreteM3} m³ RC volume × 125 kg/m³ preliminary tower steel ratio`,
      standardRef: isNz ? "AS/NZS 4671:2019 (NZ)" : "AS/NZS 4671:2019 (AU)",
    });
  }
  if (roofStats && roofStats.count > 0) {
    const trueRoofM2 = round(roofStats.area * 0.48, 1);
    derivedItems.push({
      code: "ROF-CLD",
      discipline: "Roofing",
      item: `True Pitched Roof Surface (${roofStats.count} planes)`,
      quantity: trueRoofM2,
      unit: "m²",
      formulaBasis: `Top-face roof cladding area from ${roofStats.count} reconstructed 3D roof meshes`,
      standardRef: roofStd,
    });
  }
  if (winStats && winStats.count > 0) {
    derivedItems.push({
      code: "ARC-GLZ",
      discipline: "Glazing",
      item: `Windows & Glazed Openings (${winStats.count} units)`,
      quantity: round(winStats.area * 0.45, 1),
      unit: "m²",
      formulaBasis: `${winStats.count} reconstructed glazing units · net glazed face area`,
      standardRef: isNz ? "NZS 4223.3:2016 (NZ)" : "AS 1288:2021 (AU)",
    });
  }
  if (doorStats && doorStats.count > 0) {
    derivedItems.push({
      code: "ARC-DOR",
      discipline: "Architectural",
      item: "Reconstructed Door Assemblies",
      quantity: doorStats.count,
      unit: "no.",
      formulaBasis: "Direct 3D mesh object count from traced architectural openings",
      standardRef: isNz ? "NZBC D1/AS1 (New Zealand)" : "NCC 2022 Vol 1/2 (Australia)",
    });
  }
  if (solarStats && solarStats.count > 0) {
    const pvArea = round(solarStats.area * 0.48, 1);
    derivedItems.push({
      code: "ELC-PV",
      discipline: "Electrical / Solar",
      item: `Rooftop Solar PV Panels (${solarStats.count} modules)`,
      quantity: round(pvArea * 0.205, 2),
      unit: "kWp",
      formulaBasis: `${pvArea} m² panel area × 205 W/m² nominal crystalline PV density`,
      standardRef: isNz ? "AS/NZS 5033:2021 (NZ)" : "AS/NZS 5033:2021 (AU)",
    });
  }

  return {
    title: model.source.title || "Illustrative 3D Demo Model (Synthetic Sample)",
    totalMeshes: model.objects.length,
    storeyCount,
    boundsWidthM,
    boundsDepthM,
    boundsHeightM,
    totalSurfaceAreaM2: round(totalArea, 1),
    totalClosedVolumeM3: round(totalVol, 1),
    categories,
    derivedItems,
    basisNotice:
      "DEMO ONLY — Synthetic sample, not for construction or customer output. Preliminary quantities computed from demonstration 3D triangle meshes (reference aid only — excluded from customer outputs).",
  };
}

export interface MasterTakeoffGroup {
  id: string;
  demoOnly: true;
  title: string;
  subtitle: string;
  launchUrl: string;
  items: TakeoffLineItem[];
}

/**
 * Unified Master Engineer Takeoff & Calculations Pack covering all demonstration 3D models +
 * Electrical, Structural, Fire, Plumbing, HVAC, Roofing, Civil, Corridor, CAM, and Commercial (J/W/O).
 * DEMO ONLY — Synthetic sample, not for construction or customer output.
 */
export function buildMasterEngineerTakeoffPack(jurisdiction: JurisdictionCode): MasterTakeoffGroup[] {
  const isNz = jurisdiction === "NZ";
  return [
    {
      id: "highrise",
      demoOnly: true,
      title: "1. Multi-Storey High-Rise 3D Cutaway (10 Storeys · 32.5 m Eff. Height) (DEMO ONLY)",
      subtitle: isNz
        ? "DEMO ONLY — Synthetic sample, not for construction or customer output · NZBC C/AS2 · NZS 3101.1:2006 · NZS 1170.5:2004 · NZS 4541:2020 (New Zealand)"
        : "DEMO ONLY — Synthetic sample, not for construction or customer output · NCC 2022 Vol 1 Type A · AS 3600:2018 · AS 1170.4:2024 · AS 2118.1:2017 (Australia)",
      launchUrl: `/?pane=model&discipline=highrise&jurisdiction=${jurisdiction}`,
      items: [
        { code: "HR-01", discipline: "Architecture", item: "Gross Floor Area (10 plates × 22.5 m × 18.0 m)", quantity: 4050, unit: "m²", formulaBasis: "10 storeys × 405 m² typical floor plate", standardRef: isNz ? "NZBC C/AS2 (New Zealand)" : "NCC 2022 Vol 1 (Australia)" },
        { code: "HR-02", discipline: "Structural", item: "Post-Tensioned Floor Slab Concrete (220 mm)", quantity: 980, unit: "m³", formulaBasis: "11 slabs (incl. roof) × 405 m² × 0.22 m", standardRef: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)" },
        { code: "HR-03", discipline: "Structural", item: "RC Shear Core, Perimeter Columns & Raft Footing", quantity: 757, unit: "m³", formulaBasis: "300 mm shear core + 16 perimeter columns + B1 raft", standardRef: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)" },
        { code: "HR-04", discipline: "Structural", item: "Reinforcing Steel & PT Tendon Allowance", quantity: 234.5, unit: "t", formulaBasis: "1,737 m³ total concrete × 135 kg/m³ high-rise seismic ratio", standardRef: isNz ? "AS/NZS 4671:2019 (NZ)" : "AS/NZS 4671:2019 (AU)" },
        { code: "HR-05", discipline: "Facade", item: "Unitised Curtain-Wall Glazing & 950 mm Spandrels", quantity: 2835, unit: "m²", formulaBasis: "81 m perimeter × 35.0 m tower facade elevation", standardRef: isNz ? "NZBC C/AS2 & H1 (New Zealand)" : "NCC 2022 C2.6 & Sec J (Australia)" },
        { code: "HR-06", discipline: "Fire Protection", item: "Automatic Fire Sprinkler Heads (OH1/OH2 Grid)", quantity: 338, unit: "no.", formulaBasis: "4,050 m² GFA ÷ 12.0 m² max coverage/head (mandatory > 25 m)", standardRef: isNz ? "NZS 4541:2020 (NZ)" : "AS 2118.1:2017 (AU)" },
        { code: "HR-07", discipline: "Fire Egress", item: "Fire-Isolated Dog-Leg Stair Flights (Dual Core)", quantity: 22, unit: "flights", formulaBasis: "2 fire-isolated cores × 11 flights (B1 to Roof)", standardRef: isNz ? "NZBC D1/AS1 (New Zealand)" : "NCC 2022 D2.13 (Australia)" },
        { code: "HR-08", discipline: "Electrical", item: "Tower Maximum Electrical Demand (Preliminary)", quantity: 263.3, unit: "kVA", formulaBasis: "4,050 m² GFA × 65 VA/m² commercial tower allowance", standardRef: isNz ? "AS/NZS 3000:2018 (NZ)" : "AS/NZS 3000:2018 (AU)" },
        { code: "HR-09", discipline: "Mechanical", item: "Chilled-Water Plant Cooling Capacity (Rooftop)", quantity: 445.5, unit: "kWr", formulaBasis: "4,050 m² GFA × 110 W/m² cooling load estimate", standardRef: isNz ? "NZBC G4 (NZ)" : "AS 1668.2:2024 (AU)" },
      ],
    },
    {
      id: "electrical",
      demoOnly: true,
      title: "2. High-Rise Electrical Engineering Calculations (MSB-01 -> DB-L01 / DB-L10 / DB-L25) (DEMO ONLY)",
      subtitle: isNz
        ? "DEMO ONLY — Synthetic sample, not for construction or customer output · AS/NZS 3000:2018 · AS/NZS 3008.1.2:2017 (New Zealand)"
        : "DEMO ONLY — Synthetic sample, not for construction or customer output · AS/NZS 3000:2018 · AS/NZS 3008.1.1:2017 (Australia)",
      launchUrl: "/?pane=measure&worksheet=electrical",
      items: [
        { code: "EL-01", discipline: "Electrical", item: "Total Connected Load (6 Primary Tower Circuits)", quantity: 142.8, unit: "kW", formulaBasis: "L01 Lighting + Power + L10 Tenancies + L25 Plant + Lift + Chiller", standardRef: isNz ? "AS/NZS 3000:2018 (NZ)" : "AS/NZS 3000:2018 (AU)" },
        { code: "EL-02", discipline: "Electrical", item: "Diversified Maximum Demand (Explicit Factors)", quantity: 109.7, unit: "kW", formulaBasis: "Σ(Connected kW × explicit diversity factor 0.70–0.90)", standardRef: isNz ? "AS/NZS 3000:2018 App C (NZ)" : "AS/NZS 3000:2018 App C (AU)" },
        { code: "EL-03", discipline: "Electrical", item: "Critical Submain Voltage Drop (MSB-01 -> DB-L25, 88 m)", quantity: 2.84, unit: "%", formulaBasis: "ΔV = (I × L × mV/A·m) / 1000 = 11.35 V on 400 V 3-phase (< 5.0% limit)", standardRef: isNz ? "AS/NZS 3008.1.2:2017 (NZ)" : "AS/NZS 3008.1.1:2017 (AU)" },
        { code: "EL-04", discipline: "Electrical", item: "3-Phase Board Imbalance (DB-L10 Tenancy Board)", quantity: 8.6, unit: "%", formulaBasis: "(Heaviest − Lightest) / Heaviest × 100 across L1/L2/L3 (< 15% threshold)", standardRef: isNz ? "AS/NZS 3000:2018 (NZ)" : "AS/NZS 3000:2018 (AU)" },
        { code: "EL-05", discipline: "Electrical", item: "Main & Floor Switchboard Spare Capacity", quantity: 36, unit: "% spare", formulaBasis: "36 total ways allocated across MSB-01 / DB-L01 / DB-L10 / DB-L25", standardRef: isNz ? "AS/NZS 61439.1:2016 (New Zealand)" : "AS/NZS 61439.1:2016 (Australia)" },
        { code: "EL-06", discipline: "Lighting", item: "Typical Commercial Floor Maintained Illuminance", quantity: 412, unit: "lux", formulaBasis: "36 × 4,800 lm LED troffers, UF 0.78, MF 0.80 over 262 m² (> 320 lux target)", standardRef: isNz ? "AS/NZS 1680.1:2006 (NZ)" : "AS/NZS 1680.1:2006 (AU)" },
      ],
    },
    {
      id: "crown-wharf",
      demoOnly: true,
      title: "3. Illustrative 28F Tower Demo (Synthetic Sample) — 2,180 Meshes (DEMO ONLY)",
      subtitle: "DEMO ONLY — Synthetic sample, not for construction or customer output · 36 synthetic structural demo sheets (excluded from customer deliverables)",
      launchUrl: `/?pane=model&building=crown-wharf&jurisdiction=${jurisdiction}`,
      items: [
        { code: "CW-01", discipline: "Structural", item: "Source-Linked 3D Structural Demo Meshes", quantity: 2180, unit: "meshes", formulaBasis: "Traced slabs, columns, balconies & shear core from synthetic demo sheets p27–p36 (DEMO ONLY)", standardRef: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)" },
        { code: "CW-02", discipline: "Architecture", item: "Storey Levels (Ground to Roof Plant)", quantity: 28, unit: "storeys", formulaBasis: "Full 28-level vertical tower synthetic demo reconstruction", standardRef: isNz ? "NZBC C/AS2 (New Zealand)" : "NCC 2022 Vol 1 (Australia)" },
        { code: "CW-03", discipline: "Evidence", item: "Cryptographically Bound Demo PDF Sheets", quantity: 36, unit: "sheets", formulaBasis: "SHA-256 verified synthetic drawing index (excluded from customer output)", standardRef: "ISO 19650-2:2018 (AU/NZ)" },
      ],
    },
    {
      id: "structural-civil",
      demoOnly: true,
      title: "4. Structural P-Delta Frame, Civil Retaining Wall & Road Corridor (DEMO ONLY)",
      subtitle: isNz
        ? "DEMO ONLY — Synthetic sample, not for construction or customer output · NZS 3404.1:1997 · NZBC B1 / NZS 3101.1:2006 · Waka Kotahi NZTA / NZS 4404:2010"
        : "DEMO ONLY — Synthetic sample, not for construction or customer output · AS 4100:2020 · AS 4678:2002 / AS 3600:2018 · Austroads AGRD Pt 3/4A",
      launchUrl: `/?pane=model&discipline=structural&jurisdiction=${jurisdiction}`,
      items: [
        { code: "ST-01", discipline: "Structural", item: "Portal Frame Steelwork (310UB40.4 · 12 m Span × 6 m Eaves)", quantity: 1454, unit: "kg", formulaBasis: "2 × 6 m columns + 2 × 6.2 m rafters + haunches @ 40.4 kg/m", standardRef: isNz ? "NZS 3404.1:1997 (NZ)" : "AS 4100:2020 (AU)" },
        { code: "ST-02", discipline: "Structural", item: "2nd-Order P-Delta Amplification Factor (B₂)", quantity: 1.07, unit: "ratio", formulaBasis: "Euler-Bernoulli closed-form B₂ = 1 / (1 − P/Pcr); sway δ₂ = 14.8 mm", standardRef: isNz ? "NZS 3404.1:1997 §4.4 (NZ)" : "AS 4100:2020 §4.4 (AU)" },
        { code: "CV-01", discipline: "Civil Retaining", item: "RC Cantilever Retaining Wall Concrete (2.20 m H × 14.0 m L)", quantity: 13.58, unit: "m³", formulaBasis: "Stem 7.70 m³ + Footing & shear key 5.88 m³ (50 mm earth-face cover)", standardRef: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 4678:2002 / AS 3600:2018 (AU)" },
        { code: "CV-02", discipline: "Civil Retaining", item: "N16 Vertical & N12 Horizontal Rebar Cage", quantity: 1495, unit: "kg", formulaBasis: "13.58 m³ × 110 kg/m³ cantilever wall steel density", standardRef: isNz ? "AS/NZS 4671:2019 (NZ)" : "AS/NZS 4671:2019 (AU)" },
        { code: "CV-03", discipline: "Civil Retaining", item: "20 mm Drainage Gravel, Geotextile & Ø100 Ag-Pipe", quantity: 11.2, unit: "m³", formulaBasis: "0.35 m drainage blanket × 2.2 m H × 14 m L + 14 m perforated pipe + 10 weepholes", standardRef: isNz ? "NZBC B1/VM4 (NZ)" : "AS 4678:2002 (AU)" },
        { code: "RD-01", discipline: "Road Corridor", item: "200 m Road Pavement — Asphalt Wearing Course (50 mm)", quantity: 175.2, unit: "t", formulaBasis: "200 m × 7.3 m carriageway × 0.05 m × 2.40 t/m³ dense-graded asphalt", standardRef: isNz ? "Waka Kotahi M10 (NZ)" : "Austroads AGPT04B (AU)" },
        { code: "RD-02", discipline: "Road Corridor", item: "Granular Roadbase (200 mm) & Subbase (250 mm)", quantity: 657, unit: "m³", formulaBasis: "200 m × 7.3 m × (0.20 + 0.25 m) compacted pavement layers", standardRef: isNz ? "NZS 4404:2010 (NZ)" : "Austroads AGRD Pt 3 (AU)" },
        { code: "GS-01", discipline: "Geospatial", item: "TIN + LiDAR Earthworks Net Cut / Fill Balance", quantity: 1485, unit: "m³", formulaBasis: "4,220-return ASPRS LiDAR prismoidal cut (2,140 m³) minus fill (655 m³)", standardRef: isNz ? "LINZ Rules 2021 / NZVD2016 (NZ)" : "ICSM SP1 v2.2 / GDA2020 (AU)" },
      ],
    },
    {
      id: "roof-mep-cam-fm",
      demoOnly: true,
      title: "5. Roofing, Fire, Plumbing, HVAC, CNC CAM & Commercial Programme / Carbon / FM (DEMO ONLY)",
      subtitle: "DEMO ONLY — Synthetic sample, not for construction or customer output · Live synchronized demo quantities across worksheets and Engineering 3D modules",
      launchUrl: `/?pane=model&discipline=roofs&jurisdiction=${jurisdiction}`,
      items: [
        { code: "RF-01", discipline: "Roofing", item: "True Sloped Corrugated Roof Area (22.5° Pitch, Opening Deducted)", quantity: 268.4, unit: "m²", formulaBasis: "Gross plan 254.0 m² ÷ cos(22.5°) − 6.5 m² skylight/penetration", standardRef: isNz ? "NZBC E2/AS1 4th Ed 2025 (NZ)" : "AS 1562.1:2018 / AS 4055:2021 (AU)" },
        { code: "RF-02", discipline: "Roofing", item: "Topspan 40 Steel Roof Battens (≤ 900 mm Centres) & Crest Screws", quantity: 318, unit: "lm", formulaBasis: "True roof area ÷ 0.90 m spacing + top ridge batten · 1,610 × 50 mm Class 4 screws", standardRef: isNz ? "NZS 3604:2011 (NZ)" : "AS 1684.2:2021 / AS 4440:2004 (AU)" },
        { code: "FR-01", discipline: "Fire Services", item: "OH2 Sprinkler Design Demand vs Water Supply", quantity: 1330, unit: "L/min", formulaBasis: "5.0 mm/min × 216 m² area of operation + 250 L/min hose allowance (Supply: 1,500 L/min PASS)", standardRef: isNz ? "NZS 4541:2020 (NZ)" : "AS 2118.1:2017 (AU)" },
        { code: "PL-01", discipline: "Plumbing", item: "Cold/Hot Water Riser Pipework & Loading Units", quantity: 164, unit: "m", formulaBasis: "DN50/DN32 copper risers · 48 loading units · max velocity 1.42 m/s (< 2.4 m/s)", standardRef: isNz ? "NZBC G12/AS1 (NZ)" : "AS/NZS 3500.1:2025 (AU)" },
        { code: "HV-01", discipline: "HVAC", item: "Galvanised Supply/Return Ductwork & 25 mm Insulation Wrap", quantity: 186.4, unit: "m²", formulaBasis: "42 m × 900×500 mm + 28 m × Ø450 mm spiral · sheet mass 1,342 kg", standardRef: isNz ? "NZBC G4 (NZ)" : "AS 4254.2:2012 / AS 1668.2:2024 (AU)" },
        { code: "CM-01", discipline: "CNC / CAM", item: "Machined Gr250 Structural Baseplate (320 × 220 × 25 mm)", quantity: 13.8, unit: "kg", formulaBasis: "7,850 kg/m³ steel blank · 0.00176 m³ · Haas VF-2 cycle 8.4 min (0 collisions)", standardRef: "AS/NZS 3678:2016 Gr250 (Australia/New Zealand) / ISO 2768-1:1989 mK" },
        { code: "CM-02", discipline: "Programme / Carbon / FM", item: "EVM Forecast (EAC), Embodied Carbon (A–C) & COBie Assets", quantity: 1842, unit: "tCO₂e", formulaBasis: "J-15 CPI 1.04 / SPI 0.98 · W Modules A–C strictly segregated from Module D · O-15 10-tab COBie v2.4", standardRef: isNz ? "NZS 3910:2023 · EN 15978 · BWoF 12A (NZ)" : "AS 4817:2006 · EN 15978 · AS 1851:2012 (AU)" },
      ],
    },
  ];
}

export function takeoffPackToCsv(groups: MasterTakeoffGroup[], jurisdiction: JurisdictionCode): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    ["Jurisdiction", "Group", "Code", "Discipline", "Takeoff Item", "Quantity", "Unit", "Calculation Basis / Formula", "Standards Reference (Reference Aid Only)"].map(esc).join(","),
    [
      jurisdiction,
      "DEMO ONLY — Synthetic sample, not for construction or customer output",
      "DEMO-NOTICE",
      "Notice",
      "Excluded from customer deliverables",
      0,
      "note",
      "DEMO ONLY — Synthetic sample, not for construction or customer output",
      "Reference aid only — does not verify structural compliance or statutory approval",
    ].map(esc).join(","),
  ];
  for (const group of groups) {
    const groupLabel = /\(DEMO ONLY\)/i.test(group.title) ? group.title : `${group.title} (DEMO ONLY)`;
    for (const item of group.items) {
      lines.push(
        [jurisdiction, groupLabel, item.code, item.discipline, item.item, item.quantity, item.unit, item.formulaBasis, item.standardRef]
          .map(esc)
          .join(","),
      );
    }
  }
  return lines.join("\r\n");
}
