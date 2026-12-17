import type { ArchitectProject, Opening, Point, Roof, Wall } from "./model.ts";

export const SERVICE_POINT_TYPES = [
  "downpipe",
  "stormwater-outlet",
  "garden-tap",
  "meter-box",
  "switchboard",
  "nbn",
  "gas-meter",
  "hot-water-unit",
  "ac-condenser",
  "solar-inverter",
  "rainwater-tank",
] as const;

export type ServicePointType = (typeof SERVICE_POINT_TYPES)[number];

export type ServicePoint = {
  id: string;
  revision: number;
  levelId: string;
  type: ServicePointType;
  tag: string;
  name: string;
  hostKind: "wall" | "roof-edge" | "free";
  /** Host wall ID (for wall-hosted) or roof ID (for roof-edge-hosted). */
  hostId?: string;
  /** Roof edge index (0-based) for roof-edge-hosted downpipes. */
  edgeIndex?: number;
  /** Offset along host wall (from wall.a) or along roof edge, in mm. */
  offsetMm?: number;
  /** Mounting elevation above level FFL in mm (for downpipes, plate/eave drop height in mm when > 0). */
  heightMm: number;
  /** Plan coordinates for free-standing service points (mm). */
  point?: Point;
  /** Side of host wall ("outside" | "inside"). */
  side?: "outside" | "inside";
  /** Nominal size / specification (e.g. "90 mm round", "100x50 mm rect", "250 L electric"). */
  sizeSpec?: string;
  /** Optional supplier reference or catalogue code. */
  supplierReference?: string;
  /** Optional installer / design notes. */
  notes?: string;
};

export type ServicePointMeta = {
  type: ServicePointType;
  label: string;
  shortTag: string;
  defaultSizeSpec: string;
  defaultHeightMm: number;
  /** Physical mesh dimensions [widthAlongWallMm, depthOutMm, verticalHeightMm]. */
  meshMm: [number, number, number];
  colorHex: string;
  ifcClass: "IFCPIPESEGMENT" | "IFCELECTRICDISTRIBUTIONBOARD" | "IFCFLOWTERMINAL";
  ifcPredefinedType: string;
  unit: "m" | "no.";
  tradeKey: string;
};

