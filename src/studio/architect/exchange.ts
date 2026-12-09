import DxfParser from "dxf-parser";
import { emptyProject, validateProject, uuid, type ArchitectProject, type Point } from "./model.ts";
import { primitives } from "./drawing.ts";
import { dxfNoteScale } from "./notes.ts";
import { DEFAULT_LAYER_ID, layerIndex } from "./drawingLayers.ts";
import { dxfLayerNames, dxfLayerTable, importedLayers, readDxfLayerTable, withEveryLayerShown } from "./dxfLayers.ts";
import { dxfShift, localOriginsFromUcs, readDxfUcsTable, rebaseFor, ucsTable } from "./dxfOrigins.ts";
import { curveEntities, polylineAppIdTable, readPolylineObject, readSpline, readSplineObject, readSplineTolerances } from "./dxfCurves.ts";
import { blocksSection, insertEntities, readDxfBlocks, readInsertAttributes } from "./dxfBlocks.ts";
const hash = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
export async function exportDxf(project: ArchitectProject) {
  const p = validateProject(project),
    out: string[] = [],
    put = (...values: (string | number)[]) => out.push(...values.map(String));
  let nextHandle = 0x100;
  const handle = () => (nextHandle++).toString(16).toUpperCase();
  // C-06: a design with a layer table is written one DXF layer per drawing layer (a hidden layer too, as a frozen one); without one, one LEVEL_ layer per level, as it always was.
  const names = dxfLayerNames(p),
    drawn = withEveryLayerShown(p),
    onLayer = layerIndex(p),
    // C-05: with a project origin the drawing is written in world coordinates (millimetres east, north and up); without one the shift is zero and the file is as it always was.
    shift = dxfShift(p),
    layerFor = (id: string | undefined, level: { name: string }) => (names ? names.get(onLayer.get(id ?? "") ?? DEFAULT_LAYER_ID)! : "LEVEL_" + level.name.replace(/[^a-z0-9_-]/gi, "_")),
    // C-01 and C-02: a polyline and a spline are written as their own entities below, not as the straight pieces the plan draws them with.
    // C-10: a block instance is written as an INSERT below, not as the shapes the plan draws it with.
    curves = new Set([...(p.polylines ?? []), ...(p.splines ?? []), ...(p.blockInstances ?? [])].map((e) => e.id));
  // C-12 (b): a note's letters are written at their paper height times the sheet scale, so they plot at that height at that scale.
  const noteScale = dxfNoteScale(p);
  for (const l of p.levels)
    for (const item of primitives(drawn, l.id, "plan", noteScale)) {
      if (item.id && curves.has(item.id)) continue;
      const layer = layerFor(item.id, l),
        at = (pt: Point) => [10, shift.dx + pt[0], 20, shift.dy - pt[1], 30, shift.dz + l.elevation];
      if (item.kind === "line")
        put(
          0,
          "LINE",
          5,
          handle(),
          100,
          "AcDbEntity",
          8,
          layer,
          100,
          "AcDbLine",
          ...at(item.points![0]),
          11,
          shift.dx + item.points![1][0],
          21,
          shift.dy - item.points![1][1],
          31,
          shift.dz + l.elevation,
        );
      else if (item.kind === "path") {
        for (const ring of item.rings!) {
          const pts =
            ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]
              ? ring.slice(0, -1)
              : ring;
          put(0, "LWPOLYLINE", 5, handle(), 100, "AcDbEntity", 8, layer, 100, "AcDbPolyline", 90, pts.length, 70, 1, 38, shift.dz + l.elevation);
          for (const pt of pts) put(10, shift.dx + pt[0], 20, shift.dy - pt[1]);
        }
      } else if (item.kind === "circle")
        put(0, "CIRCLE", 5, handle(), 100, "AcDbEntity", 8, layer, 100, "AcDbCircle", ...at(item.center!), 40, item.radius!);
      else if (item.kind === "arc") {
        let start = (-item.endAngle! * 180) / Math.PI,
          end = (-item.startAngle! * 180) / Math.PI;
        if (item.clockwise) [start, end] = [end, start];
        put(
          0,
          "ARC",
          5,
          handle(),
          100,
          "AcDbEntity",
          8,
          layer,
          100,
          "AcDbCircle",
          ...at(item.center!),
          40,
          item.radius!,
          100,
          "AcDbArc",
          50,
          ((start % 360) + 360) % 360,
          51,
          ((end % 360) + 360) % 360,
        );
      } else
        put(
          0,
          "TEXT",
          5,
          handle(),
          100,
          "AcDbEntity",
          8,
          layer,
          100,
          "AcDbText",
          ...at(item.center!),
          40,
          item.size ?? 150,
          1,
          (item.text ?? "").replace(/[\r\n]/g, " "),
        );
    }
  out.push(...curveEntities(p, layerFor, shift), ...insertEntities(p, layerFor, shift));
  // C-10: the BLOCKS section is covered by the hash as well, so a block edited in CAD is not mistaken for X-Ray's own design.
  const blocks = blocksSection(p),
    body = out.join("\n") + "\n",
    blocksText = blocks.length ? blocks.slice(4, -2).join("\n") + "\n" : "",
    payload = JSON.stringify({ hash: await hash(body + blocksText), project: p }),
    encoded = btoa(unescape(encodeURIComponent(payload))),
    chunks = encoded.match(/.{1,180}/g) ?? [],
    layers = dxfLayerTable(p, names);
  return [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$ACADVER",
    "1",
    "AC1027",
    "9",
    "$HANDSEED",
    "5",
    Math.max(nextHandle + 16, 0x1000).toString(16).toUpperCase(),
    "9",
    "$INSUNITS",
    "70",
    "4",
    "0",
    "ENDSEC",
    ...chunks.flatMap((c, i) => ["999", `XRAY_MODEL:${i}:${chunks.length}:${c}`]),
    // Strict CAD readers resolve each entity's layer through this table.
    // Entity geometry (and the embedded model's body hash) remains unchanged.
    "0",
    "SECTION",
    "2",
    "TABLES",
    "0",
    "TABLE",
    "2",
    "LTYPE",
    "100",
    "AcDbSymbolTable",
    "70",
    "1",
    "0",
    "LTYPE",
    "100",
    "AcDbSymbolTableRecord",
    "100",
    "AcDbLinetypeTableRecord",
    "2",
    "CONTINUOUS",
    "70",
    "0",
    "3",
    "Solid line",
    "72",
    "65",
    "73",
    "0",
    "40",
    "0",
    "0",
    "ENDTAB",
    "0",
    "TABLE",
    "2",
    "LAYER",
    "100",
    "AcDbSymbolTable",
    "70",
    String(layers.length),
    ...layers.flatMap(({ name, flags, colour }) => [
      "0",
      "LAYER",
      "100",
      "AcDbSymbolTableRecord",
      "100",
      "AcDbLayerTableRecord",
      "2",
      name,
      "70",
      String(flags),
      "62",
      String(colour),
      "6",
      "CONTINUOUS",
    ]),
    "0",
    "ENDTAB",
    ...polylineAppIdTable(p),
    ...ucsTable(p, shift),
    "0",
    "ENDSEC",
    ...(blocks.length ? blocks : ["0", "SECTION", "2", "BLOCKS", "0", "ENDSEC"]),
    "0",
    "SECTION",
    "2",
    "ENTITIES",
    body.trimEnd(),
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "OBJECTS",
    "0",
    "DICTIONARY",
    "5",
    "C",
    "100",
    "AcDbDictionary",
    "0",
    "ENDSEC",
    "0",
    "EOF",
    "",
  ].join("\n");
}
export async function importDxf(text: string, jobId: string) {
  if (text.length > 12e6) throw Error("DXF exceeds 12 MB.");
  if (/^AC10\d\d/.test(text))
    throw Error(
      "Open this DWG in the Windows desktop app, or export an ASCII DXF from your CAD application.",
    );
  const normalized = text.replace(/\r/g, ""),
    body = normalized.match(/0\nSECTION\n2\nENTITIES\n([\s\S]*?)0\nENDSEC/)?.[1],
    parts = [...normalized.matchAll(/^XRAY_MODEL:(\d+):(\d+):([A-Za-z0-9+/=]+)$/gm)];
  if (parts.length && body) {
    try {
      const encoded = parts
          .sort((a, b) => Number(a[1]) - Number(b[1]))
          .map((p) => p[3])
          .join(""),
        payload = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (payload.hash === (await hash(body + (normalized.match(/0\nSECTION\n2\nBLOCKS\n([\s\S]*?)0\nENDSEC/)?.[1] ?? "")))) {
        const p = validateProject(payload.project);
        const warnings: string[] = [];
        if (p.id !== jobId && p.alterationDrafts?.length) {
          delete p.alterationDrafts;
          warnings.push("Saved alteration drafts belong to the original project and were not copied into this project. Retain the original project to retrieve them.");
        }
        return { project: validateProject({ ...p, id: jobId }), warnings, parametric: true };
      }
    } catch {
      /* External edits invalidate metadata; parse actual geometry below. */
    }
  }
  // The parser's own sentence for a file that is not a DXF is "Empty file", which is false for a file with content: say what is true.
  let doc: ReturnType<DxfParser["parseSync"]>;
  try { doc = new DxfParser().parseSync(text); } catch { throw Error("This file could not be read as a DXF drawing. Export an ASCII DXF from your CAD application and choose that."); }
  if (!doc) throw Error("This file could not be read as a DXF drawing. Export an ASCII DXF from your CAD application and choose that.");
  const units = Number(doc.header?.$INSUNITS),
    factor = ({ 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 } as Record<number, number>)[units];
  if (!factor)
    throw Error("DXF must declare millimetres, centimetres, metres, inches or feet ($INSUNITS).");
  const p = emptyProject(jobId);
  p.name = "Imported DXF reference geometry";
  const level = p.levels[0].id,
    warnings = new Set<string>();
  if (parts.length)
    warnings.add(
      "DXF vectors changed: embedded design discarded. Imported actual geometry as references.",
    );
  // C-06: each object is put on the drawing layer of its DXF layer once all of them are read (see importedLayers).
  const fromLayer = new Map<{ id: string; layerId?: string }, string | undefined>(),
    keep = <T extends { id: string; layerId?: string }>(list: T[], item: T, layer: unknown) => {
      list.push(item);
      fromLayer.set(item, typeof layer === "string" ? layer : undefined);
    };
  const pt = (v: { x: number; y: number }): Point => [v.x * factor, -v.y * factor];
  const splineTolerances = readSplineTolerances(normalized);
  let splineNumber = 0;
  for (const entity of doc.entities) {
    const e = entity as any;
    // C-01: an LWPOLYLINE that carries X-Ray's mark is read as a polyline object; any other (a wall's outline, a foreign polyline) is read as separate lines, as it always was.
    const ownPolyline = e.type === "LWPOLYLINE" ? readPolylineObject(e, factor) : null;
    if (ownPolyline) {
      keep((p.polylines ??= []), { id: uuid(), revision: 1, levelId: level, points: ownPolyline.points, closed: ownPolyline.closed }, e.layer);
      warnings.add("Polylines X-Ray marked as its own were read as polylines; any other polyline was read as separate lines.");
    } else if (e.type === "LINE" || e.type === "LWPOLYLINE" || e.type === "POLYLINE") {
      if (e.vertices?.some((v: any) => v.bulge)) {
        warnings.add("Bulged polylines skipped; explode these curves in CAD before importing.");
        continue;
      }
      const vertices = e.vertices ?? [];
      for (let i = 0; i < vertices.length - (e.shape ? 0 : 1); i++) {
        const a = pt(vertices[i]),
          b = pt(vertices[(i + 1) % vertices.length]);
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) >= 1)
          keep(p.lines, { id: uuid(), revision: 1, levelId: level, a, b }, e.layer);
      }
    } else if (e.type === "CIRCLE")
      keep(
        p.circles,
        {
          id: uuid(),
          revision: 1,
          levelId: level,
          center: pt(e.center),
          radius: e.radius * factor,
        },
        e.layer,
      );
    else if (e.type === "ARC")
      keep(
        p.arcs,
        {
          id: uuid(),
          revision: 1,
          levelId: level,
          center: pt(e.center),
          radius: e.radius * factor,
          startAngle: -e.endAngle,
          endAngle: -e.startAngle,
          clockwise: false,
        },
        e.layer,
      );
    else if (e.type === "SPLINE") {
      // C-02: X-Ray's own form (a cubic with clamped uniform knots) is read as a spline object; any other is read as straight segments within a millimetre of the curve (see dxfCurves.ts), and one that cannot be
      // evaluated is named and left out. The tolerances are read from the text, in the order of the SPLINEs.
      const own = readSplineObject(e, factor, splineTolerances[splineNumber++]);
      if (own) {
        keep((p.splines ??= []), { id: uuid(), revision: 1, levelId: level, controlPoints: own.controlPoints, tolerance: own.tolerance }, e.layer);
        warnings.add("Splines in X-Ray's own form (a cubic with clamped uniform knots) were read as splines with their control points.");
      } else {
        const curve = readSpline(e, factor);
        if (typeof curve === "string") warnings.add(curve);
        else {
          warnings.add("Splines were read as straight segments within 1 mm of the curve; only a cubic with clamped uniform knots, as X-Ray writes it, is read as a spline with its control points.");
          for (let i = 1; i < curve.length; i++) if (Math.hypot(curve[i]![0] - curve[i - 1]![0], curve[i]![1] - curve[i - 1]![1]) >= 1) keep(p.lines, { id: uuid(), revision: 1, levelId: level, a: curve[i - 1]!, b: curve[i]! }, e.layer);
        }
      }
    } else if (e.type !== "INSERT") warnings.add(e.type + " entities are not editable reference geometry and were skipped.");
  }
  // C-10: the blocks a file defines and inserts (see dxfBlocks.ts); the instances are moved with the shapes below.
  const blocks = readDxfBlocks(doc as never, readInsertAttributes(normalized), { factor, pt, newId: uuid, levelId: level });
  if (blocks.definitions.length) p.blockDefinitions = blocks.definitions;
  if (blocks.instances.length) {
    p.blockInstances = [];
    for (const i of blocks.instances) {
      const { dxfLayer, ...instance } = i;
      keep(p.blockInstances, instance, dxfLayer);
    }
  }
  for (const w of blocks.warnings) warnings.add(w);
  if (!p.lines.length && !p.circles.length && !p.arcs.length && !p.blockInstances?.length && !p.splines?.length && !p.polylines?.length)
    throw Error("No supported reference geometry found.");
  // C-05: a drawing farther from the origin than a design reaches (a survey DXF) is brought back to it, and the project origin records where it was; a UCS becomes a local origin.
  const far = rebaseFor([...p.lines.flatMap((l) => [l.a, l.b]), ...p.circles.map((c) => c.center), ...p.arcs.map((a) => a.center), ...(p.blockInstances ?? []).map((i) => i.at), ...(p.splines ?? []).flatMap((s) => s.controlPoints), ...(p.polylines ?? []).flatMap((e) => e.points)]),
    move = far ?? { moveX: 0, moveY: 0 },
    moved = (q: Point): Point => [q[0] + move.moveX, q[1] + move.moveY];
  if (far) {
    for (const l of p.lines) [l.a, l.b] = [moved(l.a), moved(l.b)];
    for (const c of p.circles) c.center = moved(c.center);
    for (const a of p.arcs) a.center = moved(a.center);
    for (const i of p.blockInstances ?? []) i.at = moved(i.at);
    for (const s of p.splines ?? []) s.controlPoints = s.controlPoints.map(moved);
    for (const e of p.polylines ?? []) e.points = e.points.map(moved);
    p.coordinateSystems = { project: { easting: far.easting, northing: far.northing, height: 0 }, local: [] };
    warnings.add(`The drawing lies farther from the origin than a design reaches, so it was moved back to the origin and the project origin set to E ${far.easting} m, N ${far.northing} m. Exporting it puts it back where it is in the file.`);
  }
  const ucs = localOriginsFromUcs(readDxfUcsTable(normalized), factor, move, uuid);
  if (ucs.origins.length) {
    p.coordinateSystems = { ...p.coordinateSystems, local: ucs.origins };
    warnings.add(`${ucs.origins.length} user coordinate ${ucs.origins.length === 1 ? "system" : "systems"} read as local ${ucs.origins.length === 1 ? "origin" : "origins"}: ${ucs.origins.slice(0, 3).map((o) => o.name).join(", ")}${ucs.origins.length > 3 ? ` and ${ucs.origins.length - 3} more` : ""}.`);
  }
  if (ucs.skipped) warnings.add(`${ucs.skipped} user coordinate ${ucs.skipped === 1 ? "system was" : "systems were"} not read (CAD's own, a repeated name, or too far out).`);
  const layers = importedLayers(readDxfLayerTable(normalized), [...fromLayer.values()], parts.length > 0, uuid);
  for (const [item, name] of fromLayer) {
    const layerId = layers.layerIdFor(name);
    if (layerId) item.layerId = layerId;
  }
  if (layers.drawingLayers) p.drawingLayers = layers.drawingLayers;
  for (const warning of layers.warnings) warnings.add(warning);
  warnings.add("External CAD vectors are references, not inferred wall assemblies.");
  return { project: validateProject(p), warnings: [...warnings], parametric: false };
}
export function csv(rows: (string | number | null)[][]) {
  return rows
    .map((row) =>
      row
        .map((v) => {
          let s = v === null ? "Unknown" : String(v);
          if (/^[=+@\t\r]/.test(s) || /^-[^0-9]/.test(s)) s = "'" + s;
          return '"' + s.replace(/"/g, '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
