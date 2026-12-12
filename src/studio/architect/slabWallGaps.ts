import { polygonArea, polygonIntersection, slabHasSlope, slabPolygonsWithVoids, wallSolids } from "./geometry.ts";
import type { ArchitectProject, Slab } from "./model.ts";

export type SlabWallGap = { wallId: string; wallName: string; gapMm: number };

/** Geometric clearance in the authored model only. A space may intentionally contain other floor components. */
export function slabWallGaps(project: ArchitectProject, slab: Slab): SlabWallGap[] {
  const level = project.levels.find(l => l.id === slab.levelId);
  if (!level || slabHasSlope(slab)) return [];
  let lower: ArchitectProject["levels"][number] | undefined;
  for (const candidate of project.levels) {
    if (candidate.elevation < level.elevation && (!lower || candidate.elevation > lower.elevation)) lower = candidate;
  }
  if (!lower) return [];
  const underside = level.elevation + slab.offset - slab.thickness;
  const candidates = new Map<string, SlabWallGap>();
  for (const wall of project.walls) {
    if (wall.levelId !== lower.id || wall.attachTopToRoof) continue;
    const gapMm = Math.round((underside - lower.elevation - wall.height) * 1000) / 1000;
    if (gapMm > 0) candidates.set(wall.id, { wallId: wall.id, wallName: wall.name, gapMm });
  }
  if (!candidates.size) return [];
  const footprint = slabPolygonsWithVoids(slab, project);
  if (!footprint.length) return [];

  // Test only material at the wall head. Doors, cavities, stairwells and touching edges provide no shared area.
  const gaps: SlabWallGap[] = [];
  for (const solid of wallSolids({ ...project, levels: [lower] })) {
    const gap = candidates.get(solid.wallId);
    if (!gap || solid.kind === "void" || solid.topAt || Math.abs(underside - solid.top - gap.gapMm) > 0.0005) continue;
    if (polygonArea(polygonIntersection(footprint, solid.polygons)) > 0) {
      gaps.push(gap);
      candidates.delete(solid.wallId);
      if (!candidates.size) break;
    }
  }
  return gaps;
}
