import type { ArchitectProject, Point } from "./model.ts";
import { elevatorFootprint, elevatorVerticalExtent, isFireIsolatedStair, stairFootprint } from "./geometry.ts";
import { resolveServicePoint, type ResolvedServicePoint, type ServicePoint } from "./servicePoints.ts";
import {
  batchProjectSchema,
  routingSpecSchema,
  serviceRoutingBody,
  type BatchProjectSpec,
  type BatchZoneSpec,
  type RoutingSpec,
} from "./serviceRouting.ts";

const SAFE_MM = 9_500_000;
const DEFAULT_CLEARANCE_MM = 50;
const DEFAULT_BEND_COST_MM = 100;
const MAX_SEEDED_SERVICES = 32;

type XYZ = [number, number, number];
type Box = [XYZ, XYZ];

export type ServiceSeedOptions = {
  clearance?: number;
  bendCost?: number;
  maxServices?: number;
  /** Optional level ID to scope single-zone multi-trade seeding on multi-storey buildings. */
  levelId?: string;
};

export type MultiStoreyBatchSeedResult = {
  batch: BatchProjectSpec;
  zoneCount: number;
  totalServiceCount: number;
  truncatedLevels: number;
  summary: string;
};

export type ServiceSeedResult = {
  spec: RoutingSpec;
  servicePointCount: number;
  seededRouteCount: number;
  truncatedCount: number;
  usedFallback: boolean;
  summary: string;
};

function finiteOr(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clampMm(value: number): number {
  const n = finiteOr(value, 0);
  return Math.round(Math.max(-SAFE_MM, Math.min(SAFE_MM, n)));
}

function clampPoint(point: readonly [number, number, number]): XYZ {
  return [clampMm(point[0]), clampMm(point[1]), clampMm(point[2])];
}

function boxGap(a: Box, b: Box): number {
  let gap = -Infinity;
  for (let k = 0; k < 3; k++) {
    const axisGap = Math.max(a[0][k] - b[1][k], b[0][k] - a[1][k]);
    if (axisGap > gap) gap = axisGap;
  }
  return gap;
}

function terminalBox(point: XYZ, half: XYZ): Box {
  return [
    [point[0] - half[0], point[1] - half[1], point[2] - half[2]],
    [point[0] + half[0], point[1] + half[1], point[2] + half[2]],
  ];
}

function sanitizeRouteId(preferred: string, usedIds: Set<string>, fallbackPrefix: string): string {
  let clean = preferred.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean || !/^[a-zA-Z]/.test(clean)) {
    clean = `${fallbackPrefix}${clean}`.replace(/[^a-zA-Z0-9_-]/g, "");
  }
  if (!clean || !/^[a-zA-Z]/.test(clean)) {
    clean = fallbackPrefix;
  }
  if (/^xr-/i.test(clean)) {
    clean = `SV-${clean.slice(3)}`;
  }
  const base = clean.slice(0, 20);
  if (!usedIds.has(base.toUpperCase())) {
    usedIds.add(base.toUpperCase());
    return base;
  }
  for (let suffix = 2; suffix <= 999; suffix++) {
    const tag = `-${suffix}`;
    const candidate = `${base.slice(0, 20 - tag.length)}${tag}`;
    if (!usedIds.has(candidate.toUpperCase())) {
      usedIds.add(candidate.toUpperCase());
      return candidate;
    }
  }
  const emergency = `${fallbackPrefix.slice(0, 14)}-${usedIds.size + 1}`.slice(0, 20);
  usedIds.add(emergency.toUpperCase());
  return emergency;
}

function resolveSafePoint(project: ArchitectProject, sp: ServicePoint): ResolvedServicePoint | null {
  try {
    const sanitized: ServicePoint = {
      ...sp,
      heightMm: Math.max(0, finiteOr(sp.heightMm, 0)),
      ...(sp.offsetMm !== undefined ? { offsetMm: Math.max(0, finiteOr(sp.offsetMm, 0)) } : {}),
      ...(sp.point !== undefined ? { point: [finiteOr(sp.point[0], 0), finiteOr(sp.point[1], 0)] } : {}),
    };
    const resolved = resolveServicePoint(project, sanitized);
    return {
      ...resolved,
      position: [finiteOr(resolved.position[0], 0), finiteOr(resolved.position[1], 0)],
      normal: [finiteOr(resolved.normal[0], 0), finiteOr(resolved.normal[1], 1)],
      tangent: [finiteOr(resolved.tangent[0], 1), finiteOr(resolved.tangent[1], 0)],
      baseZMm: finiteOr(resolved.baseZMm, 0),
      meshHeightMm: Math.max(0, finiteOr(resolved.meshHeightMm, 0)),
    };
  } catch {
    return null;
  }
}

