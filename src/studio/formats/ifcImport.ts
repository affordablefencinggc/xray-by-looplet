import { ShapeUtils, Vector2 } from "three";
import {
  area,
  distance,
  emptyProject,
  intersection,
  newWall,
  uuid,
  validateProject,
  type ArchitectProject,
  type Layer,
  type Point,
} from "../architect/model.ts";
import { designQuantities } from "../architect/geometry.ts";

export interface IfcMeshPart {
  id: string;
  globalId: string;
  ifcType: string;
  /** Revit / BIM family & type name (from IfcRelDefinesByType or stripped element suffix). */
  typeName: string;
  category: string;
  ifcClass: string;
  name: string;
  storey: string;
  color: string;
  /** Flat XYZ vertex positions in metres (Y-up for Three.js). */
  positions: number[];
  /** Triangle vertex indices. */
  indices: number[];
  /** Architectural takeoff area in m² (Qto NetArea/GrossArea or plan/single-face fallback). */
  takeoffAreaM2: number;
  /** Gross single-face area in m² before opening deductions (Qto GrossSideArea / GrossArea). */
  grossAreaM2?: number;
  /** Linear length in metres (walls, railings, columns, beams, gutters). */
  lengthM: number;
  /** Explicit opening width/height in metres (for IfcDoor / IfcWindow). */
  widthM?: number;
  heightM?: number;
  /** True structural slab thickness in metres (from Qto Depth or NetVolume / NetArea — unaffected by slab slope). */
  thicknessM?: number;
  /** Slab pitch angle in degrees (from Pset_SlabCommon.PitchAngle or upward mesh normal). */
  slopeDeg?: number;
  /** Host wall GlobalId for wall-hosted doors and windows (IfcRelFillsElement -> IfcRelVoidsElement). */
  hostGlobalId?: string;
  /** Detected roof slope angle (degrees) and horizontal uphill vector in plan (X, Z) for IfcRoof. */
  roofPitchDeg?: number;
  roofUphillDir?: [number, number];
  surfaceAreaM2: number;
  volumeM3: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

export interface IfcStoreySummary {
  id: string;
  name: string;
  elevationMm: number;
  /** World Z elevation in mm including IfcSite / IfcBuilding placement (used to align shared-coordinate models). */
  worldElevationMm?: number;
  elementCount: number;
}

export interface IfcClassQuantityRow {
  ifcClass: string;
  category: string;
  count: number;
  lengthM: number;
  areaM2: number;
  surfaceAreaM2: number;
  volumeM3: number;
}

export interface IfcTypeQuantityRow {
  typeName: string;
  ifcClass: string;
  category: string;
  count: number;
  lengthM: number;
  areaM2: number;
  volumeM3: number;
}

export interface IfcExcludedNonBuildingSummary {
  total: number;
  furnitureCount: number;
  proxyAndOtherCount: number;
  byType: Record<string, number>;
}

export interface IfcElementCounts {
  levels: number;
  walls: number;
  doors: number;
  windows: number;
  slabs: number;
  roofs: number;
  columns: number;
  footings: number;
  railings: number;
  beams: number;
  stairs: number;
  totalBuildingElements: number;
  furnitureInTakeoff: 0;
}

export interface ParsedIfcModel {
  schema: string;
  projectName: string;
  lengthScaleToMeters: number;
  lengthUnitLabel: string;
  storeys: IfcStoreySummary[];
  parts: IfcMeshPart[];
  /** Site topography / ground terrain meshes (IfcSite / IfcGeographicElement) — rendered in 3D, excluded from takeoff. */
  terrainParts: IfcMeshPart[];
  /** Optional entourage meshes (furniture, vehicles, people, proxies) — hidden by default, 0 included in takeoff. */
  entourageParts: IfcMeshPart[];
  totalTriangles: number;
  totalTakeoffAreaM2: number;
  totalSurfaceAreaM2: number;
  totalVolumeM3: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  categorySummary: Array<{
    category: string;
    count: number;
    lengthM: number;
    areaM2: number;
    surfaceAreaM2: number;
    volumeM3: number;
  }>;
  classQuantities: IfcClassQuantityRow[];
  typeQuantities: IfcTypeQuantityRow[];
  elementCounts: IfcElementCounts;
  excludedNonBuilding: IfcExcludedNonBuildingSummary;
  warnings: string[];
}

type StepValue = string | number | boolean | null | { ref: number } | { typed: string; value: StepValue } | StepValue[];
interface StepEntity {
  id: number;
  type: string;
  args: StepValue[];
}

type Vec3 = [number, number, number];
type Mat4 = number[]; // 16-element column-major matrix

/** Non-building IFC classes strictly excluded from architectural takeoff quantities (0 furniture/proxies in takeoff). */
export const IFC_NON_BUILDING_EXCLUDED_TYPES = new Set<string>([
  "IFCFURNITURE",
  "IFCFURNISHINGELEMENT",
  "IFCSYSTEMFURNITUREELEMENT",
  "IFCBUILDINGELEMENTPROXY",
  "IFCTRANSPORTELEMENT",
  "IFCVIRTUALELEMENT",
  "IFCDISCRETEACCESSORY",
  "IFCFASTENER",
  "IFCMECHANICALFASTENER",
  "IFCGEOGRAPHICELEMENT",
  "IFCCIVILELEMENT",
]);

const IFC_FURNITURE_TYPES = new Set<string>([
  "IFCFURNITURE",
  "IFCFURNISHINGELEMENT",
  "IFCSYSTEMFURNITUREELEMENT",
]);

const CATEGORY_MAP: Record<string, { category: string; ifcClass: string; color: string }> = {
  IFCWALL: { category: "Walls", ifcClass: "IfcWall", color: "#d6cab8" },
  IFCWALLSTANDARDCASE: { category: "Walls", ifcClass: "IfcWall", color: "#d6cab8" },
  IFCWALLELEMENTEDCASE: { category: "Walls", ifcClass: "IfcWall", color: "#d6cab8" },
  IFCCURTAINWALL: { category: "Curtain Walls", ifcClass: "IfcCurtainWall", color: "#7ba7bc" },
  IFCSLAB: { category: "Slabs & Floors", ifcClass: "IfcSlab", color: "#9da3a8" },
  IFCSLABSTANDARDCASE: { category: "Slabs & Floors", ifcClass: "IfcSlab", color: "#9da3a8" },
  IFCSLABELEMENTEDCASE: { category: "Slabs & Floors", ifcClass: "IfcSlab", color: "#9da3a8" },
  IFCROOF: { category: "Roofs", ifcClass: "IfcRoof", color: "#687a6f" },
  IFCDOOR: { category: "Doors", ifcClass: "IfcDoor", color: "#9c6b43" },
  IFCDOORSTANDARDCASE: { category: "Doors", ifcClass: "IfcDoor", color: "#9c6b43" },
  IFCWINDOW: { category: "Windows", ifcClass: "IfcWindow", color: "#6aa8cf" },
  IFCWINDOWSTANDARDCASE: { category: "Windows", ifcClass: "IfcWindow", color: "#6aa8cf" },
  IFCCOLUMN: { category: "Columns & Posts", ifcClass: "IfcColumn", color: "#7a8591" },
  IFCCOLUMNSTANDARDCASE: { category: "Columns & Posts", ifcClass: "IfcColumn", color: "#7a8591" },
  IFCBEAM: { category: "Beams", ifcClass: "IfcBeam", color: "#5e768c" },
  IFCBEAMSTANDARDCASE: { category: "Beams", ifcClass: "IfcBeam", color: "#5e768c" },
  IFCMEMBER: { category: "Structural Framing", ifcClass: "IfcMember", color: "#6d8499" },
  IFCMEMBERSTANDARDCASE: { category: "Structural Framing", ifcClass: "IfcMember", color: "#6d8499" },
  IFCPLATE: { category: "Structural Plates", ifcClass: "IfcPlate", color: "#7d8b96" },
  IFCPLATESTANDARDCASE: { category: "Structural Plates", ifcClass: "IfcPlate", color: "#7d8b96" },
  IFCFOOTING: { category: "Footings & Foundations", ifcClass: "IfcFooting", color: "#73706a" },
  IFCPILE: { category: "Piles & Foundations", ifcClass: "IfcPile", color: "#66635d" },
  IFCSTAIR: { category: "Stairs", ifcClass: "IfcStair", color: "#b59a7a" },
  IFCSTAIRFLIGHT: { category: "Stairs", ifcClass: "IfcStair", color: "#b59a7a" },
  IFCRAILING: { category: "Balustrades & Railings", ifcClass: "IfcRailing", color: "#4d5966" },
  IFCRAMP: { category: "Ramps", ifcClass: "IfcRamp", color: "#a69c8e" },
  IFCRAMPFLIGHT: { category: "Ramps", ifcClass: "IfcRamp", color: "#a69c8e" },
  IFCCOVERING: { category: "Linings & Finishes", ifcClass: "IfcCovering", color: "#dfd7c8" },
  IFCSPACE: { category: "Spaces / Rooms", ifcClass: "IfcSpace", color: "#b9d4c7" },
  IFCFLOWSEGMENT: { category: "MEP Services", ifcClass: "IfcFlowSegment", color: "#c97b4b" },
  IFCFLOWTERMINAL: { category: "MEP Fixtures", ifcClass: "IfcFlowTerminal", color: "#4f8fa8" },
  IFCFLOWFITTING: { category: "MEP Fittings", ifcClass: "IfcFlowFitting", color: "#b87449" },
  IFCPIPESEGMENT: { category: "Gutters & Pipework", ifcClass: "IfcPipeSegment", color: "#6d8b99" },
};

function decodeStepString(raw: string): string {
  const unescaped = raw.replace(/''/g, "'");
  return unescaped.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_m, hex: string) => {
    let out = "";
    for (let i = 0; i + 4 <= hex.length; i += 4) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    }
    return out;
  });
}

function parseStepArgList(src: string, startIndex: number): [StepValue[], number] {
  const out: StepValue[] = [];
  let i = startIndex;
  const n = src.length;

  const skipWs = () => {
    while (i < n && (src[i] === " " || src[i] === "\t" || src[i] === "\r" || src[i] === "\n")) i++;
  };

  const parseValue = (): StepValue => {
    skipWs();
    if (i >= n) return null;
    const ch = src[i];
    if (ch === "$" || ch === "*") {
      i++;
      return null;
    }
    if (ch === "(") {
      i++;
      const [list, next] = parseStepArgList(src, i);
      i = next;
      return list;
    }
    if (ch === "'") {
      i++;
      let buf = "";
      while (i < n) {
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            buf += "''";
            i += 2;
            continue;
          }
          i++;
          break;
        }
        buf += src[i++];
      }
      return decodeStepString(buf);
    }
    if (ch === "#") {
      i++;
      let numStr = "";
      while (i < n && src[i] >= "0" && src[i] <= "9") numStr += src[i++];
      return { ref: parseInt(numStr, 10) };
    }
    if (ch === ".") {
      i++;
      let enumStr = "";
      while (i < n && src[i] !== ".") enumStr += src[i++];
      if (src[i] === ".") i++;
      if (enumStr === "T") return true;
      if (enumStr === "F") return false;
      return enumStr;
    }
    let token = "";
    while (i < n && src[i] !== "," && src[i] !== ")" && src[i] !== "(" && src[i] !== " " && src[i] !== "\t" && src[i] !== "\r" && src[i] !== "\n") {
      token += src[i++];
    }
    skipWs();
    if (src[i] === "(") {
      i++;
      const [inner, next] = parseStepArgList(src, i);
      i = next;
      return { typed: token.toUpperCase(), value: inner.length === 1 ? inner[0] : inner };
    }
    const num = Number(token);
    if (token.length > 0 && Number.isFinite(num)) return num;
    return token || null;
  };

  skipWs();
  if (src[i] === ")") return [out, i + 1];

  while (i < n) {
    out.push(parseValue());
    skipWs();
    if (src[i] === ",") {
      i++;
      continue;
    }
    if (src[i] === ")") {
      i++;
      break;
    }
    break;
  }
  return [out, i];
}

function parseStepEntities(text: string): { schema: string; entities: Map<number, StepEntity> } {
  const schemaMatch = text.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  const schema = schemaMatch ? schemaMatch[1] : "IFC4";
  const dataStart = text.indexOf("DATA;");
  const body = dataStart >= 0 ? text.slice(dataStart + 5) : text;
  const endSec = body.indexOf("ENDSEC;");
  const dataSection = endSec >= 0 ? body.slice(0, endSec) : body;

  // Memory-safe /* ... */ comment stripping for 20+ MB Revit IFC4 files (zero char-array explosion).
  let clean = dataSection;
  if (dataSection.includes("/*")) {
    const chunks: string[] = [];
    let chunkStart = 0;
    let inStr = false;
    for (let i = 0; i < dataSection.length; i++) {
      const ch = dataSection.charCodeAt(i);
      if (ch === 39) { // '\''
        inStr = !inStr;
        continue;
      }
      if (!inStr && ch === 47 && dataSection.charCodeAt(i + 1) === 42) { // '/*'
        if (i > chunkStart) chunks.push(dataSection.slice(chunkStart, i));
        const endComment = dataSection.indexOf("*/", i + 2);
        if (endComment < 0) {
          chunkStart = dataSection.length;
          break;
        }
        i = endComment + 1;
        chunkStart = endComment + 2;
      }
    }
    if (chunkStart < dataSection.length) chunks.push(dataSection.slice(chunkStart));
    clean = chunks.join("");
  }

  const entities = new Map<number, StepEntity>();
  let pos = 0;
  const len = clean.length;

  while (pos < len) {
    const hash = clean.indexOf("#", pos);
    if (hash < 0) break;
    let i = hash + 1;
    let idStr = "";
    while (i < len && clean[i] >= "0" && clean[i] <= "9") idStr += clean[i++];
    if (!idStr) {
      pos = i;
      continue;
    }
    while (i < len && (clean[i] === " " || clean[i] === "\t" || clean[i] === "\r" || clean[i] === "\n")) i++;
    if (clean[i] !== "=") {
      pos = i;
      continue;
    }
    i++;
    while (i < len && (clean[i] === " " || clean[i] === "\t" || clean[i] === "\r" || clean[i] === "\n")) i++;
    let type = "";
    while (i < len && /[A-Za-z0-9_]/.test(clean[i])) type += clean[i++];
    while (i < len && (clean[i] === " " || clean[i] === "\t" || clean[i] === "\r" || clean[i] === "\n")) i++;
    if (clean[i] !== "(") {
      pos = i;
      continue;
    }
    const [args, nextPos] = parseStepArgList(clean, i + 1);
    entities.set(parseInt(idStr, 10), { id: parseInt(idStr, 10), type: type.toUpperCase(), args });
    const semi = clean.indexOf(";", nextPos);
    pos = semi >= 0 ? semi + 1 : nextPos;
  }

  return { schema, entities };
}

