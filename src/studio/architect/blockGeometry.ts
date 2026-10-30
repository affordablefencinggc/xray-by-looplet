import type { ArchitectProject, Point } from "./model.ts";
import type { BlockDefinition, BlockInstance, BlockMember } from "./blockSchema.ts";

/**
 * C-10: where an instance's shapes lie on the plan. No other module is imported here, so the drawing can use it without a cycle.
 */
const rad = (degrees: number) => (degrees * Math.PI) / 180;
type Place = Pick<BlockInstance, "at" | "rotation" | "scale">;

/** A point of the definition (relative to the base point) as it lies on the plan: scaled, turned and moved. */
export function placePoint(m: Point, i: Place): Point {
  const c = Math.cos(rad(i.rotation)), s = Math.sin(rad(i.rotation));
  const x = m[0] * i.scale, y = m[1] * i.scale;
  return [i.at[0] + x * c - y * s, i.at[1] + x * s + y * c];
}
/** The shapes of an instance as they lie on the plan. */
export function instanceMembers(def: Pick<BlockDefinition, "members">, i: Place): BlockMember[] {
  const at = (pt: Point) => placePoint(pt, i), turned = rad(i.rotation);
  return def.members.map((m): BlockMember => {
    switch (m.kind) {
      case "line": return { kind: "line", a: at(m.a), b: at(m.b) };
      case "circle": return { kind: "circle", center: at(m.center), radius: m.radius * i.scale };
      case "arc": return { kind: "arc", center: at(m.center), radius: m.radius * i.scale, startAngle: m.startAngle + turned, endAngle: m.endAngle + turned, ...(m.clockwise === undefined ? {} : { clockwise: m.clockwise }) };
      case "polyline": return { kind: "polyline", points: m.points.map(at), closed: m.closed };
      case "spline": return { kind: "spline", controlPoints: m.controlPoints.map(at), tolerance: m.tolerance };
    }
  });
}
/** What one attribute reads on an instance: its own value, or the block's default while it has none. */
export const attributeValue = (def: Pick<BlockDefinition, "attributes">, i: Pick<BlockInstance, "values">, tag: string): string => i.values[tag] ?? def.attributes.find((a) => a.tag === tag)?.defaultValue ?? "";

/** The points that bound every instance on the plan (for the plan's extent): each shape's points, a circle or arc by the corners of its box. */
export function blockExtent(p: Pick<ArchitectProject, "blockDefinitions" | "blockInstances">): Point[] {
  const out: Point[] = [];
  for (const i of p.blockInstances ?? []) {
    const def = (p.blockDefinitions ?? []).find((d) => d.id === i.definitionId);
    if (!def) continue;
    out.push(i.at);
    for (const m of instanceMembers(def, i)) {
      if (m.kind === "line") out.push(m.a, m.b);
      else if (m.kind === "polyline") out.push(...m.points);
      else if (m.kind === "spline") out.push(...m.controlPoints);
      else out.push([m.center[0] - m.radius, m.center[1] - m.radius], [m.center[0] + m.radius, m.center[1] + m.radius]);
    }
  }
  return out;
}