function collectObstacleBoxes(project: ArchitectProject): Box[] {
  const levels = new Map(project.levels.map((l) => [l.id, finiteOr(l.elevation, 0)]));
  const boxes: Box[] = [];
  const pushBox = (lo: XYZ, hi: XYZ) => {
    const a = clampPoint(lo);
    const b = clampPoint(hi);
    if (a[0] < b[0] && a[1] < b[1] && a[2] < b[2]) boxes.push([a, b]);
  };

  for (const wall of project.walls) {
    const z = levels.get(wall.levelId) ?? 0;
    const thickness = wall.layers.reduce((sum, layer) => sum + finiteOr(layer.thickness, 0), 0) || 150;
    const half = thickness / 2;
    const minX = Math.min(finiteOr(wall.a[0]), finiteOr(wall.b[0])) - half;
    const maxX = Math.max(finiteOr(wall.a[0]), finiteOr(wall.b[0])) + half;
    const minY = Math.min(finiteOr(wall.a[1]), finiteOr(wall.b[1])) - half;
    const maxY = Math.max(finiteOr(wall.a[1]), finiteOr(wall.b[1])) + half;
    pushBox([minX, minY, z], [maxX, maxY, z + Math.max(1, finiteOr(wall.height, 2700))]);
  }

  for (const col of project.columns ?? []) {
    const z = levels.get(col.levelId) ?? 0;
    const rx = Math.max(1, finiteOr(col.widthMm, 200)) / 2;
    const ry = Math.max(1, finiteOr(col.depthMm, 200)) / 2;
    const cx = finiteOr(col.center[0]);
    const cy = finiteOr(col.center[1]);
    pushBox([cx - rx, cy - ry, z], [cx + rx, cy + ry, z + Math.max(1, finiteOr(col.heightMm, 2700))]);
  }

  for (const beam of project.beams ?? []) {
    const z = levels.get(beam.levelId) ?? 0;
    const rx = Math.max(1, finiteOr(beam.widthMm, 200)) / 2;
    const ref = z + finiteOr(beam.elevationMm, 2400);
    const depth = Math.max(1, finiteOr(beam.depthMm, 300));
    const minX = Math.min(finiteOr(beam.a[0]), finiteOr(beam.b[0])) - rx;
    const maxX = Math.max(finiteOr(beam.a[0]), finiteOr(beam.b[0])) + rx;
    const minY = Math.min(finiteOr(beam.a[1]), finiteOr(beam.b[1])) - rx;
    const maxY = Math.max(finiteOr(beam.a[1]), finiteOr(beam.b[1])) + rx;
    pushBox([minX, minY, ref - depth], [maxX, maxY, ref + depth]);
  }

  for (const slab of project.slabs) {
    if (!slab.points.length) continue;
    const z = levels.get(slab.levelId) ?? 0;
    const xs = slab.points.map((p) => finiteOr(p[0]));
    const ys = slab.points.map((p) => finiteOr(p[1]));
    const elevs = [finiteOr(slab.offset), ...(slab.vertexElevationsMm ?? []).map((v) => finiteOr(v))];
    const low = z + Math.min(...elevs) - Math.max(1, finiteOr(slab.thickness, 100)) - Math.max(0, finiteOr(slab.edgeThickeningMm, 0));
    const high = z + Math.max(...elevs);
    pushBox([Math.min(...xs), Math.min(...ys), low], [Math.max(...xs), Math.max(...ys), high]);
  }

  for (const footing of project.footings ?? []) {
    if (footing.lifecycle?.status === "demolished") continue;
    const box = footingToBox(footing, levels.get(footing.levelId) ?? 0);
    if (box) boxes.push(box);
  }

  for (const truss of project.trusses ?? []) {
    if (truss.lifecycle?.status === "demolished") continue;
    const box = trussToBox(truss, levels.get(truss.levelId) ?? 0);
    if (box) boxes.push(box);
  }

  for (const el of project.elevators ?? []) {
    if (el.lifecycle?.status === "demolished") continue;
    const box = elevatorToBox(project, el);
    if (box) boxes.push(box);
  }

  for (const st of project.stairs ?? []) {
    if (st.lifecycle?.status === "demolished" || !isFireIsolatedStair(st)) continue;
    const box = fireStairToBox(st, levels.get(st.levelId) ?? 0);
    if (box) boxes.push(box);
  }

  return boxes;
}

function elevatorToBox(
  project: ArchitectProject,
  el: NonNullable<ArchitectProject["elevators"]>[number],
): Box | null {
  const fp = elevatorFootprint(el, 0);
  const ext = elevatorVerticalExtent(project, el);
  const xs = fp.map((p) => finiteOr(p[0]));
  const ys = fp.map((p) => finiteOr(p[1]));
  const a = clampPoint([Math.min(...xs), Math.min(...ys), ext.pitBottomMm]);
  const b = clampPoint([Math.max(...xs), Math.max(...ys), ext.overrunTopMm]);
  return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
}

function fireStairToBox(
  st: NonNullable<ArchitectProject["stairs"]>[number],
  levelZ: number,
): Box | null {
  const fp = stairFootprint(st);
  const xs = fp.map((p) => finiteOr(p[0]));
  const ys = fp.map((p) => finiteOr(p[1]));
  const a = clampPoint([Math.min(...xs), Math.min(...ys), levelZ]);
  const b = clampPoint([Math.max(...xs), Math.max(...ys), levelZ + Math.max(2400, finiteOr(st.riseMm, 3000))]);
  return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
}

function footingToBox(
  footing: NonNullable<ArchitectProject["footings"]>[number],
  levelZ: number,
): Box | null {
  const depthDown = Math.max(50, finiteOr(footing.heightMm, 600));
  const w = Math.max(50, finiteOr(footing.widthMm, 450));
  const d = Math.max(50, finiteOr(footing.depthMm, w));
  if (footing.center) {
    const cx = finiteOr(footing.center[0]);
    const cy = finiteOr(footing.center[1]);
    const a = clampPoint([cx - w / 2, cy - d / 2, levelZ - depthDown]);
    const b = clampPoint([cx + w / 2, cy + d / 2, levelZ]);
    return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
  }
  if (footing.a && footing.b) {
    const half = w / 2;
    const minX = Math.min(finiteOr(footing.a[0]), finiteOr(footing.b[0])) - half;
    const maxX = Math.max(finiteOr(footing.a[0]), finiteOr(footing.b[0])) + half;
    const minY = Math.min(finiteOr(footing.a[1]), finiteOr(footing.b[1])) - half;
    const maxY = Math.max(finiteOr(footing.a[1]), finiteOr(footing.b[1])) + half;
    const a = clampPoint([minX, minY, levelZ - depthDown]);
    const b = clampPoint([maxX, maxY, levelZ]);
    return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
  }
  return null;
}

function trussToBox(
  truss: NonNullable<ArchitectProject["trusses"]>[number],
  levelZ: number,
): Box | null {
  const ax = finiteOr(truss.a[0]);
  const ay = finiteOr(truss.a[1]);
  const bx = finiteOr(truss.b[0]);
  const by = finiteOr(truss.b[1]);
  const span = Math.hypot(bx - ax, by - ay);
  const pitchRad = (Math.max(1, Math.min(60, finiteOr(truss.pitchDeg, 22.5))) * Math.PI) / 180;
  const rise = Math.max(250, (span / 2) * Math.tan(pitchRad));
  const baseZ = levelZ + finiteOr(truss.elevationMm, 2700);
  const halfThick = 45;
  const a = clampPoint([Math.min(ax, bx) - halfThick, Math.min(ay, by) - halfThick, baseZ]);
  const b = clampPoint([Math.max(ax, bx) + halfThick, Math.max(ay, by) + halfThick, baseZ + rise]);
  return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
}