function asRef(val: StepValue | undefined): number | null {
  return val && typeof val === "object" && !Array.isArray(val) && "ref" in val ? val.ref : null;
}

function asNum(val: StepValue | undefined, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val && typeof val === "object" && !Array.isArray(val) && "typed" in val) {
    return asNum(val.value, fallback);
  }
  return fallback;
}

function asStr(val: StepValue | undefined, fallback = ""): string {
  if (typeof val === "string") return val;
  if (val && typeof val === "object" && !Array.isArray(val) && "typed" in val) {
    return asStr(val.value, fallback);
  }
  return fallback;
}

function asList(val: StepValue | undefined): StepValue[] {
  return Array.isArray(val) ? val : [];
}

function matIdentity(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function matMul(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + row]! * b[col * 4 + k]!;
      out[col * 4 + row] = s;
    }
  }
  return out;
}

function vecNorm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 1];
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function transformPt(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!,
    m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!,
    m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!,
  ];
}

/** Convert IFC Z-up coordinates (in IFC length units) into Three.js Y-up metres: (x, z, -y). */
function toThreeMeters(p: Vec3, scale: number): Vec3 {
  return [p[0] * scale, p[2] * scale, -p[1] * scale];
}

/** Simple robust ear-clipping triangulation in 2D for simple polygons (handles concave rooms/walls/slabs). */
function triangulate2D(pts: Array<[number, number]>): number[] {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  // Ensure CCW winding for ear test
  let signed = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    signed += a[0] * b[1] - b[0] * a[1];
  }
  const indices = pts.map((_, i) => i);
  if (signed < 0) indices.reverse();

  const cross2 = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

  const pointInTri = (p: [number, number], a: [number, number], b: [number, number], c: [number, number]) => {
    const c1 = cross2(a, b, p);
    const c2 = cross2(b, c, p);
    const c3 = cross2(c, a, p);
    return c1 >= -1e-9 && c2 >= -1e-9 && c3 >= -1e-9;
  };

  const tris: number[] = [];
  let guard = indices.length * 4;
  while (indices.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < indices.length; i++) {
      const prev = indices[(i + indices.length - 1) % indices.length]!;
      const curr = indices[i]!;
      const next = indices[(i + 1) % indices.length]!;
      const a = pts[prev]!;
      const b = pts[curr]!;
      const c = pts[next]!;
      if (cross2(a, b, c) <= 1e-9) continue;
      let contains = false;
      for (let j = 0; j < indices.length; j++) {
        const idx = indices[j]!;
        if (idx === prev || idx === curr || idx === next) continue;
        if (pointInTri(pts[idx]!, a, b, c)) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        tris.push(prev, curr, next);
        indices.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (indices.length === 3) tris.push(indices[0]!, indices[1]!, indices[2]!);
  else if (indices.length > 3) {
    for (let i = 1; i < indices.length - 1; i++) tris.push(indices[0]!, indices[i]!, indices[i + 1]!);
  }
  return tris;
}

function cleanLoop3D(loop: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const p of loop) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) > 1e-6) {
      out.push(p);
    }
  }
  while (
    out.length > 2 &&
    Math.hypot(
      out[0]![0] - out[out.length - 1]![0],
      out[0]![1] - out[out.length - 1]![1],
      out[0]![2] - out[out.length - 1]![2],
    ) <= 1e-6
  ) {
    out.pop();
  }
  return out;
}

function projectFaceBasis(loop: Vec3[]): {
  project: (p: Vec3) => [number, number];
  flipWinding: boolean;
} {
  if (loop.length < 3) return { project: (p) => [p[0], p[1]], flipWinding: false };
  // Newell normal in 3D preserves exact face orientation of the input polygon loop.
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]!;
    const b = loop[(i + 1) % loop.length]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  // Each chosen 2D coordinate pair (u, v) forms a right-handed basis with the dropped axis (+Z, +X, +Y).
  if (az >= ax && az >= ay) return { project: (p) => [p[0], p[1]], flipWinding: nz < 0 };
  if (ax >= ay && ax >= az) return { project: (p) => [p[1], p[2]], flipWinding: nx < 0 };
  return { project: (p) => [p[2], p[0]], flipWinding: ny < 0 };
}

function projectFaceTo2DWithOrientation(loop: Vec3[]): { pts2D: Array<[number, number]>; flipWinding: boolean } {
  if (loop.length < 3) return { pts2D: [], flipWinding: false };
  const { project, flipWinding } = projectFaceBasis(loop);
  return { pts2D: loop.map(project), flipWinding };
}

function stripRevitElementSuffix(name: string): string {
  // Revit exports element names as "Family:Type:123456" — strip trailing numeric element ID to group cleanly by type.
  const trimmed = name.trim();
  const stripped = trimmed.replace(/:\d{4,}$/, "").trim();
  return stripped || trimmed;
}