export const SERVICE_POINT_CATALOG: Record<ServicePointType, ServicePointMeta> = {
  downpipe: {
    type: "downpipe",
    label: "Downpipe",
    shortTag: "DP",
    defaultSizeSpec: "90 mm round PVC/Colorbond",
    defaultHeightMm: 0,
    meshMm: [90, 90, 2700],
    colorHex: "#4f5b66",
    ifcClass: "IFCPIPESEGMENT",
    ifcPredefinedType: ".RIGIDSEGMENT.",
    unit: "m",
    tradeKey: "downpipes",
  },
  "stormwater-outlet": {
    type: "stormwater-outlet",
    label: "Stormwater / rainwater outlet",
    shortTag: "SW",
    defaultSizeSpec: "100 mm PVC pit / outlet",
    defaultHeightMm: 0,
    meshMm: [300, 300, 160],
    colorHex: "#3b6d8c",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "sewer_stormwater",
  },
  "garden-tap": {
    type: "garden-tap",
    label: "Garden tap",
    shortTag: "GT",
    defaultSizeSpec: "20 mm brass hose cock",
    defaultHeightMm: 600,
    meshMm: [110, 140, 140],
    colorHex: "#2e7d8f",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "garden_taps",
  },
  "meter-box": {
    type: "meter-box",
    label: "Electrical meter box",
    shortTag: "MB",
    defaultSizeSpec: "600 × 450 × 250 mm IP54",
    defaultHeightMm: 1400,
    meshMm: [450, 250, 600],
    colorHex: "#b07d32",
    ifcClass: "IFCELECTRICDISTRIBUTIONBOARD",
    ifcPredefinedType: ".DISTRIBUTIONBOARD.",
    unit: "no.",
    tradeKey: "meter_box",
  },
  switchboard: {
    type: "switchboard",
    label: "Main switchboard",
    shortTag: "SB",
    defaultSizeSpec: "24-pole flush distribution board",
    defaultHeightMm: 1500,
    meshMm: [420, 140, 520],
    colorHex: "#8c6228",
    ifcClass: "IFCELECTRICDISTRIBUTIONBOARD",
    ifcPredefinedType: ".SWITCHBOARD.",
    unit: "no.",
    tradeKey: "meter_box",
  },
  nbn: {
    type: "nbn",
    label: "NBN lead-in + NTD",
    shortTag: "NBN",
    defaultSizeSpec: "PCD + indoor NTD enclosure",
    defaultHeightMm: 1200,
    meshMm: [240, 110, 300],
    colorHex: "#2a6999",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "nbn",
  },
  "gas-meter": {
    type: "gas-meter",
    label: "Gas meter + regulator",
    shortTag: "GM",
    defaultSizeSpec: "Domestic gas meter + 2.75 kPa reg",
    defaultHeightMm: 900,
    meshMm: [340, 220, 360],
    colorHex: "#b88c24",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "gas",
  },
  "hot-water-unit": {
    type: "hot-water-unit",
    label: "Hot water unit",
    shortTag: "HWU",
    defaultSizeSpec: "250 L heat-pump / storage HWU",
    defaultHeightMm: 0,
    meshMm: [620, 620, 1650],
    colorHex: "#7b8a94",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "hot_water",
  },
  "ac-condenser": {
    type: "ac-condenser",
    label: "AC outdoor condenser",
    shortTag: "AC",
    defaultSizeSpec: "7.1 kW split / ducted condenser",
    defaultHeightMm: 0,
    meshMm: [900, 380, 820],
    colorHex: "#6f777c",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "ac_ventilation",
  },
  "solar-inverter": {
    type: "solar-inverter",
    label: "Solar inverter",
    shortTag: "INV",
    defaultSizeSpec: "5 kW hybrid inverter",
    defaultHeightMm: 1450,
    meshMm: [460, 180, 480],
    colorHex: "#49796b",
    ifcClass: "IFCELECTRICDISTRIBUTIONBOARD",
    ifcPredefinedType: ".DISTRIBUTIONBOARD.",
    unit: "no.",
    tradeKey: "solar",
  },
  "rainwater-tank": {
    type: "rainwater-tank",
    label: "Rainwater tank",
    shortTag: "RWT",
    defaultSizeSpec: "5,000 L slimline poly tank",
    defaultHeightMm: 0,
    meshMm: [2400, 950, 2100],
    colorHex: "#557a67",
    ifcClass: "IFCFLOWTERMINAL",
    ifcPredefinedType: ".USERDEFINED.",
    unit: "no.",
    tradeKey: "sewer_stormwater",
  },
};

export type ResolvedServicePoint = {
  sp: ServicePoint;
  meta: ServicePointMeta;
  /** World 2D plan position in mm [x, y]. */
  position: Point;
  /** Outward normal unit vector in plan [nx, ny]. */
  normal: Point;
  /** Direction along host edge [dx, dy]. */
  tangent: Point;
  /** Base elevation in mm (relative to datum 0). */
  baseZMm: number;
  /** Total height of mesh in mm (for downpipes: roof eave/plate drop length in mm). */
  meshHeightMm: number;
  /** Width along host wall/edge in mm. */
  widthMm: number;
  /** Depth projecting outward from host in mm. */
  depthMm: number;
  /** Host wall if wall-hosted. */
  wall?: Wall;
  /** Host roof if roof-edge-hosted. */
  roof?: Roof;
  /** Computed lineal length in metres (downpipes only, 0 otherwise). */
  downpipeLengthM: number;
};

function wallLength(w: Wall): number {
  return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
}

function wallThickness(w: Wall): number {
  return w.layers.reduce((s, l) => s + l.thickness, 0) || 150;
}

function buildingCentroid(p: ArchitectProject, levelId: string): Point {
  const ws = p.walls.filter((w) => w.levelId === levelId);
  if (!ws.length) return [0, 0];
  let sx = 0, sy = 0, n = 0;
  for (const w of ws) {
    sx += w.a[0] + w.b[0];
    sy += w.a[1] + w.b[1];
    n += 2;
  }
  return [sx / n, sy / n];
}

function outwardWallNormal(w: Wall, centroid: Point): Point {
  const len = wallLength(w) || 1;
  const dx = (w.b[0] - w.a[0]) / len;
  const dy = (w.b[1] - w.a[1]) / len;
  const n1: Point = [-dy, dx];
  const mid: Point = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
  const toMidX = mid[0] - centroid[0];
  const toMidY = mid[1] - centroid[1];
  return n1[0] * toMidX + n1[1] * toMidY >= 0 ? n1 : [dy, -dx];
}