function servicePointToBox(r: ResolvedServicePoint): Box | null {
  const hw = Math.max(50, finiteOr(r.widthMm, 300) / 2);
  const hd = Math.max(50, finiteOr(r.depthMm, 250) / 2);
  const h = Math.max(100, finiteOr(r.meshHeightMm, 400));
  const cx = finiteOr(r.position[0]);
  const cy = finiteOr(r.position[1]);
  const z0 = finiteOr(r.baseZMm, 0);
  const a = clampPoint([cx - hw, cy - hd, z0]);
  const b = clampPoint([cx + hw, cy + hd, z0 + h]);
  return a[0] < b[0] && a[1] < b[1] && a[2] < b[2] ? [a, b] : null;
}

/**
 * Collects structural footings, roof trusses, and major equipment service points as named routing
 * obstacles inside `bounds` (excluding any box that would clip a route's own terminal clearance box).
 */
function collectNamedRoutingObstacles(
  project: ArchitectProject,
  resolved: readonly ResolvedServicePoint[],
  bounds: Box,
  occupiedTerminals: readonly Box[],
  clearance: number,
  usedIds: Set<string>,
): RoutingSpec["obstacles"] {
  const levels = new Map(project.levels.map((l) => [l.id, finiteOr(l.elevation, 0)]));
  const out: RoutingSpec["obstacles"] = [];
  const MAX_OBSTACLES = 256;

  const tryAdd = (preferredId: string, prefix: string, rawBox: Box | null) => {
    if (!rawBox || out.length >= MAX_OBSTACLES) return;
    const lo: XYZ = [
      Math.max(bounds[0][0], rawBox[0][0]),
      Math.max(bounds[0][1], rawBox[0][1]),
      Math.max(bounds[0][2], rawBox[0][2]),
    ];
    const hi: XYZ = [
      Math.min(bounds[1][0], rawBox[1][0]),
      Math.min(bounds[1][1], rawBox[1][1]),
      Math.min(bounds[1][2], rawBox[1][2]),
    ];
    if (!(lo[0] < hi[0] && lo[1] < hi[1] && lo[2] < hi[2])) return;
    const clipped: Box = [lo, hi];
    for (const term of occupiedTerminals) {
      if (boxGap(clipped, term) < clearance) return;
    }
    out.push({ id: sanitizeRouteId(preferredId, usedIds, prefix), box: clipped });
  };

  for (const footing of project.footings ?? []) {
    if (footing.lifecycle?.status === "demolished") continue;
    tryAdd(`FTG-${footing.tag || footing.id}`, "FTG-", footingToBox(footing, levels.get(footing.levelId) ?? 0));
  }
  for (const truss of project.trusses ?? []) {
    if (truss.lifecycle?.status === "demolished") continue;
    tryAdd(`TRS-${truss.tag || truss.id}`, "TRS-", trussToBox(truss, levels.get(truss.levelId) ?? 0));
  }
  for (const el of project.elevators ?? []) {
    if (el.lifecycle?.status === "demolished") continue;
    tryAdd(`LIFT-${el.tag || el.id}`, "LIFT-", elevatorToBox(project, el));
  }
  for (const st of project.stairs ?? []) {
    if (st.lifecycle?.status === "demolished" || !isFireIsolatedStair(st)) continue;
    tryAdd(`FST-${st.id.slice(0, 6)}`, "FST-", fireStairToBox(st, levels.get(st.levelId) ?? 0));
  }
  const equipmentTypes = new Set<ServicePoint["type"]>([
    "rainwater-tank",
    "hot-water-unit",
    "ac-condenser",
    "meter-box",
    "switchboard",
    "solar-inverter",
    "gas-meter",
  ]);
  for (const r of resolved) {
    if (!equipmentTypes.has(r.sp.type)) continue;
    tryAdd(`EQ-${r.sp.tag || r.sp.id}`, "EQ-", servicePointToBox(r));
  }
  return out;
}

function computeBuildingAndBounds(project: ArchitectProject, resolved: readonly ResolvedServicePoint[]): {
  building: Box;
  bounds: Box;
  groundZ: number;
  ceilingZ: number;
} {
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const levels = new Map(project.levels.map((l) => [l.id, l]));

  const pushXY = (p: Point) => {
    if (Number.isFinite(p[0])) xs.push(p[0]);
    if (Number.isFinite(p[1])) ys.push(p[1]);
  };

  for (const l of project.levels) {
    const elev = finiteOr(l.elevation, 0);
    const height = Math.max(2000, finiteOr(l.height, 2700));
    zs.push(elev, elev + height);
  }
  for (const w of project.walls) {
    pushXY(w.a);
    pushXY(w.b);
    const elev = finiteOr(levels.get(w.levelId)?.elevation, 0);
    zs.push(elev, elev + finiteOr(w.height, 2700));
  }
  for (const s of project.slabs) {
    for (const p of s.points) pushXY(p);
    const elev = finiteOr(levels.get(s.levelId)?.elevation, 0);
    zs.push(elev + finiteOr(s.offset) - finiteOr(s.thickness, 100) - finiteOr(s.edgeThickeningMm, 0));
  }
  for (const r of project.roofs) {
    for (const p of r.points) pushXY(p);
    const elev = finiteOr(levels.get(r.levelId)?.elevation, 0);
    zs.push(elev + finiteOr(r.offset, 2700));
  }
  for (const c of project.columns ?? []) {
    pushXY(c.center);
  }
  for (const b of project.beams ?? []) {
    pushXY(b.a);
    pushXY(b.b);
  }
  for (const r of resolved) {
    pushXY(r.position);
    zs.push(r.baseZMm, r.baseZMm + r.meshHeightMm);
  }

  const rawMinX = xs.length ? Math.min(...xs) : 0;
  const rawMaxX = xs.length ? Math.max(...xs) : 12000;
  const rawMinY = ys.length ? Math.min(...ys) : 0;
  const rawMaxY = ys.length ? Math.max(...ys) : 8000;
  const rawMinZ = zs.length ? Math.min(...zs) : 0;
  const rawMaxZ = zs.length ? Math.max(...zs) : 2700;

  const building: Box = [
    clampPoint([rawMinX, rawMinY, rawMinZ]),
    clampPoint([
      Math.max(rawMinX + 2000, rawMaxX),
      Math.max(rawMinY + 2000, rawMaxY),
      Math.max(rawMinZ + 2400, rawMaxZ),
    ]),
  ];

  const xyPad = 2400;
  const zLowPad = 600;
  const zHighPad = 800;
  const bounds: Box = [
    clampPoint([building[0][0] - xyPad, building[0][1] - xyPad, building[0][2] - zLowPad]),
    clampPoint([building[1][0] + xyPad, building[1][1] + xyPad, building[1][2] + zHighPad]),
  ];
  for (let k = 0; k < 3; k++) {
    if (bounds[0][k] >= bounds[1][k]) {
      bounds[0][k] = clampMm(bounds[0][k] - 1000);
      bounds[1][k] = clampMm(bounds[0][k] + 2000);
    }
  }

  const sortedLevels = [...project.levels].sort((a, b) => finiteOr(a.elevation) - finiteOr(b.elevation));
  const lowestLevel = sortedLevels[0];
  const groundZ = clampMm(finiteOr(lowestLevel?.elevation, 0));
  const ceilingZ = clampMm(groundZ + Math.min(2400, Math.max(1800, finiteOr(lowestLevel?.height, 2700) - 350)));

  return { building, bounds, groundZ, ceilingZ };
}

