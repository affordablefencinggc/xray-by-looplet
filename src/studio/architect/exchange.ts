import DxfParser from "dxf-parser";
import { emptyProject, validateProject, uuid, type ArchitectProject, type Point } from "./model.ts";
import { primitives } from "./drawing.ts";
import { dxfNoteScale } from "./notes.ts";
import { DEFAULT_LAYER_ID, layerIndex } from "./drawingLayers.ts";
import { dxfLayerNames, dxfLayerTable, importedLayers, readDxfLayerTable, withEveryLayerShown, type DxfLayerOut } from "./dxfLayers.ts";
import { dxfShift, localOriginsFromUcs, readDxfUcsTable, rebaseFor, type Shift } from "./dxfOrigins.ts";
import { POLYLINE_APPLICATION, POLYLINE_MARK, readPolylineObject, readSpline, readSplineObject, readSplineTolerances } from "./dxfCurves.ts";
import { blockNames, readDxfBlocks, readInsertAttributes } from "./dxfBlocks.ts";
import { clampedKnots, SPLINE_DEGREE } from "./draftingCurves.ts";
import { localOriginsOf, trig } from "./coordinateSystems.ts";
import { uniqueSafeNames } from "./dxfLayers.ts";
import { spreadsheetSafeText } from "../tabular.ts";

export const ARCH_DXF_LAYERS = [
  "A-WALL",
  "A-DOOR",
  "A-GLAZ",
  "A-ANNO-TEXT",
  "A-ANNO-DIMS",
  "A-AREA",
] as const;

const hash = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const deg = (radians: number) => (radians * 180) / Math.PI;
const mod360 = (degrees: number) => ((degrees % 360) + 360) % 360;

export type DxfEntitySpec =
  | { kind: "line"; layer: string; a: [number, number, number]; b: [number, number, number] }
  | { kind: "lwpolyline"; layer: string; points: [number, number][]; closed: boolean; elevation: number; xrayMark?: boolean }
  | { kind: "circle"; layer: string; center: [number, number, number]; radius: number }
  | { kind: "arc"; layer: string; center: [number, number, number]; radius: number; startAngleDeg: number; endAngleDeg: number }
  | { kind: "text"; layer: string; insert: [number, number, number]; height: number; text: string }
  | { kind: "spline"; layer: string; degree: number; knots: number[]; controlPoints: [number, number, number][]; tolerance: number }
  | {
      kind: "insert";
      layer: string;
      name: string;
      at: [number, number, number];
      scale: number;
      rotation: number;
      attribs: { tag: string; value: string; at: [number, number, number]; height: number }[];
    };

export type DxfBlockSpec = {
  name: string;
  entities: DxfEntitySpec[];
  attdefs: { tag: string; defaultValue: string; at: [number, number, number]; height: number }[];
};

export type DxfUcsSpec = {
  name: string;
  origin: [number, number, number];
  xaxis: [number, number, number];
  yaxis: [number, number, number];
};

export type DxfExportSpec = {
  project: ArchitectProject;
  layers: DxfLayerOut[];
  entities: DxfEntitySpec[];
  blocks: DxfBlockSpec[];
  ucs: DxfUcsSpec[];
};

export const DISCIPLINE_DXF_LAYERS: Readonly<Record<string, number>> = {
  "S-COLS": 3,
  "S-BEAM": 4,
  "S-FNDN": 1,
  "S-TRUS": 2,
  "A-VERT": 5,
  "M-SERV": 6,
};