/** Determine the exterior plate/eave height (mm) for a level's downpipe run. */
export function levelPlateHeightMm(p: ArchitectProject, levelId: string, roof?: Roof): number {
  const lv = p.levels.find((l) => l.id === levelId) ?? p.levels[0];
  if (roof && Number.isFinite(roof.offset) && roof.offset > 0) return roof.offset;
  const matchingRoof = p.roofs.find((r) => r.levelId === levelId);
  if (matchingRoof && Number.isFinite(matchingRoof.offset) && matchingRoof.offset > 0) return matchingRoof.offset;
  return lv?.height ?? 2700;
}

/** Resolve exact 2D/3D placement and dimensions for any service point. */
export function resolveServicePoint(p: ArchitectProject, sp: ServicePoint): ResolvedServicePoint {
  const meta = SERVICE_POINT_CATALOG[sp.type];
  const lv = p.levels.find((l) => l.id === sp.levelId) ?? p.levels[0];
  const levelElev = lv?.elevation ?? 0;
  const [wMm, dMm, defaultMeshH] = meta.meshMm;
  const centroid = buildingCentroid(p, sp.levelId);

  if (sp.hostKind === "wall" && sp.hostId) {
    const wall = p.walls.find((w) => w.id === sp.hostId);
    if (wall) {
      const len = wallLength(wall) || 1;
      const dx = (wall.b[0] - wall.a[0]) / len;
      const dy = (wall.b[1] - wall.a[1]) / len;
      const off = Math.max(0, Math.min(len, sp.offsetMm ?? len / 2));
      const outN = outwardWallNormal(wall, centroid);
      const sign = sp.side === "inside" ? -1 : 1;
      const normal: Point = [outN[0] * sign, outN[1] * sign];
      const pushOut = wallThickness(wall) / 2 + dMm / 2 + 12;
      const position: Point = [
        wall.a[0] + dx * off + normal[0] * pushOut,
        wall.a[1] + dy * off + normal[1] * pushOut,
      ];
      const plateH = sp.type === "downpipe"
        ? (sp.heightMm > 0 ? sp.heightMm : levelPlateHeightMm(p, wall.levelId))
        : defaultMeshH;
      const baseZMm = sp.type === "downpipe" ? levelElev : levelElev + Math.max(0, sp.heightMm);
      return {
        sp,
        meta,
        position,
        normal,
        tangent: [dx, dy],
        baseZMm,
        meshHeightMm: plateH,
        widthMm: wMm,
        depthMm: dMm,
        wall,
        downpipeLengthM: sp.type === "downpipe" ? plateH / 1000 : 0,
      };
    }
  }

  if (sp.hostKind === "roof-edge" && sp.hostId) {
    const roof = p.roofs.find((r) => r.id === sp.hostId);
    if (roof && roof.points.length >= 3) {
      const idx = Math.max(0, Math.min(roof.points.length - 1, sp.edgeIndex ?? 0));
      const a = roof.points[idx];
      const b = roof.points[(idx + 1) % roof.points.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const dx = (b[0] - a[0]) / len;
      const dy = (b[1] - a[1]) / len;
      // Outward normal from roof polygon centroid
      const rCx = roof.points.reduce((s, q) => s + q[0], 0) / roof.points.length;
      const rCy = roof.points.reduce((s, q) => s + q[1], 0) / roof.points.length;
      const midX = (a[0] + b[0]) / 2;
      const midY = (a[1] + b[1]) / 2;
      const nA: Point = [-dy, dx];
      const normal: Point = nA[0] * (midX - rCx) + nA[1] * (midY - rCy) >= 0 ? nA : [dy, -dx];
      const off = Math.max(0, Math.min(len, sp.offsetMm ?? 250));
      // Place downpipe tight to the exterior wall face (eaves overhang offset ~120 mm from wall line)
      const position: Point = [
        a[0] + dx * off + normal[0] * 140,
        a[1] + dy * off + normal[1] * 140,
      ];
      const roofLv = p.levels.find((l) => l.id === roof.levelId) ?? lv;
      const lowestElev = Math.min(...p.levels.map((l) => l.elevation));
      const topElev = (roofLv?.elevation ?? levelElev) + roof.offset;
      const plateDrop = sp.heightMm > 0 ? sp.heightMm : Math.max(1200, topElev - lowestElev);
      return {
        sp,
        meta,
        position,
        normal,
        tangent: [dx, dy],
        baseZMm: sp.type === "downpipe" ? lowestElev : levelElev + Math.max(0, sp.heightMm),
        meshHeightMm: sp.type === "downpipe" ? plateDrop : defaultMeshH,
        widthMm: wMm,
        depthMm: dMm,
        roof,
        downpipeLengthM: sp.type === "downpipe" ? plateDrop / 1000 : 0,
      };
    }
  }

  const pt = sp.point ?? [0, 0];
  const plateH = sp.type === "downpipe"
    ? (sp.heightMm > 0 ? sp.heightMm : levelPlateHeightMm(p, sp.levelId))
    : defaultMeshH;
  return {
    sp,
    meta,
    position: pt,
    normal: [0, 1],
    tangent: [1, 0],
    baseZMm: sp.type === "downpipe" ? levelElev : levelElev + Math.max(0, sp.heightMm),
    meshHeightMm: plateH,
    widthMm: wMm,
    depthMm: dMm,
    downpipeLengthM: sp.type === "downpipe" ? plateH / 1000 : 0,
  };
}

export type ServiceClashFinding = {
  id: string;
  kind: "opening-clash" | "door-swing-clash" | "gutter-without-downpipe" | "footing-clash";
  severity: "warning" | "error";
  servicePointId?: string;
  otherElementId?: string;
  message: string;
};

/**
 * Check service points against wall openings (windows/doors/swings) AND flag any roof gutter
 * edges with zero downpipes (referencing AS/NZS 3500.3:2021 Australia; advisory aid only, does not verify compliance).
 */
export function checkServicePoints(p: ArchitectProject): ServiceClashFinding[] {
  const findings: ServiceClashFinding[] = [];
  const servicePoints = p.servicePoints ?? [];
  const resolved = servicePoints.map((sp) => resolveServicePoint(p, sp));

  // 1. Clash checks: wall-hosted service points vs windows & doors on the same host wall
  for (const r of resolved) {
    if (r.sp.hostKind !== "wall" || !r.wall) continue;
    const w = r.wall;
    const spCenter = r.sp.offsetMm ?? wallLength(w) / 2;
    const spHalfW = r.widthMm / 2;
    const spStart = spCenter - spHalfW;
    const spEnd = spCenter + spHalfW;
    const hostOpenings = p.openings.filter((o) => o.wallId === w.id && o.kind !== "void");
    for (const o of hostOpenings) {
      const oStart = o.offset - o.width / 2;
      const oEnd = o.offset + o.width / 2;
      if (o.kind === "window") {
        // Not under a window or overlapping window span (100 mm clear margin)
        if (spEnd > oStart - 100 && spStart < oEnd + 100) {
          findings.push({
            id: `sp-clash:${r.sp.id}:${o.id}`,
            kind: "opening-clash",
            severity: "error",
            servicePointId: r.sp.id,
            otherElementId: o.id,
            message: `${r.sp.name} (${r.sp.tag}) clashes with Window ${o.tag} on ${w.name} — do not place service fixtures under or across window openings.`,
          });
        }
      } else if (o.kind === "door") {
        // Not across door opening or within 150 mm of door leaf swing zone
        if (spEnd > oStart - 150 && spStart < oEnd + 150) {
          findings.push({
            id: `sp-clash:${r.sp.id}:${o.id}`,
            kind: "door-swing-clash",
            severity: "error",
            servicePointId: r.sp.id,
            otherElementId: o.id,
            message: `${r.sp.name} (${r.sp.tag}) clashes with Door ${o.tag} opening/swing zone on ${w.name} — relocate clear of doorway.`,
          });
        }
      }
    }
  }

  // 2. Gutter runs without downpipes (every non-gable roof edge with gutter enabled)
  const downpipes = resolved.filter((r) => r.sp.type === "downpipe");
  for (const roof of p.roofs) {
    if (roof.gutterEnabled === false) continue;
    const pts = roof.points;
    for (let i = 0; i < pts.length; i++) {
      const edge = roof.edges[i];
      if (edge?.gable) continue;
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const edgeLenMm = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (edgeLenMm < 500) continue;
      // Check whether any downpipe either explicitly hosts this roof edge OR sits within 900 mm of this edge segment
      const hasDp = downpipes.some((dp) => {
        if (dp.sp.hostKind === "roof-edge" && dp.sp.hostId === roof.id && dp.sp.edgeIndex === i) return true;
        // Distance from dp.position to edge segment [a, b]
        const vx = b[0] - a[0], vy = b[1] - a[1];
        const l2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((dp.position[0] - a[0]) * vx + (dp.position[1] - a[1]) * vy) / l2));
        const px = a[0] + t * vx, py = a[1] + t * vy;
        return Math.hypot(dp.position[0] - px, dp.position[1] - py) <= 900;
      });
      if (!hasDp) {
        findings.push({
          id: `gutter-no-dp:${roof.id}:${i}`,
          kind: "gutter-without-downpipe",
          severity: "warning",
          otherElementId: roof.id,
          message: `${roof.name} gutter edge ${i + 1} (${(edgeLenMm / 1000).toFixed(2)} m) has no downpipe — confirm catchment and local rainfall sizing under AS/NZS 3500.3:2021 (Australia; reference aid only, does not verify compliance).`,
        });
      }
    }
  }

  // 3. Clash checks: ground/sub-slab service points vs structural footings & bored piers
  const activeFootings = (p.footings ?? []).filter((f) => f.lifecycle?.status !== "demolished");
  if (activeFootings.length > 0) {
    for (const r of resolved) {
      // Only check ground-mounted or low-mounted fixtures (<= 300 mm above level FFL) against footing envelopes
      if (r.sp.heightMm > 300 && r.sp.type !== "downpipe" && r.sp.type !== "stormwater-outlet") continue;
      const [sx, sy] = r.position;
      const spRadius = Math.max(r.widthMm, r.depthMm) / 2;
      const isExteriorSurfaceMount =
        (r.sp.hostKind === "wall" && r.sp.side !== "inside") || r.sp.hostKind === "roof-edge";
      for (const f of activeFootings) {
        if (f.levelId !== r.sp.levelId) continue;
        // Exterior wall- or eave-mounted surface fixtures (downpipes, HWU, AC condensers) sit
        // outside the wall face above FFL/apron rather than penetrating the perimeter slab edge beam.
        // Still check them strictly against bored piers, pad footings, and strip footings, and still
        // check sub-ground pits (stormwater-outlet) and free-standing fixtures against every footing.
        if (isExteriorSurfaceMount && f.kind === "edge-beam" && r.sp.type !== "stormwater-outlet") {
          continue;
        }
        let overlaps = false;
        if (f.center) {
          const fRadius = Math.max(f.widthMm, f.depthMm) / 2;
          overlaps = Math.hypot(sx - f.center[0], sy - f.center[1]) < spRadius + fRadius - 10;
        } else if (f.a && f.b) {
          const vx = f.b[0] - f.a[0], vy = f.b[1] - f.a[1];
          const l2 = vx * vx + vy * vy || 1;
          const t = Math.max(0, Math.min(1, ((sx - f.a[0]) * vx + (sy - f.a[1]) * vy) / l2));
          const px = f.a[0] + t * vx, py = f.a[1] + t * vy;
          overlaps = Math.hypot(sx - px, sy - py) < spRadius + f.widthMm / 2 - 10;
        }
        if (overlaps) {
          findings.push({
            id: `footing-clash:${r.sp.id}:${f.id}`,
            kind: "footing-clash",
            severity: "error",
            servicePointId: r.sp.id,
            otherElementId: f.id,
            message: `${r.sp.tag} (${r.sp.name}) overlaps structural footing ${f.tag} (${f.name}). Relocate service penetration or coordinate sleeve with RPEQ structural engineer.`,
          });
        }
      }
    }
  }

  return findings;
}

