/**
 * I-14: what each conversion of a design supports, and what it will lose for THIS design.
 *
 * X-Ray converts an authored design four ways: a DXF drawing, a DWG drawing (the same DXF, translated by the desktop app), an IFC4 model and
 * a vector PDF sheet. None of them carries everything the design holds. Each report below is computed from the design itself, before the
 * export runs, and lists what the file will keep and each thing it will not carry, with its count, so the person knows before sharing a
 * file what the other side will not see. Every statement here is held against the file the exporter writes in conversionReport.test.ts.
 */
import type { ArchitectProject } from "./model.ts";
import { authoredSheets } from "./authoredSheetSet.ts";
import { printable } from "./pdfText.ts";
import { paperSize, sheetViewports, viewportBox } from "./sheets.ts";
import { calloutGlyph, type Callout } from "./sheetCallouts.ts";
import type { Primitive } from "./drawing.ts";
import { hiddenIds } from "./drawingLayers.ts";
import { localOriginsOf, projectOriginOf } from "./coordinateSystems.ts";
import { dxfNoteScale } from "./notes.ts";
import { isPierFootingSlab } from "./ifc.ts";

export type ConversionFormat = "dxf" | "dwg" | "ifc" | "pdf";
/** One line of a report: `short` is the counted phrase used in the summary sentence, `detail` says why or how. */
export type ReportEntry = { id: string; count: number | null; short: string; detail: string };
export type ConversionReport = { format: ConversionFormat; name: string; scope: string; kept: ReportEntry[]; lost: ReportEntry[] };

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** Only the entries the design actually has: a report lists detected losses, not every loss the format could have. */
const present = (entries: (ReportEntry | false)[]) => entries.filter((e): e is ReportEntry => e !== false && (e.count === null || e.count > 0));
const entry = (id: string, count: number | null, short: string, detail: string): ReportEntry => ({ id, count, short, detail });

const liveSheets = (p: ArchitectProject) => authoredSheets(p).sheets.filter((s) => !s.archived).length;
const curves = (p: ArchitectProject) => (p.polylines?.length ?? 0) + (p.splines?.length ?? 0);
const drafting = (p: ArchitectProject) => p.lines.length + p.circles.length + p.arcs.length + curves(p);
const blockCount = (p: ArchitectProject) => p.blockInstances?.length ?? 0;
const dimensionCount = (p: ArchitectProject) => p.dimensions.length + (p.freeDimensions?.length ?? 0);
const doors = (p: ArchitectProject) => p.openings.filter((o) => o.kind === "door").length;

