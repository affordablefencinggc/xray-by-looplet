import {
  add,
  area,
  distance,
  mul,
  pointInPolygon,
  unit,
  wallThickness,
  type ArchitectProject,
  type Point,
} from "./model.ts";
import {
  elevatorFootprint,
  elevatorServedLevels,
  isFireIsolatedStair,
  fireStairDoorConfig,
  shaftDoorOpening,
  stairFootprint,
  stairMetrics,
} from "./geometry.ts";

export interface FloorEgressResult {
  levelId: string;
  levelName: string;
  floorAreaM2: number;
  occupantLoad: number;
  exitCount: number;
  /** Infinity when the storey has no exit: there is no path to measure. */
  maxTravelDistanceM: number;
  travelLimitM: number;
  worstPointMm: Point | null;
  /** Exact 2D navigable-grid Dijkstra polyline from the worst corner to the nearest exit door (mm). */
  worstPathMm: Point[];
  hydrantMaxReachM: number;
  hydrantLimitM: number;
  aggregateExitWidthMm: number;
  requiredExitWidthMm: number;
  status: "PASS" | "FAIL";
  issues: string[];
}

export interface AccessibilityFinding {
  code: "door-clear-width" | "lift-lobby-turning-circle" | "stair-ergonomics" | "accessible-wc";
  levelName: string;
  elementId: string;
  message: string;
}

