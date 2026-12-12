import type { SavedStudy } from "./serviceStudy.ts";
import type { ArchitectProject } from "./model.ts";

export const serviceColours = { hvac: "#2675bd", plumbing: "#058978", electrical: "#cd8403", fire: "#d14545" };
type XYZ = [number, number, number];
export type ServiceLeg = { id: string; colour: string; centre: XYZ; size: XYZ };

/** Map the engine's positive-down plan Y to Design's positive Z. The GLB viewer
 * uses its own right-handed conversion. Split risers at storey boundaries. */
export function serviceLegs(study: SavedStudy, levels: ArchitectProject["levels"], visibleLevel = "all") {
  const level = levels.find(l => l.id === visibleLevel);
  if (!level && visibleLevel !== "all") return [];
  const low = level?.elevation ?? -Infinity;
  const high = level ? Math.min(Infinity, ...levels.filter(l => l.elevation > low).map(l => l.elevation)) : Infinity;
  const legs: ServiceLeg[] = [];
  for (const row of study.routes) {
    const half = row.size.map(n => Math.ceil(n / 2));
    for (let i = 1; i < row.points.length; i++) {
      const a = row.points[i - 1], b = row.points[i];
      const lo = a.map((n, k) => Math.min(n, b[k]) - half[k]);
      const hi = a.map((n, k) => Math.max(n, b[k]) + half[k]);
      lo[2] = Math.max(lo[2], low);
      hi[2] = Math.min(hi[2], high);
      if (lo[2] >= hi[2]) continue;
      const centre = [0, 2, 1].map(k => (lo[k] + hi[k]) / 2000) as XYZ;
      const size = [0, 2, 1].map(k => (hi[k] - lo[k]) / 1000) as XYZ;
      legs.push({ id: row.id, colour: serviceColours[row.trade], centre, size });
    }
  }
  return legs;
}