function architecturalLayerFor(
  _p: ArchitectProject,
  item: { id?: string; kind: string; role?: string },
  openingKinds: Map<string, string>,
  slabIds: Set<string>,
  roofIds: Set<string>,
  skylightIds: Set<string>,
  disciplineIds: {
    columns: Set<string>;
    beams: Set<string>;
    footings: Set<string>;
    trusses: Set<string>;
    vertical: Set<string>;
    services: Set<string>;
  },
): string {
  if (item.kind === "text") return "A-ANNO-TEXT";
  if (item.role === "dimension" || item.role === "grid" || item.role === "section") return "A-ANNO-DIMS";
  const id = item.id ?? "";
  if (disciplineIds.columns.has(id)) return "S-COLS";
  if (disciplineIds.beams.has(id)) return "S-BEAM";
  if (disciplineIds.footings.has(id)) return "S-FNDN";
  if (disciplineIds.trusses.has(id)) return "S-TRUS";
  if (disciplineIds.vertical.has(id)) return "A-VERT";
  if (disciplineIds.services.has(id)) return "M-SERV";
  const openingKind = openingKinds.get(id);
  if (openingKind === "door") return "A-DOOR";
  if (openingKind === "window" || skylightIds.has(id)) return "A-GLAZ";
  if (openingKind === "void" || slabIds.has(id) || roofIds.has(id)) return "A-AREA";
  if (item.role === "opening" || item.role === "swing") return "A-DOOR";
  return "A-WALL";
}