export function parseIfc(ifcText: string): ParsedIfcModel {
  if (!ifcText || !ifcText.includes("ISO-10303-21")) {
    throw new Error("This file is not a valid IFC STEP Part 21 (ISO-10303-21) model.");
  }

  const { schema, entities } = parseStepEntities(ifcText);
  const warnings: string[] = [];

  const get = (refVal: StepValue | undefined): StepEntity | undefined => {
    const id = asRef(refVal);
    return id !== null ? entities.get(id) : undefined;
  };

  // Detect length, area & volume unit scales
  let lengthScaleToMeters = 1.0;
  let lengthUnitLabel = "m";
  let areaScaleToSqMeters = 1.0;
  let volumeScaleToCuMeters = 1.0;
  for (const ent of entities.values()) {
    if (ent.type === "IFCSIUNIT") {
      const unitType = asStr(ent.args[1]);
      const prefix = asStr(ent.args[2]);
      if (unitType === "LENGTHUNIT") {
        if (prefix === "MILLI") {
          lengthScaleToMeters = 0.001;
          lengthUnitLabel = "mm";
        } else if (prefix === "CENTI") {
          lengthScaleToMeters = 0.01;
          lengthUnitLabel = "cm";
        } else {
          lengthScaleToMeters = 1.0;
          lengthUnitLabel = "m";
        }
      } else if (unitType === "AREAUNIT") {
        if (prefix === "MILLI") areaScaleToSqMeters = 1e-6;
        else if (prefix === "CENTI") areaScaleToSqMeters = 1e-4;
        else areaScaleToSqMeters = 1.0;
      } else if (unitType === "VOLUMEUNIT") {
        if (prefix === "MILLI") volumeScaleToCuMeters = 1e-9;
        else if (prefix === "CENTI") volumeScaleToCuMeters = 1e-6;
        else volumeScaleToCuMeters = 1.0;
      }
    }
    if (ent.type === "IFCCONVERSIONBASEDUNIT") {
      const unitType = asStr(ent.args[1]);
      const unitName = asStr(ent.args[2]).toUpperCase();
      if (unitType === "LENGTHUNIT") {
        if (unitName.includes("FOOT") || unitName.includes("FEET")) {
          lengthScaleToMeters = 0.3048;
          lengthUnitLabel = "ft";
        } else if (unitName.includes("INCH")) {
          lengthScaleToMeters = 0.0254;
          lengthUnitLabel = "in";
        }
      } else if (unitType === "AREAUNIT" && (unitName.includes("FOOT") || unitName.includes("FEET"))) {
        areaScaleToSqMeters = 0.09290304;
      } else if (unitType === "VOLUMEUNIT" && (unitName.includes("FOOT") || unitName.includes("FEET"))) {
        volumeScaleToCuMeters = 0.0283168466;
      }
    }
  }

  // Extract explicit IFC4/IFC2x3 quantities (IfcElementQuantity + IfcPropertySet) per element id.
  // Priority prevents lower-precedence metrics (e.g. ProjectedArea) from overwriting NetArea/NetSideArea.
  const elementQuantities = new Map<
    number,
    {
      areaM2?: number;
      areaPrio?: number;
      grossAreaM2?: number;
      lengthM?: number;
      lengthPrio?: number;
      widthM?: number;
      heightM?: number;
      depthM?: number;
      pitchDeg?: number;
      volumeM3?: number;
      volumePrio?: number;
    }
  >();
  const recordElementQto = (
    elId: number,
    patch: {
      areaM2?: number;
      areaPrio?: number;
      grossAreaM2?: number;
      lengthM?: number;
      lengthPrio?: number;
      widthM?: number;
      heightM?: number;
      depthM?: number;
      pitchDeg?: number;
      volumeM3?: number;
      volumePrio?: number;
    },
  ) => {
    const cur = elementQuantities.get(elId) ?? {};
    if (patch.areaM2 !== undefined && patch.areaM2 > 0) {
      const p = patch.areaPrio ?? 1;
      if (cur.areaM2 === undefined || p > (cur.areaPrio ?? -1)) {
        cur.areaM2 = patch.areaM2;
        cur.areaPrio = p;
      }
    }
    if (patch.grossAreaM2 !== undefined && patch.grossAreaM2 > 0 && cur.grossAreaM2 === undefined) {
      cur.grossAreaM2 = patch.grossAreaM2;
    }
    if (patch.lengthM !== undefined && patch.lengthM > 0) {
      const p = patch.lengthPrio ?? 1;
      if (cur.lengthM === undefined || p > (cur.lengthPrio ?? -1)) {
        cur.lengthM = patch.lengthM;
        cur.lengthPrio = p;
      }
    }
    if (patch.widthM !== undefined && patch.widthM > 0 && cur.widthM === undefined) cur.widthM = patch.widthM;
    if (patch.heightM !== undefined && patch.heightM > 0 && cur.heightM === undefined) cur.heightM = patch.heightM;
    if (patch.depthM !== undefined && patch.depthM > 0 && cur.depthM === undefined) cur.depthM = patch.depthM;
    if (patch.pitchDeg !== undefined && patch.pitchDeg > 0 && cur.pitchDeg === undefined) cur.pitchDeg = patch.pitchDeg;
    if (patch.volumeM3 !== undefined && patch.volumeM3 > 0) {
      const p = patch.volumePrio ?? 1;
      if (cur.volumeM3 === undefined || p > (cur.volumePrio ?? -1)) {
        cur.volumeM3 = patch.volumeM3;
        cur.volumePrio = p;
      }
    }
    elementQuantities.set(elId, cur);
  };
  for (const ent of entities.values()) {
    if (ent.type !== "IFCRELDEFINESBYPROPERTIES") continue;
    const relTargets = asList(ent.args[4]);
    const propDef = get(ent.args[5]);
    if (!propDef) continue;
    let areaM2: number | undefined;
    let areaPrio = -1;
    let grossAreaM2: number | undefined;
    let lengthM: number | undefined;
    let lengthPrio = -1;
    let widthM: number | undefined;
    let heightM: number | undefined;
    let depthM: number | undefined;
    let pitchDeg: number | undefined;
    let volumeM3: number | undefined;
    let volumePrio = -1;
    if (propDef.type === "IFCELEMENTQUANTITY") {
      const qList = asList(propDef.args[5]);
      for (const qRef of qList) {
        const q = get(qRef);
        if (!q) continue;
        const qName = asStr(q.args[0]).toLowerCase();
        const val = asNum(q.args[3], 0);
        if (!(val > 0)) continue;
        if (q.type === "IFCQUANTITYAREA") {
          const m2 = val * areaScaleToSqMeters;
          if (qName === "grosssidearea" || qName === "grossarea" || qName === "grossfloorarea") {
            grossAreaM2 = m2;
          }
          const prio =
            qName === "netarea" || qName === "netsidearea" || qName === "netfloorarea" || qName.includes("net")
              ? 4
              : qName === "area" || qName === "grossarea" || qName === "grosssidearea" || qName === "grossfloorarea"
                ? 3
                : qName.includes("projected")
                  ? 2
                  : qName.includes("crosssection") || qName.includes("outer")
                    ? 1
                    : 0;
          if (prio > areaPrio) {
            areaM2 = m2;
            areaPrio = prio;
          }
        } else if (q.type === "IFCQUANTITYLENGTH") {
          // Exclude 'perimeter' — Revit exports slab Perimeter in raw feet and door/window perimeter is not linear run length.
          if (qName === "length" || qName === "netlength" || qName === "grosslength") {
            const m = val * lengthScaleToMeters;
            const prio = qName === "length" || qName === "netlength" ? 3 : 2;
            if (prio > lengthPrio) {
              lengthM = m;
              lengthPrio = prio;
            }
          } else if (qName === "width" && widthM === undefined) {
            widthM = val * lengthScaleToMeters;
          } else if (qName === "height" && heightM === undefined) {
            heightM = val * lengthScaleToMeters;
          } else if ((qName === "depth" || qName === "thickness") && depthM === undefined) {
            depthM = val * lengthScaleToMeters;
          }
        } else if (q.type === "IFCQUANTITYVOLUME") {
          const m3 = val * volumeScaleToCuMeters;
          const prio = qName.includes("net") ? 3 : qName === "volume" || qName.includes("gross") ? 2 : 1;
          if (prio > volumePrio) {
            volumeM3 = m3;
            volumePrio = prio;
          }
        }
      }
    } else if (propDef.type === "IFCPROPERTYSET") {
      for (const pRef of asList(propDef.args[4])) {
        const prop = get(pRef);
        if (!prop || prop.type !== "IFCPROPERTYSINGLEVALUE") continue;
        const pName = asStr(prop.args[0]).toLowerCase();
        const val = asNum(prop.args[2], 0);
        if (!(val > 0)) continue;
        if ((pName === "area" || pName === "netarea" || pName === "grossarea" || pName === "netfloorarea") && areaPrio < 2) {
          areaM2 = val * areaScaleToSqMeters;
          areaPrio = 2;
        } else if (pName === "length" && lengthPrio < 2) {
          lengthM = val * lengthScaleToMeters;
          lengthPrio = 2;
        } else if ((pName === "volume" || pName === "netvolume") && volumePrio < 2) {
          volumeM3 = val * volumeScaleToCuMeters;
          volumePrio = 2;
        } else if ((pName === "pitchangle" || pName === "slope") && pitchDeg === undefined) {
          pitchDeg = val;
        }
      }
    }
    if (areaM2 !== undefined || lengthM !== undefined || widthM !== undefined || heightM !== undefined || depthM !== undefined || pitchDeg !== undefined || volumeM3 !== undefined) {
      for (const target of relTargets) {
        const tId = asRef(target);
        if (tId !== null) {
          recordElementQto(tId, {
            areaM2,
            areaPrio: areaPrio >= 0 ? areaPrio : undefined,
            grossAreaM2,
            lengthM,
            lengthPrio: lengthPrio >= 0 ? lengthPrio : undefined,
            widthM,
            heightM,
            depthM,
            pitchDeg,
            volumeM3,
            volumePrio: volumePrio >= 0 ? volumePrio : undefined,
          });
        }
      }
    }
  }

  // Extract BIM Family / Type names via IFCRELDEFINESBYTYPE (e.g. Revit WallType, SlabType, ColumnType, DoorType)
  const elementTypeName = new Map<number, string>();
  for (const ent of entities.values()) {
    if (ent.type !== "IFCRELDEFINESBYTYPE") continue;
    const typeEnt = get(ent.args[5]);
    const tName = typeEnt ? asStr(typeEnt.args[2]) : "";
    if (!tName) continue;
    for (const target of asList(ent.args[4])) {
      const tId = asRef(target);
      if (tId !== null) elementTypeName.set(tId, tName);
    }
  }

  let projectName = "Imported IFC Model";
  for (const ent of entities.values()) {
    if (ent.type === "IFCPROJECT") {
      const n = asStr(ent.args[2]);
      if (n) projectName = n;
      break;
    }
  }

  // Build spatial containment lookup: elementId -> storeyId (including openings hosted in walls & aggregated children)
  const storeyInfo = new Map<number, IfcStoreySummary>();
  for (const ent of entities.values()) {
    if (ent.type === "IFCBUILDINGSTOREY") {
      storeyInfo.set(ent.id, {
        id: asStr(ent.args[0]) || `storey-${ent.id}`,
        name: asStr(ent.args[2]) || `Level ${storeyInfo.size + 1}`,
        elevationMm: Math.round(asNum(ent.args[9], 0) * lengthScaleToMeters * 1000),
        elementCount: 0,
      });
    }
  }
  const elementStorey = new Map<number, number>();
  for (const ent of entities.values()) {
    if (ent.type === "IFCRELCONTAINEDINSPATIALSTRUCTURE") {
      const targetRef = asRef(ent.args[5]);
      if (targetRef !== null && storeyInfo.has(targetRef)) {
        for (const item of asList(ent.args[4])) {
          const itemRef = asRef(item);
          if (itemRef !== null) elementStorey.set(itemRef, targetRef);
        }
      }
    }
  }
  // Track IFCRELAGGREGATES parent -> children (for composite roofs/stairs so we never double-count AND can inherit storey/geometry)
  const aggregateChildren = new Map<number, number[]>();
  const aggregateParent = new Map<number, number>();
  for (const ent of entities.values()) {
    if (ent.type === "IFCRELAGGREGATES") {
      const parentId = asRef(ent.args[4]);
      if (parentId === null) continue;
      const kids: number[] = [];
      for (const item of asList(ent.args[5])) {
        const kidId = asRef(item);
        if (kidId !== null) {
          kids.push(kidId);
          aggregateParent.set(kidId, parentId);
          const pStorey = elementStorey.get(parentId);
          if (pStorey !== undefined && !elementStorey.has(kidId)) elementStorey.set(kidId, pStorey);
        }
      }
      if (kids.length) aggregateChildren.set(parentId, [...(aggregateChildren.get(parentId) ?? []), ...kids]);
    }
  }
  // Propagate storey AND host wall link from host wall -> opening -> door/window (IFCRELVOIDSELEMENT + IFCRELFILLSELEMENT)
  const openingHost = new Map<number, number>();
  const fillingHost = new Map<number, number>();
  for (const ent of entities.values()) {
    if (ent.type === "IFCRELVOIDSELEMENT") {
      const hostId = asRef(ent.args[4]);
      const openingId = asRef(ent.args[5]);
      if (hostId !== null && openingId !== null) openingHost.set(openingId, hostId);
    }
  }
  for (const ent of entities.values()) {
    if (ent.type === "IFCRELFILLSELEMENT") {
      const openingId = asRef(ent.args[4]);
      const fillingId = asRef(ent.args[5]);
      if (openingId !== null && fillingId !== null) {
        const hostId = openingHost.get(openingId);
        if (hostId !== null && hostId !== undefined) {
          fillingHost.set(fillingId, hostId);
          if (!elementStorey.has(fillingId)) {
            const hostStorey = elementStorey.get(hostId);
            if (hostStorey !== undefined) elementStorey.set(fillingId, hostStorey);
          }
        }
      }
    }
  }

  const readPoint = (ent: StepEntity | undefined): Vec3 => {
    if (!ent || ent.type !== "IFCCARTESIANPOINT") return [0, 0, 0];
    const coords = asList(ent.args[0]);
    return [asNum(coords[0], 0), asNum(coords[1], 0), asNum(coords[2], 0)];
  };

  const readDir = (ent: StepEntity | undefined, fallback: Vec3): Vec3 => {
    if (!ent || ent.type !== "IFCDIRECTION") return fallback;
    const ratios = asList(ent.args[0]);
    return vecNorm([asNum(ratios[0], fallback[0]), asNum(ratios[1], fallback[1]), asNum(ratios[2], fallback[2])]);
  };

  const readAxis2Placement = (ent: StepEntity | undefined): Mat4 => {
    if (!ent) return matIdentity();
    const loc = readPoint(get(ent.args[0]));
    if (ent.type === "IFCAXIS2PLACEMENT2D") {
      const refDir = readDir(get(ent.args[1]), [1, 0, 0]);
      const xAxis = vecNorm([refDir[0], refDir[1], 0]);
      const yAxis: Vec3 = [-xAxis[1], xAxis[0], 0];
      return [
        xAxis[0], xAxis[1], 0, 0,
        yAxis[0], yAxis[1], 0, 0,
        0, 0, 1, 0,
        loc[0], loc[1], 0, 1,
      ];
    }
    if (ent.type === "IFCAXIS2PLACEMENT3D") {
      const zAxis = readDir(get(ent.args[1]), [0, 0, 1]);
      let xRaw = readDir(get(ent.args[2]), Math.abs(zAxis[2]) < 0.99 ? [0, 0, 1] : [1, 0, 0]);
      // Orthogonalize x against z
      const d = vecDot(xRaw, zAxis);
      xRaw = [xRaw[0] - d * zAxis[0], xRaw[1] - d * zAxis[1], xRaw[2] - d * zAxis[2]];
      const xAxis = Math.hypot(xRaw[0], xRaw[1], xRaw[2]) > 1e-6 ? vecNorm(xRaw) : vecNorm(vecCross([0, 1, 0], zAxis));
      const yAxis = vecNorm(vecCross(zAxis, xAxis));
      return [
        xAxis[0], xAxis[1], xAxis[2], 0,
        yAxis[0], yAxis[1], yAxis[2], 0,
        zAxis[0], zAxis[1], zAxis[2], 0,
        loc[0], loc[1], loc[2], 1,
      ];
    }
    return matIdentity();
  };

  const placementCache = new Map<number, Mat4>();
  const readPlacement = (ent: StepEntity | undefined, depth = 0): Mat4 => {
    if (!ent || depth > 24) return matIdentity();
    const cached = placementCache.get(ent.id);
    if (cached) return cached;
    if (ent.type === "IFCLOCALPLACEMENT") {
      const parent = readPlacement(get(ent.args[0]), depth + 1);
      const local = readAxis2Placement(get(ent.args[1]));
      const m = matMul(parent, local);
      placementCache.set(ent.id, m);
      return m;
    }
    return matIdentity();
  };

  // Populate world Z elevation (including IfcSite / IfcBuilding shared-coordinate datum) for each storey.
  for (const [sid, summary] of storeyInfo.entries()) {
    const sEnt = entities.get(sid);
    if (!sEnt) continue;
    const placeEnt = get(sEnt.args[5]);
    if (placeEnt) {
      const worldMat = readPlacement(placeEnt);
      summary.worldElevationMm = Math.round(worldMat[14]! * lengthScaleToMeters * 1000);
    } else {
      summary.worldElevationMm = summary.elevationMm;
    }
  }

  const readCurvePoints2D = (ent: StepEntity | undefined): Array<[number, number]> => {
    if (!ent) return [];
    if (ent.type === "IFCPOLYLINE") {
      const pts = asList(ent.args[0]).map((r) => {
        const p = readPoint(get(r));
        return [p[0], p[1]] as [number, number];
      });
      if (pts.length > 2 && Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) < 1e-4) {
        pts.pop();
      }
      return pts;
    }
    if (ent.type === "IFCINDEXEDPOLYCURVE") {
      const pointList = get(ent.args[0]);
      if (pointList && (pointList.type === "IFCCARTESIANPOINTLIST2D" || pointList.type === "IFCCARTESIANPOINTLIST3D")) {
        const pts = asList(pointList.args[0]).map((row) => {
          const coords = asList(row);
          return [asNum(coords[0], 0), asNum(coords[1], 0)] as [number, number];
        });
        if (pts.length > 2 && Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) < 1e-4) {
          pts.pop();
        }
        return pts;
      }
    }
    if (ent.type === "IFCCOMPOSITECURVE") {
      const pts: Array<[number, number]> = [];
      for (const segRef of asList(ent.args[0])) {
        const seg = get(segRef);
        if (seg) pts.push(...readCurvePoints2D(get(seg.args[2])));
      }
      return pts;
    }
    return [];
  };

  const readProfile2D = (ent: StepEntity | undefined): Array<[number, number]> => {
    if (!ent) return [];
    if (ent.type === "IFCRECTANGLEPROFILEDEF" || ent.type === "IFCRECTANGLEHOLLOWPROFILEDEF") {
      const posMat = readAxis2Placement(get(ent.args[2]));
      const hx = asNum(ent.args[3], 100) / 2;
      const hy = asNum(ent.args[4], 100) / 2;
      const corners: Vec3[] = [[-hx, -hy, 0], [hx, -hy, 0], [hx, hy, 0], [-hx, hy, 0]];
      return corners.map((c) => {
        const t = transformPt(posMat, c);
        return [t[0], t[1]];
      });
    }
    if (ent.type === "IFCCIRCLEPROFILEDEF" || ent.type === "IFCCIRCLEHOLLOWPROFILEDEF") {
      const posMat = readAxis2Placement(get(ent.args[2]));
      const r = asNum(ent.args[3], 100);
      const segs = 16;
      const out: Array<[number, number]> = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const t = transformPt(posMat, [Math.cos(a) * r, Math.sin(a) * r, 0]);
        out.push([t[0], t[1]]);
      }
      return out;
    }
    if (ent.type === "IFCARBITRARYCLOSEDPROFILEDEF" || ent.type === "IFCARBITRARYPROFILEDEFWITHVOIDS") {
      return readCurvePoints2D(get(ent.args[2]));
    }
    if (ent.type === "IFCISHAPEPROFILEDEF") {
      const posMat = readAxis2Placement(get(ent.args[2]));
      const hw = asNum(ent.args[3], 150) / 2;
      const hd = asNum(ent.args[4], 300) / 2;
      const corners: Vec3[] = [[-hw, -hd, 0], [hw, -hd, 0], [hw, hd, 0], [-hw, hd, 0]];
      return corners.map((c) => {
        const t = transformPt(posMat, c);
        return [t[0], t[1]];
      });
    }
    return [];
  };

  const addTrianglesFromItem = (
    item: StepEntity | undefined,
    worldMat: Mat4,
    positions: number[],
    indices: number[],
    depth = 0,
  ) => {
    if (!item || depth > 16) return;

    const pushFace = (loop: Vec3[], holeLoops: Vec3[][] = []) => {
      const cleanedOuter = cleanLoop3D(loop);
      if (cleanedOuter.length < 3) return;
      const worldPts = cleanedOuter.map((p) => toThreeMeters(transformPt(worldMat, p), lengthScaleToMeters));
      const cleanedHoles = holeLoops
        .map(cleanLoop3D)
        .filter((h) => h.length >= 3)
        .map((h) => h.map((p) => toThreeMeters(transformPt(worldMat, p), lengthScaleToMeters)));

      if (cleanedHoles.length === 0) {
        const baseIndex = positions.length / 3;
        for (const p of worldPts) positions.push(p[0], p[1], p[2]);
        if (worldPts.length === 3) {
          indices.push(baseIndex, baseIndex + 1, baseIndex + 2);
        } else {
          const { pts2D, flipWinding } = projectFaceTo2DWithOrientation(worldPts);
          const tris = triangulate2D(pts2D);
          for (let i = 0; i < tris.length; i += 3) {
            if (flipWinding) {
              indices.push(baseIndex + tris[i]!, baseIndex + tris[i + 2]!, baseIndex + tris[i + 1]!);
            } else {
              indices.push(baseIndex + tris[i]!, baseIndex + tris[i + 1]!, baseIndex + tris[i + 2]!);
            }
          }
        }
        return;
      }

      // Face with inner voids (e.g. Revit IFCINDEXEDPOLYGONALFACEWITHVOIDS for wall window/door cutouts).
      const { project, flipWinding } = projectFaceBasis(worldPts);
      const outerWorld = [...worldPts];
      const contour2D = outerWorld.map((p) => {
        const [u, v] = project(p);
        return new Vector2(u, v);
      });
      while (contour2D.length > 3 && contour2D[0]!.distanceToSquared(contour2D[contour2D.length - 1]!) < 1e-12) {
        contour2D.pop();
        outerWorld.pop();
      }
      const validHoleWorlds: Vec3[][] = [];
      const validHole2Ds: Vector2[][] = [];
      for (const hWorldRaw of cleanedHoles) {
        const hWorld = [...hWorldRaw];
        const h2D = hWorld.map((p) => {
          const [u, v] = project(p);
          return new Vector2(u, v);
        });
        while (h2D.length > 3 && h2D[0]!.distanceToSquared(h2D[h2D.length - 1]!) < 1e-12) {
          h2D.pop();
          hWorld.pop();
        }
        if (h2D.length >= 3) {
          validHoleWorlds.push(hWorld);
          validHole2Ds.push(h2D);
        }
      }

      const allWorldPts: Vec3[] = [...outerWorld];
      for (const hw of validHoleWorlds) allWorldPts.push(...hw);
      const baseIndex = positions.length / 3;
      for (const p of allWorldPts) positions.push(p[0], p[1], p[2]);

      const faces = ShapeUtils.triangulateShape(contour2D, validHole2Ds);
      const totalVerts = allWorldPts.length;
      for (const tri of faces) {
        const a = tri[0]!;
        const b = tri[1]!;
        const c = tri[2]!;
        if (a < 0 || b < 0 || c < 0 || a >= totalVerts || b >= totalVerts || c >= totalVerts) continue;
        if (flipWinding) {
          indices.push(baseIndex + a, baseIndex + c, baseIndex + b);
        } else {
          indices.push(baseIndex + a, baseIndex + b, baseIndex + c);
        }
      }
    };

    const pushIfcFaceEntity = (face: StepEntity | undefined) => {
      if (!face) return;
      const boundRefs = asList(face.args[0]);
      if (boundRefs.length === 0) return;
      let outerLoop: Vec3[] | null = null;
      const innerLoops: Vec3[][] = [];
      for (const bRef of boundRefs) {
        const bound = get(bRef);
        const loopEnt = get(bound?.args[0]);
        if (!bound || !loopEnt || loopEnt.type !== "IFCPOLYLOOP") continue;
        const pts = asList(loopEnt.args[0]).map((r) => readPoint(get(r)));
        const orientRaw = bound.args[1];
        const reversed = orientRaw === false || orientRaw === ".F.";
        const orientedPts = reversed ? [...pts].reverse() : pts;
        if (bound.type === "IFCFACEOUTERBOUND" && !outerLoop) {
          outerLoop = orientedPts;
        } else {
          innerLoops.push(orientedPts);
        }
      }
      if (!outerLoop && innerLoops.length > 0) {
        outerLoop = innerLoops.shift()!;
      }
      if (outerLoop) {
        pushFace(outerLoop, innerLoops);
      }
    };

    if (item.type === "IFCEXTRUDEDAREASOLID") {
      const profileEnt = get(item.args[0]);
      const profile = readProfile2D(profileEnt);
      if (profile.length < 3) return;
      const holeProfiles: Array<Array<[number, number]>> =
        profileEnt?.type === "IFCARBITRARYPROFILEDEFWITHVOIDS"
          ? asList(profileEnt.args[3])
              .map((ref) => readCurvePoints2D(get(ref)))
              .filter((pts) => pts.length >= 3)
          : [];
      const localMat = matMul(worldMat, readAxis2Placement(get(item.args[1])));
      const dir = readDir(get(item.args[2]), [0, 0, 1]);
      const depthVal = asNum(item.args[3], 0);
      if (Math.abs(depthVal) < 1e-6) return;
      const dVec: Vec3 = [dir[0] * depthVal, dir[1] * depthVal, dir[2] * depthVal];

      const allLoops2D = [profile, ...holeProfiles];
      const bot = allLoops2D.flatMap((lp) => lp.map(([x, y]): Vec3 => [x, y, 0]));
      const top = allLoops2D.flatMap((lp) => lp.map(([x, y]): Vec3 => [x + dVec[0], y + dVec[1], dVec[2]]));

      const capTris: number[] = [];
      if (holeProfiles.length === 0) {
        capTris.push(...triangulate2D(profile));
      } else {
        const contour2D = profile.map(([x, y]) => new Vector2(x, y));
        const holes2D = holeProfiles.map((hp) => hp.map(([x, y]) => new Vector2(x, y)));
        for (const tri of ShapeUtils.triangulateShape(contour2D, holes2D)) {
          capTris.push(tri[0]!, tri[1]!, tri[2]!);
        }
      }

      const baseBot = positions.length / 3;
      for (const p of bot) {
        const w = toThreeMeters(transformPt(localMat, p), lengthScaleToMeters);
        positions.push(w[0], w[1], w[2]);
      }
      const baseTop = positions.length / 3;
      for (const p of top) {
        const w = toThreeMeters(transformPt(localMat, p), lengthScaleToMeters);
        positions.push(w[0], w[1], w[2]);
      }
      for (let i = 0; i < capTris.length; i += 3) {
        // Bottom reversed winding, top forward
        indices.push(baseBot + capTris[i]!, baseBot + capTris[i + 2]!, baseBot + capTris[i + 1]!);
        indices.push(baseTop + capTris[i]!, baseTop + capTris[i + 1]!, baseTop + capTris[i + 2]!);
      }
      // Side quads for outer perimeter and every inner void perimeter
      let loopOffset = 0;
      for (const lp of allLoops2D) {
        const n = lp.length;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          indices.push(baseBot + loopOffset + i, baseBot + loopOffset + j, baseTop + loopOffset + j);
          indices.push(baseBot + loopOffset + i, baseTop + loopOffset + j, baseTop + loopOffset + i);
        }
        loopOffset += n;
      }
      return;
    }

    if (item.type === "IFCFACEBASEDSURFACEMODEL" || item.type === "IFCSHELLBASEDSURFACEMODEL") {
      for (const shellRef of asList(item.args[0])) {
        const shell = get(shellRef);
        if (!shell) continue;
        for (const faceRef of asList(shell.args[0])) {
          pushIfcFaceEntity(get(faceRef));
        }
      }
      return;
    }

    if (item.type === "IFCFACETEDBREP") {
      const shell = get(item.args[0]);
      if (!shell) return;
      for (const faceRef of asList(shell.args[0])) {
        pushIfcFaceEntity(get(faceRef));
      }
      return;
    }

    if (item.type === "IFCTRIANGULATEDFACESET") {
      const coordListEnt = get(item.args[0]);
      if (!coordListEnt) return;
      const pts: Vec3[] = asList(coordListEnt.args[0]).map((row) => {
        const c = asList(row);
        return toThreeMeters(transformPt(worldMat, [asNum(c[0]), asNum(c[1]), asNum(c[2])]), lengthScaleToMeters);
      });
      const pnIndex = asList(item.args[4]).map((v) => asNum(v, 0));
      const resolveIdx = (oneBased: number) => {
        const mapped = pnIndex.length > 0 && oneBased >= 1 && oneBased <= pnIndex.length ? pnIndex[oneBased - 1]! : oneBased;
        return mapped - 1;
      };
      const base = positions.length / 3;
      for (const p of pts) positions.push(p[0], p[1], p[2]);
      for (const triVal of asList(item.args[3])) {
        const tri = asList(triVal);
        const i0 = resolveIdx(asNum(tri[0], 1));
        const i1 = resolveIdx(asNum(tri[1], 1));
        const i2 = resolveIdx(asNum(tri[2], 1));
        if (i0 >= 0 && i1 >= 0 && i2 >= 0 && i0 < pts.length && i1 < pts.length && i2 < pts.length) {
          indices.push(base + i0, base + i1, base + i2);
        }
      }
      return;
    }

    if (item.type === "IFCPOLYGONALFACESET") {
      const coordListEnt = get(item.args[0]);
      if (!coordListEnt) return;
      const pts: Vec3[] = asList(coordListEnt.args[0]).map((row) => {
        const c = asList(row);
        return [asNum(c[0]), asNum(c[1]), asNum(c[2])];
      });
      const pnIndex = asList(item.args[3]).map((v) => asNum(v, 0));
      const resolvePt = (oneBased: number): Vec3 | undefined => {
        const mapped = pnIndex.length > 0 && oneBased >= 1 && oneBased <= pnIndex.length ? pnIndex[oneBased - 1]! : oneBased;
        return pts[mapped - 1];
      };
      for (const faceRef of asList(item.args[2])) {
        const faceEnt = get(faceRef);
        if (!faceEnt) continue;
        const loop = asList(faceEnt.args[0])
          .map((idx) => resolvePt(asNum(idx, 1)))
          .filter((p): p is Vec3 => Boolean(p));
        const innerLoops: Vec3[][] =
          faceEnt.type === "IFCINDEXEDPOLYGONALFACEWITHVOIDS"
            ? asList(faceEnt.args[1])
                .map((inner) =>
                  asList(inner)
                    .map((idx) => resolvePt(asNum(idx, 1)))
                    .filter((p): p is Vec3 => Boolean(p)),
                )
                .filter((inner) => inner.length >= 3)
            : [];
        pushFace(loop, innerLoops);
      }
      return;
    }

    if (item.type === "IFCBOOLEANCLIPPINGRESULT" || item.type === "IFCBOOLEANRESULT") {
      addTrianglesFromItem(get(item.args[1]), worldMat, positions, indices, depth + 1);
      return;
    }

    if (item.type === "IFCMAPPEDITEM") {
      const repMap = get(item.args[0]);
      if (!repMap) return;
      const mapOrigin = readAxis2Placement(get(repMap.args[0]));
      const targetOp = get(item.args[1]);
      let targetMat = matIdentity();
      if (targetOp && targetOp.type.startsWith("IFCCARTESIANTRANSFORMATIONOPERATOR")) {
        const loc = readPoint(get(targetOp.args[2]));
        const scale = asNum(targetOp.args[3], 1);
        const ax1 = readDir(get(targetOp.args[0]), [1, 0, 0]);
        const ax2Raw = readDir(get(targetOp.args[1]), [0, 1, 0]);
        const d12 = vecDot(ax2Raw, ax1);
        const ax2Ortho = vecNorm([ax2Raw[0] - d12 * ax1[0], ax2Raw[1] - d12 * ax1[1], ax2Raw[2] - d12 * ax1[2]]);
        const ax3 =
          targetOp.args[4] !== undefined && targetOp.args[4] !== null
            ? readDir(get(targetOp.args[4]), vecCross(ax1, ax2Ortho))
            : vecNorm(vecCross(ax1, ax2Ortho));
        targetMat = [
          ax1[0] * scale, ax1[1] * scale, ax1[2] * scale, 0,
          ax2Ortho[0] * scale, ax2Ortho[1] * scale, ax2Ortho[2] * scale, 0,
          ax3[0] * scale, ax3[1] * scale, ax3[2] * scale, 0,
          loc[0], loc[1], loc[2], 1,
        ];
      }
      const nextWorld = matMul(worldMat, matMul(targetMat, mapOrigin));
      const rep = get(repMap.args[1]);
      if (rep) {
        for (const subItem of asList(rep.args[3])) {
          addTrianglesFromItem(get(subItem), nextWorld, positions, indices, depth + 1);
        }
      }
    }
  };

  const parts: IfcMeshPart[] = [];
  const terrainParts: IfcMeshPart[] = [];
  const entourageParts: IfcMeshPart[] = [];
  const globalMin: Vec3 = [Infinity, Infinity, Infinity];
  const globalMax: Vec3 = [-Infinity, -Infinity, -Infinity];
  let skippedNoGeom = 0;

  // Track excluded non-building objects (furniture, people, vehicles, generic proxies) strictly outside takeoff quantities.
  const excludedByType: Record<string, number> = {};
  let excludedFurnitureCount = 0;
  let excludedProxyAndOtherCount = 0;

  const classMap = new Map<string, IfcClassQuantityRow>();
  const typeMap = new Map<string, IfcTypeQuantityRow>();
  const catMap = new Map<string, { category: string; count: number; lengthM: number; areaM2: number; surfaceAreaM2: number; volumeM3: number }>();

  const LINEAR_TAKEOFF_TYPES = new Set<string>([
    "IFCWALL",
    "IFCWALLSTANDARDCASE",
    "IFCWALLELEMENTEDCASE",
    "IFCCURTAINWALL",
    "IFCCOLUMN",
    "IFCCOLUMNSTANDARDCASE",
    "IFCBEAM",
    "IFCBEAMSTANDARDCASE",
    "IFCMEMBER",
    "IFCMEMBERSTANDARDCASE",
    "IFCRAILING",
    "IFCPIPESEGMENT",
    "IFCFLOWSEGMENT",
  ]);

  const collectGeometryForEntity = (targetEnt: StepEntity, positions: number[], indices: number[]) => {
    const worldMat = readPlacement(get(targetEnt.args[5]));
    const prodShape = get(targetEnt.args[6]);
    if (prodShape && prodShape.type === "IFCPRODUCTDEFINITIONSHAPE") {
      for (const repRef of asList(prodShape.args[2])) {
        const rep = get(repRef);
        if (!rep) continue;
        const repId = asStr(rep.args[1]).toLowerCase();
        if (repId === "axis" || repId === "footprint" || repId === "box") continue;
        for (const itemRef of asList(rep.args[3])) {
          addTrianglesFromItem(get(itemRef), worldMat, positions, indices);
        }
      }
    }
  };

  // Avoid double-counting decomposed children of an IfcRoof or IfcStair parent when the parent itself is counted.
  const absorbedChildIds = new Set<number>();
  for (const [parentId, kids] of aggregateChildren.entries()) {
    const parentEnt = entities.get(parentId);
    if (!parentEnt) continue;
    if (parentEnt.type === "IFCROOF" || parentEnt.type === "IFCSTAIR" || parentEnt.type === "IFCRAMP") {
      for (const kidId of kids) {
        const kidEnt = entities.get(kidId);
        if (kidEnt && (kidEnt.type.startsWith("IFCSLAB") || kidEnt.type === "IFCSTAIRFLIGHT" || kidEnt.type === "IFCRAMPFLIGHT" || kidEnt.type === parentEnt.type)) {
          absorbedChildIds.add(kidId);
        }
      }
    }
  }

  const buildVisualOnlyPart = (ent: StepEntity, category: string, ifcClass: string, color: string): IfcMeshPart | null => {
    const positions: number[] = [];
    const indices: number[] = [];
    collectGeometryForEntity(ent, positions, indices);
    if (indices.length < 3 || positions.length < 9) return null;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!;
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }
    const name = asStr(ent.args[2]) || `${ent.type.replace(/^IFC/, "")} #${ent.id}`;
    const storeyRef = elementStorey.get(ent.id);
    const storeyEntry = storeyRef !== undefined ? storeyInfo.get(storeyRef) : undefined;
    return {
      id: `ifc-${ent.id}`,
      globalId: asStr(ent.args[0]) || `ifc-${ent.id}`,
      ifcType: ent.type,
      typeName: stripRevitElementSuffix(name) || ifcClass,
      category,
      ifcClass,
      name,
      storey: storeyEntry?.name ?? "Site / Context",
      color,
      positions,
      indices,
      takeoffAreaM2: 0,
      lengthM: 0,
      surfaceAreaM2: 0,
      volumeM3: 0,
      bounds: { min, max },
    };
  };

  for (const ent of entities.values()) {
    // Site topography (IfcSite) -> rendered visually as natural hillside ground under piers, never counted in takeoff.
    if (ent.type === "IFCSITE") {
      const terrain = buildVisualOnlyPart(ent, "Site Terrain", "IfcSite", "#7f8f69");
      if (terrain) terrainParts.push(terrain);
      continue;
    }
    if (IFC_NON_BUILDING_EXCLUDED_TYPES.has(ent.type)) {
      excludedByType[ent.type] = (excludedByType[ent.type] ?? 0) + 1;
      if (ent.type === "IFCGEOGRAPHICELEMENT") {
        excludedProxyAndOtherCount++;
        const terrain = buildVisualOnlyPart(ent, "Site Terrain", "IfcGeographicElement", "#8c9674");
        if (terrain) terrainParts.push(terrain);
      } else {
        if (IFC_FURNITURE_TYPES.has(ent.type)) excludedFurnitureCount++;
        else excludedProxyAndOtherCount++;
        const entPart = buildVisualOnlyPart(ent, "Entourage (Excluded)", ent.type, "#9ca3af");
        if (entPart) entourageParts.push(entPart);
      }
      continue;
    }
    if (absorbedChildIds.has(ent.id)) continue;
    const baseMeta = CATEGORY_MAP[ent.type];
    if (!baseMeta) continue;

    const globalId = asStr(ent.args[0]) || `ifc-${ent.id}`;
    const name = asStr(ent.args[2]) || `${ent.type.replace(/^IFC/, "")} #${ent.id}`;
    const typeName = stripRevitElementSuffix(name) || elementTypeName.get(ent.id) || baseMeta.ifcClass;
    const positions: number[] = [];
    const indices: number[] = [];
    collectGeometryForEntity(ent, positions, indices);

    // If an aggregate parent (e.g. IfcRoof or IfcStair) delegates geometry to child elements, absorb their geometry & quantities.
    const childIds = aggregateChildren.get(ent.id) ?? [];
    let qto = elementQuantities.get(ent.id);
    if (childIds.length > 0 && (ent.type === "IFCROOF" || ent.type === "IFCSTAIR" || ent.type === "IFCRAMP")) {
      let childArea = 0;
      let childLen = 0;
      let childVol = 0;
      for (const cid of childIds) {
        if (!absorbedChildIds.has(cid)) continue;
        const cEnt = entities.get(cid);
        if (cEnt && positions.length === 0) collectGeometryForEntity(cEnt, positions, indices);
        const cq = elementQuantities.get(cid);
        if (cq?.areaM2) childArea += cq.areaM2;
        if (cq?.lengthM) childLen += cq.lengthM;
        if (cq?.volumeM3) childVol += cq.volumeM3;
      }
      if (!qto && (childArea > 0 || childLen > 0 || childVol > 0)) {
        qto = {
          ...(childArea > 0 ? { areaM2: childArea } : {}),
          ...(childLen > 0 ? { lengthM: childLen } : {}),
          ...(childVol > 0 ? { volumeM3: childVol } : {}),
        };
      }
    }

    const hasMesh = indices.length >= 3 && positions.length >= 9;
    let surfaceAreaM2 = 0;
    let upwardAreaM2 = 0;
    let verticalAreaM2 = 0;
    let signedVol6 = 0;
    let upNx = 0, upNy = 0, upNz = 0;
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];

    if (hasMesh) {
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!;
        if (x < min[0]) min[0] = x;
        if (y < min[1]) min[1] = y;
        if (z < min[2]) min[2] = z;
        if (x > max[0]) max[0] = x;
        if (y > max[1]) max[1] = y;
        if (z > max[2]) max[2] = z;
      }
      for (let axis = 0; axis < 3; axis++) {
        if (min[axis]! < globalMin[axis]!) globalMin[axis] = min[axis]!;
        if (max[axis]! > globalMax[axis]!) globalMax[axis] = max[axis]!;
      }

      // Compute signed volume relative to the part's own bounding-box centroid so shared survey coordinates
      // (100+ m from origin) never amplify open/flipped triangles into multi-thousand m³ errors.
      const cx0 = (min[0] + max[0]) * 0.5;
      const cy0 = (min[1] + max[1]) * 0.5;
      const cz0 = (min[2] + max[2]) * 0.5;

      for (let i = 0; i < indices.length; i += 3) {
        const i0 = indices[i]! * 3, i1 = indices[i + 1]! * 3, i2 = indices[i + 2]! * 3;
        const ax = positions[i0]! - cx0, ay = positions[i0 + 1]! - cy0, az = positions[i0 + 2]! - cz0;
        const bx = positions[i1]! - cx0, by = positions[i1 + 1]! - cy0, bz = positions[i1 + 2]! - cz0;
        const cx = positions[i2]! - cx0, cy = positions[i2 + 1]! - cy0, cz = positions[i2 + 2]! - cz0;
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const mag = Math.hypot(nx, ny, nz);
        const triArea = mag * 0.5;
        surfaceAreaM2 += triArea;
        if (mag > 1e-12) {
          const nyNorm = ny / mag;
          if (nyNorm > 0.25) {
            upwardAreaM2 += triArea;
            upNx += (nx / mag) * triArea;
            upNy += nyNorm * triArea;
            upNz += (nz / mag) * triArea;
          } else if (Math.abs(nyNorm) < 0.25) {
            verticalAreaM2 += triArea;
          }
        }
        signedVol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      }
    } else {
      skippedNoGeom++;
    }

    const spanX = hasMesh ? Math.abs(max[0] - min[0]) : 0;
    const spanY = hasMesh ? Math.abs(max[1] - min[1]) : 0;
    const spanZ = hasMesh ? Math.abs(max[2] - min[2]) : 0;
    const horizLengthM = Math.max(spanX, spanZ);
    const bboxVol = spanX * spanY * spanZ;

    // Smart Revit LT sub-classification for IfcSlab pier footings and topography site pads:
    // - Revit LT models concrete pier footings as Floor:PIER (IfcSlab) because LT lacks structural footing categories.
    // - Revit site topography cuts export as Pad:Pad 1 (10 mm IfcSlab) — keep visible in its own Site Pads row so
    //   structural floor & decking m² totals are never distorted by site earthworks cuts.
    let meta = baseMeta;
    if (ent.type.startsWith("IFCSLAB")) {
      const predefined = asStr(ent.args[8]).toUpperCase();
      const approxArea = qto?.areaM2 ?? spanX * spanZ;
      const isPierFooting =
        predefined === "BASESLAB" ||
        (/\b(pier|pad\s*footing|stump|footing)\b/i.test(typeName) && approxArea < 4 && spanY >= 0.25);
      const isSitePad = /^pad\s*:/i.test(typeName) || (/^pad\b/i.test(name) && spanY <= 0.05);
      if (isPierFooting) {
        meta = { category: "Footings & Foundations", ifcClass: "IfcFooting", color: "#73706a" };
      } else if (isSitePad) {
        meta = { category: "Site Pads (Earthworks)", ifcClass: "IfcSlab (Site Pad)", color: "#b5aa98" };
      }
    }

    // Determine architectural takeoff area, length, opening dimensions, and guarded volume
    let takeoffAreaM2 = qto?.areaM2 ?? 0;
    let lengthM = LINEAR_TAKEOFF_TYPES.has(ent.type) ? (qto?.lengthM ?? 0) : 0;
    let widthM = qto?.widthM;
    let heightM = qto?.heightM;

    const rawMeshVol = hasMesh ? Math.abs(signedVol6) / 6 : 0;
    const isAssemblyWithoutBulkVol =
      ent.type.startsWith("IFCDOOR") || ent.type.startsWith("IFCWINDOW") || ent.type === "IFCRAILING";
    let volumeM3 =
      qto?.volumeM3 ??
      (hasMesh && bboxVol > 0
        ? isAssemblyWithoutBulkVol
          ? rawMeshVol <= bboxVol * 1.05
            ? rawMeshVol
            : 0
          : Math.min(rawMeshVol, bboxVol)
        : 0);

    if (ent.type.startsWith("IFCSLAB") || ent.type === "IFCROOF") {
      if (takeoffAreaM2 <= 0 && hasMesh) {
        takeoffAreaM2 = upwardAreaM2 > 0.01 ? upwardAreaM2 : spanX * spanZ;
      }
    } else if (ent.type.startsWith("IFCWALL") || ent.type === "IFCCURTAINWALL") {
      if (lengthM <= 0 && hasMesh) lengthM = horizLengthM;
      if (takeoffAreaM2 <= 0 && hasMesh) {
        takeoffAreaM2 = verticalAreaM2 > 0.01 ? verticalAreaM2 * 0.5 : horizLengthM * spanY;
      }
    } else if (ent.type.startsWith("IFCDOOR") || ent.type.startsWith("IFCWINDOW")) {
      const overallH = asNum(ent.args[8], 0) * lengthScaleToMeters;
      const overallW = asNum(ent.args[9], 0) * lengthScaleToMeters;
      if (!widthM || widthM <= 0) widthM = overallW > 0 ? overallW : horizLengthM;
      if (!heightM || heightM <= 0) heightM = overallH > 0 ? overallH : spanY;
      if (takeoffAreaM2 <= 0) {
        if (widthM > 0 && heightM > 0) takeoffAreaM2 = widthM * heightM;
        else if (hasMesh) takeoffAreaM2 = horizLengthM * spanY;
      }
    } else if (ent.type.startsWith("IFCCOLUMN")) {
      if (lengthM <= 0 && hasMesh) lengthM = spanY;
      if (takeoffAreaM2 <= 0 && hasMesh) takeoffAreaM2 = spanX * spanZ;
    } else if (ent.type === "IFCRAILING" || ent.type.startsWith("IFCBEAM") || ent.type.startsWith("IFCMEMBER") || ent.type === "IFCPIPESEGMENT") {
      if (lengthM <= 0 && hasMesh) lengthM = Math.hypot(spanX, spanZ);
      if (takeoffAreaM2 <= 0 && hasMesh) takeoffAreaM2 = surfaceAreaM2;
    } else if (takeoffAreaM2 <= 0 && hasMesh) {
      takeoffAreaM2 = surfaceAreaM2;
    }

    // Compute true structural slab thickness (unaffected by slab slope!) and slope angle (#170)
    let thicknessM: number | undefined;
    let slopeDeg: number | undefined;
    if (ent.type.startsWith("IFCSLAB")) {
      slopeDeg = qto?.pitchDeg;
      if (slopeDeg === undefined && upwardAreaM2 > 0.01) {
        const upMag = Math.hypot(upNx, upNy, upNz);
        if (upMag > 1e-6) {
          const deg = Math.acos(Math.min(1, Math.max(0, upNy / upMag))) * (180 / Math.PI);
          if (deg >= 0.5 && deg <= 75) slopeDeg = Math.round(deg * 10) / 10;
        }
      }
      if (qto?.depthM && qto.depthM > 0.005) {
        thicknessM = qto.depthM;
      } else if (volumeM3 > 0 && takeoffAreaM2 > 0) {
        const cosSlope = slopeDeg && slopeDeg > 1 ? Math.cos((slopeDeg * Math.PI) / 180) : 1;
        const est = volumeM3 / takeoffAreaM2 / Math.max(0.25, cosSlope);
        // If Revit type explicitly names a thickness (e.g. "Floor:Generic 150mm") and est is within 8%, use exact nominal depth
        const nameMm = typeName.match(/\b(\d{2,4})\s*mm\b/i);
        const nominalM = nameMm ? Number(nameMm[1]) / 1000 : null;
        if (nominalM && Math.abs(est - nominalM) / nominalM <= 0.1) {
          thicknessM = nominalM;
        } else {
          thicknessM = est;
        }
      } else if (hasMesh) {
        thicknessM = spanY;
      }
    }

    // Detect roof pitch & uphill vector from upward faces (e.g. 5.0° monopitch skillion roof)
    let roofPitchDeg: number | undefined;
    let roofUphillDir: [number, number] | undefined;
    if (ent.type === "IFCROOF" && upwardAreaM2 > 0.01) {
      const upMag = Math.hypot(upNx, upNy, upNz);
      if (upMag > 1e-6) {
        const nyAvg = Math.min(1, Math.max(0, upNy / upMag));
        const pitch = Math.acos(nyAvg) * (180 / Math.PI);
        if (pitch >= 0.5 && pitch <= 75) {
          roofPitchDeg = Math.round(pitch * 10) / 10;
          const ux = -upNx / upMag;
          const uz = -upNz / upMag;
          const uLen = Math.hypot(ux, uz);
          if (uLen > 1e-4) roofUphillDir = [ux / uLen, uz / uLen];
        }
      }
    }

    const hostEntId = fillingHost.get(ent.id);
    const hostEnt = hostEntId !== undefined ? entities.get(hostEntId) : undefined;
    const hostGlobalId = hostEnt ? asStr(hostEnt.args[0]) || `ifc-${hostEnt.id}` : undefined;

    const storeyRef = elementStorey.get(ent.id);
    const storeyEntry = storeyRef !== undefined ? storeyInfo.get(storeyRef) : undefined;
    if (storeyEntry) storeyEntry.elementCount++;

    const roundedTakeoffArea = Math.round(takeoffAreaM2 * 1000) / 1000;
    const roundedLength = Math.round(lengthM * 1000) / 1000;
    const roundedSurfaceArea = Math.round(surfaceAreaM2 * 1000) / 1000;
    const roundedVol = Math.round(volumeM3 * 1000) / 1000;

    if (hasMesh) {
      parts.push({
        id: `ifc-${ent.id}`,
        globalId,
        ifcType: ent.type,
        typeName,
        category: meta.category,
        ifcClass: meta.ifcClass,
        name,
        storey: storeyEntry?.name ?? "Unassigned Level",
        color: meta.color,
        positions,
        indices,
        takeoffAreaM2: roundedTakeoffArea,
        ...(qto?.grossAreaM2 ? { grossAreaM2: Math.round(qto.grossAreaM2 * 1000) / 1000 } : {}),
        lengthM: roundedLength,
        ...(widthM !== undefined && widthM > 0 ? { widthM: Math.round(widthM * 1000) / 1000 } : {}),
        ...(heightM !== undefined && heightM > 0 ? { heightM: Math.round(heightM * 1000) / 1000 } : {}),
        ...(thicknessM !== undefined && thicknessM > 0 ? { thicknessM: Math.round(thicknessM * 1000) / 1000 } : {}),
        ...(slopeDeg !== undefined && slopeDeg > 0 ? { slopeDeg } : {}),
        ...(hostGlobalId ? { hostGlobalId } : {}),
        ...(roofPitchDeg !== undefined ? { roofPitchDeg } : {}),
        ...(roofUphillDir ? { roofUphillDir } : {}),
        surfaceAreaM2: roundedSurfaceArea,
        volumeM3: roundedVol,
        bounds: { min, max },
      });
    }

    // Aggregate into class quantities, Revit type/assembly breakdown, and category summary (building elements only — 0 furniture/proxies).
    const clsRow = classMap.get(meta.ifcClass) ?? {
      ifcClass: meta.ifcClass,
      category: meta.category,
      count: 0,
      lengthM: 0,
      areaM2: 0,
      surfaceAreaM2: 0,
      volumeM3: 0,
    };
    clsRow.count++;
    clsRow.lengthM += lengthM;
    clsRow.areaM2 += takeoffAreaM2;
    clsRow.surfaceAreaM2 += surfaceAreaM2;
    clsRow.volumeM3 += volumeM3;
    classMap.set(meta.ifcClass, clsRow);

    const typeKey = `${meta.ifcClass}::${typeName}`;
    const typeRow = typeMap.get(typeKey) ?? {
      typeName,
      ifcClass: meta.ifcClass,
      category: meta.category,
      count: 0,
      lengthM: 0,
      areaM2: 0,
      volumeM3: 0,
    };
    typeRow.count++;
    typeRow.lengthM += lengthM;
    typeRow.areaM2 += takeoffAreaM2;
    typeRow.volumeM3 += volumeM3;
    typeMap.set(typeKey, typeRow);

    const catRow = catMap.get(meta.category) ?? {
      category: meta.category,
      count: 0,
      lengthM: 0,
      areaM2: 0,
      surfaceAreaM2: 0,
      volumeM3: 0,
    };
    catRow.count++;
    catRow.lengthM += lengthM;
    catRow.areaM2 += takeoffAreaM2;
    catRow.surfaceAreaM2 += surfaceAreaM2;
    catRow.volumeM3 += volumeM3;
    catMap.set(meta.category, catRow);
  }

  const excludedTotal = excludedFurnitureCount + excludedProxyAndOtherCount;
  if (excludedTotal > 0) {
    warnings.push(
      `Excluded ${excludedTotal} non-building item(s) from takeoff quantities (${excludedFurnitureCount} furniture, ${excludedProxyAndOtherCount} proxy/other objects — 0 included in takeoff).`,
    );
  }
  if (skippedNoGeom > 0) {
    warnings.push(`${skippedNoGeom} IFC building element(s) had symbolic or unsupported 3D geometry; counts and IFC property quantities were still retained.`);
  }
  if (!parts.length && classMap.size === 0) {
    warnings.push("No 3D building geometry solids or building elements were found in this IFC file.");
  }

  const round2 = (v: number) => Math.round(v * 100) / 100;
  const classQuantities = [...classMap.values()]
    .map((c) => ({
      ...c,
      lengthM: round2(c.lengthM),
      areaM2: round2(c.areaM2),
      surfaceAreaM2: round2(c.surfaceAreaM2),
      volumeM3: round2(c.volumeM3),
    }))
    .sort((a, b) => b.areaM2 - a.areaM2 || b.count - a.count);

  const typeQuantities = [...typeMap.values()]
    .map((t) => ({
      ...t,
      lengthM: round2(t.lengthM),
      areaM2: round2(t.areaM2),
      volumeM3: round2(t.volumeM3),
    }))
    .sort((a, b) => b.areaM2 - a.areaM2 || b.lengthM - a.lengthM || b.count - a.count);

  const categorySummary = [...catMap.values()]
    .map((c) => ({
      ...c,
      lengthM: round2(c.lengthM),
      areaM2: round2(c.areaM2),
      surfaceAreaM2: round2(c.surfaceAreaM2),
      volumeM3: round2(c.volumeM3),
    }))
    .sort((a, b) => b.areaM2 - a.areaM2 || b.count - a.count);

  const countOf = (ifcClass: string) => classMap.get(ifcClass)?.count ?? 0;
  const storeysSorted = [...storeyInfo.values()].sort((a, b) => a.elevationMm - b.elevationMm);
  const elementCounts: IfcElementCounts = {
    levels: storeysSorted.length,
    walls: countOf("IfcWall") + countOf("IfcCurtainWall"),
    doors: countOf("IfcDoor"),
    windows: countOf("IfcWindow"),
    slabs: countOf("IfcSlab"),
    roofs: countOf("IfcRoof"),
    columns: countOf("IfcColumn"),
    footings: countOf("IfcFooting") + countOf("IfcPile"),
    railings: countOf("IfcRailing"),
    beams: countOf("IfcBeam"),
    stairs: countOf("IfcStair"),
    totalBuildingElements: classQuantities.reduce((sum, r) => sum + r.count, 0),
    furnitureInTakeoff: 0,
  };

  const bounds = parts.length
    ? { min: globalMin, max: globalMax }
    : { min: [0, 0, 0] as Vec3, max: [0, 0, 0] as Vec3 };

  return {
    schema,
    projectName,
    lengthScaleToMeters,
    lengthUnitLabel,
    storeys: storeysSorted,
    parts,
    terrainParts,
    entourageParts,
    totalTriangles: parts.reduce((sum, p) => sum + p.indices.length / 3, 0),
    totalTakeoffAreaM2: round2(classQuantities.reduce((sum, c) => sum + c.areaM2, 0)),
    totalSurfaceAreaM2: round2(parts.reduce((sum, p) => sum + p.surfaceAreaM2, 0)),
    totalVolumeM3: round2(classQuantities.reduce((sum, c) => sum + c.volumeM3, 0)),
    bounds,
    categorySummary,
    classQuantities,
    typeQuantities,
    elementCounts,
    excludedNonBuilding: {
      total: excludedTotal,
      furnitureCount: excludedFurnitureCount,
      proxyAndOtherCount: excludedProxyAndOtherCount,
      byType: excludedByType,
    },
    warnings,
  };
}