export interface EgressAndAccessReport {
  schema: "xray.egress-access-audit/v1";
  designId: string;
  designRevision: number;
  standards: string[];
  summary: {
    overallStatus: "PASS" | "FAIL";
    floorsChecked: number;
    floorsFailed: number;
    worstTravelDistanceM: number;
    worstTravelLevel: string | null;
    accessibilityIssues: number;
    stairErgonomicIssues: number;
  };
  floors: FloorEgressResult[];
  accessibilityFindings: AccessibilityFinding[];
  disclaimer: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function m2PerPerson(levelName: string, elevation: number, occupancy: string): number {
  if (elevation < 0 || /basement|carpark|parking/i.test(levelName)) return 30;
  if (/lobby|ground|retail/i.test(levelName)) return 5;
  if (occupancy === "office") return 10;
  if (occupancy === "residential" || occupancy === "hotel") return 15;
  return 10;
}

function distPointToSeg(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
}

/**
 * True 2D navigable-grid multi-source Dijkstra path-of-travel solver (NCC D1.4 / D1.6 + AS 2419 + AS 1428.1).
 * Paths navigate around real authored walls, lift shafts, and through actual door openings.
 */
export function runEgressAndAccessAudit(
  project: ArchitectProject,
  options: { occupancy?: "office" | "residential" | "mixed-use" | "hotel"; cellSizeMm?: number } = {},
): EgressAndAccessReport {
  const occupancy = options.occupancy ?? "mixed-use";
  const sortedLevels = [...project.levels].sort((a, b) => a.elevation - b.elevation);
  const floors: FloorEgressResult[] = [];
  const accessibilityFindings: AccessibilityFinding[] = [];

  // 1. Check stair ergonomics (NCC D2.13: riser 115..190 mm, going 250..355 mm, 2R+G in 550..700 mm)
  const levelNameById = new Map(sortedLevels.map((l) => [l.id, l.name]));
  for (const st of (project.stairs ?? []).filter((s) => s.lifecycle?.status !== "demolished")) {
    const m = stairMetrics(st);
    const slopeSum = 2 * m.riserHeightMm + m.goingMm;
    if (m.riserHeightMm < 115 || m.riserHeightMm > 190 || m.goingMm < 250 || m.goingMm > 355 || slopeSum < 550 || slopeSum > 700) {
      accessibilityFindings.push({
        code: "stair-ergonomics",
        levelName: levelNameById.get(st.levelId) ?? st.levelId,
        elementId: st.id,
        message: `Stair "${st.name}" (${m.riserHeightMm} mm riser, ${m.goingMm} mm going, 2R+G=${Math.round(slopeSum)} mm) is outside NCC D2.13 bounds (R 115-190, G 250-355, 2R+G 550-700).`,
      });
    }
  }

  // 2. Check door clear opening width (AS 1428.1 Cl 13.2: >= 850 mm clear -> >= 900 mm nominal leaf/opening)
  const wallById = new Map(project.walls.map((w) => [w.id, w]));
  for (const op of project.openings.filter((o) => o.kind === "door" && o.lifecycle?.status !== "demolished")) {
    const host = wallById.get(op.wallId);
    const lvName = host ? (levelNameById.get(host.levelId) ?? host.levelId) : "Unknown";
    if (op.width < 900) {
      accessibilityFindings.push({
        code: "door-clear-width",
        levelName: lvName,
        elementId: op.id,
        message: `Door "${op.tag}" (${Math.round(op.width)} mm nominal width) is below AS 1428.1 850 mm clear opening requirement (use >= 920 mm leaf).`,
      });
    }
  }

  // 3. Per-storey navigable-grid path-of-travel + AS 2419 hydrant reach + AS 1428.1 lift lobby turning circle
  for (const lv of sortedLevels) {
    const lvSlabs = project.slabs.filter((s) => s.levelId === lv.id && s.lifecycle?.status !== "demolished");
    if (!lvSlabs.length) continue;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let floorAreaM2 = 0;
    for (const s of lvSlabs) {
      floorAreaM2 += area(s.points) / 1e6;
      for (const pt of s.points) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    const spanX = Math.max(1000, maxX - minX);
    const spanY = Math.max(1000, maxY - minY);
    // Adaptive cell size (default 400 mm; capped to <= 120x120 cells so 30 storeys solve in <40 ms)
    const cellMm = Math.max(options.cellSizeMm ?? 400, Math.ceil(Math.max(spanX, spanY) / 110));
    const cols = Math.max(4, Math.ceil(spanX / cellMm));
    const rows = Math.max(4, Math.ceil(spanY / cellMm));

    const lvWalls = project.walls.filter((w) => w.levelId === lv.id && w.lifecycle?.status !== "demolished");
    const lvDoors = project.openings.filter((o) => o.kind === "door" && o.lifecycle?.status !== "demolished" && wallById.get(o.wallId)?.levelId === lv.id);
    const doorCenters: Array<{ wallId: string; pt: Point; halfW: number }> = [];
    for (const d of lvDoors) {
      const host = wallById.get(d.wallId);
      if (!host) continue;
      const dir = unit(host.a, host.b);
      doorCenters.push({ wallId: d.wallId, pt: add(host.a, mul(dir, d.offset)), halfW: d.width / 2 + 250 });
    }

    // Collect lift shafts serving this floor and fire stairs serving this floor
    const servedLifts = (project.elevators ?? []).filter(
      (e) => e.lifecycle?.status !== "demolished" && elevatorServedLevels(project, e).some((l) => l.id === lv.id),
    );
    const liftPolys = servedLifts.map((e) => elevatorFootprint(e, 0));

    // Fire stairs usable from this floor: either starting on this floor (going up) OR landing on this floor (going down to discharge!)
    const floorFireStairs = (project.stairs ?? []).filter(
      (s) => s.lifecycle?.status !== "demolished" && isFireIsolatedStair(s) && (s.levelId === lv.id || s.toLevelId === lv.id),
    );
    // Deduplicate fire stair cores on this floor by XY origin (a middle floor has both arriving and departing flights of the same shaft!)
    const uniqueStairCores = new Map<string, (typeof floorFireStairs)[number]>();
    for (const st of floorFireStairs) {
      const key = `${Math.round(st.origin[0] / 500)}:${Math.round(st.origin[1] / 500)}`;
      if (!uniqueStairCores.has(key)) uniqueStairCores.set(key, st);
    }
    const stairCores = [...uniqueStairCores.values()];
    const stairPolys = stairCores.map((st) => stairFootprint(st));

    // Collect exit target points (fire stair lobby doors + ground-floor exterior exit doors)
    const exitPoints: Point[] = [];
    let aggregateExitWidthMm = 0;
    for (const st of stairCores) {
      const fp = stairFootprint(st);
      const { doorSide, doorWidthMm, doorCenterOffsetMm, encT } = fireStairDoorConfig(st);
      const door = shaftDoorOpening(fp, doorSide, doorWidthMm, doorCenterOffsetMm, encT);
      // Place exit seed 450 mm outside the fire door in the navigable floor corridor
      exitPoints.push(add(door.mid, mul(door.outward, 450)));
      aggregateExitWidthMm += Math.max(1000, st.width);
    }
    if (lv.elevation === 0) {
      const minDoorW = sortedLevels.length === 1 && occupancy === "residential" ? 850 : 1000;
      for (const d of lvDoors) {
        const host = wallById.get(d.wallId);
        if (!host) continue;
        if (d.width >= minDoorW) {
          const dir = unit(host.a, host.b);
          const mid = add(host.a, mul(dir, d.offset));
          // H-01: Only exterior perimeter doors discharge to open space (never internal room doors!).
          const onExteriorPerimeter =
            Math.abs(mid[0] - minX) <= 400 ||
            Math.abs(mid[0] - maxX) <= 400 ||
            Math.abs(mid[1] - minY) <= 400 ||
            Math.abs(mid[1] - maxY) <= 400;
          if (onExteriorPerimeter) {
            exitPoints.push(mid);
            aggregateExitWidthMm += d.width;
          }
        }
      }
    }

    // Build navigable grid: 0 = outside/blocked, 1 = walkable
    const grid = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const py = minY + (r + 0.5) * cellMm;
      for (let c = 0; c < cols; c++) {
        const px = minX + (c + 0.5) * cellMm;
        const pt: Point = [px, py];
        if (!lvSlabs.some((s) => pointInPolygon(pt, s.points))) continue;
        if (liftPolys.some((poly) => pointInPolygon(pt, poly))) continue;
        if (stairPolys.some((poly) => pointInPolygon(pt, poly))) continue;
        // Check interior walls (allowing pass-through at door openings)
        let hitWall = false;
        for (const w of lvWalls) {
          const halfT = wallThickness(w) / 2 + cellMm * 0.28;
          if (distPointToSeg(pt, w.a, w.b) <= halfT) {
            const inDoor = doorCenters.some((dc) => dc.wallId === w.id && distance(pt, dc.pt) <= dc.halfW);
            if (!inDoor) { hitWall = true; break; }
          }
        }
        if (!hitWall) grid[r * cols + c] = 1;
      }
    }

    // Check AS 1428.1 lift lobby wheelchair turning clearance (1540 x 2070 mm) in front of each elevator
    for (const el of servedLifts) {
      const outer = elevatorFootprint(el, 0);
      const door = shaftDoorOpening(outer, el.doorSide ?? "south", el.doorWidthMm ?? 1100);
      const lobbyProbe = add(door.mid, mul(door.outward, 1050));
      const blockedByWall = lvWalls.some((w) => distPointToSeg(lobbyProbe, w.a, w.b) < 720);
      const outsideSlab = !lvSlabs.some((s) => pointInPolygon(lobbyProbe, s.points));
      if (blockedByWall || outsideSlab) {
        accessibilityFindings.push({
          code: "lift-lobby-turning-circle",
          levelName: lv.name,
          elementId: el.id,
          message: `Lift "${el.tag}" lobby on ${lv.name} lacks clear AS 1428.1 1540×2070 mm wheelchair turning space in front of landing door.`,
        });
      }
    }

    // Run 8-connected multi-source Dijkstra from all exitPoints on this storey (recording parent chain for polyline overlay)
    const distArr = new Float64Array(cols * rows).fill(Infinity);
    const parentArr = new Int32Array(cols * rows).fill(-1);
    const queue: Array<{ idx: number; d: number }> = [];
    const pushSeed = (pt: Point) => {
      const cc = Math.max(0, Math.min(cols - 1, Math.floor((pt[0] - minX) / cellMm)));
      const rr = Math.max(0, Math.min(rows - 1, Math.floor((pt[1] - minY) / cellMm)));
      // Search 3x3 neighbourhood in case seed landed right on wall/edge
      let bestIdx = -1;
      for (let rad = 0; rad <= 3 && bestIdx < 0; rad++) {
        for (let dr = -rad; dr <= rad && bestIdx < 0; dr++) {
          for (let dc = -rad; dc <= rad && bestIdx < 0; dc++) {
            const nr = rr + dr, nc = cc + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr * cols + nc] === 1) {
              bestIdx = nr * cols + nc;
            }
          }
        }
      }
      if (bestIdx >= 0 && distArr[bestIdx]! > 0) {
        distArr[bestIdx] = 0;
        queue.push({ idx: bestIdx, d: 0 });
      }
    };
    for (const ep of exitPoints) pushSeed(ep);