export function ifcReport(p: ArchitectProject): ConversionReport {
  const statused = [...p.walls, ...p.openings, ...p.slabs, ...p.roofs].filter((e) => e.lifecycle).length;
  const costed = p.walls.flatMap((w) => w.layers).filter((l) => l.rateM2 !== null || l.supplierReference.trim() !== "").length;
  const footingCount = p.slabs.filter((s) => isPierFootingSlab(s)).length;
  const floorSlabCount = p.slabs.length - footingCount;
  const windowCount = p.openings.filter((o) => o.kind === "window").length + (p.skylights?.length ?? 0);
  const columnCount = p.columns?.length ?? 0;
  const beamCount = p.beams?.length ?? 0;
  const railingCount = p.balustrades?.length ?? 0;
  const stairCount = p.stairs?.length ?? 0;
  const elevatorCount = p.elevators?.length ?? 0;
  return {
    format: "ifc",
    name: "IFC",
    scope: "IFC4 model: project, site, building and storeys; walls with their layer build-ups, doors, windows (including skylights), unfilled openings, slabs, footings, columns, beams, railings, stairs, elevators and roof surfaces, each with its X-Ray id as its tag. No drawings, annotation or cost data.",
    kept: present([
      entry("storeys", p.levels.length, plural(p.levels.length, "storey"), "building storeys at their floor levels"),
      entry("walls", p.walls.length, plural(p.walls.length, "wall"), "solid walls, each with its layer build-up as a material layer set"),
      entry("doors", doors(p), plural(doors(p), "door"), "nominal opening envelopes filling a void in their wall; hardware unspecified"),
      entry("windows", windowCount, plural(windowCount, "window"), "nominal opening envelopes filling a void in their wall plus roof skylights"),
      entry("voids", p.openings.filter((o) => o.kind === "void").length, plural(p.openings.filter((o) => o.kind === "void").length, "unfilled opening"), "voids cut in their wall, with no door or window"),
      entry("slabs", floorSlabCount, plural(floorSlabCount, "slab"), "floor slabs at their thickness and level"),
      entry("footings", footingCount, plural(footingCount, "footing"), "pier and pad footings exported as IfcFooting"),
      entry("columns", columnCount, plural(columnCount, "column"), "structural columns and posts exported as IfcColumn"),
      entry("beams", beamCount, plural(beamCount, "beam"), "structural beams exported as IfcBeam"),
      entry("railings", railingCount, plural(railingCount, "railing"), "balustrades and railings exported as IfcRailing"),
      entry("stairs", stairCount, plural(stairCount, "stair"), "stairs exported as IfcStair"),
      entry("elevators", elevatorCount, plural(elevatorCount, "elevator"), "elevators exported as IfcTransportElement (.ELEVATOR.)"),
      entry("roofs", p.roofs.length, plural(p.roofs.length, "roof"), "roof surfaces with their fascia and gutter shells; build-up unspecified"),
    ]),
    lost: present([
      // The one line that covers what is not counted below, as the DXF, PDF and GeoJSON reports each have one: an IFC holds the model, and seven kinds of design information never reach the file (ifcReportCollective.test.ts holds this line to the file).
      entry("editable-design", null, "the editable X-Ray design", "an IFC holds the model, not the design around it: drawing layers and their hidden and locked states, parameters and constraints, the project and local origins, the issued drawing set and its history, saved alteration drafts, free-text design notes, and the project address and design revision stay in X-Ray; an IFC cannot be opened as a design, so keep a backup to reopen it"),
      entry("rooms", p.roomTags.length, plural(p.roomTags.length, "room tag"), "no IfcSpace is written, so room names and areas stay in X-Ray"),
      entry("dimensions", dimensionCount(p), plural(dimensionCount(p), "dimension"), "annotation is not written to the model"),
      entry("grids", p.grids.length, plural(p.grids.length, "grid line"), "no IfcGrid is written"),
      entry("drafting", drafting(p), (curves(p) ? plural(drafting(p), "drafted line, circle, arc, polyline or spline", "drafted lines, circles, arcs, polylines and splines") : plural(drafting(p), "drafted line, circle or arc", "drafted lines, circles and arcs")), "2D drafting is not part of the model"),
      entry("blocks", blockCount(p), plural(blockCount(p), "block instance"), "a block is not part of the model, so its definition, its instances and their attribute values stay in X-Ray"),
      entry("door-operation", doors(p), `hinge side and swing of ${plural(doors(p), "door")}`, "written as the NOTDEFINED operation type; the plan swing is not in the model"),
      entry("lifecycle", statused, `existing, new, demolished or repaired status of ${plural(statused, "element")}`, "no phase or status property is written"),
      entry("demolition", p.openings.filter((o) => o.demolitionDisposition).length, plural(p.openings.filter((o) => o.demolitionDisposition).length, "demolition disposition"), "infill or retained-void intent is not written"),
      entry("rates", costed, `rates or supplier references of ${plural(costed, "wall layer")}`, "cost data stays in X-Ray"),
      entry("drawings", liveSheets(p), plural(liveSheets(p), "drawing sheet"), "IFC carries the model, not the sheets, views, title block or plot styles"),
    ]),
  };
}

function drawingLosses(p: ArchitectProject): ReportEntry[] {
  const dashed = p.grids.length + 1; // every grid line and the section line A-A are drawn dashed in X-Ray
  return present([
    entry("heights", p.walls.length, `heights of ${plural(p.walls.length, "wall")}`, "a 2D plan only: wall, sill and slab heights are not drawn"),
    entry("roofs", p.roofs.length, plural(p.roofs.length, "roof"), "roofs are not drawn on the plan"),
    entry("linetypes", dashed, plural(dashed, "dashed line"), "grid and section lines are drawn continuous: the file declares only the CONTINUOUS line type"),
    entry("dimensions", dimensionCount(p), plural(dimensionCount(p), "dimension"), "written as lines and text, not dimension entities: they do not update when the geometry is edited in CAD"),
    entry("fills", p.walls.length + p.slabs.length, `fill colours of ${plural(p.walls.length + p.slabs.length, "wall and slab", "walls and slabs")}`, "outlines only, on colour 7; wall hatching is written as lines"),
    entry("plot-styles", p.plotStyles ? 1 : 0, "the declared pen colours and line weights", "plot styles are not written"),
    entry("drawings", liveSheets(p), plural(liveSheets(p), "drawing sheet"), "sheets, the title block, the scale bar and the section view are not exported"),
  ]);
}

