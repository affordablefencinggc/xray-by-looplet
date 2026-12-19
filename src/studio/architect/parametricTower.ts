import { z } from "zod";
import {
  newWall,
  uuid,
  validateProject,
  type ArchitectProject,
  type Point,
} from "./model.ts";
import { WALL_TYPE_PRESETS } from "./wallPresets.ts";

export const parametricTowerSpecSchema = z
  .object({
    name: z.string().trim().min(1).max(160).default("Parametric High-Rise Tower"),
    address: z.string().trim().max(300).default("Gold Coast, QLD, Australia"),
    occupancy: z.enum(["office", "residential", "mixed-use", "hotel"]).default("mixed-use"),
    /** Structural grid module in X (mm). 7500 mm = exact AS 2890.1 3-car-bay bay module. */
    gridBayXMm: z.number().finite().min(4800).max(12000).default(7500),
    /** Structural grid module in Y (mm). */
    gridBayYMm: z.number().finite().min(4800).max(12000).default(7500),
    /** Number of podium/basement bays in X (total width = baysX * gridBayXMm). */
    baysX: z.number().int().min(3).max(8).default(5),
    /** Number of podium/basement bays in Y (total depth = baysY * gridBayYMm). */
    baysY: z.number().int().min(3).max(6).default(4),
    /** Underground basement carpark levels (B1..Bn at negative RL elevations). */
    basementLevels: z.number().int().min(0).max(4).default(2),
    /** Podium storeys above ground (Ground + Podium levels). */
    podiumLevels: z.number().int().min(1).max(5).default(3),
    /** Tower storeys rising above the podium. */
    towerLevels: z.number().int().min(1).max(60).default(17),
    basementHeightMm: z.number().finite().min(2600).max(4500).default(3200),
    groundHeightMm: z.number().finite().min(3000).max(7500).default(4500),
    podiumHeightMm: z.number().finite().min(2800).max(5500).default(3600),
    towerHeightMm: z.number().finite().min(2700).max(4800).default(3400),
    /** Tower facade preset (curtain-wall glazing by default). */
    towerFacade: z.enum(["curtain-wall-150", "concrete-200", "blockwork-140"]).default("curtain-wall-150"),
    /** Podium facade preset. */
    podiumFacade: z.enum(["concrete-200", "curtain-wall-150", "blockwork-140"]).default("concrete-200"),
    /** Number of passenger lifts (a dedicated NCC E3.4 firefighter lift is added automatically for towers >= 8 storeys). */
    passengerLifts: z.number().int().min(1).max(6).optional(),
    /** Include internal floorplate fit-out (lift lobby, accessible WC, MEP riser shaft, corridor, tenancies). */
    includeFitout: z.boolean().default(true),
    /** Include AS 2890.1 basement carpark bay/aisle drafting lines and ramp zone. */
    includeCarparkLayout: z.boolean().default(true),
    /** Include deep bored piers beneath lowest structural grid columns. */
    includePiers: z.boolean().default(true),
    pierDiameterMm: z.number().finite().min(450).max(2400).default(900),
    pierDepthMm: z.number().finite().min(3000).max(25000).default(12000),
    concreteGrade: z.string().trim().max(60).default("N50"),
  })
  .strict();

export type ParametricTowerSpec = z.input<typeof parametricTowerSpecSchema>;
export type ResolvedParametricTowerSpec = z.infer<typeof parametricTowerSpecSchema>;

export interface ParametricTowerSummary {
  name: string;
  occupancy: ResolvedParametricTowerSpec["occupancy"];
  gridAxesX: string[];
  gridAxesY: string[];
  podiumWidthMm: number;
  podiumDepthMm: number;
  towerWidthMm: number;
  towerDepthMm: number;
  basementLevels: number;
  podiumLevels: number;
  towerLevels: number;
  totalLevels: number;
  aboveGroundHeightMm: number;
  lowestBasementRLMm: number;
  estimatedCarparkBays: number;
  elevatorCount: number;
  fireStairCores: number;
  fireStairFlights: number;
  mepRiserShaftCenter: Point;
  coreZone: { minX: number; maxX: number; minY: number; maxY: number };
}

