import type { ArchitectProject } from "./model.ts";
import type { BatchPreview } from "./batchEdit.ts";
import { entityLabel } from "./selection.ts";

/**
 * U-10: the words that name one object in a list of the objects an action would change. The selection module names a wall, an opening, a slab, a roof, a room tag or a grid by its own name, but a reference circle, a curve, a
 * line, a polyline, a spline, a dimension, a free dimension, a block instance and a note carry only their kind ("Reference circle"), so a preview of four of them lists four identical lines. These say where each is (the same
 * facts the inspector shows when one is selected). Everything else keeps the label the selection module gives it.
 */
const shown = (n: number) => String(Math.round(n * 1000) / 1000);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const at = (pt: readonly number[]) => `${shown(pt[0]!)}, ${shown(pt[1]!)}`;

export function placedLabel(p: ArchitectProject, id: string): string {
  const kind = () => entityLabel(p, id);
  const circle = p.circles.find((e) => e.id === id); if (circle) return `${kind()} at ${at(circle.center)}, radius ${shown(circle.radius)}`;
  const arc = p.arcs.find((e) => e.id === id); if (arc) return `${kind()} at ${at(arc.center)}, radius ${shown(arc.radius)}`;
  const line = p.lines.find((e) => e.id === id); if (line) return `${kind()} from ${at(line.a)} to ${at(line.b)}`;
  const polyline = (p.polylines ?? []).find((e) => e.id === id); if (polyline) return `${kind()} of ${count(polyline.points.length, "point", "points")} from ${at(polyline.points[0]!)}`;
  const spline = (p.splines ?? []).find((e) => e.id === id); if (spline) return `${kind()} of ${count(spline.controlPoints.length, "control point", "control points")} from ${at(spline.controlPoints[0]!)}`;
  const dimension = p.dimensions.find((e) => e.id === id); if (dimension) return `${kind()} of ${p.walls.find((w) => w.id === dimension.wallId)?.name ?? "a wall"}, offset ${shown(dimension.offset)}`;
  const free = (p.freeDimensions ?? []).find((e) => e.id === id); if (free) return `${kind()} from ${at(free.a)} to ${at(free.b)}`;
  const instance = (p.blockInstances ?? []).find((e) => e.id === id); if (instance) return `${kind()} at ${at(instance.at)}`;
  const note = (p.placedNotes ?? []).find((e) => e.id === id); if (note) return `${kind()} at ${at(note.point)}`;
  return kind();
}

/**
 * The preview with every item named by where its object is: an object the change adds is named in the draft that has it, every other in the design as it is now. Only the labels change; the ids, effects, details, notes, refusal
 * and draft are the preview's own, so Apply commits exactly what it committed before.
 */
export function namePreview(p: ArchitectProject, preview: BatchPreview): BatchPreview {
  return { ...preview, items: preview.items.map((item) => ({ ...item, label: placedLabel(item.effect === "added" ? preview.draft : p, item.id) })) };
}
