import type { ArchitectProject } from "./model.ts";
import type { LifecycleStatus } from "./lifecycle.ts";

export const LIFECYCLE_STATUSES = ["unassigned", "existing", "demolished", "new", "repaired"] as const;
export type LifecycleDisplayStatus = (typeof LIFECYCLE_STATUSES)[number];

export const LIFECYCLE_APPEARANCE: Record<LifecycleDisplayStatus, { label: string; color: string }> = {
  unassigned: { label: "Unassigned", color: "#7e858a" },
  existing: { label: "Existing", color: "#3b6f91" },
  demolished: { label: "Demolished", color: "#b54c48" },
  new: { label: "New", color: "#287a62" },
  repaired: { label: "Repaired", color: "#a66d17" },
};

export type LifecycleElementCounts = Record<LifecycleDisplayStatus, number>;

/** Counts visible authored physical elements once, regardless of how many meshes render them. */
export function lifecycleElementCounts(
  project: ArchitectProject,
  levelId: string,
  roofsVisible = true,
): LifecycleElementCounts {
  const counts: LifecycleElementCounts = { unassigned: 0, existing: 0, demolished: 0, new: 0, repaired: 0 };
  const inView = (elementLevelId: string) => levelId === "all" || elementLevelId === levelId;
  const wallsById = new Map(project.walls.map((wall) => [wall.id, wall]));
  const add = (status: LifecycleStatus | undefined) => { counts[status ?? "unassigned"] += 1; };

  for (const wall of project.walls) if (inView(wall.levelId)) add(wall.lifecycle?.status);
  for (const opening of project.openings) {
    if (opening.kind === "void") continue;
    const host = wallsById.get(opening.wallId);
    if (host && inView(host.levelId)) add(opening.lifecycle?.status);
  }
  for (const slab of project.slabs) if (inView(slab.levelId)) add(slab.lifecycle?.status);
  if (roofsVisible) for (const roof of project.roofs) if (inView(roof.levelId)) add(roof.lifecycle?.status);

  return counts;
}
