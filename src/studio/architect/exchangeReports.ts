/**
 * I-14: what each conversion supports and what it will lose for THIS design.
 *
 * conversionReport.ts does this for DXF, DWG, IFC and the sheet PDF. This module adds the GeoJSON reference-line export and the BCF 2.1 export, in the same shape:
 * a supported-scope sentence, what the file keeps, and each loss the design actually has, with its count. Only detected losses are listed. Every statement is held
 * against the file the exporter writes in exchangeReports.test.ts.
 */
import type { ArchitectProject } from "./model.ts";
import type { ReportEntry } from "./conversionReport.ts";
import { ifcComponentsForProject, type BcfIssue } from "./bcfExchange.ts";

export type ExchangeFormat = "geojson" | "bcf";
export type ExchangeReport = { format: ExchangeFormat; name: string; scope: string; kept: ReportEntry[]; lost: ReportEntry[] };

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const entry = (id: string, count: number | null, short: string, detail: string): ReportEntry => ({ id, count, short, detail });
const present = (entries: ReportEntry[]) => entries.filter((e) => e.count === null || e.count > 0);

export function geoJsonReport(p: ArchitectProject): ExchangeReport {
  const curves = (p.polylines?.length ?? 0) + (p.splines?.length ?? 0);
  const dimensions = p.dimensions.length + (p.freeDimensions?.length ?? 0);
  const elevated = p.levels.filter((level) => level.elevation !== 0).length;
  return {
    format: "geojson",
    name: "GeoJSON",
    scope: "X-Ray's anchored reference-line profile (xray.reference-lines/v1): straight reference lines as WGS84 line features, placed from the anchor you enter (plan +X east, +Y north, no rotation). Nothing else in the design is written.",
    kept: present([entry("lines", p.lines.length, plural(p.lines.length, "straight reference line"), "each a two-point line feature with its id, revision and level name")]),
    lost: present([
      entry("walls", p.walls.length, plural(p.walls.length, "wall"), "walls are not written, so a GIS application will not see them"),
      entry("openings", p.openings.length, plural(p.openings.length, "door, window or opening", "doors, windows and openings"), "openings are not written"),
      entry("slabs", p.slabs.length, plural(p.slabs.length, "slab"), "slabs are not written"),
      entry("roofs", p.roofs.length, plural(p.roofs.length, "roof"), "roofs are not written"),
      entry("curves", curves, plural(curves, "polyline or spline", "polylines and splines"), "only straight two-point lines are exported; curves and multi-point lines are left out"),
      entry("circles-arcs", p.circles.length + p.arcs.length, plural(p.circles.length + p.arcs.length, "circle or arc", "circles and arcs"), "circles and arcs are not written"),
      entry("rooms", p.roomTags.length, plural(p.roomTags.length, "room tag"), "room names and areas are not written"),
      entry("dimensions", dimensions, plural(dimensions, "dimension"), "annotation is not written"),
      entry("grids", p.grids.length, plural(p.grids.length, "grid line"), "grid lines are not written"),
      entry("levels", elevated, `elevation of ${plural(elevated, "level")}`, "a line carries its level's name only: the level's elevation is not written"),
    ]),
  };
}

export function bcfReport(p: ArchitectProject, issues: readonly BcfIssue[]): ExchangeReport {
  const comments = issues.reduce((n, i) => n + i.comments.length, 0);
  const viewpoints = issues.reduce((n, i) => n + i.viewpoints.length, 0);
  const refs = new Set(issues.flatMap((i) => [...i.componentRefs.map((r) => r.ifcGuid), ...i.viewpoints.flatMap((v) => v.componentGuids)]));
  const attachments = issues.reduce((n, i) => n + i.attachments.length, 0);
  const current = new Set(ifcComponentsForProject(p).map((c) => c.ifcGuid));
  const stale = [...refs].filter((guid) => !current.has(guid)).length;
  return {
    format: "bcf",
    name: "BCF 2.1",
    scope: "BCF 2.1 issue package: topics with their discussion and viewpoints, each viewpoint naming the IFC GlobalIds of the parts it selects (the same ids this design's IFC export writes). No model geometry, drawings or cost data.",
    kept: present([
      entry("topics", issues.length, plural(issues.length, "topic"), "title, description, status and type"),
      entry("comments", comments, plural(comments, "comment"), "author, date and text"),
      entry("viewpoints", viewpoints, plural(viewpoints, "viewpoint"), "a plan-view camera over the design and the selected parts"),
      entry("parts", refs.size, plural(refs.size, "IFC part reference"), "IFC GlobalIds, matching this design's IFC export"),
      entry("attachments", attachments, plural(attachments, "attached file"), "carried inside the package"),
    ]),
    lost: present([
      entry("snapshots", viewpoints, plural(viewpoints, "viewpoint snapshot picture"), "no picture is written beside a viewpoint: the receiving application shows the camera and selection, not the screen you saw"),
      entry("stale-parts", stale, plural(stale, "referenced part") + " no longer in the design", "the stored GlobalId is still written, but an IFC file exported now does not hold that part, so the receiving application cannot match it"),
    ]),
  };
}

/** One sentence naming every counted loss, for the notice after an export. */
export function exchangeLossSummary(report: ExchangeReport): string {
  if (!report.lost.length) return `${report.name} export: no loss detected for this design.`;
  return `${report.name} export does not carry: ${report.lost.map((e) => e.short).join(", ")}.`;
}