/** Human-readable summary of parsed IFC levels, element counts, key class areas, and non-building exclusion. */
export function formatIfcImportSummary(parsed: ParsedIfcModel, fileName?: string): string {
  const c = parsed.elementCounts;
  const slabArea = parsed.classQuantities.find((r) => r.ifcClass === "IfcSlab")?.areaM2 ?? 0;
  const roofArea = parsed.classQuantities.find((r) => r.ifcClass === "IfcRoof")?.areaM2 ?? 0;
  const parts: string[] = [
    `${c.levels} level${c.levels === 1 ? "" : "s"}`,
    `${c.walls} wall${c.walls === 1 ? "" : "s"}`,
    `${c.doors} door${c.doors === 1 ? "" : "s"}`,
    `${c.windows} window${c.windows === 1 ? "" : "s"}`,
    `${c.slabs} slab${c.slabs === 1 ? "" : "s"}${slabArea > 0 ? ` (${slabArea.toFixed(2)} m²)` : ""}`,
    `${c.roofs} roof${c.roofs === 1 ? "" : "s"}${roofArea > 0 ? ` (${roofArea.toFixed(2)} m²)` : ""}`,
  ];
  if (c.columns > 0) parts.push(`${c.columns} column${c.columns === 1 ? "" : "s"}`);
  if (c.footings > 0) parts.push(`${c.footings} footing${c.footings === 1 ? "" : "s"}`);
  if (c.railings > 0) parts.push(`${c.railings} railing${c.railings === 1 ? "" : "s"}`);
  const ex = parsed.excludedNonBuilding;
  const exNote =
    ex.total > 0
      ? ` · 0 furniture in takeoff (${ex.furnitureCount} furniture, ${ex.proxyAndOtherCount} proxy/other excluded)`
      : " · 0 furniture in takeoff";
  return `${fileName ? `Imported ${fileName} ` : ""}(${parsed.schema}): ${parts.join(", ")}${exNote}.`;
}