/** Build the deterministic DXF layer/block/entity specification shared by server ezdxf and TS fallback writers. */
export function buildDxfExportSpec(project: ArchitectProject): DxfExportSpec {
  const p = validateProject(project);
  const names = dxfLayerNames(p);
  const drawn = withEveryLayerShown(p);
  const onLayer = layerIndex(p);
  const shift: Shift = dxfShift(p);
  const curves = new Set([...(p.polylines ?? []), ...(p.splines ?? []), ...(p.blockInstances ?? [])].map((e) => e.id));
  const noteScale = dxfNoteScale(p);

  const openingKinds = new Map(p.openings.map((o) => [o.id, o.kind]));
  const slabIds = new Set(p.slabs.map((s) => s.id));
  const roofIds = new Set(p.roofs.map((r) => r.id));
  const skylightIds = new Set((p.skylights ?? []).map((s) => s.id));
  const disciplineIds = {
    columns: new Set((p.columns ?? []).map((c) => c.id)),
    beams: new Set((p.beams ?? []).map((b) => b.id)),
    footings: new Set((p.footings ?? []).map((f) => f.id)),
    trusses: new Set((p.trusses ?? []).map((t) => t.id)),
    vertical: new Set([...(p.stairs ?? []).map((s) => s.id), ...(p.elevators ?? []).map((e) => e.id)]),
    services: new Set((p.servicePoints ?? []).map((sp) => sp.id)),
  };

  const layerFor = (
    id: string | undefined,
    kind: string,
    role?: string,
  ): string => {
    const customLayerId = id ? onLayer.get(id) : undefined;
    if (names && customLayerId && customLayerId !== DEFAULT_LAYER_ID) {
      return names.get(customLayerId) ?? "A-WALL";
    }
    return architecturalLayerFor(p, { id, kind, role }, openingKinds, slabIds, roofIds, skylightIds, disciplineIds);
  };

  const entities: DxfEntitySpec[] = [];
  for (const l of p.levels) {
    const z = shift.dz + l.elevation;
    for (const item of primitives(drawn, l.id, "plan", noteScale)) {
      if (item.id && curves.has(item.id)) continue;
      const layer = layerFor(item.id, item.kind, item.role);
      const at = (pt: Point): [number, number, number] => [shift.dx + pt[0], shift.dy - pt[1], z];
      if (item.kind === "line") {
        entities.push({
          kind: "line",
          layer,
          a: at(item.points![0]),
          b: at(item.points![1]),
        });
      } else if (item.kind === "path") {
        for (const ring of item.rings!) {
          const pts =
            ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]
              ? ring.slice(0, -1)
              : ring;
          if (pts.length >= 2) {
            entities.push({
              kind: "lwpolyline",
              layer,
              points: pts.map((pt) => [shift.dx + pt[0], shift.dy - pt[1]]),
              closed: true,
              elevation: z,
            });
          }
        }
      } else if (item.kind === "circle") {
        entities.push({
          kind: "circle",
          layer,
          center: at(item.center!),
          radius: item.radius!,
        });
      } else if (item.kind === "arc") {
        let start = (-item.endAngle! * 180) / Math.PI;
        let end = (-item.startAngle! * 180) / Math.PI;
        if (item.clockwise) [start, end] = [end, start];
        entities.push({
          kind: "arc",
          layer,
          center: at(item.center!),
          radius: item.radius!,
          startAngleDeg: mod360(start),
          endAngleDeg: mod360(end),
        });
      } else {
        entities.push({
          kind: "text",
          layer,
          insert: at(item.center!),
          height: item.size ?? 150,
          text: (item.text ?? "").replace(/[\r\n]/g, " "),
        });
      }
    }
  }

  const levelById = new Map(p.levels.map((l) => [l.id, l]));
  for (const e of p.polylines ?? []) {
    const l = levelById.get(e.levelId)!;
    entities.push({
      kind: "lwpolyline",
      layer: layerFor(e.id, "path", "drawn"),
      points: e.points.map((pt) => [shift.dx + pt[0], shift.dy - pt[1]]),
      closed: e.closed,
      elevation: shift.dz + l.elevation,
      xrayMark: true,
    });
  }
  for (const e of p.splines ?? []) {
    const l = levelById.get(e.levelId)!;
    const z = shift.dz + l.elevation;
    entities.push({
      kind: "spline",
      layer: layerFor(e.id, "line", "drawn"),
      degree: SPLINE_DEGREE,
      knots: clampedKnots(e.controlPoints.length),
      controlPoints: e.controlPoints.map((c) => [shift.dx + c[0], shift.dy - c[1], z]),
      tolerance: e.tolerance,
    });
  }

  const blkNames = blockNames(p);
  const blocks: DxfBlockSpec[] = (p.blockDefinitions ?? []).map((def) => {
    const blkEntities: DxfEntitySpec[] = [];
    for (const m of def.members) {
      if (m.kind === "line") {
        blkEntities.push({ kind: "line", layer: "0", a: [m.a[0], -m.a[1], 0], b: [m.b[0], -m.b[1], 0] });
      } else if (m.kind === "circle") {
        blkEntities.push({ kind: "circle", layer: "0", center: [m.center[0], -m.center[1], 0], radius: m.radius });
      } else if (m.kind === "arc") {
        let start = -deg(m.endAngle);
        let end = -deg(m.startAngle);
        if (m.clockwise) [start, end] = [end, start];
        blkEntities.push({
          kind: "arc",
          layer: "0",
          center: [m.center[0], -m.center[1], 0],
          radius: m.radius,
          startAngleDeg: mod360(start),
          endAngleDeg: mod360(end),
        });
      } else if (m.kind === "polyline") {
        blkEntities.push({
          kind: "lwpolyline",
          layer: "0",
          points: m.points.map((pt) => [pt[0], -pt[1]]),
          closed: m.closed,
          elevation: 0,
          xrayMark: true,
        });
      } else {
        blkEntities.push({
          kind: "spline",
          layer: "0",
          degree: SPLINE_DEGREE,
          knots: clampedKnots(m.controlPoints.length),
          controlPoints: m.controlPoints.map((c) => [c[0], -c[1], 0]),
          tolerance: m.tolerance,
        });
      }
    }
    return {
      name: blkNames.get(def.id)!,
      entities: blkEntities,
      attdefs: def.attributes.map((a, k) => ({
        tag: a.tag,
        defaultValue: a.defaultValue.replace(/[\r\n]/g, " "),
        at: [0, -(160 + k * 190), 0] as [number, number, number],
        height: 130,
      })),
    };
  });

  for (const inst of p.blockInstances ?? []) {
    const def = (p.blockDefinitions ?? []).find((d) => d.id === inst.definitionId);
    if (!def) continue;
    const l = levelById.get(inst.levelId)!;
    const z = shift.dz + l.elevation;
    entities.push({
      kind: "insert",
      layer: layerFor(inst.id, "insert", "drawn"),
      name: blkNames.get(def.id)!,
      at: [shift.dx + inst.at[0], shift.dy - inst.at[1], z],
      scale: inst.scale,
      rotation: mod360(-inst.rotation),
      attribs: def.attributes.map((a, k) => ({
        tag: a.tag,
        value: (inst.values[a.tag] ?? a.defaultValue).replace(/[\r\n]/g, " "),
        at: [shift.dx + inst.at[0], shift.dy - (inst.at[1] + 160 + k * 190), z] as [number, number, number],
        height: 130,
      })),
    });
  }

  const customLayers = names && p.drawingLayers ? dxfLayerTable(p, names) : [];
  const layerMap = new Map<string, DxfLayerOut>();
  layerMap.set("0", { name: "0", flags: 0, colour: 7 });
  for (const l of customLayers) layerMap.set(l.name.toLowerCase(), l);
  for (const name of ARCH_DXF_LAYERS) {
    if (!layerMap.has(name.toLowerCase())) {
      layerMap.set(name.toLowerCase(), { name, flags: 0, colour: 7 });
    }
  }
  // Only declare structural / vertical / MEP discipline layers when at least one entity uses them,
  // preserving exact 6-layer compatibility on simple residential plans.
  for (const ent of entities) {
    const colour = DISCIPLINE_DXF_LAYERS[ent.layer];
    if (colour !== undefined && !layerMap.has(ent.layer.toLowerCase())) {
      layerMap.set(ent.layer.toLowerCase(), { name: ent.layer, flags: 0, colour });
    }
  }
  const layers = [...layerMap.values()];

  const localOrigins = localOriginsOf(p);
  const ucsNames = uniqueSafeNames(localOrigins.map((o) => o.name));
  const ucs: DxfUcsSpec[] = localOrigins.map((o, i) => {
    const { c, s } = trig(o.rotation);
    return {
      name: ucsNames[i]!,
      origin: [shift.dx + o.x, shift.dy - o.y, shift.dz],
      xaxis: [c, s, 0],
      yaxis: [-s, c, 0],
    };
  });

  return { project: p, layers, entities, blocks, ucs };
}