    // Binary min-heap Dijkstra for speed across 30 storeys
    const heapPush = (item: { idx: number; d: number }) => {
      queue.push(item);
      let i = queue.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (queue[p]!.d <= queue[i]!.d) break;
        [queue[p], queue[i]] = [queue[i]!, queue[p]!];
        i = p;
      }
    };
    const heapPop = () => {
      const top = queue[0]!;
      const last = queue.pop()!;
      if (queue.length > 0) {
        queue[0] = last;
        let i = 0;
        while (true) {
          let s = i;
          const l = 2 * i + 1, r = 2 * i + 2;
          if (l < queue.length && queue[l]!.d < queue[s]!.d) s = l;
          if (r < queue.length && queue[r]!.d < queue[s]!.d) s = r;
          if (s === i) break;
          [queue[i], queue[s]] = [queue[s]!, queue[i]!];
          i = s;
        }
      }
      return top;
    };

    const dirs = [
      [1, 0, cellMm], [-1, 0, cellMm], [0, 1, cellMm], [0, -1, cellMm],
      [1, 1, cellMm * Math.SQRT2], [1, -1, cellMm * Math.SQRT2],
      [-1, 1, cellMm * Math.SQRT2], [-1, -1, cellMm * Math.SQRT2],
    ] as const;

    while (queue.length > 0) {
      const { idx, d } = heapPop();
      if (d > distArr[idx]!) continue;
      const r = Math.floor(idx / cols), c = idx % cols;
      for (const [dc, dr, step] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const nIdx = nr * cols + nc;
        if (grid[nIdx] !== 1) continue;
        // H-01: Block diagonal corner-cutting across 1-cell walls when either orthogonal neighbour is blocked
        if (dc !== 0 && dr !== 0 && (grid[r * cols + nc] !== 1 || grid[nr * cols + c] !== 1)) continue;
        const nd = d + step;
        if (nd < distArr[nIdx]!) {
          distArr[nIdx] = nd;
          parentArr[nIdx] = idx;
          heapPush({ idx: nIdx, d: nd });
        }
      }
    }

    let maxTravelMm = 0;
    let worstPointMm: Point | null = null;
    let worstIdx = -1;
    let unreachableWalkable = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (grid[idx] !== 1) continue;
        const d = distArr[idx]!;
        if (!Number.isFinite(d)) {
          unreachableWalkable += 1;
        } else if (d > maxTravelMm) {
          maxTravelMm = d;
          worstIdx = idx;
          worstPointMm = [Math.round(minX + (c + 0.5) * cellMm), Math.round(minY + (r + 0.5) * cellMm)];
        }
      }
    }

    // Reconstruct collinear-simplified 2D navigable path polyline from worst corner -> nearest exit door
    const worstPathMm: Point[] = [];
    if (worstIdx >= 0) {
      let cur = worstIdx;
      let guard = cols * rows + 2;
      const rawPts: Point[] = [];
      while (cur >= 0 && guard-- > 0) {
        const cr = Math.floor(cur / cols), cc = cur % cols;
        rawPts.push([Math.round(minX + (cc + 0.5) * cellMm), Math.round(minY + (cr + 0.5) * cellMm)]);
        cur = parentArr[cur]!;
      }
      for (let i = 0; i < rawPts.length; i++) {
        const pt = rawPts[i]!;
        if (worstPathMm.length < 2) {
          worstPathMm.push(pt);
        } else {
          const a = worstPathMm[worstPathMm.length - 2]!;
          const b = worstPathMm[worstPathMm.length - 1]!;
          const cross = (b[0] - a[0]) * (pt[1] - b[1]) - (b[1] - a[1]) * (pt[0] - b[0]);
          if (Math.abs(cross) < 1) {
            worstPathMm[worstPathMm.length - 1] = pt;
          } else {
            worstPathMm.push(pt);
          }
        }
      }
    }

    const exitCount = Math.max(stairCores.length, lv.elevation === 0 ? exitPoints.length : stairCores.length);
    // H-01: Check NCC D1.5 alternative exit separation (min 9 m between 2 exits) & occupancy-specific NCC D1.4 limits
    let exitsSeparated9m = false;
    for (let i = 0; i < exitPoints.length; i++) {
      for (let j = i + 1; j < exitPoints.length; j++) {
        if (distance(exitPoints[i]!, exitPoints[j]!) >= 9000) exitsSeparated9m = true;
      }
    }
    const isResidentialOrHotel = occupancy === "residential" || occupancy === "hotel";
    const travelLimitM = isResidentialOrHotel ? 20.0 : exitCount >= 2 && exitsSeparated9m ? 40.0 : 20.0;
    const hydrantLimitM = 36.0; // AS 2419: 30 m hose + 6 m water jet stream from fire-stair hydrant landings
    // With no exit nothing was measured. Never a stand-in distance: it used to read "999 m".
    const maxTravelDistanceM = exitPoints.length === 0 ? Infinity : round2(maxTravelMm / 1000);
    const hasHydrantSource =
      stairCores.length > 0 ||
      (project.servicePoints ?? []).some((sp) => sp.levelId === lv.id && /hydrant|booster|hose/i.test(`${sp.name} ${sp.type}`));
    const hydrantMaxReachM = hasHydrantSource ? maxTravelDistanceM : 0;
    const occupantLoad = Math.max(1, Math.ceil(floorAreaM2 / m2PerPerson(lv.name, lv.elevation, occupancy)));
    const requiredExitWidthMm = occupantLoad <= 100 ? 1000 : 1000 + Math.ceil((occupantLoad - 100) / 25) * 250;

    const issues: string[] = [];
    if (exitPoints.length === 0) issues.push(`No fire-isolated escape stair or egress door serving ${lv.name}.`);
    if (Number.isFinite(maxTravelDistanceM) && maxTravelDistanceM > travelLimitM) issues.push(`Worst-case path-of-travel (${maxTravelDistanceM} m) exceeds NCC D1.4 limit of ${travelLimitM} m.`);
    if (exitCount >= 2 && !exitsSeparated9m) issues.push(`Alternative exits on ${lv.name} are less than 9.0 m apart (NCC D1.5 separation requirement).`);
    if (hasHydrantSource && Number.isFinite(hydrantMaxReachM) && hydrantMaxReachM > hydrantLimitM) issues.push(`Worst-case hose path (${hydrantMaxReachM} m) exceeds AS 2419 36.0 m hydrant/hose-reel coverage.`);
    if (aggregateExitWidthMm < requiredExitWidthMm) issues.push(`Aggregate exit width (${aggregateExitWidthMm} mm) is below NCC D1.6 requirement (${requiredExitWidthMm} mm for ${occupantLoad} occupants).`);
    if (unreachableWalkable > Math.max(8, cols * rows * 0.05)) issues.push(`${unreachableWalkable} interior floor cells have no navigable egress path (check enclosed rooms without doors).`);

    floors.push({
      levelId: lv.id,
      levelName: lv.name,
      floorAreaM2: round2(floorAreaM2),
      occupantLoad,
      exitCount,
      maxTravelDistanceM,
      travelLimitM,
      worstPointMm,
      worstPathMm,
      hydrantMaxReachM,
      hydrantLimitM,
      aggregateExitWidthMm,
      requiredExitWidthMm,
      status: issues.length === 0 ? "PASS" : "FAIL",
      issues,
    });
  }

  let worstTravelDistanceM = 0;
  let worstTravelLevel: string | null = null;
  for (const f of floors) {
    if (f.maxTravelDistanceM > worstTravelDistanceM) {
      worstTravelDistanceM = f.maxTravelDistanceM;
      worstTravelLevel = f.levelName;
    }
  }
  const floorsFailed = floors.filter((f) => f.status === "FAIL").length;
  const stairErgonomicIssues = accessibilityFindings.filter((a) => a.code === "stair-ergonomics").length;

  return {
    schema: "xray.egress-access-audit/v1",
    designId: project.id,
    designRevision: project.revision,
    standards: [
      "NCC 2022 Vol 1 D1.4 (Exit travel distances — 20 m single / 40 m multi-exit)",
      "NCC 2022 Vol 1 D1.6 (Dimensions of exits & paths of travel)",
      "NCC 2022 Vol 1 D2.13 (Goings and risers)",
      "AS 1428.1:2021 (Design for access and mobility — door clear width & lift lobby turning space)",
      "AS 2419.1:2021 (Fire hydrant installations — 36 m hose + stream reach)",
    ],
    summary: {
      overallStatus: floorsFailed === 0 && accessibilityFindings.length === 0 ? "PASS" : "FAIL",
      floorsChecked: floors.length,
      floorsFailed,
      worstTravelDistanceM: round2(worstTravelDistanceM),
      worstTravelLevel,
      accessibilityIssues: accessibilityFindings.length,
      stairErgonomicIssues,
    },
    floors,
    accessibilityFindings,
    disclaimer: "Deterministic navigable-grid egress and geometric accessibility solver for concept/coordination review. Statutory sign-off by a Fire Safety Engineer and Accredited Access Consultant remains required.",
  };
}