function classifyImportedOpeningType(
  kind: "door" | "window",
  name: string,
): NonNullable<ArchitectProject["openings"][number]["openingType"]> {
  if (kind === "door") {
    if (/cavity\s*slider/i.test(name)) return "cavity-slider";
    if (/stacker|fssssf|fssf/i.test(name)) return "stacker";
    if (/slider|sliding|robe|_sd_/i.test(name)) return "sliding";
    if (/bifold/i.test(name)) return "bifold";
    if (/garage/i.test(name)) return "garage-sectional";
    if (/double/i.test(name)) return "double";
    return "hinged";
  }
  if (/awning|\baw_/i.test(name)) return "awning";
  if (/fixed/i.test(name)) return "fixed";
  if (/louvre|louver/i.test(name)) return "louvre";
  if (/casement/i.test(name)) return "casement";
  if (/bifold/i.test(name)) return "bifold-window";
  return "sliding-window";
}

/**
 * #170: Extracts the true outer 2D boundary loop and per-vertex top-surface elevations (mm relative to
 * storeyWorldElev) from a sloped IFC slab's upward-facing triangles so sloped driveways and ramps keep
 * their real angled footprint and meet seamlessly along shared edges in Design 3D.
 */
function extractSlopedSlabTopLoop(
  part: IfcMeshPart,
  shiftX: number,
  shiftY: number,
  storeyWorldElev: number,
): { points: Point[]; vertexElevationsMm: number[]; minZMm: number; maxZMm: number } | null {
  const pos = part.positions;
  const idx = part.indices;
  if (pos.length < 9 || idx.length < 3) return null;
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const keyOf = (xMm: number, yMm: number) => `${Math.round(xMm)},${Math.round(yMm)}`;
  const verts = new Map<string, { x: number; y: number; z: number }>();
  const edgeCounts = new Map<string, number>();

  const addVert = (xM: number, yM: number, zM: number) => {
    const x = round1(xM * 1000 + shiftX);
    const y = round1(zM * 1000 + shiftY);
    const z = round1(yM * 1000 - storeyWorldElev);
    const k = keyOf(x, y);
    const prev = verts.get(k);
    if (!prev || z > prev.z) verts.set(k, { x, y, z });
    return k;
  };

  for (let i = 0; i + 2 < idx.length; i += 3) {
    const i0 = idx[i]! * 3, i1 = idx[i + 1]! * 3, i2 = idx[i + 2]! * 3;
    const ax = pos[i0]!, ay = pos[i0 + 1]!, az = pos[i0 + 2]!;
    const bx = pos[i1]!, by = pos[i1 + 1]!, bz = pos[i1 + 2]!;
    const cx = pos[i2]!, cy = pos[i2 + 1]!, cz = pos[i2 + 2]!;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-9 || ny / nl <= 0.5) continue;
    const ka = addVert(ax, ay, az);
    const kb = addVert(bx, by, bz);
    const kc = addVert(cx, cy, cz);
    if (ka === kb || kb === kc || kc === ka) continue;
    for (const [u, v] of [[ka, kb], [kb, kc], [kc, ka]] as const) {
      const rev = `${v}|${u}`;
      const revCount = edgeCounts.get(rev) ?? 0;
      if (revCount > 0) {
        edgeCounts.set(rev, revCount - 1);
      } else {
        const fwd = `${u}|${v}`;
        edgeCounts.set(fwd, (edgeCounts.get(fwd) ?? 0) + 1);
      }
    }
  }

  const dirEdges = new Map<string, string[]>();
  for (const [edge, count] of edgeCounts) {
    if (count <= 0) continue;
    const [u, v] = edge.split("|");
    if (!u || !v) continue;
    const list = dirEdges.get(u);
    if (list) list.push(v);
    else dirEdges.set(u, [v]);
  }

  const visited = new Set<string>();
  const loops: Array<{ pts: Array<{ x: number; y: number; z: number }>; areaMm2: number }> = [];
  for (const [start, nexts] of dirEdges) {
    for (const firstNext of nexts) {
      const eKey = `${start}|${firstNext}`;
      if (visited.has(eKey)) continue;
      const chain: string[] = [start];
      visited.add(eKey);
      let cur = firstNext;
      let guard = 0;
      while (cur !== start && guard++ < 600) {
        chain.push(cur);
        const outs = dirEdges.get(cur) ?? [];
        const next = outs.find((n) => !visited.has(`${cur}|${n}`));
        if (!next) break;
        visited.add(`${cur}|${next}`);
        cur = next;
      }
      if (cur === start && chain.length >= 3) {
        const pts = chain.map((k) => verts.get(k)!).filter(Boolean);
        let signed2 = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!, q = pts[(i + 1) % pts.length]!;
          signed2 += p.x * q.y - q.x * p.y;
        }
        loops.push({ pts, areaMm2: Math.abs(signed2) / 2 });
      }
    }
  }
  loops.sort((a, b) => b.areaMm2 - a.areaMm2);
  const best = loops[0];
  if (!best || best.areaMm2 < 1000) return null;

  // Deduplicate any ultra-close consecutive vertices (< 2 mm) so validateProject accepts the boundary cleanly.
  const cleaned: Array<{ x: number; y: number; z: number }> = [];
  for (const v of best.pts) {
    const prev = cleaned[cleaned.length - 1];
    if (prev && Math.hypot(v.x - prev.x, v.y - prev.y) < 2) continue;
    cleaned.push(v);
  }
  while (
    cleaned.length > 3 &&
    Math.hypot(cleaned[0]!.x - cleaned[cleaned.length - 1]!.x, cleaned[0]!.y - cleaned[cleaned.length - 1]!.y) < 2
  ) {
    cleaned.pop();
  }
  if (cleaned.length < 3 || cleaned.length > 200) return null;

  const points: Point[] = cleaned.map((v) => [v.x, v.y]);
  if (area(points) < 1000) return null;
  for (let i = 0; i < points.length; i++) {
    if (distance(points[i]!, points[(i + 1) % points.length]!) < 1) return null;
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersection(points[i]!, points[(i + 1) % points.length]!, points[j]!, points[(j + 1) % points.length]!)) {
        return null;
      }
    }
  }
  const vertexElevationsMm = cleaned.map((v) => Math.max(-500000, Math.min(500000, v.z)));
  const minZMm = Math.min(...vertexElevationsMm);
  const maxZMm = Math.max(...vertexElevationsMm);
  if (maxZMm - minZMm <= 1) return null;
  return { points, vertexElevationsMm, minZMm, maxZMm };
}