function isClear(
  point: XYZ,
  half: XYZ,
  bounds: Box,
  obstacles: readonly Box[],
  occupied: readonly Box[],
  clearance: number,
  avoid?: XYZ,
): boolean {
  if (avoid && point[0] === avoid[0] && point[1] === avoid[1] && point[2] === avoid[2]) return false;
  for (let k = 0; k < 3; k++) {
    if (point[k] - half[k] < bounds[0][k] || point[k] + half[k] > bounds[1][k]) return false;
  }
  const box = terminalBox(point, half);
  for (const obs of obstacles) {
    if (boxGap(box, obs) < clearance) return false;
  }
  for (const used of occupied) {
    if (boxGap(box, used) < clearance) return false;
  }
  return true;
}

function placeClearPoint(
  desired: XYZ,
  normal: Point,
  half: XYZ,
  bounds: Box,
  obstacles: readonly Box[],
  occupied: Box[],
  clearance: number,
  avoid?: XYZ,
): XYZ {
  const clampToBounds = (pt: XYZ): XYZ => [
    clampMm(Math.max(bounds[0][0] + half[0], Math.min(bounds[1][0] - half[0], pt[0]))),
    clampMm(Math.max(bounds[0][1] + half[1], Math.min(bounds[1][1] - half[1], pt[1]))),
    clampMm(Math.max(bounds[0][2] + half[2], Math.min(bounds[1][2] - half[2], pt[2]))),
  ];

  const base = clampToBounds(desired);
  if (isClear(base, half, bounds, obstacles, occupied, clearance, avoid)) {
    occupied.push(terminalBox(base, half));
    return base;
  }

  const nx = Math.round(finiteOr(normal[0], 0));
  const ny = Math.round(finiteOr(normal[1], 1));
  const dirs: XYZ[] = [
    [nx, ny, 0],
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [nx, ny, 1], [nx, ny, -1],
  ];
  const steps = [150, 300, 500, 750, 1050, 1400, 1800, 2200];

  for (const step of steps) {
    for (const dir of dirs) {
      if (dir[0] === 0 && dir[1] === 0 && dir[2] === 0) continue;
      const cand = clampToBounds([
        base[0] + dir[0] * step,
        base[1] + dir[1] * step,
        base[2] + dir[2] * step,
      ]);
      if (isClear(cand, half, bounds, obstacles, occupied, clearance, avoid)) {
        occupied.push(terminalBox(cand, half));
        return cand;
      }
    }
  }

  // Fallback scan along bounds perimeter if tightly packed
  for (let x = bounds[0][0] + half[0] + clearance; x <= bounds[1][0] - half[0] - clearance; x += 400) {
    for (let y = bounds[0][1] + half[1] + clearance; y <= bounds[1][1] - half[1] - clearance; y += 400) {
      const cand = clampToBounds([x, y, base[2]]);
      if (isClear(cand, half, bounds, obstacles, occupied, clearance, avoid)) {
        occupied.push(terminalBox(cand, half));
        return cand;
      }
    }
  }

  const fallback = avoid && base[0] === avoid[0] && base[1] === avoid[1] && base[2] === avoid[2]
    ? clampToBounds([base[0] + half[0] * 2 + clearance + 100, base[1], base[2]])
    : base;
  occupied.push(terminalBox(fallback, half));
  return fallback;
}