export type ServiceTakeoffLine = {
  type: ServicePointType;
  label: string;
  count: number;
  unit: "m" | "no.";
  totalQuantity: number;
  downpipeTotalM: number;
  tags: string[];
  sizeSpec: string;
};

/** Summarise all service points for takeoff & Materials & cost (counts + downpipe total metres). */
export function servicePointTakeoff(p: ArchitectProject): ServiceTakeoffLine[] {
  const byType = new Map<ServicePointType, ResolvedServicePoint[]>();
  for (const sp of p.servicePoints ?? []) {
    const arr = byType.get(sp.type) ?? [];
    arr.push(resolveServicePoint(p, sp));
    byType.set(sp.type, arr);
  }
  const out: ServiceTakeoffLine[] = [];
  for (const type of SERVICE_POINT_TYPES) {
    const items = byType.get(type);
    if (!items || !items.length) continue;
    const meta = SERVICE_POINT_CATALOG[type];
    const downpipeTotalM = items.reduce((s, r) => s + r.downpipeLengthM, 0);
    out.push({
      type,
      label: meta.label,
      count: items.length,
      unit: meta.unit,
      totalQuantity: meta.unit === "m" ? Number(downpipeTotalM.toFixed(2)) : items.length,
      downpipeTotalM: Number(downpipeTotalM.toFixed(2)),
      tags: items.map((r) => r.sp.tag),
      sizeSpec: items[0].sp.sizeSpec || meta.defaultSizeSpec,
    });
  }
  return out;
}