function serializeSpecEntity(
  ent: DxfEntitySpec,
  ownerHandle: string,
  nextHandle: () => string,
): string[] {
  const out: string[] = [];
  const put = (...values: (string | number)[]) => out.push(...values.map(String));
  if (ent.kind === "line") {
    put(
      0, "LINE",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbLine",
      10, ent.a[0], 20, ent.a[1], 30, ent.a[2],
      11, ent.b[0], 21, ent.b[1], 31, ent.b[2],
    );
  } else if (ent.kind === "lwpolyline") {
    put(
      0, "LWPOLYLINE",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbPolyline",
      90, ent.points.length,
      70, ent.closed ? 1 : 0,
      38, ent.elevation,
    );
    for (const pt of ent.points) put(10, pt[0], 20, pt[1]);
    if (ent.xrayMark) put(1001, POLYLINE_APPLICATION, 1000, POLYLINE_MARK);
  } else if (ent.kind === "circle") {
    put(
      0, "CIRCLE",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbCircle",
      10, ent.center[0], 20, ent.center[1], 30, ent.center[2],
      40, ent.radius,
    );
  } else if (ent.kind === "arc") {
    put(
      0, "ARC",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbCircle",
      10, ent.center[0], 20, ent.center[1], 30, ent.center[2],
      40, ent.radius,
      100, "AcDbArc",
      50, ent.startAngleDeg,
      51, ent.endAngleDeg,
    );
  } else if (ent.kind === "text") {
    put(
      0, "TEXT",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbText",
      10, ent.insert[0], 20, ent.insert[1], 30, ent.insert[2],
      40, ent.height,
      1, ent.text,
    );
  } else if (ent.kind === "spline") {
    put(
      0, "SPLINE",
      5, nextHandle(),
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbSpline",
      210, 0, 220, 0, 230, 1,
      70, 8,
      71, ent.degree,
      72, ent.knots.length,
      73, ent.controlPoints.length,
      74, 0,
      42, "0.0000001",
      43, "0.0000001",
      44, ent.tolerance,
    );
    for (const k of ent.knots) put(40, k);
    for (const c of ent.controlPoints) put(10, c[0], 20, c[1], 30, c[2]);
  } else if (ent.kind === "insert") {
    const insertHandle = nextHandle();
    const hasAttribs = ent.attribs.length > 0;
    put(
      0, "INSERT",
      5, insertHandle,
      330, ownerHandle,
      100, "AcDbEntity",
      8, ent.layer,
      100, "AcDbBlockReference",
      ...(hasAttribs ? [66, 1] : []),
      2, ent.name,
      10, ent.at[0], 20, ent.at[1], 30, ent.at[2],
      41, ent.scale, 42, ent.scale, 43, ent.scale,
      50, ent.rotation,
    );
    if (hasAttribs) {
      for (const att of ent.attribs) {
        put(
          0, "ATTRIB",
          5, nextHandle(),
          330, insertHandle,
          100, "AcDbEntity",
          8, ent.layer,
          100, "AcDbText",
          10, att.at[0], 20, att.at[1], 30, att.at[2],
          40, att.height,
          1, att.value,
          100, "AcDbAttribute",
          2, att.tag,
          70, 0,
        );
      }
      put(0, "SEQEND", 5, nextHandle(), 330, insertHandle, 100, "AcDbEntity", 8, ent.layer);
    }
  }
  return out;
}