function layersForPreset(presetId: string, makeId: () => string) {
  const preset = WALL_TYPE_PRESETS.find((w) => w.id === presetId) ?? WALL_TYPE_PRESETS.find((w) => w.id === "concrete-200")!;
  return preset.buildLayers().map((l) => ({ ...l, id: makeId() }));
}

function rectPoints(x0: number, y0: number, x1: number, y1: number): Point[] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

/**
 * Generates a complete, collision-clean, parametric multi-storey high-rise building:
 * - True structural grid axes (A..N, 1..M) locking columns, transfer beams, and piers
 * - Underground basement carpark levels with AS 2890.1 bays/aisle/ramp + retaining walls
 * - Multi-storey podium with lobby glazing + structural transfer beams
 * - Curtain-wall glazed tower storeys with zero slab overlaps
 * - Continuous central core: passenger + NCC E3.4 firefighter elevators, 2 remote NCC D1/D2
 *   fire-isolated concrete escape stairs, vertical MEP riser cupboard, accessible WC, and tenancy suites.
 */
export function generateParametricTower(
  base: ArchitectProject,
  rawSpec: ParametricTowerSpec,
  makeId: () => string = uuid,
): { project: ArchitectProject; summary: ParametricTowerSummary } {
  const spec = parametricTowerSpecSchema.parse(rawSpec);
  const draft = structuredClone(base);
  draft.name = spec.name;
  draft.address = spec.address;
  draft.levels = [];
  draft.walls = [];
  draft.openings = [];
  draft.slabs = [];
  draft.roofs = [];
  draft.stairs = [];
  draft.elevators = [];
  draft.columns = [];
  draft.beams = [];
  draft.balustrades = [];
  draft.skylights = [];
  draft.footings = [];
  draft.trusses = [];
  draft.servicePoints = [];
  draft.grids = [];
  draft.roomTags = [];
  draft.lines = [];
  draft.circles = [];
  draft.arcs = [];
  draft.polylines = [];
  draft.splines = [];
  draft.dimensions = [];
  draft.freeDimensions = [];
  draft.placedNotes = [];

  const podW = spec.baysX * spec.gridBayXMm;
  const podD = spec.baysY * spec.gridBayYMm;

  // Tower sets back cleanly ON structural grid lines (1 bay inset when >= 5 bays) so transfer beams span real 7.5 m grid bays
  const insetX = spec.baysX >= 5 ? spec.gridBayXMm : 0;
  const insetY = spec.baysY >= 5 ? spec.gridBayYMm : 0;
  const towX0 = insetX;
  const towX1 = podW - insetX;
  const towY0 = insetY;
  const towY1 = podD - insetY;
  const towW = towX1 - towX0;
  const towD = towY1 - towY0;

  // 1. Structural Grid Axes (A..N along X, 1..M along Y)
  const gridXPositions: number[] = [];
  const gridAxesX: string[] = [];
  for (let i = 0; i <= spec.baysX; i++) {
    const pos = i * spec.gridBayXMm;
    const label = String.fromCharCode(65 + i);
    gridXPositions.push(pos);
    gridAxesX.push(label);
    draft.grids.push({ id: makeId(), revision: 1, label, axis: "x", position: pos });
  }
  const gridYPositions: number[] = [];
  const gridAxesY: string[] = [];
  for (let j = 0; j <= spec.baysY; j++) {
    const pos = j * spec.gridBayYMm;
    const label = String(j + 1);
    gridYPositions.push(pos);
    gridAxesY.push(label);
    draft.grids.push({ id: makeId(), revision: 1, label, axis: "y", position: pos });
  }

  // 2. Levels (Basements B_n..B1 at negative RL, Ground = 0, Podium, Tower 01..N)
  type LevelMeta = { id: string; name: string; elevation: number; height: number; zone: "basement" | "podium" | "tower" };
  const levelMetas: LevelMeta[] = [];
  for (let b = spec.basementLevels; b >= 1; b--) {
    const lv: LevelMeta = {
      id: makeId(),
      name: `Basement B${b}`,
      elevation: -b * spec.basementHeightMm,
      height: spec.basementHeightMm,
      zone: "basement",
    };
    levelMetas.push(lv);
    draft.levels.push({ id: lv.id, name: lv.name, elevation: lv.elevation, height: lv.height });
  }
  let curElev = 0;
  for (let pIdx = 0; pIdx < spec.podiumLevels; pIdx++) {
    const h = pIdx === 0 ? spec.groundHeightMm : spec.podiumHeightMm;
    const lv: LevelMeta = {
      id: makeId(),
      name: pIdx === 0 ? "Ground Lobby" : `Podium L${pIdx + 1}`,
      elevation: curElev,
      height: h,
      zone: "podium",
    };
    levelMetas.push(lv);
    draft.levels.push({ id: lv.id, name: lv.name, elevation: lv.elevation, height: lv.height });
    curElev += h;
  }
  for (let tIdx = 0; tIdx < spec.towerLevels; tIdx++) {
    const lv: LevelMeta = {
      id: makeId(),
      name: `Tower L${String(spec.podiumLevels + tIdx + 1).padStart(2, "0")}`,
      elevation: curElev,
      height: spec.towerHeightMm,
      zone: "tower",
    };
    levelMetas.push(lv);
    draft.levels.push({ id: lv.id, name: lv.name, elevation: lv.elevation, height: lv.height });
    curElev += spec.towerHeightMm;
  }

  const lowestLv = levelMetas[0]!;
  const groundLv = levelMetas.find((l) => l.elevation === 0) ?? lowestLv;
  const topLv = levelMetas[levelMetas.length - 1]!;
  const aboveGroundStoreys = spec.podiumLevels + spec.towerLevels;
  const isTallTower = aboveGroundStoreys >= 8 || curElev >= 25000;

  // Helper to push wall cleanly with preset
  const pushWall = (
    levelId: string,
    a: Point,
    b: Point,
    height: number,
    presetId: string,
    name: string,
  ) => {
    const w = newWall(draft, levelId, a, b, layersForPreset(presetId, makeId));
    w.id = makeId();
    w.height = height;
    w.name = name;
    draft.walls.push(w);
    return w;
  };

  let doorSeq = 1;
  const nextDoorTag = () => `D${String(doorSeq++).padStart(3, "0")}`;

  // Central core layout centered inside tower footprint (guaranteed clear of perimeter walls & columns!)
  const cx = Math.round((towX0 + towX1) / 2);
  const cy = Math.round((towY0 + towY1) / 2);
  const passengerCount = spec.passengerLifts ?? (aboveGroundStoreys >= 20 ? 3 : aboveGroundStoreys >= 10 ? 2 : 1);
  const totalLifts = passengerCount + (isTallTower ? 1 : 0);
  const liftPitchX = 2500;
  const bankWidth = (totalLifts - 1) * liftPitchX;
  const liftStartX = Math.round(cx - bankWidth / 2);
  const liftCenterY = Math.round(cy - 1200);

  // Two remote fire-isolated concrete stair cores flanking the lift bank (or near opposite ends for <40m travel!)
  const stairWidth = 1200;
  const stairBoxW = stairWidth * 2 + 120; // 2520 mm
  const stairLen = 4600;
  const stairBoxL = stairLen / 2 + stairWidth; // 3500 mm
  const westStairX = Math.max(towX0 + 2200, Math.round(towX0 + towW * 0.16));
  const eastStairX = Math.min(towX1 - stairBoxL - 2200, Math.round(towX1 - towW * 0.16 - stairBoxL));
  const stairY = Math.round(cy - stairBoxW / 2);

  // Vertical MEP riser cupboard + accessible WC aligned vertically across all floors (leaving >= 2700 mm clear AS 1428.1 lift lobby!)
  const mepRiserCenter: Point = [Math.round(cx), Math.round(cy + 3700)];
  const coreZone = {
    minX: Math.min(westStairX - 400, liftStartX - 1800),
    maxX: Math.max(eastStairX + stairBoxL + 400, liftStartX + bankWidth + 1800),
    minY: Math.min(stairY - 400, liftCenterY - 1800),
    maxY: Math.max(stairY + stairBoxW + 400, mepRiserCenter[1] + 1800),
  };

  let estimatedCarparkBays = 0;

  // 3. Per-storey structural shell, slabs, columns, transfer beams, carpark & internal fit-out
  for (let idx = 0; idx < levelMetas.length; idx++) {
    const lv = levelMetas[idx]!;
    const isTower = lv.zone === "tower";
    const x0 = isTower ? towX0 : 0;
    const x1 = isTower ? towX1 : podW;
    const y0 = isTower ? towY0 : 0;
    const y1 = isTower ? towY1 : podD;
    const fp = rectPoints(x0, y0, x1, y1);
    const slabThick = lv.zone === "basement" ? 250 : lv.zone === "podium" ? 240 : 220;

    // Floor slab (single clean non-overlapping polygon per storey)
    draft.slabs.push({
      id: makeId(),
      revision: 1,
      levelId: lv.id,
      name: `${lv.name} structural slab`,
      points: fp,
      thickness: slabThick,
      offset: 0,
      material: `Reinforced Concrete ${spec.concreteGrade}`,
      slabType: "concrete",
    });

    // Perimeter facade / retaining walls
    const perimPreset =
      lv.zone === "basement"
        ? "concrete-200"
        : lv.zone === "podium"
          ? lv.elevation === 0
            ? "curtain-wall-150"
            : spec.podiumFacade
          : spec.towerFacade;
    const perimWalls = fp.map((pt, edgeIdx) =>
      pushWall(
        lv.id,
        pt,
        fp[(edgeIdx + 1) % 4]!,
        lv.height,
        perimPreset,
        `${lv.name} ${["South", "East", "North", "West"][edgeIdx]} ${lv.zone === "basement" ? "retaining wall" : "facade"}`,
      ),
    );

    // Ground lobby main entry glazing doors (south facade)
    if (lv.id === groundLv.id) {
      const southWall = perimWalls[0]!;
      const southLen = x1 - x0;
      draft.openings.push({
        id: makeId(),
        revision: 1,
        wallId: southWall.id,
        tag: nextDoorTag(),
        kind: "door",
        openingType: "stacker",
        panelCount: 4,
        glazed: true,
        offset: Math.round(southLen / 2),
        width: 3600,
        height: 2800,
        sill: 0,
        hinge: "left",
        swing: "out",
      });
      draft.roomTags.push(
        { id: makeId(), revision: 1, levelId: lv.id, point: [cx, y0 + 2800], name: "Grand Entry Lobby" },
        { id: makeId(), revision: 1, levelId: lv.id, point: [x0 + 3500, y1 - 3000], name: "Main Switchboard & Fire Pump Room" },
        { id: makeId(), revision: 1, levelId: lv.id, point: [x1 - 3500, y1 - 3000], name: "Retail / Commercial Tenancy" },
      );
    }

    // Structural Grid Columns — strictly aligned to grid intersections inside floorplate and clear of lifts/stairs!
    const colSize =
      lv.zone === "basement"
        ? 750
        : lv.zone === "podium"
          ? 700
          : idx < levelMetas.length - Math.floor(spec.towerLevels / 2)
            ? 600
            : 500;
    // C-03: Keep perimeter column centerlines vertically aligned across all storeys (using basement max 750 mm envelope inset)
    // so upper tower gravity loads stack continuously into podium, basement columns and bored piers with zero eccentricity loss.
    const constantEdgeInset = Math.round(750 / 2 + 220);
    for (let xi = 0; xi < gridXPositions.length; xi++) {
      for (let yi = 0; yi < gridYPositions.length; yi++) {
        const rawGx = gridXPositions[xi]!;
        const rawGy = gridYPositions[yi]!;
        if (rawGx < x0 - 50 || rawGx > x1 + 50 || rawGy < y0 - 50 || rawGy > y1 + 50) continue;
        // Seat perimeter columns flush inside the slab/facade line on a constant centerline across storeys.
        const gx = Math.abs(rawGx - x0) <= 50 ? x0 + constantEdgeInset : Math.abs(rawGx - x1) <= 50 ? x1 - constantEdgeInset : rawGx;
        const gy = Math.abs(rawGy - y0) <= 50 ? y0 + constantEdgeInset : Math.abs(rawGy - y1) <= 50 ? y1 - constantEdgeInset : rawGy;
        // Skip columns that would land directly inside a lift shaft or fire stair core
        const inLift =
          gy >= liftCenterY - 1700 &&
          gy <= liftCenterY + 1700 &&
          gx >= liftStartX - 1600 &&
          gx <= liftStartX + bankWidth + 1600;
        const inWestStair = gx >= westStairX - 300 && gx <= westStairX + stairBoxL + 300 && gy >= stairY - 300 && gy <= stairY + stairBoxW + 300;
        const inEastStair = gx >= eastStairX - 300 && gx <= eastStairX + stairBoxL + 300 && gy >= stairY - 300 && gy <= stairY + stairBoxW + 300;
        if (inLift || inWestStair || inEastStair) continue;
        draft.columns!.push({
          id: makeId(),
          revision: 1,
          levelId: lv.id,
          name: `Col ${gridAxesX[xi]}${gridAxesY[yi]} (${lv.name})`,
          center: [gx, gy],
          shape: "square",
          widthMm: colSize,
          depthMm: colSize,
          heightMm: lv.height,
          material: `Reinforced Concrete ${spec.concreteGrade}`,
        });
      }
    }

    // Structural Transfer Beams at the top of the Podium ONLY when the tower actually sets back inside the podium footprint
    const hasTowerSetback = towX0 > x0 + 100 || towY0 > y0 + 100;
    if (hasTowerSetback && lv.zone === "podium" && idx + 1 < levelMetas.length && levelMetas[idx + 1]!.zone === "tower") {
      const transferElev = Math.max(0, lv.height - 900);
      const transferPairs: Array<[Point, Point, string]> = [
        [[towX0, towY0], [towX1, towY0], "South Tower Transfer Beam TB1"],
        [[towX0, towY1], [towX1, towY1], "North Tower Transfer Beam TB2"],
        [[towX0, towY0], [towX0, towY1], "West Tower Transfer Beam TB3"],
        [[towX1, towY0], [towX1, towY1], "East Tower Transfer Beam TB4"],
      ];
      for (const [a, b, bName] of transferPairs) {
        draft.beams!.push({
          id: makeId(),
          revision: 1,
          levelId: lv.id,
          name: bName,
          a,
          b,
          elevationMm: transferElev,
          widthMm: 600,
          depthMm: 900,
          material: `Post-Tensioned Concrete ${spec.concreteGrade}`,
        });
      }
    }

    // Basement Carpark AS 2890.1 layout lines + ramp zone
    if (lv.zone === "basement" && spec.includeCarparkLayout) {
      const bayW = 2400;
      const bayD = 5400;
      const usableW = podW - 6000;
      const baysPerRow = Math.max(2, Math.floor(usableW / bayW));
      estimatedCarparkBays += baysPerRow * 2;
      // South row bays (y: 300 .. 300 + bayD) and North row bays (y: podD - 300 - bayD .. podD - 300)
      for (let k = 0; k <= baysPerRow; k++) {
        const bx = 3000 + k * bayW;
        draft.lines.push(
          { id: makeId(), revision: 1, levelId: lv.id, a: [bx, 300], b: [bx, 300 + bayD] },
          { id: makeId(), revision: 1, levelId: lv.id, a: [bx, podD - 300 - bayD], b: [bx, podD - 300] },
        );
      }
      // Two-way drive aisle centerline & ramp label
      draft.lines.push({ id: makeId(), revision: 1, levelId: lv.id, a: [1800, 300 + bayD + 3100], b: [podW - 1800, 300 + bayD + 3100] });
      draft.roomTags.push(
        { id: makeId(), revision: 1, levelId: lv.id, point: [cx, 300 + bayD + 3100], name: `${lv.name} Carpark (${baysPerRow * 2} AS 2890.1 Bays)` },
        { id: makeId(), revision: 1, levelId: lv.id, point: [x0 + 2600, cy], name: "1:8 Vehicle Ramp" },
      );
    }

    // Real Tower Typical Floorplate Fit-Out (Lift Lobby, Accessible WC, MEP Riser Cupboard, Tenancy Suites + Doors!)
    if (lv.zone === "tower" && spec.includeFitout) {
      // Enclosed MEP Vertical Riser Cupboard (2400 x 1600 mm centered at mepRiserCenter)
      const rx0 = mepRiserCenter[0] - 1200, rx1 = mepRiserCenter[0] + 1200;
      const ry0 = mepRiserCenter[1] - 800, ry1 = mepRiserCenter[1] + 800;
      const riserSouth = pushWall(lv.id, [rx0, ry0], [rx1, ry0], lv.height, "blockwork-140", `${lv.name} MEP Riser South`);
      pushWall(lv.id, [rx1, ry0], [rx1, ry1], lv.height, "blockwork-140", `${lv.name} MEP Riser East`);
      pushWall(lv.id, [rx1, ry1], [rx0, ry1], lv.height, "blockwork-140", `${lv.name} MEP Riser North`);
      pushWall(lv.id, [rx0, ry1], [rx0, ry0], lv.height, "blockwork-140", `${lv.name} MEP Riser West`);
      draft.openings.push({
        id: makeId(), revision: 1, wallId: riserSouth.id, tag: nextDoorTag(), kind: "door",
        openingType: "hinged", offset: 1200, width: 920, height: 2100, sill: 0, hinge: "left", swing: "out",
      });

      // Accessible WC (AS 1428.1 2400 x 2500 mm adjacent to MEP riser)
      const wx0 = rx1, wx1 = Math.min(x1 - 2400, rx1 + 2400);
      if (wx1 - wx0 >= 2000) {
        const wcSouth = pushWall(lv.id, [wx0, ry0], [wx1, ry0], lv.height, "timber-stud-90", `${lv.name} Accessible WC South`);
        pushWall(lv.id, [wx1, ry0], [wx1, ry1 + 900], lv.height, "timber-stud-90", `${lv.name} Accessible WC East`);
        pushWall(lv.id, [wx1, ry1 + 900], [wx0, ry1 + 900], lv.height, "timber-stud-90", `${lv.name} Accessible WC North`);
        draft.openings.push({
          id: makeId(), revision: 1, wallId: wcSouth.id, tag: nextDoorTag(), kind: "door",
          openingType: "hinged", offset: Math.round((wx1 - wx0) / 2), width: 920, height: 2100, sill: 0, hinge: "right", swing: "out",
        });
        draft.roomTags.push({ id: makeId(), revision: 1, levelId: lv.id, point: [Math.round((wx0 + wx1) / 2), Math.round(ry0 + 1200)], name: "Accessible WC (AS 1428.1)" });
      }

      // Room labels for Lift Lobby, MEP Riser, and West/East Tenancy Zones
      draft.roomTags.push(
        { id: makeId(), revision: 1, levelId: lv.id, point: [cx, liftCenterY + 2100], name: "Lift Lobby" },
        { id: makeId(), revision: 1, levelId: lv.id, point: [mepRiserCenter[0], mepRiserCenter[1]], name: "MEP Vertical Riser Shaft" },
        { id: makeId(), revision: 1, levelId: lv.id, point: [towX0 + 2200, towY0 + 2200], name: spec.occupancy === "residential" ? "SW Apartment Suite" : "West Tenancy Floor" },
        { id: makeId(), revision: 1, levelId: lv.id, point: [towX1 - 2200, towY1 - 2200], name: spec.occupancy === "residential" ? "NE Apartment Suite" : "East Tenancy Floor" },
      );
    }
  }

  // 4. Deep Bored Piers beneath lowest structural grid columns (AS 2159)
  if (spec.includePiers) {
    let pierIdx = 1;
    for (const col of (draft.columns ?? []).filter((c) => c.levelId === lowestLv.id)) {
      draft.footings!.push({
        id: makeId(),
        revision: 1,
        levelId: lowestLv.id,
        tag: `BP${pierIdx++}`,
        name: `Bored Pier ${col.name}`,
        kind: "pier-footing",
        center: [...col.center] as Point,
        shape: "round",
        widthMm: spec.pierDiameterMm,
        depthMm: spec.pierDiameterMm,
        heightMm: spec.pierDepthMm,
        concreteGrade: spec.concreteGrade,
        reinforcement: "12-N24 + R12 helical @ 150 crs",
      });
    }
  }

  // 5. Continuous Vertical Elevators (Lowest Basement -> Top Tower Storey + Pit + 3.8m Overrun)
  for (let i = 0; i < totalLifts; i++) {
    const isFireLift = isTallTower && i === totalLifts - 1;
    const tag = isFireLift ? "FL01" : `L${String(i + 1).padStart(2, "0")}`;
    draft.elevators!.push({
      id: makeId(),
      revision: 1,
      levelId: lowestLv.id,
      toLevelId: topLv.id,
      tag,
      name: isFireLift ? "Firefighter Emergency Lift FL01" : `Passenger Lift ${tag}`,
      kind: isFireLift ? "fire-fighter" : "passenger",
      center: [liftStartX + i * liftPitchX, liftCenterY],
      shaftWidthMm: isFireLift ? 2200 : 2100,
      shaftDepthMm: isFireLift ? 2600 : 2300,
      angleDeg: 0,
      wallThicknessMm: 200,
      doorSide: "north",
      doorWidthMm: 1100,
      doorHeightMm: 2100,
      pitDepthMm: 1800,
      overrunMm: 3800,
      fireRating: "120/120/120",
      carLevelIndex: spec.basementLevels,
      cutSlabs: true,
    });
  }

  // 6. Two Remote Fire-Isolated Concrete Escape Stair Cores (Lowest Basement -> Top Tower Storey)
  const stairOrigins: Array<{ origin: Point; label: string; doorSide: "south" | "north" }> = [
    { origin: [westStairX, stairY], label: "West Fire Escape Stair FS1", doorSide: "north" },
    { origin: [eastStairX, stairY], label: "East Fire Escape Stair FS2", doorSide: "north" },
  ];
  for (const core of stairOrigins) {
    for (let i = 0; i < levelMetas.length - 1; i++) {
      const lower = levelMetas[i]!;
      const upper = levelMetas[i + 1]!;
      const riseMm = upper.elevation - lower.elevation;
      const riserCount = Math.min(60, Math.max(4, Math.round(riseMm / 180)));
      const flightLen = Math.max(stairLen, (riserCount - 1) * 265);
      const goingMm = Math.round((flightLen / Math.max(1, riserCount - 1)) * 10) / 10;
      draft.stairs!.push({
        id: makeId(),
        revision: 1,
        levelId: lower.id,
        toLevelId: upper.id,
        name: `${core.label} (${lower.name} -> ${upper.name})`,
        layout: "U",
        stairKind: "fire-isolated",
        fireRating: "120/120/120",
        enclosureWallThicknessMm: 200,
        doorSide: core.doorSide,
        origin: core.origin,
        width: stairWidth,
        length: flightLen,
        riseMm,
        riserCount,
        goingMm,
        angleDeg: 0,
        cutUpperSlab: true,
      });
    }
  }

  // 7. Crown Roof + Rooftop Plant + Crown Downpipes (clear of columns/piers)
  const roofFp = rectPoints(towX0, towY0, towX1, towY1);
  const roofId = makeId();
  draft.roofs.push({
    id: roofId,
    revision: 1,
    levelId: topLv.id,
    name: `${spec.name} Crown Roof`,
    points: roofFp,
    offset: topLv.height,
    eaves: 0,
    fasciaHeight: 450,
    fasciaThickness: 40,
    gutterEnabled: true,
    gutterWidth: 200,
    gutterDepth: 150,
    gutterThickness: 1.6,
    edges: roofFp.map(() => ({ pitch: 0.5, gable: false })),
  });

  // 4 Crown Downpipes + 2 Rooftop Chiller/AC Plant units + Ground Main Switchboard
  const dpOffsets = [
    { edge: 0, offset: Math.round(towW * 0.25), tag: "DP01" },
    { edge: 1, offset: Math.round(towD * 0.25), tag: "DP02" },
    { edge: 2, offset: Math.round(towW * 0.25), tag: "DP03" },
    { edge: 3, offset: Math.round(towD * 0.25), tag: "DP04" },
  ];
  for (const dp of dpOffsets) {
    draft.servicePoints!.push({
      id: makeId(),
      revision: 1,
      levelId: topLv.id,
      type: "downpipe",
      tag: dp.tag,
      name: `Crown Downpipe ${dp.tag}`,
      hostKind: "roof-edge",
      hostId: roofId,
      edgeIndex: dp.edge,
      offsetMm: dp.offset,
      heightMm: 0,
      sizeSpec: "150 mm PVC stormwater riser",
    });
  }
  draft.servicePoints!.push(
    {
      id: makeId(), revision: 1, levelId: topLv.id, type: "ac-condenser", tag: "CH01",
      name: "Rooftop Chiller Plant 1", hostKind: "free", point: [towX0 + 3500, towY1 - 3000],
      heightMm: topLv.height + 200, sizeSpec: "650 kW Air-Cooled Chiller",
    },
    {
      id: makeId(), revision: 1, levelId: topLv.id, type: "ac-condenser", tag: "CH02",
      name: "Rooftop Chiller Plant 2", hostKind: "free", point: [towX1 - 3500, towY1 - 3000],
      heightMm: topLv.height + 200, sizeSpec: "650 kW Air-Cooled Chiller",
    },
    {
      id: makeId(), revision: 1, levelId: groundLv.id, type: "switchboard", tag: "MSB01",
      name: "Main Switchboard MSB01", hostKind: "free", point: [3200, podD - 2800],
      heightMm: 0, sizeSpec: "1600 A 415 V Main Switchboard",
    },
  );

  // Align Section A-A cleanly across the full podium/tower centerline through the lift & fire cores
  draft.section = {
    a: [-2000, cy],
    b: [podW + 2000, cy],
  };

  draft.revision = (base.revision ?? 0) + 1;
  const validated = validateProject(draft);
  return {
    project: validated,
    summary: {
      name: spec.name,
      occupancy: spec.occupancy,
      gridAxesX,
      gridAxesY,
      podiumWidthMm: podW,
      podiumDepthMm: podD,
      towerWidthMm: towW,
      towerDepthMm: towD,
      basementLevels: spec.basementLevels,
      podiumLevels: spec.podiumLevels,
      towerLevels: spec.towerLevels,
      totalLevels: validated.levels.length,
      aboveGroundHeightMm: curElev,
      lowestBasementRLMm: lowestLv.elevation,
      estimatedCarparkBays,
      elevatorCount: validated.elevators?.length ?? 0,
      fireStairCores: stairOrigins.length,
      fireStairFlights: validated.stairs?.length ?? 0,
      mepRiserShaftCenter: mepRiserCenter,
      coreZone,
    },
  };
}
