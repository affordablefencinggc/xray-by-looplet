/**
 * I-13: what a CAD import would put in the design, shown before anything is replaced.
 *
 * importDxf (exchange.ts) reads the file into a candidate design without touching the current one. This turns that candidate into a preview:
 * the drawing it would show, its size, what it holds by kind, what was skipped, and what of the current design it would replace. The person
 * then confirms or cancels; cancelling leaves the saved design exactly as it was (the candidate is simply dropped).
 */
import type { ArchitectProject, Point } from "./model.ts";
import { primitives, type Primitive } from "./drawing.ts";
import { flattenSpline, polylineSegments } from "./draftingCurves.ts";

export type ImportSource = "DXF" | "DWG";
export type ImportCandidate = { project: ArchitectProject; warnings: string[]; parametric: boolean };
export type ImportPreview = {
  source: ImportSource;
  /** "design": an unchanged X-Ray DXF restores its full parametric design; "reference": imported geometry, including supported curve objects. */
  kind: "design" | "reference";
  /** `label` is a stable key; `text` is the count in words ("1 circle", "4 lines"). */
  holds: { label: string; count: number; text: string }[];
  /** The drawing's extent in millimetres, or null when it holds nothing drawable. */
  extent: { min: Point; max: Point; widthMm: number; heightMm: number } | null;
  skipped: string[];
  replaces: string;
  items: Primitive[];
};

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Only what the file brought: the reference geometry, never the empty project's default section line or grids. */
function referenceItems(p: ArchitectProject): Primitive[] {
  return [
    ...p.lines.map((l): Primitive => ({ kind: "line", id: l.id, points: [l.a, l.b], stroke: "#2f5f8a", width: 12, role: "drawn" })),
    ...p.circles.map((c): Primitive => ({ kind: "circle", id: c.id, center: c.center, radius: c.radius, stroke: "#2f5f8a", width: 12, role: "drawn" })),
    ...p.arcs.map((a): Primitive => ({ kind: "arc", id: a.id, center: a.center, radius: a.radius, startAngle: a.startAngle, endAngle: a.endAngle, clockwise: a.clockwise, stroke: "#2f5f8a", width: 12, role: "drawn" })),
    ...(p.polylines ?? []).flatMap((e) => polylineSegments(e).map(([a, b]): Primitive => ({ kind: "line", id: e.id, points: [a, b], stroke: "#2f5f8a", width: 12, role: "drawn" }))),
    ...(p.splines ?? []).flatMap((e) => {
      const points = flattenSpline(e);
      return points.slice(1).map((b, i): Primitive => ({ kind: "line", id: e.id, points: [points[i]!, b], stroke: "#2f5f8a", width: 12, role: "drawn" }));
    }),
  ];
}

function extentOf(items: Primitive[]): ImportPreview["extent"] {
  const pts: Point[] = items.flatMap((i) => i.rings?.flat() ?? i.points ?? (i.center ? (i.radius ? [[i.center[0] - i.radius, i.center[1] - i.radius], [i.center[0] + i.radius, i.center[1] + i.radius]] as Point[] : [i.center]) : []));
  if (!pts.length) return null;
  const min: Point = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  const max: Point = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  return { min, max, widthMm: Math.round(max[0] - min[0]), heightMm: Math.round(max[1] - min[1]) };
}

function describe(p: ArchitectProject) {
  const drafted = p.lines.length + p.circles.length + p.arcs.length + (p.polylines?.length ?? 0) + (p.splines?.length ?? 0);
  const parts = [p.walls.length && plural(p.walls.length, "wall"), p.openings.length && plural(p.openings.length, "opening"), p.slabs.length && plural(p.slabs.length, "slab"),
    p.roofs.length && plural(p.roofs.length, "roof"), drafted && plural(drafted, "drafted element")].filter((x): x is string => !!x);
  return parts.length ? parts.join(", ") : "nothing drawn";
}

export function importPreview(candidate: ImportCandidate, current: ArchitectProject, source: ImportSource): ImportPreview {
  const p = candidate.project;
  const items = candidate.parametric ? p.levels.flatMap((l) => primitives(p, l.id, "plan")) : referenceItems(p);
  const held = (label: string, count: number, one: string, many = one + "s") => ({ label, count, text: count === 1 ? `1 ${one}` : `${count} ${many}` });
  const holds = candidate.parametric
    ? [held("levels", p.levels.length, "level"), held("walls", p.walls.length, "wall"), held("doors and windows", p.openings.length, "door or window", "doors and windows"), held("slabs", p.slabs.length, "slab"),
      held("roofs", p.roofs.length, "roof"), held("room tags", p.roomTags.length, "room tag"), held("dimensions", p.dimensions.length + (p.freeDimensions?.length ?? 0), "dimension"), ...((p.blockInstances?.length ?? 0) > 0 ? [held("blocks", p.blockInstances!.length, "block")] : [])]
    : [held("lines", p.lines.length, "line"), held("circles", p.circles.length, "circle"), held("arcs", p.arcs.length, "arc")];
  for (const [label, count, one] of [["polylines", p.polylines?.length ?? 0, "polyline"], ["splines", p.splines?.length ?? 0, "spline"]] as const) {
    if (count) holds.push(held(label, count, one));
  }
  return {
    source,
    kind: candidate.parametric ? "design" : "reference",
    holds,
    extent: extentOf(items),
    skipped: candidate.warnings,
    replaces: `It replaces the current design (${describe(current)}). Undo remains available.`,
    items,
  };
}