/** Find a horizontal offset along a wall clear of every hosted opening (for clash-free services kit placement). */
function findClearWallOffset(
  wall: Wall,
  openings: readonly Opening[],
  fixtureWidthMm: number,
  preferredFraction: number,
): number | null {
  const len = wallLength(wall);
  const margin = fixtureWidthMm / 2 + 250;
  if (len < margin * 2) return null;
  const hostOpenings = openings.filter((o) => o.wallId === wall.id && o.kind !== "void");
  const isClear = (off: number) => {
    if (off < margin || off > len - margin) return false;
    const s0 = off - fixtureWidthMm / 2 - 180;
    const s1 = off + fixtureWidthMm / 2 + 180;
    return hostOpenings.every((o) => s1 <= o.offset - o.width / 2 || s0 >= o.offset + o.width / 2);
  };
  const pref = Math.max(margin, Math.min(len - margin, len * preferredFraction));
  if (isClear(pref)) return Math.round(pref);
  // Scan wall in 150 mm steps to find the closest clear slot
  let best: number | null = null;
  let bestDist = Infinity;
  for (let x = margin; x <= len - margin; x += 150) {
    if (isClear(x) && Math.abs(x - pref) < bestDist) {
      best = Math.round(x);
      bestDist = Math.abs(x - pref);
    }
  }
  return best;
}