export function dxfReport(p: ArchitectProject): ConversionReport {
  // C-06: a design with a layer table is written one DXF layer per drawing layer; a design without one keeps a LEVEL_ layer per level.
  const layers = p.drawingLayers, origin = projectOriginOf(p), origins = localOriginsOf(p);
  return {
    format: "dxf",
    name: "DXF",
    scope: `ASCII DXF (AC1027) in millimetres: the plan of each level as lines, polylines, circles, arcs and text on ${layers ? "one layer per drawing layer" : "one layer per level"}, with the X-Ray design embedded for X-Ray to restore while the drawing is unchanged.`,
    kept: present([
      entry("plan", p.levels.length, `the plan of ${plural(p.levels.length, "level")}`, `walls, openings and swings, slab outlines, room names and areas, dimensions, grids and drafting, on ${layers ? "the layer each object is on (levels are told apart by their elevation)" : "discipline layers A-WALL, A-DOOR, A-GLAZ, A-ANNO-TEXT, A-ANNO-DIMS, A-AREA (with LEVEL_<level name> fallback)"}`),
      origin !== undefined && entry("coordinates", null, "the project's world coordinates", `written in world coordinates: the project origin (E ${origin.easting} m, N ${origin.northing} m, height ${origin.height} m) is added to every point, in millimetres`),
      origins.length > 0 && entry("local-origins", origins.length, plural(origins.length, "local origin"), "each written as a named UCS (user coordinate system) at its place in the file's coordinates"),
      entry("polylines", p.polylines?.length ?? 0, plural(p.polylines?.length ?? 0, "polyline"), "each written as one LWPOLYLINE with its vertices exact, open or closed"),
      entry("splines", p.splines?.length ?? 0, plural(p.splines?.length ?? 0, "spline"), "each written as one SPLINE of degree 3 with its control points, knots and tolerance (as the fit tolerance); a changed drawing is read back as straight segments within 1 mm"),
      entry("blocks", blockCount(p), plural(blockCount(p), "block instance"), `each block written as a BLOCK (its shapes on layer 0, an ATTDEF for each attribute) and each instance as an INSERT with its place, turn, one scale and an ATTRIB for each attribute value; a changed drawing is read back with its blocks, except nested, mirrored or unevenly scaled ones`),
      entry("notes", p.placedNotes?.length ?? 0, plural(p.placedNotes?.length ?? 0, "note"), `each line of text written as a TEXT entity, its letters at the paper height of the note times the sheet scale (1:${dxfNoteScale(p)}), so they plot at that height at 1:${dxfNoteScale(p)}; a leader is written as lines; text edited in CAD is not read back as a note`),
      layers !== undefined && entry("layers", layers.length, plural(layers.length, "drawing layer"), "each written as a DXF layer of the same name: a hidden layer frozen and a locked layer locked, with everything on a hidden layer still in the file"),
      entry("embedded-design", null, "the full X-Ray design", "embedded and bound to the drawing by a SHA-256 hash: X-Ray restores it exactly while the drawn entities are unchanged; other CAD applications ignore it"),
    ]),
    lost: drawingLosses(p),
  };
}

export function dwgReport(p: ArchitectProject): ConversionReport {
  return {
    format: "dwg",
    name: "DWG",
    scope: "DWG 2013, translated from the DXF drawing on this computer by the desktop app's local translator. Not available in the web app.",
    kept: present([
      entry("plan", p.levels.length, `the plan of ${plural(p.levels.length, "level")}`, "the DXF's drawn entities, translated to DWG"),
    ]),
    lost: [
      entry("editable-design", null, "the editable X-Ray design", "the translator keeps drawing entities only; keep the DXF or a backup to reopen the design in X-Ray"),
      ...present([entry("blocks-dwg", blockCount(p), plural(blockCount(p), "block instance"), "written to the DXF as BLOCK and INSERT; whether the desktop translator keeps them as blocks has not been checked, so keep the DXF if the blocks matter")]),
      ...present([entry("splines-dwg", p.splines?.length ?? 0, plural(p.splines?.length ?? 0, "spline"), "written to the DXF as SPLINE; whether the desktop translator keeps a SPLINE as a spline has not been checked, so keep the DXF if the curve matters")]),
      ...drawingLosses(p),
    ],
  };
}

