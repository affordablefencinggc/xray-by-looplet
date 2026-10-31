import type { ArchitectProject } from "./model.ts";

/**
 * The inspector's heading for a selected annotation that no other part of the heading names: a free dimension, a wall dimension or an arc read "Design settings" in the right-hand inspector, as a
 * polyline and a spline did before they were named. Null for anything else (a wall, an opening, a slab, a roof, a reference line or circle, a grid, a room, a curve), which the inspector names itself.
 */
export function annotationHeading(p: ArchitectProject, id: string | null | undefined): string | null {
  if (!id) return null;
  if (p.dimensions.some((d) => d.id === id)) return "Dimension";
  if ((p.freeDimensions ?? []).some((d) => d.id === id)) return "Free dimension";
  if ((p.placedNotes ?? []).some((e) => e.id === id)) return "Note";
  if (p.arcs.some((a) => a.id === id)) return "Arc";
  const block = (p.blockInstances ?? []).find((i) => i.id === id);
  if (block) return "Block " + ((p.blockDefinitions ?? []).find((d) => d.id === block.definitionId)?.name ?? "");
  return null;
}