/** Convert parsed IFC storeys, walls, openings, skylights, columns, railings, slabs, and roofs into an editable X-Ray ArchitectProject. */
export function ifcToArchitectProject(parsed: ParsedIfcModel, projectId: string): ArchitectProject {
  const project = emptyProject(projectId);
  project.name = parsed.projectName || "Imported IFC Project";

  const levelByName = new Map<string, string>();
  const storeyWorldElevByName = new Map<string, number>();
  if (parsed.storeys.length > 0) {
    project.levels = parsed.storeys.map((s, idx) => {
      const nextElev = parsed.storeys[idx + 1]?.elevationMm;
      const height = nextElev && nextElev > s.elevationMm ? Math.min(12000, Math.max(1800, nextElev - s.elevationMm)) : 2700;
      const id = uuid();
      levelByName.set(s.name, id);
      storeyWorldElevByName.set(s.name, s.worldElevationMm ?? s.elevationMm);
      return { id, name: s.name, elevation: s.elevationMm, height };
    });
  }
  const defaultLevelId = project.levels[0]!.id;
  const defaultWorldElev = parsed.storeys[0]?.worldElevationMm ?? parsed.storeys[0]?.elevationMm ?? 0;

  // Normalize shared survey coordinates (e.g. (-45 m, +110 m)) into a clean local CAD origin near (1000, 1000) mm
  // anchored on the building walls first (so long driveways never push the house 20 m off-origin in 2D CAD).
  let shiftX = 0;
  let shiftY = 0;
  const wallAnchors = parsed.parts.filter((p) => p.ifcType.startsWith("IFCWALL"));
  const anchorParts =
    wallAnchors.length > 0
      ? wallAnchors
      : parsed.parts.filter(
          (p) => p.ifcType === "IFCROOF" || (p.ifcType.startsWith("IFCSLAB") && p.ifcClass === "IfcSlab"),
        );
  if (anchorParts.length > 0) {
    let rawMinX = Infinity;
    let rawMinY = Infinity;
    for (const p of anchorParts) {
      rawMinX = Math.min(rawMinX, p.bounds.min[0] * 1000);
      rawMinY = Math.min(rawMinY, p.bounds.min[2] * 1000);
    }
    if (Number.isFinite(rawMinX) && Number.isFinite(rawMinY) && (Math.abs(rawMinX) > 20000 || Math.abs(rawMinY) > 20000)) {
      shiftX = 1000 - rawMinX;
      shiftY = 1000 - rawMinY;
    }
  }

  const round1 = (v: number) => Math.round(v * 10) / 10;
  const wallByGlobalId = new Map<string, ArchitectProject["walls"][number]>();
  const wallMetaById = new Map<string, { part: IfcMeshPart; dz: number; wallLenM: number }>();
  const hasRoof = parsed.parts.some((p) => p.ifcType === "IFCROOF");

  // Reconcile per-wall-type effective thickness from IFC NetVolume / NetSideArea so wall volume in
  // Architect Materials & cost matches IFC NetVolume within ±2% while keeping identical thickness
  // across walls of the same type so 2D/3D corner mitres stay clean.
  const wallTypeVolumeTotals = new Map<string, { volM3: number; areaM2: number }>();
  for (const part of parsed.parts) {
    if (!part.ifcType.startsWith("IFCWALL")) continue;
    if (!(part.volumeM3 > 0) || !(part.takeoffAreaM2 > 0.1)) continue;
    const key = (part.typeName || "IFC Imported Wall").slice(0, 120);
    const cur = wallTypeVolumeTotals.get(key) ?? { volM3: 0, areaM2: 0 };
    cur.volM3 += part.volumeM3;
    cur.areaM2 += part.takeoffAreaM2;
    wallTypeVolumeTotals.set(key, cur);
  }
  const wallTypeEffectiveThicknessMm = new Map<string, number>();
  for (const [key, tot] of wallTypeVolumeTotals) {
    if (tot.areaM2 > 0.1 && tot.volM3 > 0) {
      const eff = round1((tot.volM3 / tot.areaM2) * 1000);
      if (eff >= 50 && eff <= 800) {
        wallTypeEffectiveThicknessMm.set(key, eff);
      }
    }
  }

  // Pass 1: Walls, Slabs, Roofs, Columns, Balustrades
  for (const part of parsed.parts) {
    const levelId = levelByName.get(part.storey) ?? defaultLevelId;
    const storeyWorldElev = storeyWorldElevByName.get(part.storey) ?? defaultWorldElev;
    // Three.js (x, y, z) -> Plan (x_mm, z_mm) because toThreeMeters mapped (x, y, z) -> (x, z, -y)
    const minX = round1(part.bounds.min[0] * 1000 + shiftX);
    const maxX = round1(part.bounds.max[0] * 1000 + shiftX);
    const minY = round1(part.bounds.min[2] * 1000 + shiftY);
    const maxY = round1(part.bounds.max[2] * 1000 + shiftY);
    const minZ = round1(part.bounds.min[1] * 1000);
    const maxZ = round1(part.bounds.max[1] * 1000);
    const dx = Math.abs(maxX - minX);
    const dy = Math.abs(maxY - minY);
    const dz = Math.max(100, Math.abs(maxZ - minZ));

    if (part.ifcType.startsWith("IFCWALL") && Math.max(dx, dy) >= 200) {
      const alongX = dx >= dy;
      const wallTypeKey = (part.typeName || "IFC Imported Wall").slice(0, 120);
      const bboxThickness = Math.min(800, Math.max(50, Math.round(alongX ? dy : dx)));
      const effThickness = wallTypeEffectiveThicknessMm.get(wallTypeKey);
      const thickness =
        effThickness !== undefined && effThickness <= bboxThickness + 5
          ? effThickness
          : bboxThickness;
      const midY = round1((minY + maxY) / 2);
      const midX = round1((minX + maxX) / 2);
      const a: Point = alongX ? [minX, midY] : [midX, minY];
      const b: Point = alongX ? [maxX, midY] : [midX, maxY];
      const layers: Layer[] = [
        {
          id: uuid(),
          name: wallTypeKey,
          thickness,
          kind: "solid",
          hatch: thickness >= 200 ? "brick" : "timber",
          densityKgM3: null,
          rateM2: null,
          supplierReference: part.globalId,
          rateRevision: "",
          wastePercent: 0,
        },
      ];
      const wall = newWall(project, levelId, a, b, layers);
      wall.name = part.name.slice(0, 120) || wall.name;
      // #168/#198: Initialize wall height to full 3D mesh height `dz` before Pass 2 attaches openings
      // so real 2040–2060 mm doors are never clamped on Revit walls where GrossSideArea == NetSideArea.
      // Pass 2b then reconciles each wall's effective height against IFC NetSideArea including 2D junctions.
      const wallLenM = Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
      wall.height = Math.min(20000, Math.max(300, round1(dz)));
      if (hasRoof && /ext|scyon|clad|brick|block|facade/i.test(part.typeName)) {
        wall.attachTopToRoof = true;
      }
      project.walls.push(wall);
      wallByGlobalId.set(part.globalId, wall);
      wallMetaById.set(wall.id, { part, dz, wallLenM });
    } else if (part.ifcType.startsWith("IFCSLAB") && dx >= 200 && dy >= 200) {
      // #170: Skip thin Revit topography-cutting site pads (Pad:Pad 1 — excavation marker, not structural concrete)
      if (part.ifcClass === "IfcSlab (Site Pad)") continue;
      const bboxAreaM2 = (dx / 1000) * (dy / 1000);
      const areaRatio = bboxAreaM2 > 0 && part.takeoffAreaM2 > 0 ? part.takeoffAreaM2 / bboxAreaM2 : 1;
      const isRoundPier =
        part.ifcClass === "IfcFooting" &&
        Math.abs(dx - dy) <= Math.max(25, dx * 0.08) &&
        areaRatio >= 0.68 &&
        areaRatio <= 0.88;

      let pts: Point[];
      let vertexElevationsMm: number[] | undefined;
      let relOffset = round1(maxZ - storeyWorldElev);
      const slopedLoop =
        !isRoundPier && part.slopeDeg && part.slopeDeg > 0.5
          ? extractSlopedSlabTopLoop(part, shiftX, shiftY, storeyWorldElev)
          : null;
      if (isRoundPier) {
        // #171: Generate an area-exact 32-sided circular pier footprint (Ø450 mm -> 0.159 m² exact!)
        const cx = round1((minX + maxX) / 2);
        const cy = round1((minY + maxY) / 2);
        const segs = 32;
        const targetAreaMm2 = part.takeoffAreaM2 > 0 ? part.takeoffAreaM2 * 1_000_000 : Math.PI * Math.pow((dx + dy) / 4, 2);
        const radius = Math.sqrt((2 * targetAreaMm2) / (segs * Math.sin((2 * Math.PI) / segs)));
        pts = [];
        for (let k = 0; k < segs; k++) {
          const ang = (k / segs) * Math.PI * 2;
          pts.push([round1(cx + Math.cos(ang) * radius), round1(cy + Math.sin(ang) * radius)]);
        }
      } else if (slopedLoop) {
        // #170: True angled sloped slab footprint + per-vertex top elevations so driveways slope continuously!
        pts = slopedLoop.points;
        vertexElevationsMm = slopedLoop.vertexElevationsMm;
        relOffset = round1((slopedLoop.minZMm + slopedLoop.maxZMm) / 2);
      } else if (areaRatio > 0.05 && areaRatio < 0.85 && part.takeoffAreaM2 > 0.5) {
        // Non-rectangular flat slab fallback — scale rectangle footprint uniformly about centre to match IFC NetArea.
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const scale = Math.sqrt(areaRatio);
        const hx = (dx * scale) / 2;
        const hy = (dy * scale) / 2;
        pts = [
          [round1(cx - hx), round1(cy - hy)],
          [round1(cx + hx), round1(cy - hy)],
          [round1(cx + hx), round1(cy + hy)],
          [round1(cx - hx), round1(cy + hy)],
        ];
      } else {
        pts = [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
        ];
      }

      const slabType: ArchitectProject["slabs"][number]["slabType"] = /deck/i.test(part.typeName)
        ? "timber-deck"
        : /timber|wood/i.test(part.typeName)
          ? "timber-floor"
          : /tile|pave/i.test(part.typeName)
            ? "paving"
            : "concrete";
      // #170: Use true IFC slab Depth (part.thicknessM) instead of sloped vertical bbox height (dz)!
      const trueThicknessMm = part.thicknessM && part.thicknessM > 0.005
        ? Math.min(2000, Math.max(10, Math.round(part.thicknessM * 1000)))
        : Math.min(2000, Math.max(50, Math.round(dz)));
      const diamMm = Math.round(dx);
      const matLabel = isRoundPier
        ? `Concrete Pier Ø${diamMm} mm`
        : part.slopeDeg && part.slopeDeg > 1
          ? `${part.typeName || "Concrete Slab"} (sloped ${part.slopeDeg.toFixed(1)}°)`
          : part.typeName || "IFC Slab";
      project.slabs.push({
        id: uuid(),
        revision: 1,
        levelId,
        name: (part.name || "IFC Slab").slice(0, 120),
        points: pts,
        thickness: trueThicknessMm,
        offset: Math.max(-25000, Math.min(25000, relOffset)),
        material: matLabel.slice(0, 100),
        slabType,
        ...(vertexElevationsMm ? { vertexElevationsMm } : {}),
      });
    } else if (part.ifcType === "IFCROOF" && dx >= 400 && dy >= 400) {
      const pts: Point[] = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
      ];
      const relOffset = round1(minZ - storeyWorldElev);
      // Use detected monopitch / skillion roof slope & uphill direction when available (e.g. 5° skillion)
      let edges = pts.map(() => ({ pitch: 15, gable: false }));
      if (part.roofPitchDeg !== undefined && part.roofPitchDeg >= 1 && part.roofPitchDeg <= 65 && part.roofUphillDir) {
        const [ux, uy] = part.roofUphillDir;
        // Edge inward normals for CCW rectangle [minX,minY]->[maxX,minY]->[maxX,maxY]->[minX,maxY]
        const inwardNormals: Array<[number, number]> = [
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 0],
        ];
        let lowEaveEdge = 0;
        let bestDot = -Infinity;
        for (let i = 0; i < 4; i++) {
          const d = inwardNormals[i]![0] * ux + inwardNormals[i]![1] * uy;
          if (d > bestDot) {
            bestDot = d;
            lowEaveEdge = i;
          }
        }
        edges = inwardNormals.map((_, i) =>
          i === lowEaveEdge ? { pitch: part.roofPitchDeg!, gable: false } : { pitch: 0, gable: true },
        );
      }
      project.roofs.push({
        id: uuid(),
        revision: 1,
        levelId,
        name: (part.name || "IFC Roof").slice(0, 120),
        points: pts,
        offset: Math.max(-5000, Math.min(25000, relOffset)),
        eaves: 0,
        fasciaHeight: 140,
        fasciaThickness: 20,
        gutterEnabled: true,
        gutterWidth: 125,
        gutterDepth: 90,
        gutterThickness: 1.2,
        edges,
      });
    } else if (part.ifcType.startsWith("IFCCOLUMN") && dz >= 200) {
      const midX = round1((minX + maxX) / 2);
      const midY = round1((minY + maxY) / 2);
      const colW = Math.min(3000, Math.max(40, Math.round(dx || 90)));
      const colD = Math.min(3000, Math.max(40, Math.round(dy || 90)));
      const shape: NonNullable<ArchitectProject["columns"]>[number]["shape"] = /round|circular|pipe/i.test(part.typeName)
        ? "round"
        : /shs|rhs|steel|89x89|90x90/i.test(part.typeName)
          ? "steel-shs"
          : "square";
      (project.columns ??= []).push({
        id: uuid(),
        revision: 1,
        levelId,
        name: (part.name || "IFC Column").slice(0, 120),
        center: [midX, midY],
        shape,
        widthMm: colW,
        depthMm: colD,
        heightMm: Math.min(30000, Math.max(300, Math.round(dz))),
        material: (part.typeName || `${colW}×${colD} Column`).slice(0, 100),
      });
    } else if (part.ifcType === "IFCRAILING" && Math.max(dx, dy) >= 300) {
      const alongX = dx >= dy;
      const midX = round1((minX + maxX) / 2);
      const midY = round1((minY + maxY) / 2);
      const a: Point = alongX ? [minX, midY] : [midX, minY];
      const b: Point = alongX ? [maxX, midY] : [midX, maxY];
      const style: NonNullable<ArchitectProject["balustrades"]>[number]["style"] = /wire/i.test(part.typeName)
        ? "wire"
        : /glass/i.test(part.typeName)
          ? "glass"
          : /solid/i.test(part.typeName)
            ? "solid"
            : "baluster";
      (project.balustrades ??= []).push({
        id: uuid(),
        revision: 1,
        levelId,
        name: (part.name || "IFC Railing").slice(0, 120),
        a,
        b,
        heightMm: Math.min(3000, Math.max(500, Math.round(dz || 1000))),
        style,
      });
    }
  }

  // Pass 2: Wall-hosted Doors & Windows + Roof-mounted Skylights
  let doorSeq = 1;
  let winSeq = 1;
  let skySeq = 1;
  const primaryRoofId = project.roofs[0]?.id;

  for (const part of parsed.parts) {
    if (!part.ifcType.startsWith("IFCDOOR") && !part.ifcType.startsWith("IFCWINDOW")) continue;
    const isDoor = part.ifcType.startsWith("IFCDOOR");
    const levelId = levelByName.get(part.storey) ?? defaultLevelId;
    const storeyWorldElev = storeyWorldElevByName.get(part.storey) ?? defaultWorldElev;
    const minX = round1(part.bounds.min[0] * 1000 + shiftX);
    const maxX = round1(part.bounds.max[0] * 1000 + shiftX);
    const minY = round1(part.bounds.min[2] * 1000 + shiftY);
    const maxY = round1(part.bounds.max[2] * 1000 + shiftY);
    const minZ = round1(part.bounds.min[1] * 1000);
    const maxZ = round1(part.bounds.max[1] * 1000);
    const dx = Math.abs(maxX - minX);
    const dy = Math.abs(maxY - minY);
    const dz = Math.max(100, Math.abs(maxZ - minZ));
    const midX = round1((minX + maxX) / 2);
    const midY = round1((minY + maxY) / 2);

    // Roof-mounted skylights (e.g. VELUX deck-mounted window with no host wall) -> project.skylights
    if (!isDoor && !part.hostGlobalId && /velux|skylight|roof\s*window/i.test(part.name)) {
      (project.skylights ??= []).push({
        id: uuid(),
        revision: 1,
        levelId,
        ...(primaryRoofId ? { roofId: primaryRoofId } : {}),
        tag: `SK${String(skySeq++).padStart(2, "0")}`,
        kind: "skylight-pitched",
        center: [midX, midY],
        width: Math.max(300, Math.round((part.widthM ? part.widthM * 1000 : dx) || 800)),
        length: Math.max(300, Math.round((part.heightM ? part.heightM * 1000 : dy) || 1000)),
        angleDeg: 0,
        operable: false,
      });
      continue;
    }

    // Resolve host wall (exact IFCRELFILLSELEMENT -> IFCRELVOIDSELEMENT link, or nearest wall fallback)
    let hostWall = part.hostGlobalId ? wallByGlobalId.get(part.hostGlobalId) : undefined;
    if (!hostWall) {
      let bestDist = 450;
      for (const w of project.walls) {
        if (w.levelId !== levelId) continue;
        const abx = w.b[0] - w.a[0];
        const aby = w.b[1] - w.a[1];
        const len2 = abx * abx + aby * aby;
        if (len2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((midX - w.a[0]) * abx + (midY - w.a[1]) * aby) / len2));
        const px = w.a[0] + abx * t;
        const py = w.a[1] + aby * t;
        const d = Math.hypot(midX - px, midY - py);
        if (d < bestDist) {
          bestDist = d;
          hostWall = w;
        }
      }
    }
    if (!hostWall) continue;

    const abx = hostWall.b[0] - hostWall.a[0];
    const aby = hostWall.b[1] - hostWall.a[1];
    const wallLen = Math.hypot(abx, aby);
    if (wallLen < 350) continue;

    const rawW = Math.round((part.widthM && part.widthM > 0.2 ? part.widthM * 1000 : Math.max(dx, dy)) || (isDoor ? 820 : 1200));
    const width = Math.min(Math.max(250, rawW), Math.max(250, Math.floor(wallLen - 20)));
    const projDist = ((midX - hostWall.a[0]) * abx + (midY - hostWall.a[1]) * aby) / wallLen;
    const minCenter = width / 2 + 10;
    const maxCenter = wallLen - width / 2 - 10;
    if (maxCenter < minCenter) continue;
    let offset = round1(Math.max(minCenter, Math.min(maxCenter, projDist)));

    const rawH = Math.round((part.heightM && part.heightM > 0.2 ? part.heightM * 1000 : dz) || (isDoor ? 2040 : 1200));
    const rawSill = isDoor ? 0 : Math.max(0, Math.round(minZ - storeyWorldElev));
    const maxAvailH = Math.max(200, Math.floor(hostWall.height - 20));
    const height = Math.min(Math.max(200, rawH), maxAvailH);
    const sill = isDoor ? 0 : Math.max(0, Math.min(Math.floor(hostWall.height - height - 10), rawSill));

    // Guard against hosted openings overlapping on the same wall
    const sameWall = project.openings.filter((o) => o.wallId === hostWall!.id);
    const overlapsExisting = (candOffset: number) =>
      sameWall.some(
        (other) =>
          Math.abs(other.offset - candOffset) < (other.width + width) / 2 + 1 &&
          other.sill < sill + height - 0.001 &&
          sill < other.sill + other.height - 0.001,
      );
    if (overlapsExisting(offset)) {
      // Try shifting just past the nearest overlapping opening before skipping
      let resolved = false;
      for (const other of sameWall) {
        const rightCand = round1(other.offset + (other.width + width) / 2 + 20);
        if (rightCand >= minCenter && rightCand <= maxCenter && !overlapsExisting(rightCand)) {
          offset = rightCand;
          resolved = true;
          break;
        }
        const leftCand = round1(other.offset - (other.width + width) / 2 - 20);
        if (leftCand >= minCenter && leftCand <= maxCenter && !overlapsExisting(leftCand)) {
          offset = leftCand;
          resolved = true;
          break;
        }
      }
      if (!resolved) continue;
    }

    const kind = isDoor ? "door" : "window";
    let openingType = classifyImportedOpeningType(kind, part.name);
    if (kind === "door" && openingType === "hinged" && width > 1200) {
      openingType = "double";
    }
    const tag = isDoor ? `D${String(doorSeq++).padStart(2, "0")}` : `W${String(winSeq++).padStart(2, "0")}`;

    project.openings.push({
      id: uuid(),
      revision: 1,
      wallId: hostWall.id,
      tag,
      kind,
      openingType,
      glazed: !isDoor || /stacker|sliding|sd_|glass|glazed/i.test(part.name),
      offset,
      width,
      height,
      sill,
      hinge: "left",
      swing: "in",
    });
  }

  // Pass 2b (#168/#198): Reconcile effective rectangular height of walls against IFC NetSideArea
  // using actual junction-clipped net area from designQuantities so both external and internal walls
  // match IFC NetSideArea within ±2% (accounting for hosted openings AND 2D T-junction overlap removal).
  for (let pass = 0; pass < 2; pass++) {
    const curRows = designQuantities(project).rows;
    const areaByWallId = new Map<string, number>();
    for (const row of curRows) {
      if (row.layerId !== "slab" && row.layerId !== "roof" && row.layerId !== "fascia" && row.layerId !== "gutter") {
        areaByWallId.set(row.wallId, (areaByWallId.get(row.wallId) ?? 0) + row.areaM2);
      }
    }
    let changed = false;
    for (const wall of project.walls) {
      const meta = wallMetaById.get(wall.id);
      if (!meta || meta.part.takeoffAreaM2 <= 0.1 || meta.wallLenM <= 0.2) continue;
      const wallOpenings = project.openings.filter((o) => o.wallId === wall.id);
      const opAreaM2 = wallOpenings.reduce((s, o) => s + (o.width * o.height) / 1_000_000, 0);
      const curAreaM2 = areaByWallId.get(wall.id) ?? 0;
      const effectiveNetLenM = wall.height > 100 ? (curAreaM2 + opAreaM2) / (wall.height / 1000) : meta.wallLenM;
      const denomLenM = effectiveNetLenM > 0.2 ? effectiveNetLenM : meta.wallLenM;
      const targetGrossM2 = meta.part.takeoffAreaM2 + opAreaM2;
      const targetH = (targetGrossM2 / denomLenM) * 1000;
      const minRequiredForOps = wallOpenings.reduce((m, o) => Math.max(m, o.sill + o.height + 15), 300);
      const maxAllowedH = Math.max(minRequiredForOps, meta.dz * 1.05);
      const nextH = Math.min(20000, Math.max(minRequiredForOps, Math.min(maxAllowedH, round1(targetH))));
      if (Math.abs(nextH - wall.height) > 0.5) {
        wall.height = nextH;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return validateProject(project);
}