function pointDistanceXY(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function nearestTarget<T extends ResolvedServicePoint>(from: ResolvedServicePoint, candidates: readonly T[]): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const cand of candidates) {
    if (cand.sp.id === from.sp.id) continue;
    const d = pointDistanceXY(from.position, cand.position);
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

function resolvedTerminalXYZ(r: ResolvedServicePoint, targetZ: number, outwardExtra = 180): XYZ {
  return clampPoint([
    r.position[0] + finiteOr(r.normal[0], 0) * outwardExtra,
    r.position[1] + finiteOr(r.normal[1], 0) * outwardExtra,
    targetZ,
  ]);
}

/**
 * Pure helper converting `ArchitectProject.servicePoints` and building bounds
 * into a valid `xray.services/v1` `RoutingSpec` with integer mm coordinates,
 * valid unique route IDs, and obstacle-clear endpoints.
 */
export function seedFromDesignServices(
  project: ArchitectProject,
  options: ServiceSeedOptions = {},
): ServiceSeedResult {
  const clearance = clampMm(Math.max(0, finiteOr(options.clearance, DEFAULT_CLEARANCE_MM)));
  const bendCost = clampMm(Math.max(0, finiteOr(options.bendCost, DEFAULT_BEND_COST_MM)));
  const maxServices = Math.max(1, Math.min(MAX_SEEDED_SERVICES, Math.round(finiteOr(options.maxServices, MAX_SEEDED_SERVICES))));

  const rawPoints = project.servicePoints ?? [];
  const resolved = rawPoints
    .map((sp) => resolveSafePoint(project, sp))
    .filter((r): r is ResolvedServicePoint => r !== null);

  const { building, bounds, groundZ, ceilingZ } = computeBuildingAndBounds(project, resolved);
  const obstacles = collectObstacleBoxes(project);
  const occupied: Box[] = [];
  const usedIds = new Set<string>();

  const midX = Math.round((building[0][0] + building[1][0]) / 2);
  const midY = Math.round((building[0][1] + building[1][1]) / 2);
  const frontDischarge = (x: number): XYZ => clampPoint([x, building[1][1] + 950, groundZ + 220]);
  const perimeterEntry = (dx: number, z: number): XYZ => clampPoint([building[0][0] - 800, midY + dx, z]);
  const riserTarget = (xRatio: number, yRatio: number, z: number): XYZ =>
    clampPoint([
      building[0][0] + (building[1][0] - building[0][0]) * xRatio,
      building[0][1] + (building[1][1] - building[0][1]) * yRatio,
      z,
    ]);

  type CandidateRoute = {
    preferredId: string;
    fallbackPrefix: string;
    trade: RoutingSpec["services"][number]["trade"];
    size: XYZ;
    startDesired: XYZ;
    startNormal: Point;
    endDesired: XYZ;
    endNormal: Point;
  };

  const candidates: CandidateRoute[] = [];
  const byType = (type: ServicePoint["type"]) => resolved.filter((r) => r.sp.type === type);

  const downpipes = byType("downpipe");
  const tanks = byType("rainwater-tank");
  const outlets = byType("stormwater-outlet");
  const hwus = byType("hot-water-unit");
  const taps = byType("garden-tap");
  const gasMeters = byType("gas-meter");
  const meterBoxes = byType("meter-box");
  const switchboards = byType("switchboard");
  const inverters = byType("solar-inverter");
  const nbns = byType("nbn");
  const acs = byType("ac-condenser");

  // 1. Stormwater: downpipes -> rainwater tanks / stormwater outlets / perimeter discharge
  for (const dp of downpipes) {
    const startDesired = resolvedTerminalXYZ(dp, groundZ + 250, 220);
    const tankOrOutlet = nearestTarget(dp, [...tanks, ...outlets]);
    const endDesired = tankOrOutlet
      ? resolvedTerminalXYZ(tankOrOutlet, groundZ + 250, 220)
      : frontDischarge(dp.position[0]);
    candidates.push({
      preferredId: dp.sp.tag,
      fallbackPrefix: "DP-",
      trade: "plumbing",
      size: [100, 100, 100],
      startDesired,
      startNormal: dp.normal,
      endDesired,
      endNormal: tankOrOutlet ? tankOrOutlet.normal : [0, 1],
    });
  }

  for (const tank of tanks) {
    const outlet = nearestTarget(tank, outlets);
    const startDesired = resolvedTerminalXYZ(tank, groundZ + 250, 220);
    const endDesired = outlet
      ? resolvedTerminalXYZ(outlet, groundZ + 250, 220)
      : frontDischarge(tank.position[0]);
    candidates.push({
      preferredId: tank.sp.tag,
      fallbackPrefix: "RWT-",
      trade: "plumbing",
      size: [100, 100, 100],
      startDesired,
      startNormal: tank.normal,
      endDesired,
      endNormal: outlet ? outlet.normal : [0, 1],
    });
  }

  if (downpipes.length === 0 && tanks.length === 0) {
    for (const outlet of outlets) {
      const startDesired = clampPoint([outlet.position[0], building[0][1] - 750, groundZ + 250]);
      const endDesired = resolvedTerminalXYZ(outlet, groundZ + 250, 220);
      candidates.push({
        preferredId: outlet.sp.tag,
        fallbackPrefix: "SW-",
        trade: "plumbing",
        size: [100, 100, 100],
        startDesired,
        startNormal: [0, -1],
        endDesired,
        endNormal: outlet.normal,
      });
    }
  }

  // 2. Domestic Water / Hot Water: HWU <-> garden taps / wet-core riser
  if (hwus.length > 0 && taps.length > 0) {
    for (const tap of taps) {
      const hwu = nearestTarget(tap, hwus) ?? hwus[0];
      candidates.push({
        preferredId: tap.sp.tag,
        fallbackPrefix: "GT-",
        trade: "plumbing",
        size: [50, 50, 50],
        startDesired: resolvedTerminalXYZ(hwu, groundZ + 650, 200),
        startNormal: hwu.normal,
        endDesired: resolvedTerminalXYZ(tap, groundZ + 600, 180),
        endNormal: tap.normal,
      });
    }
  } else if (hwus.length > 0) {
    for (const hwu of hwus) {
      candidates.push({
        preferredId: hwu.sp.tag,
        fallbackPrefix: "HWU-",
        trade: "plumbing",
        size: [50, 50, 50],
        startDesired: resolvedTerminalXYZ(hwu, groundZ + 650, 200),
        startNormal: hwu.normal,
        endDesired: riserTarget(0.35, 0.45, ceilingZ),
        endNormal: [0, 0],
      });
    }
  } else {
    for (const [idx, tap] of taps.entries()) {
      candidates.push({
        preferredId: tap.sp.tag,
        fallbackPrefix: "GT-",
        trade: "plumbing",
        size: [50, 50, 50],
        startDesired: perimeterEntry(idx * 350, groundZ + 450),
        startNormal: [-1, 0],
        endDesired: resolvedTerminalXYZ(tap, groundZ + 600, 180),
        endNormal: tap.normal,
      });
    }
  }

  // 3. Gas: gas meter -> hot water unit or appliance riser
  for (const gm of gasMeters) {
    const hwu = nearestTarget(gm, hwus);
    candidates.push({
      preferredId: gm.sp.tag,
      fallbackPrefix: "GM-",
      trade: "plumbing",
      size: [40, 40, 40],
      startDesired: resolvedTerminalXYZ(gm, groundZ + 900, 180),
      startNormal: gm.normal,
      endDesired: hwu
        ? resolvedTerminalXYZ(hwu, groundZ + 850, 220)
        : riserTarget(0.55, 0.35, ceilingZ),
      endNormal: hwu ? hwu.normal : [0, 0],
    });
  }

  // 4. Electrical & Comms: meter box -> switchboard / distribution, solar -> board, NBN -> hub
  if (meterBoxes.length > 0 && switchboards.length > 0) {
    for (const mb of meterBoxes) {
      const sb = nearestTarget(mb, switchboards) ?? switchboards[0];
      candidates.push({
        preferredId: mb.sp.tag,
        fallbackPrefix: "MB-",
        trade: "electrical",
        size: [60, 60, 40],
        startDesired: resolvedTerminalXYZ(mb, groundZ + 1400, 180),
        startNormal: mb.normal,
        endDesired: resolvedTerminalXYZ(sb, groundZ + 1500, 180),
        endNormal: sb.normal,
      });
    }
  } else if (meterBoxes.length > 0) {
    for (const mb of meterBoxes) {
      candidates.push({
        preferredId: mb.sp.tag,
        fallbackPrefix: "MB-",
        trade: "electrical",
        size: [60, 60, 40],
        startDesired: resolvedTerminalXYZ(mb, groundZ + 1400, 180),
        startNormal: mb.normal,
        endDesired: riserTarget(0.25, 0.75, ceilingZ),
        endNormal: [0, 0],
      });
    }
  } else {
    for (const [idx, sb] of switchboards.entries()) {
      candidates.push({
        preferredId: sb.sp.tag,
        fallbackPrefix: "SB-",
        trade: "electrical",
        size: [60, 60, 40],
        startDesired: perimeterEntry(-500 + idx * 350, groundZ + 1200),
        startNormal: [-1, 0],
        endDesired: resolvedTerminalXYZ(sb, groundZ + 1500, 180),
        endNormal: sb.normal,
      });
    }
  }

  const distTargets = [...switchboards, ...meterBoxes];
  for (const inv of inverters) {
    const board = nearestTarget(inv, distTargets);
    candidates.push({
      preferredId: inv.sp.tag,
      fallbackPrefix: "INV-",
      trade: "electrical",
      size: [60, 60, 40],
      startDesired: resolvedTerminalXYZ(inv, groundZ + 1450, 180),
      startNormal: inv.normal,
      endDesired: board
        ? resolvedTerminalXYZ(board, groundZ + 1450, 200)
        : riserTarget(0.3, 0.7, ceilingZ),
      endNormal: board ? board.normal : [0, 0],
    });
  }

  for (const nbn of nbns) {
    const board = nearestTarget(nbn, switchboards);
    candidates.push({
      preferredId: nbn.sp.tag,
      fallbackPrefix: "NBN-",
      trade: "electrical",
      size: [50, 50, 40],
      startDesired: resolvedTerminalXYZ(nbn, groundZ + 1200, 180),
      startNormal: nbn.normal,
      endDesired: board
        ? resolvedTerminalXYZ(board, groundZ + 1250, 200)
        : riserTarget(0.4, 0.65, ceilingZ),
      endNormal: board ? board.normal : [0, 0],
    });
  }

  // 5. HVAC: AC condenser -> indoor ceiling air-handler riser
  for (const [idx, ac] of acs.entries()) {
    candidates.push({
      preferredId: ac.sp.tag,
      fallbackPrefix: "AC-",
      trade: "hvac",
      size: [240, 180, 180],
      startDesired: resolvedTerminalXYZ(ac, groundZ + 450, 260),
      startNormal: ac.normal,
      endDesired: riserTarget(0.5 + (idx % 2) * 0.12, 0.5, ceilingZ),
      endNormal: [0, 0],
    });
  }

  const usedFallback = candidates.length === 0;
  if (usedFallback) {
    candidates.push({
      preferredId: "P-01",
      fallbackPrefix: "P-",
      trade: "plumbing",
      size: [100, 100, 100],
      startDesired: frontDischarge(midX),
      startNormal: [0, 1],
      endDesired: riserTarget(0.5, 0.5, groundZ + 350),
      endNormal: [0, 0],
    });
  }

  const truncatedCount = Math.max(0, candidates.length - maxServices);
  const selected = candidates.slice(0, maxServices);

  const services: RoutingSpec["services"] = selected.map((item) => {
    const half: XYZ = [
      Math.ceil(item.size[0] / 2),
      Math.ceil(item.size[1] / 2),
      Math.ceil(item.size[2] / 2),
    ];
    const start = placeClearPoint(
      item.startDesired,
      item.startNormal,
      half,
      bounds,
      obstacles,
      occupied,
      clearance,
    );
    const end = placeClearPoint(
      item.endDesired,
      item.endNormal,
      half,
      bounds,
      obstacles,
      occupied,
      clearance,
      start,
    );
    return {
      id: sanitizeRouteId(item.preferredId, usedIds, item.fallbackPrefix),
      trade: item.trade,
      start,
      end,
      size: item.size,
    };
  });

  const namedObstacles = collectNamedRoutingObstacles(project, resolved, bounds, occupied, clearance, usedIds);
  const spec = routingSpecSchema.parse({
    schema: "xray.services/v1",
    units: "mm",
    bounds,
    clearance,
    bendCost,
    obstacles: namedObstacles,
    services,
  });

  // Assert full body compatibility including distinct endpoints and ID uniqueness.
  serviceRoutingBody(spec, project);

  const summary = usedFallback
    ? "This design has no placed service points; seeded a default perimeter-to-riser route within bounds."
    : truncatedCount > 0
      ? `Seeded ${services.length} routes from ${resolved.length} design service points (${truncatedCount} truncated at the 32-route zone cap).`
      : `Seeded ${services.length} routes from ${resolved.length} design service points within building bounds.`;

  return {
    spec,
    servicePointCount: resolved.length,
    seededRouteCount: services.length,
    truncatedCount,
    usedFallback,
    summary,
  };
}

/** Convenience wrapper returning the validated `RoutingSpec` directly. */
export function servicePointsToRoutingSpec(
  project: ArchitectProject,
  options: ServiceSeedOptions = {},
): RoutingSpec {
  return seedFromDesignServices(project, options).spec;
}

/**
 * Computes a tight XY + Z zone around one specific architectural level so multi-storey
 * towers never pull all 20 storeys' obstacles into one Hanan lattice (>125,000 points).
 */
function buildLevelZoneSpec(
  project: ArchitectProject,
  level: ArchitectProject["levels"][number],
  resolved: readonly ResolvedServicePoint[],
  allObstacles: readonly Box[],
  clearance: number,
  bendCost: number,
): RoutingSpec {
  const elev = finiteOr(level.elevation, 0);
  const height = Math.max(2200, finiteOr(level.height, 3000));
  const xs: number[] = [];
  const ys: number[] = [];
  const pushXY = (p: Point) => {
    if (Number.isFinite(p[0])) xs.push(p[0]);
    if (Number.isFinite(p[1])) ys.push(p[1]);
  };
  for (const w of project.walls) if (w.levelId === level.id) { pushXY(w.a); pushXY(w.b); }
  for (const s of project.slabs) if (s.levelId === level.id) for (const pt of s.points) pushXY(pt);
  for (const c of project.columns ?? []) if (c.levelId === level.id) pushXY(c.center);
  for (const b of project.beams ?? []) if (b.levelId === level.id) { pushXY(b.a); pushXY(b.b); }
  if (!xs.length || !ys.length) {
    const fallback = computeBuildingAndBounds(project, resolved).building;
    xs.push(fallback[0][0], fallback[1][0]);
    ys.push(fallback[0][1], fallback[1][1]);
  }
  const minX = clampMm(Math.min(...xs));
  const maxX = clampMm(Math.max(minX + 3600, Math.max(...xs)));
  const minY = clampMm(Math.min(...ys));
  const maxY = clampMm(Math.max(minY + 3200, Math.max(...ys)));
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  // Keep zone Z tightly inside this storey's clear volume (clear of lower/upper slabs & sub-grade piers)
  const zLow = clampMm(elev + 120);
  const zHigh = clampMm(Math.max(zLow + 1400, elev + height - 240));
  const bounds: Box = [
    clampPoint([minX - 1200, minY - 1200, zLow]),
    clampPoint([maxX + 1200, maxY + 1200, zHigh]),
  ];

  const zoneObstacles = allObstacles.filter((obs) => boxGap(bounds, obs) <= clearance);
  const zTopSafe = zHigh - 220;
  const zBotSafe = Math.max(zLow + 220, zTopSafe - 620);
  const zSpan = Math.max(240, zTopSafe - zBotSafe);
  const zPlumb = clampMm(zBotSafe);
  const zHvac = clampMm(zBotSafe + zSpan * 0.36);
  const zElec = clampMm(zBotSafe + zSpan * 0.7);
  const zFire = clampMm(zTopSafe);

  const templates: Array<{
    id: string;
    trade: RoutingSpec["services"][number]["trade"];
    size: XYZ;
    startDesired: XYZ;
    endDesired: XYZ;
  }> = [
    {
      id: "D-01",
      trade: "hvac",
      size: [300, 300, 220],
      startDesired: clampPoint([minX + Math.max(600, spanX * 0.16), minY + Math.max(600, spanY * 0.28), zHvac]),
      endDesired: clampPoint([maxX - Math.max(600, spanX * 0.16), minY + Math.max(600, spanY * 0.34), zHvac]),
    },
    {
      id: "E-01",
      trade: "electrical",
      size: [100, 100, 60],
      startDesired: clampPoint([minX + Math.max(600, spanX * 0.18), minY + Math.max(600, spanY * 0.62), zElec]),
      endDesired: clampPoint([maxX - Math.max(600, spanX * 0.18), minY + Math.max(600, spanY * 0.66), zElec]),
    },
    {
      id: "P-01",
      trade: "plumbing",
      size: [100, 100, 100],
      startDesired: clampPoint([minX + Math.max(600, spanX * 0.24), minY + Math.max(600, spanY * 0.18), zPlumb]),
      endDesired: clampPoint([minX + Math.max(600, spanX * 0.72), maxY - Math.max(600, spanY * 0.18), zPlumb]),
    },
    {
      id: "F-01",
      trade: "fire",
      size: [80, 80, 80],
      startDesired: clampPoint([maxX - Math.max(600, spanX * 0.22), minY + Math.max(600, spanY * 0.2), zFire]),
      endDesired: clampPoint([minX + Math.max(600, spanX * 0.26), maxY - Math.max(600, spanY * 0.22), zFire]),
    },
  ];

  const occupied: Box[] = [];
  const usedIds = new Set<string>();
  const services: RoutingSpec["services"] = templates.map((item) => {
    const half: XYZ = [
      Math.ceil(item.size[0] / 2),
      Math.ceil(item.size[1] / 2),
      Math.ceil(item.size[2] / 2),
    ];
    const start = placeClearPoint(item.startDesired, [0, 0], half, bounds, zoneObstacles, occupied, clearance);
    const end = placeClearPoint(item.endDesired, [0, 0], half, bounds, zoneObstacles, occupied, clearance, start);
    return {
      id: sanitizeRouteId(item.id, usedIds, item.id.slice(0, 2)),
      trade: item.trade,
      start,
      end,
      size: item.size,
    };
  });

  const levelResolved = resolved.filter((r) => r.sp.levelId === level.id);
  const namedObstacles = collectNamedRoutingObstacles(project, levelResolved, bounds, occupied, clearance, usedIds)
    .filter((obs) => boxGap(bounds, obs.box as Box) <= clearance);

  return routingSpecSchema.parse({
    schema: "xray.services/v1",
    units: "mm",
    bounds,
    clearance,
    bendCost,
    obstacles: namedObstacles,
    services,
  });
}

/**
 * Generates an obstacle-clear 4-trade (HVAC, Electrical, Plumbing, Fire) starter MEP routing
 * layout dynamically scaled to the active building's real bounding box & ceiling zone,
 * placing every endpoint clear of walls, columns, beams, and slabs so Python solves immediately.
 * On multi-storey towers (or when `levelId` is passed), scopes Z-bounds tightly to the target level
 * so upper storeys never blow past Python's 125,000-point Hanan lattice cap.
 */
export function seedMultiTradeStarter(
  project: ArchitectProject,
  options: ServiceSeedOptions = {},
): ServiceSeedResult {
  const clearance = Math.max(0, clampMm(options.clearance ?? DEFAULT_CLEARANCE_MM));
  const bendCost = Math.max(0, clampMm(options.bendCost ?? DEFAULT_BEND_COST_MM));
  const resolved: ResolvedServicePoint[] = [];
  for (const sp of project.servicePoints ?? []) {
    const r = resolveSafePoint(project, sp);
    if (r) resolved.push(r);
  }
  const obstacles = collectObstacleBoxes(project);

  // Multi-storey or explicit level target: tightly scope Z to that level's clear plenum
  if ((project.levels.length > 1 || options.levelId) && project.levels.length > 0) {
    const sorted = [...project.levels].sort((a, b) => finiteOr(a.elevation) - finiteOr(b.elevation));
    const target = (options.levelId ? sorted.find((l) => l.id === options.levelId) : null) ?? sorted[0]!;
    const spec = buildLevelZoneSpec(project, target, resolved, obstacles, clearance, bendCost);
    serviceRoutingBody(spec, project);
    return {
      spec,
      servicePointCount: resolved.length,
      seededRouteCount: spec.services.length,
      truncatedCount: 0,
      usedFallback: false,
      summary: `Auto-seeded 4 coordinated trades on level "${target.name}" of ${project.name || "this building"} (${spec.obstacles.length} zone obstacle(s), Z-scoped for multi-storey grid efficiency).`,
    };
  }

  const { building, bounds, groundZ, ceilingZ } = computeBuildingAndBounds(project, resolved);

  const minX = building[0][0];
  const maxX = Math.max(minX + 3600, building[1][0]);
  const minY = building[0][1];
  const maxY = Math.max(minY + 3200, building[1][1]);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  // Route in the clear service plenum above the top wall/ceiling zone (or safely within expanded bounds)
  const plenumBaseZ = Math.min(bounds[1][2] - 750, Math.max(groundZ + 2200, ceilingZ + 180));
  const zHvac = clampMm(plenumBaseZ + 260);
  const zElec = clampMm(plenumBaseZ + 440);
  const zPlumb = clampMm(plenumBaseZ + 120);
  const zFire = clampMm(plenumBaseZ + 560);

  const templates: Array<{
    id: string;
    trade: RoutingSpec["services"][number]["trade"];
    size: XYZ;
    startDesired: XYZ;
    endDesired: XYZ;
  }> = [
    {
      id: "D-01",
      trade: "hvac",
      size: [300, 300, 220],
      startDesired: clampPoint([minX + spanX * 0.14, minY + spanY * 0.28, zHvac]),
      endDesired: clampPoint([minX + spanX * 0.86, minY + spanY * 0.34, zHvac]),
    },
    {
      id: "E-01",
      trade: "electrical",
      size: [100, 100, 60],
      startDesired: clampPoint([minX + spanX * 0.16, minY + spanY * 0.62, zElec]),
      endDesired: clampPoint([minX + spanX * 0.84, minY + spanY * 0.66, zElec]),
    },
    {
      id: "P-01",
      trade: "plumbing",
      size: [100, 100, 100],
      startDesired: clampPoint([minX + spanX * 0.24, minY + spanY * 0.18, zPlumb]),
      endDesired: clampPoint([minX + spanX * 0.72, minY + spanY * 0.82, zPlumb]),
    },
    {
      id: "F-01",
      trade: "fire",
      size: [80, 80, 80],
      startDesired: clampPoint([minX + spanX * 0.78, minY + spanY * 0.2, zFire]),
      endDesired: clampPoint([minX + spanX * 0.26, minY + spanY * 0.78, zFire]),
    },
  ];

  const occupied: Box[] = [];
  const usedIds = new Set<string>();
  const services: RoutingSpec["services"] = templates.map((item) => {
    const half: XYZ = [
      Math.ceil(item.size[0] / 2),
      Math.ceil(item.size[1] / 2),
      Math.ceil(item.size[2] / 2),
    ];
    const start = placeClearPoint(item.startDesired, [0, 0], half, bounds, obstacles, occupied, clearance);
    const end = placeClearPoint(item.endDesired, [0, 0], half, bounds, obstacles, occupied, clearance, start);
    return {
      id: sanitizeRouteId(item.id, usedIds, item.id.slice(0, 2)),
      trade: item.trade,
      start,
      end,
      size: item.size,
    };
  });

  const namedObstacles = collectNamedRoutingObstacles(project, resolved, bounds, occupied, clearance, usedIds);
  const spec = routingSpecSchema.parse({
    schema: "xray.services/v1",
    units: "mm",
    bounds,
    clearance,
    bendCost,
    obstacles: namedObstacles,
    services,
  });
  serviceRoutingBody(spec, project);

  return {
    spec,
    servicePointCount: resolved.length,
    seededRouteCount: services.length,
    truncatedCount: 0,
    usedFallback: false,
    summary: `Auto-seeded 4 coordinated trades (HVAC D-01, Electrical E-01, Plumbing P-01, Fire F-01) sized to ${project.name || "this building"}'s real footprint${namedObstacles.length ? ` with ${namedObstacles.length} structural/equipment obstacle(s)` : ""}.`,
  };
}

/**
 * Auto-zones a multi-storey building (e.g. a 20-storey skyscraper) into one tight,
 * Z-bounded `xray.service-batch/v1` zone per storey (up to 64 storeys), routing all 4 MEP
 * trades (HVAC, Electrical, Plumbing, Fire) on every floor without ever exceeding Python's
 * 125,000-point single-zone A* Hanan grid cap.
 */
export function seedMultiStoreyBatch(
  project: ArchitectProject,
  options: ServiceSeedOptions = {},
): MultiStoreyBatchSeedResult {
  const clearance = Math.max(0, clampMm(options.clearance ?? DEFAULT_CLEARANCE_MM));
  const bendCost = Math.max(0, clampMm(options.bendCost ?? DEFAULT_BEND_COST_MM));
  const resolved: ResolvedServicePoint[] = [];
  for (const sp of project.servicePoints ?? []) {
    const r = resolveSafePoint(project, sp);
    if (r) resolved.push(r);
  }
  const allObstacles = collectObstacleBoxes(project);
  const sortedLevels = [...project.levels].sort((a, b) => finiteOr(a.elevation) - finiteOr(b.elevation));
  const MAX_BATCH_ZONES = 64;
  const targetLevels = sortedLevels.slice(0, MAX_BATCH_ZONES);
  const truncatedLevels = Math.max(0, sortedLevels.length - targetLevels.length);
  const usedZoneIds = new Set<string>();

  const zones: BatchZoneSpec[] = targetLevels.map((lvl, index) => {
    const num = String(index + 1).padStart(2, "0");
    const zoneId = sanitizeRouteId(`L${num}`, usedZoneIds, "L");
    const request = buildLevelZoneSpec(project, lvl, resolved, allObstacles, clearance, bendCost);
    return { id: zoneId, request };
  });

  const batchId = sanitizeRouteId(project.name || project.id || "Tower", new Set(), "B");
  const batch = batchProjectSchema.parse({
    schema: "xray.service-batch/v1",
    id: batchId,
    revision: Math.max(1, Math.round(finiteOr(project.revision, 1))),
    units: "mm",
    zones,
  });

  const totalServiceCount = zones.reduce((sum, z) => sum + z.request.services.length, 0);
  return {
    batch,
    zoneCount: zones.length,
    totalServiceCount,
    truncatedLevels,
    summary: `Auto-zoned ${zones.length} storey${zones.length === 1 ? "" : "s"} (${totalServiceCount} coordinated 4-trade MEP routes across ${project.name || "this building"}${truncatedLevels ? `; ${truncatedLevels} extra level(s) beyond 64-zone cap` : ""}).`,
  };
}