/**
 * Build a complete, clash-free residential v0.2 services kit for any house template / design:
 * - Downpipes at every non-gable roof edge corner (exact plate-height run)
 * - 2 garden taps (front/side + rear)
 * - Electrical meter box near entry
 * - NBN lead-in + NTD
 * - Gas meter + regulator (optional, default true)
 * - Hot water unit
 * - AC outdoor condenser
 */
export function buildHouseServicesKit(
  p: ArchitectProject,
  options: { includeGas?: boolean; makeId?: () => string } = {},
): ServicePoint[] {
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const includeGas = options.includeGas !== false;
  const ground = [...p.levels].sort((a, b) => a.elevation - b.elevation)[0];
  if (!ground) return [];

  const points: ServicePoint[] = [];
  const groundWalls = p.walls.filter((w) => w.levelId === ground.id);
  const xs = groundWalls.flatMap((w) => [w.a[0], w.b[0]]);
  const ys = groundWalls.flatMap((w) => [w.a[1], w.b[1]]);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 12000;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 10000;

  // Identify exterior perimeter walls (north=minY, south=maxY, west=minX, east=maxX)
  const isNear = (v: number, target: number) => Math.abs(v - target) < 350;
  const extWalls = groundWalls.filter(
    (w) =>
      (isNear(w.a[1], minY) && isNear(w.b[1], minY)) ||
      (isNear(w.a[1], maxY) && isNear(w.b[1], maxY)) ||
      (isNear(w.a[0], minX) && isNear(w.b[0], minX)) ||
      (isNear(w.a[0], maxX) && isNear(w.b[0], maxX)),
  );
  const candidateWalls = extWalls.length ? extWalls : groundWalls;

  // 1. Downpipes on every non-gable roof edge (runs from roof plate height to ground)
  let dpNum = 1;
  for (const roof of p.roofs) {
    if (roof.gutterEnabled === false) continue;
    const roofLv = p.levels.find((l) => l.id === roof.levelId) ?? ground;
    const dropMm = Math.max(1200, (roofLv.elevation - ground.elevation) + roof.offset);
    for (let i = 0; i < roof.points.length; i++) {
      if (roof.edges[i]?.gable) continue;
      const a = roof.points[i];
      const b = roof.points[(i + 1) % roof.points.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 500) continue;
      points.push({
        id: makeId(),
        revision: 1,
        levelId: ground.id,
        type: "downpipe",
        tag: `DP${dpNum}`,
        name: `Downpipe DP${dpNum}`,
        hostKind: "roof-edge",
        hostId: roof.id,
        edgeIndex: i,
        offsetMm: Math.min(400, Math.round(len * 0.15)),
        heightMm: Math.round(dropMm),
        sizeSpec: SERVICE_POINT_CATALOG.downpipe.defaultSizeSpec,
        notes: "Suggested position; confirm catchment & local rainfall sizing under AS/NZS 3500.3:2021 (Australia).",
      });
      dpNum++;
    }
  }

  // Helper to place a wall-hosted service fixture on a clear wall segment with zero collisions
  const usedSlots: Array<{ wallId: string; start: number; end: number }> = [];
  const placeOnWall = (
    type: ServicePointType,
    tag: string,
    name: string,
    preferredWallList: Wall[],
    preferredFraction: number,
  ) => {
    const meta = SERVICE_POINT_CATALOG[type];
    const fw = meta.meshMm[0];
    const order = [...preferredWallList, ...candidateWalls.filter((w) => !preferredWallList.includes(w))];
    for (const w of order) {
      const virtualOpenings: Opening[] = [
        ...p.openings,
        ...usedSlots
          .filter((u) => u.wallId === w.id)
          .map((u, idx) => ({
            id: `used-${idx}`,
            revision: 1,
            wallId: w.id,
            kind: "window" as const,
            tag: "USED",
            offset: (u.start + u.end) / 2,
            width: u.end - u.start,
            height: 2000,
            sill: 0,
            hinge: "left" as const,
            swing: "in" as const,
          })),
      ];
      const off = findClearWallOffset(w, virtualOpenings, fw, preferredFraction);
      if (off !== null) {
        usedSlots.push({ wallId: w.id, start: off - fw / 2 - 120, end: off + fw / 2 + 120 });
        points.push({
          id: makeId(),
          revision: 1,
          levelId: ground.id,
          type,
          tag,
          name,
          hostKind: "wall",
          hostId: w.id,
          offsetMm: off,
          heightMm: meta.defaultHeightMm,
          side: "outside",
          sizeSpec: meta.defaultSizeSpec,
        });
        return;
      }
    }
    // Fallback free placement just outside wall perimeter if every wall is solid glass
    points.push({
      id: makeId(),
      revision: 1,
      levelId: ground.id,
      type,
      tag,
      name,
      hostKind: "free",
      point: [minX - 400, minY + points.length * 900],
      heightMm: meta.defaultHeightMm,
      sizeSpec: meta.defaultSizeSpec,
    });
  };

  const sideWalls = candidateWalls.filter(
    (w) => (isNear(w.a[0], minX) && isNear(w.b[0], minX)) || (isNear(w.a[0], maxX) && isNear(w.b[0], maxX)),
  );
  const frontWalls = candidateWalls.filter((w) => isNear(w.a[1], maxY) && isNear(w.b[1], maxY));
  const rearWalls = candidateWalls.filter((w) => isNear(w.a[1], minY) && isNear(w.b[1], minY));

  placeOnWall("meter-box", "MB1", "Electrical meter box", [...sideWalls, ...frontWalls], 0.18);
  placeOnWall("nbn", "NBN1", "NBN lead-in + NTD", [...sideWalls, ...frontWalls], 0.30);
  if (includeGas) {
    placeOnWall("gas-meter", "GM1", "Gas meter + regulator", sideWalls, 0.48);
  }
  placeOnWall("hot-water-unit", "HWU1", "Hot water unit", [...sideWalls, ...rearWalls], 0.68);
  placeOnWall("ac-condenser", "AC1", "AC outdoor condenser", [...sideWalls, ...rearWalls], 0.84);
  placeOnWall("garden-tap", "GT1", "Front garden tap", [...frontWalls, ...sideWalls], 0.12);
  placeOnWall("garden-tap", "GT2", "Rear garden tap", [...rearWalls, ...sideWalls], 0.82);

  return points;
}