/**
 * Pure-TS AC1027 DXF writer emitting all 7 AutoCAD-expected tables (VPORT, LTYPE,
 * LAYER, STYLE, APPID, DIMSTYLE, BLOCK_RECORD, plus VIEW & UCS), *Model_Space and
 * *Paper_Space blocks, valid unique sequential handles (5) and owner handles (330),
 * and distinct element layers so ezdxf audit returns 0 errors and 0 fixes.
 */
export async function exportDxfFallback(project: ArchitectProject): Promise<string> {
  const spec = buildDxfExportSpec(project);
  let handleCounter = 1;
  const nextHandle = () => (handleCounter++).toString(16).toUpperCase();

  // Reserve core table & object handles sequentially
  const H_VPORT_TAB = nextHandle();
  const H_VPORT_ACT = nextHandle();
  const H_LTYPE_TAB = nextHandle();
  const H_LTYPE_BYB = nextHandle();
  const H_LTYPE_BYL = nextHandle();
  const H_LTYPE_CON = nextHandle();
  const H_LAYER_TAB = nextHandle();
  const H_STYLE_TAB = nextHandle();
  const H_STYLE_STD = nextHandle();
  const H_VIEW_TAB = nextHandle();
  const H_UCS_TAB = nextHandle();
  const H_APPID_TAB = nextHandle();
  const H_APP_ACAD = nextHandle();
  const H_APP_XRAY = nextHandle();
  const H_DIM_TAB = nextHandle();
  const H_DIM_STD = nextHandle();
  const H_BLK_TAB = nextHandle();
  const H_BLKREC_MS = nextHandle();
  const H_BLKREC_PS = nextHandle();
  const H_BLK_MS = nextHandle();
  const H_ENDBLK_MS = nextHandle();
  const H_BLK_PS = nextHandle();
  const H_ENDBLK_PS = nextHandle();

  const H_ROOT_DICT = nextHandle();
  const H_DICT_GRP = nextHandle();
  const H_DICT_LAY = nextHandle();
  const H_DICT_PLT = nextHandle();
  const H_PLT_NORM = nextHandle();
  const H_LAYOUT_M = nextHandle();
  const H_LAYOUT_P = nextHandle();

  const layerHandles = spec.layers.map(() => nextHandle());
  const ucsHandles = spec.ucs.map(() => nextHandle());
  const userBlockRecHandles = spec.blocks.map(() => nextHandle());

  const blocksOut: string[] = [
    "0", "BLOCK", "5", H_BLK_MS, "330", H_BLKREC_MS, "100", "AcDbEntity", "8", "0", "100", "AcDbBlockBegin",
    "2", "*Model_Space", "70", "0", "10", "0", "20", "0", "30", "0", "3", "*Model_Space", "1", "",
    "0", "ENDBLK", "5", H_ENDBLK_MS, "330", H_BLKREC_MS, "100", "AcDbEntity", "8", "0", "100", "AcDbBlockEnd",
    "0", "BLOCK", "5", H_BLK_PS, "330", H_BLKREC_PS, "100", "AcDbEntity", "8", "0", "100", "AcDbBlockBegin",
    "2", "*Paper_Space", "70", "0", "10", "0", "20", "0", "30", "0", "3", "*Paper_Space", "1", "",
    "0", "ENDBLK", "5", H_ENDBLK_PS, "330", H_BLKREC_PS, "100", "AcDbEntity", "8", "0", "100", "AcDbBlockEnd",
  ];
  spec.blocks.forEach((blk, idx) => {
    const recHandle = userBlockRecHandles[idx]!;
    blocksOut.push(
      "0", "BLOCK",
      "5", nextHandle(),
      "330", recHandle,
      "100", "AcDbEntity",
      "8", "0",
      "100", "AcDbBlockBegin",
      "2", blk.name,
      "70", blk.attdefs.length ? "2" : "0",
      "10", "0", "20", "0", "30", "0",
      "3", blk.name,
      "1", "",
    );
    for (const ent of blk.entities) {
      blocksOut.push(...serializeSpecEntity(ent, recHandle, nextHandle));
    }
    for (const att of blk.attdefs) {
      blocksOut.push(
        "0", "ATTDEF",
        "5", nextHandle(),
        "330", recHandle,
        "100", "AcDbEntity",
        "8", "0",
        "100", "AcDbText",
        "10", String(att.at[0]), "20", String(att.at[1]), "30", String(att.at[2]),
        "40", String(att.height),
        "1", att.defaultValue,
        "100", "AcDbAttributeDefinition",
        "3", att.tag,
        "2", att.tag,
        "70", "0",
      );
    }
    blocksOut.push(
      "0", "ENDBLK",
      "5", nextHandle(),
      "330", recHandle,
      "100", "AcDbEntity",
      "8", "0",
      "100", "AcDbBlockEnd",
    );
  });

  const entitiesOut: string[] = [];
  for (const ent of spec.entities) {
    entitiesOut.push(...serializeSpecEntity(ent, H_BLKREC_MS, nextHandle));
  }

  const entitiesBody = entitiesOut.length ? entitiesOut.join("\n") + "\n" : "";
  const blocksBody = blocksOut.length ? blocksOut.join("\n") + "\n" : "";
  const payload = JSON.stringify({ hash: await hash(entitiesBody + blocksBody), project: spec.project });
  const encoded = btoa(unescape(encodeURIComponent(payload)));
  const chunks = encoded.match(/.{1,180}/g) ?? [];
  const handseed = Math.max(handleCounter + 16, 0x1000).toString(16).toUpperCase();

  return [
    "0", "SECTION", "2", "HEADER",
    "9", "$ACADVER", "1", "AC1027",
    "9", "$HANDSEED", "5", handseed,
    "9", "$INSUNITS", "70", "4",
    "0", "ENDSEC",
    ...chunks.flatMap((c, i) => ["999", `XRAY_MODEL:${i}:${chunks.length}:${c}`]),
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "VPORT", "5", H_VPORT_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "1",
    "0", "VPORT", "5", H_VPORT_ACT, "330", H_VPORT_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbViewportTableRecord",
    "2", "*Active", "70", "0",
    "10", "0", "20", "0", "11", "1", "21", "1", "12", "0", "22", "0",
    "13", "0", "23", "0", "14", "10", "24", "10", "15", "10", "25", "10",
    "16", "0", "26", "0", "36", "1", "17", "0", "27", "0", "37", "0",
    "40", "1000", "41", "1.5", "42", "50", "43", "0", "44", "0", "50", "0", "51", "0",
    "71", "0", "72", "100", "73", "1", "74", "3", "75", "0", "76", "0", "77", "0", "78", "0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "LTYPE", "5", H_LTYPE_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "3",
    "0", "LTYPE", "5", H_LTYPE_BYB, "330", H_LTYPE_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbLinetypeTableRecord",
    "2", "ByBlock", "70", "0", "3", "", "72", "65", "73", "0", "40", "0",
    "0", "LTYPE", "5", H_LTYPE_BYL, "330", H_LTYPE_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbLinetypeTableRecord",
    "2", "ByLayer", "70", "0", "3", "", "72", "65", "73", "0", "40", "0",
    "0", "LTYPE", "5", H_LTYPE_CON, "330", H_LTYPE_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbLinetypeTableRecord",
    "2", "CONTINUOUS", "70", "0", "3", "Solid line", "72", "65", "73", "0", "40", "0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "LAYER", "5", H_LAYER_TAB, "330", "0", "100", "AcDbSymbolTable", "70", String(spec.layers.length),
    ...spec.layers.flatMap(({ name, flags, colour }, idx) => [
      "0", "LAYER",
      "5", layerHandles[idx]!,
      "330", H_LAYER_TAB,
      "100", "AcDbSymbolTableRecord",
      "100", "AcDbLayerTableRecord",
      "2", name,
      "70", String(flags),
      "62", String(colour),
      "6", "CONTINUOUS",
      "390", H_PLT_NORM,
    ]),
    "0", "ENDTAB",
    "0", "TABLE", "2", "STYLE", "5", H_STYLE_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "1",
    "0", "STYLE", "5", H_STYLE_STD, "330", H_STYLE_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbTextStyleTableRecord",
    "2", "Standard", "70", "0", "40", "0", "41", "1", "50", "0", "71", "0", "42", "2.5", "3", "txt", "4", "",
    "0", "ENDTAB",
    "0", "TABLE", "2", "VIEW", "5", H_VIEW_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "UCS", "5", H_UCS_TAB, "330", "0", "100", "AcDbSymbolTable", "70", String(spec.ucs.length),
    ...spec.ucs.flatMap((u, idx) => [
      "0", "UCS",
      "5", ucsHandles[idx]!,
      "330", H_UCS_TAB,
      "100", "AcDbSymbolTableRecord",
      "100", "AcDbUCSTableRecord",
      "2", u.name,
      "70", "0",
      "10", String(u.origin[0]), "20", String(u.origin[1]), "30", String(u.origin[2]),
      "11", String(u.xaxis[0]), "21", String(u.xaxis[1]), "31", String(u.xaxis[2]),
      "12", String(u.yaxis[0]), "22", String(u.yaxis[1]), "32", String(u.yaxis[2]),
    ]),
    "0", "ENDTAB",
    "0", "TABLE", "2", "APPID", "5", H_APPID_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "2",
    "0", "APPID", "5", H_APP_ACAD, "330", H_APPID_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbRegAppTableRecord", "2", "ACAD", "70", "0",
    "0", "APPID", "5", H_APP_XRAY, "330", H_APPID_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbRegAppTableRecord", "2", POLYLINE_APPLICATION, "70", "0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "DIMSTYLE", "5", H_DIM_TAB, "330", "0", "100", "AcDbSymbolTable", "70", "1", "100", "AcDbDimStyleTable",
    "0", "DIMSTYLE", "105", H_DIM_STD, "330", H_DIM_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbDimStyleTableRecord", "2", "Standard", "70", "0",
    "0", "ENDTAB",
    "0", "TABLE", "2", "BLOCK_RECORD", "5", H_BLK_TAB, "330", "0", "100", "AcDbSymbolTable", "70", String(2 + spec.blocks.length),
    "0", "BLOCK_RECORD", "5", H_BLKREC_MS, "330", H_BLK_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbBlockTableRecord", "2", "*Model_Space", "340", H_LAYOUT_M,
    "0", "BLOCK_RECORD", "5", H_BLKREC_PS, "330", H_BLK_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbBlockTableRecord", "2", "*Paper_Space", "340", H_LAYOUT_P,
    ...spec.blocks.flatMap((blk, idx) => [
      "0", "BLOCK_RECORD", "5", userBlockRecHandles[idx]!, "330", H_BLK_TAB, "100", "AcDbSymbolTableRecord", "100", "AcDbBlockTableRecord", "2", blk.name,
    ]),
    "0", "ENDTAB",
    "0", "ENDSEC",
    "0", "SECTION", "2", "BLOCKS",
    ...blocksOut,
    "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...(entitiesOut.length ? entitiesOut : []),
    "0", "ENDSEC",
    "0", "SECTION", "2", "OBJECTS",
    "0", "DICTIONARY", "5", H_ROOT_DICT, "330", "0", "100", "AcDbDictionary", "281", "1",
    "3", "ACAD_GROUP", "350", H_DICT_GRP,
    "3", "ACAD_LAYOUT", "350", H_DICT_LAY,
    "3", "ACAD_PLOTSTYLENAME", "350", H_DICT_PLT,
    "0", "DICTIONARY", "5", H_DICT_GRP, "330", H_ROOT_DICT, "100", "AcDbDictionary", "281", "1",
    "0", "DICTIONARY", "5", H_DICT_LAY, "330", H_ROOT_DICT, "100", "AcDbDictionary", "281", "1",
    "3", "Model", "350", H_LAYOUT_M,
    "3", "Layout1", "350", H_LAYOUT_P,
    "0", "ACDBDICTIONARYWDFLT", "5", H_DICT_PLT, "330", H_ROOT_DICT, "100", "AcDbDictionary", "281", "1",
    "3", "Normal", "350", H_PLT_NORM,
    "100", "AcDbDictionaryWithDefault", "340", H_PLT_NORM,
    "0", "ACDBPLACEHOLDER", "5", H_PLT_NORM, "330", H_DICT_PLT,
    "0", "LAYOUT", "5", H_LAYOUT_M, "330", H_DICT_LAY, "100", "AcDbPlotSettings", "100", "AcDbLayout",
    "1", "Model", "70", "1", "71", "0", "330", H_BLKREC_MS,
    "0", "LAYOUT", "5", H_LAYOUT_P, "330", H_DICT_LAY, "100", "AcDbPlotSettings", "100", "AcDbLayout",
    "1", "Layout1", "70", "1", "71", "1", "330", H_BLKREC_PS,
    "0", "ENDSEC",
    "0", "EOF",
    "",
  ].join("\n");
}