/** The points a primitive occupies, the way the sheet measures a drawing (drawingBounds in sheets.ts). */
const extentPoints = (item: Primitive): [number, number][] =>
  item.rings?.flat() ?? item.points ?? (item.center ? [item.center, ...(item.radius ? [[item.center[0] - item.radius, item.center[1] - item.radius], [item.center[0] + item.radius, item.center[1] + item.radius]] as [number, number][] : [])] : []);

export function pdfReport(p: ArchitectProject, options: { callouts?: readonly Callout[] } = {}): ConversionReport {
  const viewports = sheetViewports(p), [w, h] = paperSize(p);
  const level = (id: string) => p.levels.find((l) => l.id === id)?.name ?? id;
  const texts = new Set<string>([p.name, p.address || "Project address not specified", `${p.sheet.number} | REV ${p.designRevision} | ${p.sheet.size}`]);
  const clipped = new Set<string>();
  for (const v of viewports) {
    texts.add(`${v.view.toUpperCase()} / ${level(v.levelId)} / 1:${v.scale}`);
    const { items, box } = viewportBox(p, v), slack = 1;
    items.forEach((item, index) => {
      if (item.kind === "text" && item.text) texts.add(item.text);
      if (extentPoints(item).some(([x, y]) => x < box[0] - slack || y < box[1] - slack || x > box[0] + box[2] + slack || y > box[1] + box[3] + slack)) clipped.add(item.id ?? "item-" + index);
    });
  }
  for (const callout of options.callouts ?? []) for (const t of calloutGlyph(callout).texts) texts.add(t.text);
  const unprintable = [...texts].filter((t) => printable(t) !== t.normalize("NFC"));
  const planned = new Set(viewports.filter((v) => v.view === "plan").map((v) => v.levelId));
  const missing = p.levels.filter((l) => !planned.has(l.id) && [...p.walls, ...p.slabs, ...p.roofs, ...p.lines, ...p.circles, ...p.arcs, ...p.roomTags, ...(p.freeDimensions ?? [])].some((e) => e.levelId === l.id));
  const views = viewports.map((v) => `${v.view === "plan" ? "plan" : v.view + " view"} of ${level(v.levelId)} at 1:${v.scale}`).join("; ");
  return {
    format: "pdf",
    name: "PDF",
    scope: `Vector PDF of sheet ${p.sheet.number} (${p.sheet.size}, ${w} x ${h} mm): its viewports drawn as lines, fills and text at their scale, the title block, scale bar, north arrow and placed callouts. A drawing for people to read and print; it cannot be imported back as a design.`,
    kept: present([
      entry("viewports", viewports.length, plural(viewports.length, "viewport"), views),
      entry("title-block", null, "the title block", "design name, address, sheet number, revision, model revision, scale bar and north arrow"),
      entry("callouts", options.callouts?.length ?? 0, plural(options.callouts?.length ?? 0, "callout"), "detail callouts with links to their sheets"),
    ]),
    lost: present([
      entry("editable-design", null, "the editable X-Ray design", "a PDF holds drawn lines and text only"),
      entry("characters", unprintable.length, plural(unprintable.length, "text"), "the PDF font has no glyph for some characters, which print as a question mark: " + unprintable.map((t) => `"${t}" prints as "${printable(t)}"`).join("; ")),
      entry("levels", missing.length, plural(missing.length, "level"), "with drawn elements and no plan viewport on this sheet: " + missing.map((l) => l.name).join(", ")),
      entry("clipped", clipped.size, plural(clipped.size, "drawn element"), "run past their viewport frame and are cut off at it; choose a smaller scale or a larger viewport"),
      entry("hidden-layers", hiddenIds(p).size, plural(hiddenIds(p).size, "object on a hidden layer", "objects on hidden layers"), "a hidden layer is not drawn on the sheet; show the layer to print what is on it"),
    ]),
  };
}

export function conversionReport(p: ArchitectProject, format: ConversionFormat, options: { callouts?: readonly Callout[] } = {}): ConversionReport {
  return format === "ifc" ? ifcReport(p) : format === "dxf" ? dxfReport(p) : format === "dwg" ? dwgReport(p) : pdfReport(p, options);
}

/** One sentence naming every detected loss with its count, for the notice shown after an export. */
export function lossSummary(report: ConversionReport): string {
  return report.lost.length
    ? `${report.name} export does not carry: ${report.lost.map((e) => e.short).join(", ")}.`
    : `${report.name} export: no loss detected for this design.`;
}