export type DesignBackupSummary = {
  name: string;
  revision: number;
  holds: { label: string; count: number; text: string }[];
};

export type DesignBackupPreview = {
  incoming: DesignBackupSummary;
  current: DesignBackupSummary;
  recovery: string;
  scope: string;
};

function designBackupSummary(project: ArchitectProject): DesignBackupSummary {
  const counts = [
    { label: "levels", count: project.levels.length, one: "level" },
    { label: "walls", count: project.walls.length, one: "wall" },
    { label: "openings", count: project.openings.length, one: "opening" },
    { label: "slabs", count: project.slabs.length, one: "slab" },
    { label: "roofs", count: project.roofs.length, one: "roof" },
    { label: "lines", count: project.lines.length, one: "line" },
    { label: "circles", count: project.circles.length, one: "circle" },
    { label: "arcs", count: project.arcs.length, one: "arc" },
    { label: "polylines", count: project.polylines?.length ?? 0, one: "polyline" },
    { label: "splines", count: project.splines?.length ?? 0, one: "spline" },
    { label: "block instances", count: project.blockInstances?.length ?? 0, one: "block instance" },
    { label: "parameters", count: project.parameters?.length ?? 0, one: "parameter" },
    { label: "constraints", count: project.constraints?.length ?? 0, one: "constraint" },
    { label: "grid lines", count: project.grids.length, one: "grid line" },
    { label: "room tags", count: project.roomTags.length, one: "room tag" },
    { label: "dimensions", count: project.dimensions.length + (project.freeDimensions?.length ?? 0), one: "dimension" },
    { label: "drawing layers", count: project.drawingLayers?.length ?? 1, one: "drawing layer" },
    { label: "local origins", count: project.coordinateSystems?.local.length ?? 0, one: "local origin" },
    { label: "drawing sheets", count: project.sheetSet?.sheets.length ?? 1, one: "drawing sheet" },
    { label: "issued drawing sets", count: project.issues?.length ?? 0, one: "issued drawing set" },
    { label: "alteration drafts", count: project.alterationDrafts?.length ?? 0, one: "alteration draft" },
    { label: "alteration issue sets", count: project.alterationIssues?.length ?? 0, one: "alteration issue set" },
    ...((project.columns?.length ?? 0) > 0 ? [{ label: "columns", count: project.columns!.length, one: "column" }] : []),
    ...((project.beams?.length ?? 0) > 0 ? [{ label: "beams", count: project.beams!.length, one: "beam" }] : []),
    ...((project.stairs?.length ?? 0) > 0 ? [{ label: "stairs", count: project.stairs!.length, one: "stair" }] : []),
    ...((project.balustrades?.length ?? 0) > 0 ? [{ label: "balustrades", count: project.balustrades!.length, one: "balustrade" }] : []),
    ...((project.skylights?.length ?? 0) > 0 ? [{ label: "skylights", count: project.skylights!.length, one: "skylight" }] : []),
    ...((project.servicePoints?.length ?? 0) > 0 ? [{ label: "service points", count: project.servicePoints!.length, one: "service point" }] : []),
    ...((project.footings?.length ?? 0) > 0 ? [{ label: "footings", count: project.footings!.length, one: "footing" }] : []),
    ...((project.trusses?.length ?? 0) > 0 ? [{ label: "roof trusses", count: project.trusses!.length, one: "roof truss" }] : []),
  ];
  return { name: project.name, revision: project.revision, holds: counts.map(({ label, count, one }) => ({ label, count, text: count === 1 ? `1 ${one}` : `${count} ${label}` })) };
}

/** I-13: compare the validated architectural backup with the design it would replace before the restore confirmation can save it. */
export function designBackupPreview(current: ArchitectProject, incoming: ArchitectProject): DesignBackupPreview {
  return {
    incoming: designBackupSummary(incoming),
    current: designBackupSummary(current),
    recovery: "The existing saved design snapshot, if present, will be preserved as a recovery copy.",
    scope: "This JSON restores the architectural design record only. It does not replace other project records or stored source files.",
  };
}
