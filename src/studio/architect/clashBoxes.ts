import { distance, intersection, projectPoint, unit, wallThickness, type ArchitectProject } from "./model.ts";
import type { ClashBoxElement } from "./clashCheck.ts";

function pointsNear(a: readonly [number, number], b: readonly [number, number], tol = 5): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
}

/**
 * CR-15: Two walls on the same level form a valid architectural junction (not a hard clash) when:
 * 1. L-corner: endpoints meet within tolerance (>= ~16° corner join or end-to-end butt continuation).
 * 2. T-junction: one wall's endpoint touches the other wall's segment within combined half-thickness + tolerance.
 * 3. X-crossing: two non-parallel walls (>= ~16° apart) intersect cleanly across each other.
 * True hard clashes remain flagged: collinear / nearly-parallel overlapping walls, or colliding non-joined solids.
 */
export function wallsFormValidJunction(
  a: ArchitectProject["walls"][number],
  b: ArchitectProject["walls"][number],
): boolean {
  if (a.levelId !== b.levelId) return false;
  const halfSum = (wallThickness(a) + wallThickness(b)) / 2;
  const junctionTol = Math.max(10, halfSum + 5);

  const ua = unit(a.a, a.b);
  const ub = unit(b.a, b.b);
  const cosAngle = Math.abs(ua[0] * ub[0] + ua[1] * ub[1]);

  // 1. L-corner endpoint-to-endpoint or collinear end-to-end butt continuation
  if (
    pointsNear(a.a, b.a, junctionTol) ||
    pointsNear(a.a, b.b, junctionTol) ||
    pointsNear(a.b, b.a, junctionTol) ||
    pointsNear(a.b, b.b, junctionTol)
  ) {
    if (cosAngle < 0.96) return true;
    const sharedEnd =
      pointsNear(a.a, b.a, 5) || pointsNear(a.b, b.b, 5)
        ? ua[0] * ub[0] + ua[1] * ub[1] < 0
        : ua[0] * ub[0] + ua[1] * ub[1] > 0;
    if (sharedEnd) return true;
  }

  // 2. T-junction or clean X-crossing partition intersection
  if (cosAngle < 0.96) {
    for (const pt of [a.a, a.b]) {
      const foot = projectPoint(pt, b.a, b.b, true);
      if (distance(pt, foot) <= junctionTol) return true;
    }
    for (const pt of [b.a, b.b]) {
      const foot = projectPoint(pt, a.a, a.b, true);
      if (distance(pt, foot) <= junctionTol) return true;
    }
    if (intersection(a.a, a.b, b.a, b.b, true)) return true;
  }

  return false;
}

function boxesOverlapXY(
  a: { minX: number; maxX: number; minY: number; maxY: number },
  b: { minX: number; maxX: number; minY: number; maxY: number },
  tol = 10,
): boolean {
  return a.minX <= b.maxX + tol && b.minX <= a.maxX + tol && a.minY <= b.maxY + tol && b.minY <= a.maxY + tol;
}

function stacksCleanlyAtStoreyBoundary(
  a: { minZ: number; maxZ: number; minX: number; maxX: number; minY: number; maxY: number },
  b: { minZ: number; maxZ: number; minX: number; maxX: number; minY: number; maxY: number },
  zTol = 10,
): boolean {
  const meetsVertically = Math.abs(a.maxZ - b.minZ) <= zTol || Math.abs(b.maxZ - a.minZ) <= zTol;
  return meetsVertically && boxesOverlapXY(a, b, 10);
}

export function projectToClashBoxes(project: ArchitectProject): ClashBoxElement[] {
  const levelZ = new Map<string, number>();
  for (const level of project.levels) levelZ.set(level.id, level.elevation);

  const walls = project.walls;
  const wallBoxGeometry = walls.map((wall) => {
    const halfT = wallThickness(wall) / 2;
    const baseZ = levelZ.get(wall.levelId) ?? 0;
    return {
      wall,
      minX: Math.min(wall.a[0], wall.b[0]) - halfT,
      maxX: Math.max(wall.a[0], wall.b[0]) + halfT,
      minY: Math.min(wall.a[1], wall.b[1]) - halfT,
      maxY: Math.max(wall.a[1], wall.b[1]) + halfT,
      minZ: baseZ,
      maxZ: baseZ + wall.height,
    };
  });

  const boxes: ClashBoxElement[] = wallBoxGeometry.map((entry, idx) => {
    const { wall } = entry;
    const connectedIds: string[] = [];
    for (let j = 0; j < wallBoxGeometry.length; j++) {
      if (j === idx) continue;
      const other = wallBoxGeometry[j]!;
      if (wallsFormValidJunction(wall, other.wall)) {
        connectedIds.push(other.wall.id);
      } else if (wall.levelId !== other.wall.levelId && stacksCleanlyAtStoreyBoundary(entry, other)) {
        // Vertically stacked loadbearing/facade walls meeting cleanly at a floor slab boundary are continuity, not clashes.
        connectedIds.push(other.wall.id);
      }
    }
    for (const slab of project.slabs) {
      if (slab.levelId === wall.levelId && Math.abs(slab.offset) <= 10) {
        connectedIds.push(slab.id);
      }
    }
    return {
      id: wall.id,
      label: wall.name,
      category: "wall",
      minX: entry.minX,
      maxX: entry.maxX,
      minY: entry.minY,
      maxY: entry.maxY,
      minZ: entry.minZ,
      maxZ: entry.maxZ,
      connectedIds,
    };
  });

  const colEntries = (project.columns ?? []).map((col) => {
    const baseZ = levelZ.get(col.levelId) ?? 0;
    const hw = col.widthMm / 2, hd = col.depthMm / 2;
    return {
      col,
      minX: col.center[0] - hw,
      maxX: col.center[0] + hw,
      minY: col.center[1] - hd,
      maxY: col.center[1] + hd,
      minZ: baseZ,
      maxZ: baseZ + col.heightMm,
    };
  });

  for (let i = 0; i < colEntries.length; i++) {
    const entry = colEntries[i]!;
    const { col } = entry;
    const hw = col.widthMm / 2;
    const connectedIds: string[] = [];
    for (const wb of wallBoxGeometry) {
      if (
        (wb.wall.levelId === col.levelId && distance(col.center, projectPoint(col.center, wb.wall.a, wb.wall.b, true)) <= wallThickness(wb.wall) / 2 + hw + 10) ||
        (wb.wall.levelId !== col.levelId && stacksCleanlyAtStoreyBoundary(entry, wb))
      ) {
        connectedIds.push(wb.wall.id);
      }
    }
    for (let j = 0; j < colEntries.length; j++) {
      if (j === i) continue;
      const other = colEntries[j]!;
      if (col.levelId !== other.col.levelId && stacksCleanlyAtStoreyBoundary(entry, other)) {
        connectedIds.push(other.col.id);
      }
    }
    boxes.push({
      id: col.id,
      label: col.name,
      category: "column",
      minX: entry.minX,
      maxX: entry.maxX,
      minY: entry.minY,
      maxY: entry.maxY,
      minZ: entry.minZ,
      maxZ: entry.maxZ,
      connectedIds,
    });
  }

  return boxes;
}
