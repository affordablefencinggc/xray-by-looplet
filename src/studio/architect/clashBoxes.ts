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

export function projectToClashBoxes(project: ArchitectProject): ClashBoxElement[] {
  const levelZ = new Map<string, number>();
  for (const level of project.levels) levelZ.set(level.id, level.elevation);

  const walls = project.walls;
  const boxes: ClashBoxElement[] = walls.map((wall) => {
    const halfT = wallThickness(wall) / 2;
    const baseZ = levelZ.get(wall.levelId) ?? 0;
    const connectedIds: string[] = [];
    for (const other of walls) {
      if (other.id === wall.id) continue;
      if (wallsFormValidJunction(wall, other)) {
        connectedIds.push(other.id);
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
      minX: Math.min(wall.a[0], wall.b[0]) - halfT,
      maxX: Math.max(wall.a[0], wall.b[0]) + halfT,
      minY: Math.min(wall.a[1], wall.b[1]) - halfT,
      maxY: Math.max(wall.a[1], wall.b[1]) + halfT,
      minZ: baseZ,
      maxZ: baseZ + wall.height,
      connectedIds,
    };
  });

  for (const col of project.columns ?? []) {
    const baseZ = levelZ.get(col.levelId) ?? 0;
    const hw = col.widthMm / 2, hd = col.depthMm / 2;
    const connectedIds = walls
      .filter((w) => w.levelId === col.levelId && distance(col.center, projectPoint(col.center, w.a, w.b, true)) <= wallThickness(w) / 2 + hw + 10)
      .map((w) => w.id);
    boxes.push({
      id: col.id,
      label: col.name,
      category: "column",
      minX: col.center[0] - hw,
      maxX: col.center[0] + hw,
      minY: col.center[1] - hd,
      maxY: col.center[1] + hd,
      minZ: baseZ,
      maxZ: baseZ + col.heightMm,
      connectedIds,
    });
  }

  return boxes;
}