function isLocalBrowserSession(): boolean {
  if (typeof window === "undefined" || typeof fetch !== "function") return false;
  const host = window.location?.hostname ?? "";
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export async function exportDxf(project: ArchitectProject): Promise<string> {
  const p = validateProject(project);
  if (isLocalBrowserSession()) {
    try {
      const response = await fetch("/api/architect-dxf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ project: p }),
      });
      if (response.ok) {
        const json = (await response.json()) as { dxf?: unknown };
        if (typeof json.dxf === "string" && json.dxf.includes("ENTITIES")) {
          return json.dxf;
        }
      }
    } catch {
      /* Fall back to standards-based TS DXF writer when local server endpoint is unavailable. */
    }
  }
  return exportDxfFallback(p);
}

export async function importDxf(text: string, jobId: string) {
  if (text.length > 12e6) throw Error("DXF exceeds 12 MB.");
  if (/^AC10\d\d/.test(text))
    throw Error(
      "Open this DWG in the Windows desktop app, or export an ASCII DXF from your CAD application.",
    );
  const normalized = text.replace(/\r/g, ""),
    body = normalized.match(/^[ \t]*0\nSECTION\n[ \t]*2\nENTITIES\n([\s\S]*?)^[ \t]*0\nENDSEC/m)?.[1],
    blocksBody = normalized.match(/^[ \t]*0\nSECTION\n[ \t]*2\nBLOCKS\n([\s\S]*?)^[ \t]*0\nENDSEC/m)?.[1] ?? "",
    parts = [...normalized.matchAll(/^XRAY_MODEL:(\d+):(\d+):([A-Za-z0-9+/=]+)$/gm)];
  if (parts.length && body !== undefined) {
    try {
      const encoded = parts
          .sort((a, b) => Number(a[1]) - Number(b[1]))
          .map((p) => p[3])
          .join(""),
        payload = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (payload.hash === (await hash(body + blocksBody))) {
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
          const s = v === null ? "Unknown" : typeof v === "number" ? String(v) : spreadsheetSafeText(v);
          return '"' + s.replace(/"/g, '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
