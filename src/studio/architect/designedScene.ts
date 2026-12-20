import { Earcut } from "three/src/extras/Earcut.js";
import { SURFACE_APPEARANCES, surfaceMaterialKey } from './surfaceAppearance.ts';
import { parseSourceBuilding, type SourceBuilding } from "../sourceBuilding.ts";
import {
  elevatorFootprint,
  elevatorVerticalExtent,
  fireStairDoorConfig,
  isFireIsolatedStair,
  roofElevationAt,
  roofFaces,
  roofSurface,
  roofTrims,
  shaftDoorOpening,
  shaftWallRings,
  slabHasSlope,
  slabPolygonsWithVoids,
  slabTopElevationAt,
  stairFootprint,
  stairMetrics,
  stairOpeningsByLevel,
  stairSteps,
  wallSolids,
} from "./geometry.ts";
import { wallTrueLength } from "./curvedWall.ts";
import { resolveServicePoint } from "./servicePoints.ts";
import { roofCoveringLiftMm, trussChordTopMm, TRUSS_CHORD_DEPTH_MM } from "./roofClearance.ts";
import {
  FRAME_FINISHES,
  GLASS_STYLES,
  frameMaterialKeyForFinish,
  glassMaterialKeyForStyle,
} from "../architecturalGlass.ts";
import { effectiveOpeningType, effectivePanelCount, isOpeningGlazed } from "./openingLibrary.ts";
import { add, cross, distance, mul, unit, wallThickness, type ArchitectProject, type Point } from "./model.ts";
import { designedPartFacets, registerDesignedFacets, type DesignedPartOwner } from "../designedFacets.ts";
import { DESIGNED_SCENE_ID, DESIGNED_SCENE_TITLE } from "./designedSceneIdentity.ts";
import { serviceColours, serviceLegs } from "./serviceRouteGeometry.ts";
import { serviceStudyCurrent, type SavedStudy } from "./serviceStudy.ts";

export { DESIGNED_SCENE_ID, DESIGNED_SCENE_TITLE };

/**
 * Model mode: turns the authored Architectural design into a Model-viewer scene ("Designed model").
 * Pure and framework-free apart from three's Earcut triangulator (the same one ExtrudeGeometry uses in
 * Architect3D). Nothing here is measured from a source drawing, so every part and every source reference
 * is labelled `inferred` and the source identity is a synthetic digest that can never match a catalog sha256.
 */
export const DESIGNED_SOURCE_NAME = "Designed model (no source drawing)";
export const DESIGNED_SOURCE_NOTE = "Designed in the X-Ray Architectural workspace; no source drawing.";
const SHEET_WIDTH = 841, SHEET_HEIGHT = 594;
const STOREY_ID = /^[a-zA-Z0-9_-]{1,80}$/, RESERVED_STOREYS = new Set(["all", "ground", "upper"]);

/** Display colours for the authored hatches (parity with Architect3D), never supplier specifications. */
export const DESIGNED_MATERIALS: SourceBuilding["materials"] = {
  brick: { color: "#bba58c", roughness: 0.72 },
  timber: { color: "#bba581", roughness: 0.72 },
  concrete: { color: "#dedbd1", roughness: 0.74 },
  insulation: { color: "#dedbd1", roughness: 0.74 },
  plaster: { color: "#e6e2d8", roughness: 0.72 },
  ...SURFACE_APPEARANCES,
  frame: { color: "#1f2429", roughness: 0.44, metalness: 0.58 },
  mullion: { color: "#1f2429", roughness: 0.36, metalness: 0.62 },
  steel: { color: "#586875", roughness: 0.42, metalness: 0.55 },
  "mep-hvac": { color: serviceColours.hvac, roughness: 0.38, metalness: 0.35 },
  "mep-plumbing": { color: serviceColours.plumbing, roughness: 0.38, metalness: 0.35 },
  "mep-electrical": { color: serviceColours.electrical, roughness: 0.38, metalness: 0.35 },
  "mep-fire": { color: serviceColours.fire, roughness: 0.36, metalness: 0.35 },
  deck: { color: "#9c7248", roughness: 0.78 },
  pool: { color: "#4da3c4", opacity: 0.72, roughness: 0.14, metalness: 0.15 },
  glass: { color: "#141e27", opacity: 0.5, roughness: 0.03, metalness: 0.14 },
  ...Object.fromEntries(
    GLASS_STYLES.map((g) => [
      `glass-${g.id}`,
      { color: g.color, opacity: g.opacity, roughness: g.roughness, metalness: g.metalness },
    ]),
  ),
  ...Object.fromEntries(
    FRAME_FINISHES.map((f) => [
      `frame-${f.id}`,
      { color: f.color, roughness: f.roughness, metalness: f.metalness },
    ]),
  ),
  "batten-black": { color: "#202428", roughness: 0.46, metalness: 0.56 },
  "batten-timber": { color: "#8a6342", roughness: 0.62, metalness: 0.04 },
  leaf: { color: "#c6c1b6", roughness: 0.6 },
  roof: { color: "#677175", roughness: 0.68 },
  fascia: { color: "#b4b8af", roughness: 0.6 },
  gutter: { color: "#617073", roughness: 0.5 },
};
const HATCH_MATERIAL: Record<string, string> = {
  brick: "brick",
  timber: "timber",
  concrete: "concrete",
  insulation: "insulation",
  glass: "glass",
  none: "plaster",
};

/** #227: Inset closed structural slab outer rings by 4 mm for rendering only so slab edges never Z-fight stacked facade walls. */
function insetOuterSlabRing(ring: Point[], insetMm: number): Point[] {
  const open = openRing(ring);
  if (open.length < 3 || insetMm <= 0) return ring;
  const area = signedArea(open);
  if (Math.abs(area) < 1e5) return ring;
  const sign = area > 0 ? 1 : -1;
  const n = open.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const prev = open[(i - 1 + n) % n]!, curr = open[i]!, next = open[(i + 1) % n]!;
    const e1x = curr[0] - prev[0], e1y = curr[1] - prev[1];
    const e2x = next[0] - curr[0], e2y = next[1] - curr[1];
    const l1 = Math.hypot(e1x, e1y), l2 = Math.hypot(e2x, e2y);
    if (l1 < 1 || l2 < 1) return ring;
    const n1x = (-e1y / l1) * sign, n1y = (e1x / l1) * sign;
    const n2x = (-e2y / l2) * sign, n2y = (e2x / l2) * sign;
    const bx = n1x + n2x, by = n1y + n2y;
    const bLen = Math.hypot(bx, by);
    if (bLen < 1e-4) {
      out.push([curr[0] + n1x * insetMm, curr[1] + n1y * insetMm]);
      continue;
    }
    const ux = bx / bLen, uy = by / bLen;
    const denom = Math.max(0.35, ux * n1x + uy * n1y);
    const miter = Math.min(insetMm * 2.5, insetMm / denom);
    out.push([curr[0] + ux * miter, curr[1] + uy * miter]);
  }
  const newArea = signedArea(out);
  if (Math.sign(newArea) !== Math.sign(area) || Math.abs(newArea) < Math.abs(area) * 0.25) return ring;
  return out;
}

type Mesh = { positions: number[]; indices: number[] };
const MM = 1 / 1000;
/** Per-object safety chunk caps kept well under sourceBuilding.ts's 600,000 array limit. */
export const MAX_DESIGNED_PART_POSITIONS = 450_000;
export const MAX_DESIGNED_PART_INDICES = 450_000;
const round = (value: number) => Math.round(value * 1e4) / 1e4;

/**
 * Splits an oversized triangle mesh into compact, self-contained chunks that each stay
 * well under the Rich 3D viewer's 600,000-item per-object array limit. Small meshes are
 * returned untouched in O(1).
 */
export function chunkMesh(
  m: Mesh,
  maxPositions = MAX_DESIGNED_PART_POSITIONS,
  maxIndices = MAX_DESIGNED_PART_INDICES,
): Mesh[] {
  const safeMaxPos = Math.max(9, Math.floor(maxPositions / 3) * 3);
  const safeMaxIdx = Math.max(3, Math.floor(maxIndices / 3) * 3);
  if (m.positions.length <= safeMaxPos && m.indices.length <= safeMaxIdx) return [m];
  const chunks: Mesh[] = [];
  let cur: Mesh = { positions: [], indices: [] };
  let remap = new Map<number, number>();
  const flush = () => {
    if (cur.indices.length >= 3 && cur.positions.length >= 9) chunks.push(cur);
    cur = { positions: [], indices: [] };
    remap = new Map<number, number>();
  };
  const vCount = Math.floor(m.positions.length / 3);
  for (let i = 0; i + 2 < m.indices.length; i += 3) {
    const a = m.indices[i]!;
    const b = m.indices[i + 1]!;
    const c = m.indices[i + 2]!;
    if (a < 0 || b < 0 || c < 0 || a >= vCount || b >= vCount || c >= vCount) continue;
    let addedVerts = 0;
    if (!remap.has(a)) addedVerts++;
    if (b !== a && !remap.has(b)) addedVerts++;
    if (c !== a && c !== b && !remap.has(c)) addedVerts++;
    if (
      cur.indices.length + 3 > safeMaxIdx ||
      cur.positions.length + addedVerts * 3 > safeMaxPos
    ) {
      flush();
    }
    const mapVert = (orig: number) => {
      let next = remap.get(orig);
      if (next === undefined) {
        next = cur.positions.length / 3;
        remap.set(orig, next);
        const base = orig * 3;
        cur.positions.push(m.positions[base]!, m.positions[base + 1]!, m.positions[base + 2]!);
      }
      return next;
    };
    cur.indices.push(mapVert(a), mapVert(b), mapVert(c));
  }
  flush();
  return chunks;
}

function polygonSignature(polygons: Point[][][]): string {
  return polygons
    .map((poly) =>
      poly
        .map((ring) => ring.map(([x, y]) => `${Math.round(x * 10)},${Math.round(y * 10)}`).join(";"))
        .join("|"),
    )
    .join("#");
}

/**
 * Merges vertically adjacent wall slices of the same wall/layer when their plan polygons are
 * identical. On large commercial plans with many distinct door/window heights, this collapses
 * 10-30 redundant horizontal bands per wall into a single crisp prism with identical geometry.
 */
function coalesceWallSolids(solids: ReturnType<typeof wallSolids>) {
  const out: ReturnType<typeof wallSolids> = [];
  const groups = new Map<string, ReturnType<typeof wallSolids>>();
  for (const s of solids) {
    if (s.kind === "void" || s.topAt) {
      out.push(s);
      continue;
    }
    const key = `${s.wallId}\0${s.layerId}\0${s.hatch}\0${s.kind}\0${s.levelId}`;
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push(s);
  }
  for (const list of groups.values()) {
    if (list.length <= 1) {
      out.push(list[0]!);
      continue;
    }
    list.sort((a, b) => a.bottom - b.bottom || a.top - b.top);
    let prev = { ...list[0]! };
    let prevSig = polygonSignature(prev.polygons);
    for (let i = 1; i < list.length; i++) {
      const curr = list[i]!;
      const currSig = polygonSignature(curr.polygons);
      if (Math.abs(prev.top - curr.bottom) < 0.05 && currSig === prevSig) {
        prev.top = curr.top;
        prev.volumeM3 += curr.volumeM3;
      } else {
        out.push(prev);
        prev = { ...curr };
        prevSig = currSig;
      }
    }
    out.push(prev);
  }
  return out;
}
/** Plan (x, y) millimetres at height h millimetres → viewer metres (x, h, y), Y up, exactly like Architect3D. */
const vertex = (m: Mesh, x: number, h: number, y: number) => {
  m.positions.push(round(x * MM), round(h * MM), round(y * MM));
  return m.positions.length / 3 - 1;
};
const signedArea = (ring: Point[]) => ring.reduce((s, a, i) => s + cross(a, ring[(i + 1) % ring.length]), 0) / 2;
const openRing = (ring: Point[]) => (ring.length > 1 && distance(ring[0], ring[ring.length - 1]) < 0.001 ? ring.slice(0, -1) : ring);
const oriented = (ring: Point[], counterClockwise: boolean) => (signedArea(ring) > 0) === counterClockwise ? ring : [...ring].reverse();
const planCross = (flat: number[], a: number, b: number, c: number) =>
  (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[c * 2] - flat[a * 2]);

/** Vertical prism between flat or variable bottomAt(pt) and topAt(pt) (CR-06 raked walls & #170 sloped slabs). */
function extrude(
  m: Mesh,
  polygon: Point[][],
  bottom: number,
  top: number,
  topAt?: (pt: Point) => number,
  bottomAt?: (pt: Point) => number,
) {
  const rings = polygon.map((ring, index) => oriented(openRing(ring), index === 0)).filter((ring) => ring.length >= 3);
  if (!rings.length || (!topAt && !bottomAt && top - bottom <= 0)) return;
  const flat: number[] = [], holes: number[] = [];
  rings.forEach((ring, index) => {
    if (index) holes.push(flat.length / 2);
    for (const [x, y] of ring) flat.push(x, y);
  });
  const count = flat.length / 2, topBase = m.positions.length / 3;
  const bottomZs: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = flat[i * 2]!, y = flat[i * 2 + 1]!;
    const zBot = bottomAt ? bottomAt([x, y]) : bottom;
    const zTop = Math.max(zBot + 1, topAt ? topAt([x, y]) : top);
    bottomZs.push(zBot);
    vertex(m, x, zTop, y);
  }
  const bottomBase = m.positions.length / 3;
  for (let i = 0; i < count; i++) vertex(m, flat[i * 2]!, bottomZs[i]!, flat[i * 2 + 1]!);
  const triangles = Earcut.triangulate(flat, holes.length ? holes : undefined, 2);
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i], triangles[i + 1], triangles[i + 2]];
    // Plan y maps to viewer z, so a plan-counter-clockwise triangle faces -Y; flip it for the top cap.
    const up = planCross(flat, a, b, c) < 0;
    m.indices.push(topBase + a, topBase + (up ? b : c), topBase + (up ? c : b));
    m.indices.push(bottomBase + a, bottomBase + (up ? c : b), bottomBase + (up ? b : c));
  }
  let offset = 0;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = offset + i, b = offset + ((i + 1) % ring.length);
      m.indices.push(bottomBase + a, topBase + b, bottomBase + b, bottomBase + a, topBase + a, topBase + b);
    }
    offset += ring.length;
  }
}
/** Box centred on plan segment a→b (Architect3D `beam`): length along the segment, `thickness` across it, `height` above `bottom`. */
function beam(m: Mesh, a: Point, b: Point, bottom: number, height: number, thickness: number) {
  if (height <= 0 || thickness <= 0 || distance(a, b) < 0.001) return;
  const d = unit(a, b), n = mul([-d[1], d[0]], thickness / 2);
  extrude(m, [[add(a, mul(n, -1)), add(b, mul(n, -1)), add(b, n), add(a, n)]], bottom, bottom + height);
}
/** Planar face given as viewer-space points; oriented so its normal points away from `inside` when given, else upward. */
function face(m: Mesh, points: [number, number, number][], inside?: [number, number, number]) {
  if (points.length < 3) return;
  const base = m.positions.length / 3;
  for (const [x, y, z] of points) m.positions.push(round(x), round(y), round(z));
  const [p0, p1, p2] = points,
    u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]],
    normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    reference = inside ? [p0[0] - inside[0], p0[1] - inside[1], p0[2] - inside[2]] : [0, 1, 0],
    flip = normal[0] * reference[0] + normal[1] * reference[1] + normal[2] * reference[2] < 0;
  for (let i = 1; i < points.length - 1; i++) m.indices.push(base, base + (flip ? i + 1 : i), base + (flip ? i : i + 1));
}

/** Synchronous SHA-256 of a UTF-8 string as lowercase hex (FIPS 180-4); the browser's subtle.digest is async only. */
export function sha256Hex(text: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = new TextEncoder().encode(text), padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6), view = new DataView(padded.buffer);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  view.setUint32(padded.length - 8, Math.floor((bytes.length * 8) / 0x100000000));
  view.setUint32(padded.length - 4, (bytes.length * 8) >>> 0);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((value, i) => { h[i] = (h[i] + value) >>> 0; });
  }
  return h.map((value) => value.toString(16).padStart(8, "0")).join("");
}

type DesignedObject = SourceBuilding["objects"][number];
type Category = DesignedObject["category"];
type Level = DesignedObject["level"];

/** Deterministic Model-viewer scene for the design; throws when the design has nothing to show. Returns the parsed (validated) scene. */
export function buildDesignedScene(p: ArchitectProject, options?: { serviceStudy?: SavedStudy | null }): SourceBuilding {
  if (
    !p.walls.length &&
    !p.slabs.length &&
    !p.roofs.length &&
    !(p.columns?.length) &&
    !(p.beams?.length) &&
    !(p.stairs?.length) &&
    !(p.elevators?.length) &&
    !(p.balustrades?.length) &&
    !(p.servicePoints?.length)
  ) {
    throw Error("The design has no walls, slabs or roofs to show in Model yet. Draw in Sketch first.");
  }
  const levels = [...p.levels].sort((a, b) => a.elevation - b.elevation || a.id.localeCompare(b.id)),
    levelById = new Map(p.levels.map((level) => [level.id, level])),
    lowest = levels[0].elevation,
    storeyIds = new Map(levels.map((level, index) => [level.id, STOREY_ID.test(level.id) && !RESERVED_STOREYS.has(level.id) ? level.id : `designed-level-${index + 1}`])),
    storeysValid = new Set(storeyIds.values()).size === levels.length && levels.every((level, index) => !index || level.elevation > levels[index - 1].elevation),
    storeys = storeysValid ? levels.map((level) => ({ id: storeyIds.get(level.id)!, label: level.name.slice(0, 100), elevation: round(level.elevation * MM) })) : undefined,
    levelOf = (levelId: string): Level => ((levelById.get(levelId)?.elevation ?? lowest) > lowest ? "upper" : "ground"),
    sourceRef: DesignedObject["sourceRefs"][number] = { page: 1, region: [0, 0, SHEET_WIDTH, SHEET_HEIGHT], evidenceState: "inferred", note: DESIGNED_SOURCE_NOTE },
    objects: DesignedObject[] = [];
  // R-04: the design object each part belongs to, so Model can filter by the object's layers and alteration phase (designedFacets.ts).
  const owners = new Map<string, DesignedPartOwner>();
  let owner: DesignedPartOwner | null = null;
  const part = (id: string, category: Category, label: string, material: string, levelId: string, level: Level, m: Mesh, note: string) => {
    if (m.indices.length < 3) return;
    const chunks = chunkMesh(m);
    for (let idx = 0; idx < chunks.length; idx++) {
      const chunk = chunks[idx]!;
      const partId = idx === 0 ? id : `${id}-part-${idx + 1}`;
      if (owner) owners.set(partId, owner);
      objects.push({
        id: partId, category, label: (chunks.length > 1 ? `${label} (${idx + 1}/${chunks.length})` : label).slice(0, 300),
        positions: chunk.positions, indices: chunk.indices, material, level,
        ...(storeys ? { storey: storeyIds.get(levelId) } : {}),
        sourceRefs: [{ ...sourceRef }], evidenceState: "inferred", note,
      });
    }
  };
  const totalElements =
    p.walls.length +
    p.slabs.length +
    p.openings.length +
    (p.columns?.length ?? 0) +
    (p.beams?.length ?? 0) +
    (p.stairs?.length ?? 0) +
    (p.elevators?.length ?? 0) +
    (p.balustrades?.length ?? 0) +
    (p.servicePoints?.length ?? 0) +
    (p.footings?.length ?? 0) +
    (p.trusses?.length ?? 0);
  // #232: Batch large multi-storey designs (e.g. 60-level glass towers) per (levelId, material) so they stay well under 5,000 objects and stay >=30 fps.
  const batchByLevel = totalElements > 800;
  const wallsById = new Map(p.walls.map((w) => [w.id, w]));
  const wallCountByLevel = new Map<string, number>();
  for (const w of p.walls) wallCountByLevel.set(w.levelId, (wallCountByLevel.get(w.levelId) ?? 0) + 1);

  // Walls: one part per wall and hatch (or batched per level+material on massive towers), with curtain-wall glazing + aluminium mullions (#228, #232).
  const wallMeshes = new Map<string, { mesh: Mesh; wallId: string; material: string; hatch: string; levelId: string; layers: Set<string>; count: number }>();
  const mullionMeshes = new Map<string, { mesh: Mesh; wallId: string; levelId: string }>();
  const mullionDrawn = new Set<string>();
  for (const solid of coalesceWallSolids(wallSolids(p))) {
    if (solid.kind === "void") continue;
    const wall = wallsById.get(solid.wallId);
    const wallHasGlass = Boolean(wall?.layers.some((l) => l.hatch === "glass" || /curtain\s*wall|glazing/i.test(l.name)));
    const isGlassLayer = solid.hatch === "glass" || /curtain\s*wall|glazing/i.test(solid.name);
    if (wallHasGlass && !isGlassLayer && /mullion|frame/i.test(solid.name)) {
      if (wall && !mullionDrawn.has(wall.id)) {
        mullionDrawn.add(wall.id);
        const mKey = batchByLevel ? `lvl:${solid.levelId}` : wall.id;
        let mEntry = mullionMeshes.get(mKey);
        if (!mEntry) mullionMeshes.set(mKey, (mEntry = { mesh: { positions: [], indices: [] }, wallId: wall.id, levelId: solid.levelId }));
        const wLen = distance(wall.a, wall.b);
        const wDir = unit(wall.a, wall.b);
        const mullThick = Math.min(110, Math.max(45, wallThickness(wall) * 0.72));
        const bays = Math.max(1, Math.round(wLen / 1500));
        const bot = levelById.get(wall.levelId)?.elevation ?? lowest;
        const h = wall.height;
        beam(mEntry.mesh, wall.a, wall.b, bot, 55, mullThick);
        beam(mEntry.mesh, wall.a, wall.b, bot + Math.max(0, h - 55), 55, mullThick);
        // Architectural slab-edge spandrel band on multi-storey curtain-wall glazing
        if (h >= 2400) beam(mEntry.mesh, wall.a, wall.b, bot + Math.max(0, h - 300), 260, mullThick + 12);
        if (h > 1800) beam(mEntry.mesh, wall.a, wall.b, bot + Math.round(h * 0.5), 40, mullThick);
        for (let bi = 0; bi <= bays; bi++) {
          const pos = Math.min(wLen, Math.max(0, (wLen * bi) / bays));
          const p0 = add(wall.a, mul(wDir, Math.max(0, pos - 25)));
          const p1 = add(wall.a, mul(wDir, Math.min(wLen, pos + 25)));
          if (distance(p0, p1) >= 5) beam(mEntry.mesh, p0, p1, bot, h, mullThick);
        }
      }
      continue;
    }
    const matKey = isGlassLayer ? "glass" : (HATCH_MATERIAL[solid.hatch] ?? "plaster");
    const key = batchByLevel ? `lvl-${solid.levelId}/${matKey}` : `${solid.wallId}/${solid.hatch}`;
    let entry = wallMeshes.get(key);
    if (!entry) wallMeshes.set(key, (entry = { mesh: { positions: [], indices: [] }, wallId: solid.wallId, material: matKey, hatch: solid.hatch, levelId: solid.levelId, layers: new Set(), count: 0 }));
    entry.layers.add(solid.name);
    entry.count += 1;
    for (const polygon of solid.polygons) extrude(entry.mesh, polygon, solid.bottom, solid.top, solid.topAt);
  }
  for (const [key, entry] of wallMeshes) {
    owner = { id: entry.wallId, kind: "wall" };
    const wall = wallsById.get(entry.wallId);
    const label = batchByLevel
      ? `${levelById.get(entry.levelId)?.name ?? "Level"} walls — ${[...entry.layers].join(", ")}`
      : `${wall?.name ?? "Wall"} — ${[...entry.layers].join(", ")}`;
    part(`wall-${key.replace("/", "-")}`, entry.material === "glass" ? "window" : "wall", label, entry.material, entry.levelId, levelOf(entry.levelId), entry.mesh,
      `Authored wall assembly layer(s) hatched ${entry.hatch}; ${wall && !batchByLevel ? `${Math.round(wallTrueLength(wall))} mm long${wall.bulgeMm ? ` (curved, bulge ${Math.round(wall.bulgeMm)} mm)` : ""}, ${Math.round(wall.height)} mm high` : `${entry.count} wall segments`}.`);
  }
  for (const [mKey, mEntry] of mullionMeshes) {
    owner = { id: mEntry.wallId, kind: "wall" };
    part(`mullion-${mKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`, "trim", `${levelById.get(mEntry.levelId)?.name ?? "Level"} curtain wall mullions`, "mullion", mEntry.levelId, levelOf(mEntry.levelId), mEntry.mesh,
      "Authored curtain-wall aluminium mullion & transom framing.");
  }
  const stairOpenings = stairOpeningsByLevel(p);
  for (const slab of p.slabs) {
    owner = { id: slab.id, kind: "slab" };
    const levelElev = levelById.get(slab.levelId)?.elevation ?? lowest;
    const elevation = levelElev + slab.offset;
    const sloped = slabHasSlope(slab);
    const topAt = sloped ? slabTopElevationAt(slab, levelElev) : undefined;
    const bottomAt = topAt ? (pt: Point) => topAt(pt) - slab.thickness : undefined;
    const shouldInset = !sloped && slab.slabType !== "timber-deck" && slab.slabType !== "paving" && (wallCountByLevel.get(slab.levelId) ?? 0) > 0;
    const m: Mesh = { positions: [], indices: [] };
    for (const polyRings of slabPolygonsWithVoids(slab, p, stairOpenings)) {
      const renderRings = shouldInset && polyRings.length > 0
        ? [insetOuterSlabRing(polyRings[0]!, 4), ...polyRings.slice(1)]
        : polyRings;
      extrude(m, renderRings, elevation - slab.thickness, elevation, topAt, bottomAt);
    }
    const slabMat =
      slab.slabType === "timber-deck"
        ? "deck"
        : slab.slabType === "pool"
          ? "pool"
          : surfaceMaterialKey(slab.material);
    part(`slab-${slab.id}`, "slab", slab.name, slabMat, slab.levelId, levelOf(slab.levelId), m, `Authored slab ${slab.thickness} mm thick${slab.material ? `, ${slab.material}` : ""}.`);
    // Warm timber-lined architectural soffit underside inside fascia perimeter on elevated slabs & cantilevered overhangs
    if (!sloped && elevation > lowest + 500 && slab.slabType !== "timber-deck" && slab.slabType !== "pool") {
      const soffitMesh: Mesh = { positions: [], indices: [] };
      for (const polyRings of slabPolygonsWithVoids(slab, p, stairOpenings)) {
        if (polyRings.length === 0) continue;
        const insetSoffit = insetOuterSlabRing(polyRings[0]!, 110);
        if (insetSoffit.length >= 3) {
          extrude(soffitMesh, [insetSoffit, ...polyRings.slice(1)], elevation - slab.thickness - 18, elevation - slab.thickness - 1);
        }
      }
      if (soffitMesh.indices.length >= 3) {
        part(
          `slab-${slab.id}-soffit`,
          "trim",
          `${slab.name} timber soffit`,
          "timber",
          slab.levelId,
          levelOf(slab.levelId),
          soffitMesh,
          `Warm timber-lined architectural soffit underside (${slab.name}).`,
        );
      }
    }
  }
  const batchOpenings = p.openings.length > 900;
  const openingBatches = new Map<string, { mesh: Mesh; category: "door" | "window"; material: string; levelId: string; kind: "Door" | "Window"; count: number; sampleId: string }>();
  for (const o of p.openings) {
    if (o.kind === "void") continue; // Apertures are already cut from wall geometry; never invent a fixture.
    const w = wallsById.get(o.wallId);
    if (!w) continue;
    owner = { id: o.id, kind: "opening" };
    const y = (levelById.get(w.levelId)?.elevation ?? lowest) + o.sill, d = unit(w.a, w.b), t = wallThickness(w),
      a = add(w.a, mul(d, o.offset - o.width / 2)), b = add(a, mul(d, o.width)),
      jamb = Math.min(40, o.width / 2), head = Math.min(40, o.height), kind = o.kind === "door" ? "Door" : "Window",
      oType = effectiveOpeningType(o), glazed = isOpeningGlazed(o), panels = effectivePanelCount(o);
    const frameMat = frameMaterialKeyForFinish(o.frameFinish ?? null);
    const leafMat = glazed ? glassMaterialKeyForStyle(o.glassStyle ?? null) : "leaf";
    let frame: Mesh;
    let leaf: Mesh;
    if (batchOpenings) {
      const fKey = `${w.levelId}/${o.kind}/${frameMat}`;
      let fBatch = openingBatches.get(fKey);
      if (!fBatch) openingBatches.set(fKey, (fBatch = { mesh: { positions: [], indices: [] }, category: o.kind, material: frameMat, levelId: w.levelId, kind, count: 0, sampleId: o.id }));
      fBatch.count += 1;
      frame = fBatch.mesh;
      const lKey = `${w.levelId}/${o.kind}/${leafMat}`;
      let lBatch = openingBatches.get(lKey);
      if (!lBatch) openingBatches.set(lKey, (lBatch = { mesh: { positions: [], indices: [] }, category: o.kind, material: leafMat, levelId: w.levelId, kind, count: 0, sampleId: o.id }));
      lBatch.count += 1;
      leaf = lBatch.mesh;
    } else {
      frame = { positions: [], indices: [] };
      leaf = { positions: [], indices: [] };
    }
    const revealDepth = Math.max(t + 36, 170);
    beam(frame, a, add(a, mul(d, jamb)), y, o.height, revealDepth);
    beam(frame, add(b, mul(d, -jamb)), b, y, o.height, revealDepth);
    beam(frame, a, b, y + o.height - head, head, revealDepth);
    if (oType === "cased-opening") {
      // Cased opening has jambs and head only — open walk-through void
    } else if (o.kind === "window" || glazed) {
      if (o.kind === "window") beam(frame, a, b, y, head, revealDepth + 28);
      const count = Math.max(1, panels);
      const innerH = o.height - (o.kind === "window" ? head * 2 : head + 10);
      const innerY = y + (o.kind === "window" ? head : 10);
      const wallNormal: Point = [-d[1], d[0]];
      // Recess glazing & inner sash rails inside the deep frame reveal so sunlight casts real shadow pockets
      const recessShift = mul(wallNormal, -Math.min(34, revealDepth * 0.18));
      const innerA = add(add(a, mul(d, jamb)), recessShift);
      const innerB = add(add(b, mul(d, -jamb)), recessShift);
      for (let k = 1; k < count; k++) {
        const mull = add(add(a, mul(d, (o.width * k) / count)), mul(wallNormal, -Math.min(20, revealDepth * 0.11)));
        beam(frame, add(mull, mul(d, -22)), add(mull, mul(d, 22)), innerY, innerH, Math.min(68, revealDepth * 0.62));
      }
      // Subtle recessed inner horizontal sash rails (top + bottom) for realistic architectural double-track window profile
      if (innerH > 260) {
        beam(frame, innerA, innerB, innerY, 24, 48);
        beam(frame, innerA, innerB, innerY + innerH - 24, 24, 48);
      }
      beam(leaf, innerA, innerB, innerY, innerH, 14);
    } else {
      const wallNormal: Point = [-d[1], d[0]];
      const recessShift = mul(wallNormal, -Math.min(24, revealDepth * 0.12));
      beam(leaf, add(add(a, mul(d, jamb)), recessShift), add(add(b, mul(d, -jamb)), recessShift), y + 5, o.height - 45, 42);
    }
    if (!batchOpenings) {
      const level = levelOf(w.levelId);
      part(`${o.id}-frame`, o.kind, `${kind} ${o.tag} frame`, frameMat, w.levelId, level, frame, `Authored ${o.kind} ${o.width} × ${o.height} mm in ${w.name}; nominal 40 mm recessed frame${o.frameFinish ? ` (${o.frameFinish})` : ""}.`);
      if (leaf.indices.length >= 3) {
        part(o.id, o.kind, `${kind} ${o.tag}`, leafMat, w.levelId, level, leaf,
          glazed ? `Glazed ${oType} (${panels}-panel)${o.glassStyle ? ` · ${o.glassStyle}` : ""} nominal glazing panel.` : `Nominal 40 mm leaf (${oType}).`);
      }
      // Slice 9: Exterior vertical architectural privacy batten screen slats + top/bottom head channels
      if (o.privacyScreen && o.privacyScreen !== "none") {
        const screenMesh: Mesh = { positions: [], indices: [] };
        const normal: Point = [-d[1], d[0]];
        const offsetOut = revealDepth / 2 + 45;
        const battenSpacing = 85;
        const battenWidth = 26;
        const battenCount = Math.max(2, Math.floor((o.width - 70) / battenSpacing));
        const startOffset = (o.width - (battenCount - 1) * battenSpacing) / 2;
        const screenA = add(a, mul(normal, offsetOut));
        const screenB = add(b, mul(normal, offsetOut));
        // Top & bottom architectural framing channels for crisp boxed batten pods
        beam(screenMesh, screenA, screenB, y + 12, 32, 64);
        beam(screenMesh, screenA, screenB, y + Math.max(44, o.height - 44), 32, 64);
        for (let bi = 0; bi < battenCount; bi++) {
          const centerAlong = startOffset + bi * battenSpacing;
          const pCenter = add(add(a, mul(d, centerAlong)), mul(normal, offsetOut));
          beam(
            screenMesh,
            add(pCenter, mul(d, -battenWidth / 2)),
            add(pCenter, mul(d, battenWidth / 2)),
            y + 38,
            Math.max(80, o.height - 76),
            56,
          );
        }
        const battenMat = o.privacyScreen === "vertical-timber-battens" ? "batten-timber" : "batten-black";
        part(
          `${o.id}-screen`,
          o.kind,
          `${kind} ${o.tag} privacy battens`,
          battenMat,
          w.levelId,
          level,
          screenMesh,
          `Exterior architectural vertical privacy batten screen (${battenCount} slats @ ${battenSpacing} mm cts).`,
        );
      }
    }
  }
  for (const [oKey, batch] of openingBatches) {
    owner = { id: batch.sampleId, kind: "opening" };
    const levelName = levelById.get(batch.levelId)?.name ?? "Level";
    const partKind = batch.material === "frame" ? "frames" : batch.material === "glass" ? "glazing" : "leaves";
    part(
      `openings-${oKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`,
      batch.category,
      `${levelName} ${batch.kind.toLowerCase()} ${partKind} (${batch.count})`,
      batch.material,
      batch.levelId,
      levelOf(batch.levelId),
      batch.mesh,
      `${batch.count} authored ${batch.kind.toLowerCase()} ${partKind} batched for large-building performance.`,
    );
  }
  // CR-07: Skylights / Roof Windows / Louvred Sunroofs in Designed Model
  for (const sk of p.skylights ?? []) {
    const levelElev = levelById.get(sk.levelId)?.elevation ?? lowest;
    const ang = ((sk.angleDeg ?? 0) * Math.PI) / 180;
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    const hw = sk.width / 2, hl = sk.length / 2;
    const corners: Point[] = [
      [sk.center[0] - dx * hw - nx * hl, sk.center[1] - dy * hw - ny * hl],
      [sk.center[0] + dx * hw - nx * hl, sk.center[1] + dy * hw - ny * hl],
      [sk.center[0] + dx * hw + nx * hl, sk.center[1] + dy * hw + ny * hl],
      [sk.center[0] - dx * hw + nx * hl, sk.center[1] - dy * hw + ny * hl],
    ];
    const zCorner = (pt: Point) => (levelElev + (roofElevationAt(p, sk.levelId, pt, 200) ?? (levelById.get(sk.levelId)?.height ?? 2700)) + 35) * MM;
    const glassMesh: Mesh = { positions: [], indices: [] };
    face(glassMesh, corners.map((pt) => [pt[0] * MM, zCorner(pt), pt[1] * MM]));
    part(`skylight-${sk.id}`, "window", `Skylight ${sk.tag}`, sk.kind === "sunroof-louvre" ? "frame" : "glass", sk.levelId, "roof", glassMesh, `Roof-hosted ${sk.kind} (${sk.width} × ${sk.length} mm).`);
  }
  // CR-10: Stairs (including fire-isolated concrete stair cores), Elevators/Lifts, Columns, Beams, Balustrades in Designed Model
  for (const st of p.stairs ?? []) {
    const levelElev = levelById.get(st.levelId)?.elevation ?? lowest;
    const levelHeight = levelById.get(st.levelId)?.height ?? 3000;
    const metrics = stairMetrics(st);
    const fireIso = isFireIsolatedStair(st);
    const stairMesh: Mesh = { positions: [], indices: [] };
    for (const step of stairSteps(st, levelElev)) {
      extrude(stairMesh, [step.ring], step.bottom, step.top);
    }
    part(
      `stair-${st.id}`,
      "slab",
      st.name,
      fireIso ? "concrete" : "timber",
      st.levelId,
      levelOf(st.levelId),
      stairMesh,
      `${fireIso ? `Fire-isolated escape stair (FRL ${st.fireRating ?? "120/120/120"}) · ` : ""}${metrics.riserCount} risers @ ${metrics.riserHeightMm} mm, going ${metrics.goingMm} mm.`,
    );
    if (fireIso) {
      const fp = stairFootprint(st);
      const { doorSide, doorWidthMm, doorCenterOffsetMm, encT } = fireStairDoorConfig(st);
      const encMesh: Mesh = { positions: [], indices: [] };
      for (const ring of shaftWallRings(fp, encT, doorSide, doorWidthMm, doorCenterOffsetMm)) {
        extrude(encMesh, [ring], levelElev, levelElev + Math.max(st.riseMm, levelHeight));
      }
      // Door lintel header above 2100 mm fire door
      const door = shaftDoorOpening(fp, doorSide, doorWidthMm, doorCenterOffsetMm, encT);
      const lintelH = Math.max(0, Math.max(st.riseMm, levelHeight) - 2100);
      if (lintelH > 40) {
        const inward = mul(door.outward, -encT);
        extrude(encMesh, [[door.a, door.b, add(door.b, inward), add(door.a, inward)]], levelElev + 2100, levelElev + 2100 + lintelH);
      }
      part(`stair-core-${st.id}`, "wall", `${st.name} fire shaft`, "concrete", st.levelId, levelOf(st.levelId), encMesh, `Fire-isolated stair enclosure (${encT} mm concrete, FRL ${st.fireRating ?? "120/120/120"}).`);
      const doorMesh: Mesh = { positions: [], indices: [] };
      const leafIn = mul(door.outward, -50);
      extrude(doorMesh, [[door.a, door.b, add(door.b, leafIn), add(door.a, leafIn)]], levelElev, levelElev + 2100);
      part(`stair-door-${st.id}`, "door", `${st.name} fire door`, "steel", st.levelId, levelOf(st.levelId), doorMesh, `Self-closing fire exit door (${doorWidthMm}×2100 mm).`);
    }
  }
  for (const el of p.elevators ?? []) {
    const ext = elevatorVerticalExtent(p, el);
    if (!ext.servedLevels.length) continue;
    const outer = elevatorFootprint(el, 0);
    const wallT = el.wallThicknessMm ?? 200;
    const inner = elevatorFootprint(el, wallT);
    const doorSide = el.doorSide ?? "south";
    const doorW = el.doorWidthMm ?? 1100;
    const doorH = el.doorHeightMm ?? 2100;
    const door = shaftDoorOpening(outer, doorSide, doorW);
    const shaftMesh: Mesh = { positions: [], indices: [] };
    const doorMesh: Mesh = { positions: [], indices: [] };
    // Pit walls & pit floor below lowest served level
    if (ext.pitBottomMm < ext.baseElevMm) {
      for (const ring of shaftWallRings(outer, wallT)) extrude(shaftMesh, [ring], ext.pitBottomMm, ext.baseElevMm);
      extrude(shaftMesh, [outer], ext.pitBottomMm - 250, ext.pitBottomMm);
    }
    // Per-storey shaft walls with landing doors + lintels
    for (const lv of ext.servedLevels) {
      const lvTop = lv.elevation + lv.height;
      for (const ring of shaftWallRings(outer, wallT, doorSide, doorW)) {
        extrude(shaftMesh, [ring], lv.elevation, lvTop);
      }
      if (lvTop > lv.elevation + doorH + 40) {
        const inward = mul(door.outward, -wallT);
        extrude(shaftMesh, [[door.a, door.b, add(door.b, inward), add(door.a, inward)]], lv.elevation + doorH, lvTop);
      }
      const leafIn = mul(door.outward, -55);
      extrude(doorMesh, [[door.a, door.b, add(door.b, leafIn), add(door.a, leafIn)]], lv.elevation, lv.elevation + Math.min(doorH, lv.height));
    }
    // Rooftop lift overrun / machine room + cap slab above top storey
    if (ext.overrunTopMm > ext.shaftRoofMm) {
      for (const ring of shaftWallRings(outer, wallT)) extrude(shaftMesh, [ring], ext.shaftRoofMm, ext.overrunTopMm);
      extrude(shaftMesh, [outer], ext.overrunTopMm, ext.overrunTopMm + 250);
    }
    part(
      `elevator-shaft-${el.id}`,
      "wall",
      `${el.tag} ${el.name} shaft`,
      "concrete",
      el.levelId,
      levelOf(el.levelId),
      shaftMesh,
      `${el.kind} elevator shaft (${el.shaftWidthMm}×${el.shaftDepthMm} mm, ${ext.servedLevels.length} storeys, overrun ${el.overrunMm ?? 3800} mm, FRL ${el.fireRating ?? "120/120/120"}).`,
    );
    part(
      `elevator-doors-${el.id}`,
      "door",
      `${el.tag} landing doors`,
      "steel",
      el.levelId,
      levelOf(el.levelId),
      doorMesh,
      `${ext.servedLevels.length} bi-parting stainless elevator landing doors (${doorW}×${doorH} mm).`,
    );
    // Internal lift cab parked at carLevelIndex (default base level)
    const carLevel = ext.servedLevels[Math.min(el.carLevelIndex ?? 0, ext.servedLevels.length - 1)] ?? ext.servedLevels[0]!;
    const cabMesh: Mesh = { positions: [], indices: [] };
    const cabFootprint = elevatorFootprint(el, wallT + 120);
    extrude(cabMesh, [cabFootprint], carLevel.elevation + 20, carLevel.elevation + Math.min(2400, carLevel.height - 200));
    part(`elevator-cab-${el.id}`, "fixture", `${el.tag} lift car`, "steel", carLevel.id, levelOf(carLevel.id), cabMesh, `Elevator car inside ${el.tag} (${el.kind}).`);
  }
  const colBatches = new Map<string, { mesh: Mesh; levelId: string; material: string; count: number; sampleName: string }>();
  for (const col of p.columns ?? []) {
    const levelElev = levelById.get(col.levelId)?.elevation ?? lowest;
    const hw = col.widthMm / 2, hd = col.depthMm / 2;
    const colMat = col.shape.startsWith("steel") ? "steel" : surfaceMaterialKey(col.material);
    const ring: Point[] = col.shape === "round"
      ? Array.from({ length: 16 }, (_, k) => {
          const theta = (k / 16) * Math.PI * 2;
          return [col.center[0] + Math.cos(theta) * hw, col.center[1] + Math.sin(theta) * hw] as Point;
        })
      : [
          [col.center[0] - hw, col.center[1] - hd],
          [col.center[0] + hw, col.center[1] - hd],
          [col.center[0] + hw, col.center[1] + hd],
          [col.center[0] - hw, col.center[1] + hd],
        ];
    if (batchByLevel) {
      const bKey = `${col.levelId}/${colMat}`;
      let batch = colBatches.get(bKey);
      if (!batch) colBatches.set(bKey, (batch = { mesh: { positions: [], indices: [] }, levelId: col.levelId, material: colMat, count: 0, sampleName: col.name }));
      extrude(batch.mesh, [ring], levelElev, levelElev + col.heightMm);
      batch.count += 1;
    } else {
      const colMesh: Mesh = { positions: [], indices: [] };
      extrude(colMesh, [ring], levelElev, levelElev + col.heightMm);
      part(`column-${col.id}`, "column", col.name, colMat, col.levelId, levelOf(col.levelId), colMesh, `Column ${col.widthMm}×${col.depthMm}×${col.heightMm} mm (${col.shape}).`);
    }
  }
  for (const [bKey, batch] of colBatches) {
    part(`columns-${bKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`, "column", `${levelById.get(batch.levelId)?.name ?? "Level"} columns (${batch.count})`, batch.material, batch.levelId, levelOf(batch.levelId), batch.mesh, `${batch.count} authored columns.`);
  }
  const beamBatches = new Map<string, { mesh: Mesh; levelId: string; material: string; count: number }>();
  for (const bm of p.beams ?? []) {
    const levelElev = (levelById.get(bm.levelId)?.elevation ?? lowest) + bm.elevationMm;
    const bmMat = /steel|ub|uc|pfc|shs|rhs/i.test(bm.material) ? "steel" : surfaceMaterialKey(bm.material);
    if (batchByLevel) {
      const bKey = `${bm.levelId}/${bmMat}`;
      let batch = beamBatches.get(bKey);
      if (!batch) beamBatches.set(bKey, (batch = { mesh: { positions: [], indices: [] }, levelId: bm.levelId, material: bmMat, count: 0 }));
      beam(batch.mesh, bm.a, bm.b, levelElev, bm.depthMm, bm.widthMm);
      batch.count += 1;
    } else {
      const bmMesh: Mesh = { positions: [], indices: [] };
      beam(bmMesh, bm.a, bm.b, levelElev, bm.depthMm, bm.widthMm);
      part(`beam-${bm.id}`, "wall", bm.name, bmMat, bm.levelId, levelOf(bm.levelId), bmMesh, `Beam ${bm.widthMm}×${bm.depthMm} mm.`);
    }
  }
  for (const [bKey, batch] of beamBatches) {
    part(`beams-${bKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`, "wall", `${levelById.get(batch.levelId)?.name ?? "Level"} beams (${batch.count})`, batch.material, batch.levelId, levelOf(batch.levelId), batch.mesh, `${batch.count} authored beams.`);
  }
  for (const bal of p.balustrades ?? []) {
    const levelElev = (levelById.get(bal.levelId)?.elevation ?? lowest) + (bal.offsetMm ?? 0);
    const balLen = distance(bal.a, bal.b);
    if (balLen < 20) continue;
    const balDir = unit(bal.a, bal.b);
    if (bal.style === "glass") {
      const balMesh: Mesh = { positions: [], indices: [] };
      beam(balMesh, bal.a, bal.b, levelElev + 20, Math.max(100, bal.heightMm - 50), 16);
      part(`balustrade-${bal.id}`, "window", bal.name, "glass", bal.levelId, levelOf(bal.levelId), balMesh, `${bal.style} balustrade ${bal.heightMm} mm high.`);
      const railMesh: Mesh = { positions: [], indices: [] };
      beam(railMesh, bal.a, bal.b, levelElev + Math.max(60, bal.heightMm - 32), 32, 34);
      beam(railMesh, bal.a, bal.b, levelElev, 22, 36);
      part(`balustrade-${bal.id}-rail`, "trim", `${bal.name} handrail`, "frame", bal.levelId, levelOf(bal.levelId), railMesh, `Glass balustrade capping rail.`);
    } else {
      // Architectural slender vertical steel bar balustrade (top rail, bottom rail, end posts & 110 mm picket centres)
      const balMesh: Mesh = { positions: [], indices: [] };
      const topH = Math.max(80, bal.heightMm);
      beam(balMesh, bal.a, bal.b, levelElev + topH - 34, 34, 38);
      beam(balMesh, bal.a, bal.b, levelElev + 42, 24, 28);
      const spacing = 110;
      const picketCount = Math.max(2, Math.floor(balLen / spacing) + 1);
      for (let pi = 0; pi < picketCount; pi++) {
        const isEnd = pi === 0 || pi === picketCount - 1;
        const halfW = isEnd ? 16 : 8;
        const thick = isEnd ? 32 : 16;
        const pos = Math.min(balLen - halfW, Math.max(halfW, (balLen * pi) / (picketCount - 1)));
        const p0 = add(bal.a, mul(balDir, pos - halfW));
        const p1 = add(bal.a, mul(balDir, pos + halfW));
        const pBot = isEnd ? levelElev : levelElev + 54;
        const pHt = isEnd ? topH - 16 : Math.max(40, topH - 80);
        beam(balMesh, p0, p1, pBot, pHt, thick);
      }
      part(`balustrade-${bal.id}`, "window", bal.name, "frame", bal.levelId, levelOf(bal.levelId), balMesh, `${bal.style} vertical-bar balustrade ${bal.heightMm} mm high (${picketCount} pickets @ ~${spacing} mm cts).`);
    }
  }
  // S2: Building service points in Rich 3D viewer (SourceBuildingViewer)
  for (const sp of p.servicePoints ?? []) {
    const r = resolveServicePoint(p, sp);
    const spMesh: Mesh = { positions: [], indices: [] };
    if (sp.type === "downpipe" || sp.type === "hot-water-unit" || sp.type === "garden-tap") {
      const segs = 12;
      const rad = Math.max(35, r.widthMm / 2);
      const ring: Point[] = Array.from({ length: segs }, (_, k) => {
        const a = (k / segs) * Math.PI * 2;
        return [r.position[0] + Math.cos(a) * rad, r.position[1] + Math.sin(a) * rad] as Point;
      });
      extrude(spMesh, [ring], r.baseZMm, r.baseZMm + r.meshHeightMm);
    } else {
      const hw = r.widthMm / 2;
      const hd = r.depthMm / 2;
      const [tx, ty] = r.tangent;
      const [nx, ny] = r.normal;
      const [cx, cy] = r.position;
      const ring: Point[] = [
        [cx - tx * hw - nx * hd, cy - ty * hw - ny * hd],
        [cx + tx * hw - nx * hd, cy + ty * hw - ny * hd],
        [cx + tx * hw + nx * hd, cy + ty * hw + ny * hd],
        [cx - tx * hw + nx * hd, cy - ty * hw + ny * hd],
      ];
      extrude(spMesh, [ring], r.baseZMm, r.baseZMm + r.meshHeightMm);
    }
    const matKey = sp.type === "downpipe" || sp.type === "stormwater-outlet" ? "gutter" : "steel";
    const detail = sp.type === "downpipe"
      ? `${sp.name} (${sp.tag}) · ${r.downpipeLengthM.toFixed(2)} m drop · ${sp.sizeSpec || r.meta.defaultSizeSpec}`
      : `${sp.name} (${sp.tag}) · ${sp.sizeSpec || r.meta.defaultSizeSpec}`;
    part(`service-${sp.id}`, "fixture", `${sp.name} (${sp.tag})`, matKey, sp.levelId, levelOf(sp.levelId), spMesh, detail);
  }
  // S4: Structural footings/piers & roof trusses in Rich 3D viewer
  for (const ft of p.footings ?? []) {
    const lvElev = levelById.get(ft.levelId)?.elevation ?? lowest;
    const topZ = lvElev - 100;
    const ftMesh: Mesh = { positions: [], indices: [] };
    if ((ft.kind === "strip-footing" || ft.kind === "edge-beam") && ft.a && ft.b) {
      const dx = ft.b[0] - ft.a[0], dy = ft.b[1] - ft.a[1];
      const len = Math.hypot(dx, dy);
      if (len >= 100) {
        const nx = (-dy / len) * (ft.widthMm / 2);
        const ny = (dx / len) * (ft.widthMm / 2);
        const ring: Point[] = [
          [ft.a[0] + nx, ft.a[1] + ny],
          [ft.b[0] + nx, ft.b[1] + ny],
          [ft.b[0] - nx, ft.b[1] - ny],
          [ft.a[0] - nx, ft.a[1] - ny],
        ];
        extrude(ftMesh, [ring], topZ - ft.heightMm, topZ);
      }
    } else if (ft.center) {
      const [cx, cy] = ft.center;
      if (ft.shape === "round" || ft.kind === "pier-footing") {
        const rad = ft.widthMm / 2;
        const ring: Point[] = Array.from({ length: 12 }, (_, k) => {
          const a = (k / 12) * Math.PI * 2;
          return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad] as Point;
        });
        extrude(ftMesh, [ring], topZ - ft.heightMm, topZ);
      } else {
        const hw = ft.widthMm / 2, hd = ft.depthMm / 2;
        const ring: Point[] = [[cx - hw, cy - hd], [cx + hw, cy - hd], [cx + hw, cy + hd], [cx - hw, cy + hd]];
        extrude(ftMesh, [ring], topZ - ft.heightMm, topZ);
      }
    }
    if (ftMesh.positions.length > 0) {
      part(`footing-${ft.id}`, "slab", `${ft.name} (${ft.tag})`, "concrete", ft.levelId, levelOf(ft.levelId), ftMesh, `${ft.kind} · ${ft.widthMm}×${ft.heightMm} mm · ${ft.concreteGrade ?? "N25"}`);
    }
  }
  for (const tr of p.trusses ?? []) {
    const lvElev = levelById.get(tr.levelId)?.elevation ?? lowest;
    const baseZ = lvElev + tr.elevationMm;
    const dx = tr.b[0] - tr.a[0], dy = tr.b[1] - tr.a[1];
    const len = Math.hypot(dx, dy);
    if (len < 300) continue;
    const nx = (-dy / len) * 22.5;
    const ny = (dx / len) * 22.5;
    const chordRing: Point[] = [
      [tr.a[0] + nx, tr.a[1] + ny],
      [tr.b[0] + nx, tr.b[1] + ny],
      [tr.b[0] - nx, tr.b[1] - ny],
      [tr.a[0] - nx, tr.a[1] - ny],
    ];
    const trMesh: Mesh = { positions: [], indices: [] };
    // The chord is kept under the roof covering along its whole length: its ends sit on the wall line, where the roof is lowest.
    const chordTop = lvElev + trussChordTopMm(p, tr);
    extrude(trMesh, [chordRing], chordTop - TRUSS_CHORD_DEPTH_MM, chordTop);
    part(`truss-${tr.id}`, "column", `${tr.name} (${tr.tag})`, "timber", tr.levelId, "roof", trMesh, `${tr.kind} roof truss · span ${(len / 1000).toFixed(2)} m · ${tr.pitchDeg}° @ ${tr.spacingMm} mm crs`);
  }
  let roofFaceCount = 0;
  for (const r of p.roofs) {
    owner = { id: r.id, kind: "roof" };
    const y = (levelById.get(r.levelId)?.elevation ?? lowest) + r.offset + roofCoveringLiftMm(p, r), m: Mesh = { positions: [], indices: [] }, faces = roofFaces(r), surf = roofSurface(r);
    for (const f of faces) face(m, f.points.map(([x, z], i) => [x * MM, (y + f.heights[i]) * MM, z * MM]));
    roofFaceCount += faces.length;
    part(`roof-${r.id}`, "roof", r.name, "roof", r.levelId, "roof", m, `Authored roof over ${faces.length} pitched face(s) — ${surf.slopedAreaM2.toFixed(2)} m² sloped (${surf.projectedAreaM2.toFixed(2)} m² plan); covering build-up unspecified.`);
    const trims = { fascia: { positions: [], indices: [] } as Mesh, gutter: { positions: [], indices: [] } as Mesh };
    for (const trim of roofTrims(r)) {
      const corners = trim.faces.flat(), centre = corners.reduce((s, c) => [s[0] + c[0], s[1] + c[1], s[2] + c[2]], [0, 0, 0]).map((v) => (v / corners.length) * MM) as [number, number, number];
      centre[1] += y * MM;
      for (const quad of trim.faces) face(trims[trim.kind], quad.map(([x, h, z]) => [x * MM, (y + h) * MM, z * MM]), centre);
    }
    part(`roof-${r.id}-fascia`, "roof-trim", `${r.name} fascia`, "fascia", r.levelId, "roof", trims.fascia, `Authored fascia profile ${r.fasciaHeight} × ${r.fasciaThickness} mm.`);
    part(`roof-${r.id}-gutter`, "roof-trim", `${r.name} gutter`, "gutter", r.levelId, "roof", trims.gutter, `Authored gutter profile ${r.gutterWidth} × ${r.gutterDepth} mm.`);
  }
  const activeStudy = options?.serviceStudy && serviceStudyCurrent(options.serviceStudy, p) ? options.serviceStudy : null;
  if (activeStudy) {
    const legs = serviceLegs(activeStudy, p.levels, "all");
    const byColour = new Map<string, { tradeKey: string; label: string; mesh: Mesh; count: number }>();
    const colourToTrade: Record<string, { key: string; label: string }> = {
      [serviceColours.hvac]: { key: "mep-hvac", label: "Coordinated HVAC ducts" },
      [serviceColours.plumbing]: { key: "mep-plumbing", label: "Coordinated plumbing pipes" },
      [serviceColours.electrical]: { key: "mep-electrical", label: "Coordinated electrical trays" },
      [serviceColours.fire]: { key: "mep-fire", label: "Coordinated fire sprinkler mains" },
    };
    const baseLevelId = levels[0]!.id;
    for (const leg of legs) {
      const meta = colourToTrade[leg.colour] ?? { key: "mep-hvac", label: "Coordinated MEP services" };
      let bucket = byColour.get(meta.key);
      if (!bucket) byColour.set(meta.key, (bucket = { tradeKey: meta.key, label: meta.label, mesh: { positions: [], indices: [] }, count: 0 }));
      const cxMm = leg.centre[0] * 1000, cyMm = leg.centre[2] * 1000, czMm = leg.centre[1] * 1000;
      const hxMm = Math.max(25, (leg.size[0] * 1000) / 2), hyMm = Math.max(25, (leg.size[2] * 1000) / 2), hzMm = Math.max(25, (leg.size[1] * 1000) / 2);
      extrude(bucket.mesh, [[[cxMm - hxMm, cyMm - hyMm], [cxMm + hxMm, cyMm - hyMm], [cxMm + hxMm, cyMm + hyMm], [cxMm - hxMm, cyMm + hyMm]]], czMm - hzMm, czMm + hzMm);
      bucket.count += 1;
    }
    owner = null;
    for (const bucket of byColour.values()) {
      part(`mep-${bucket.tradeKey}`, "fixture", `${bucket.label} (${bucket.count} runs)`, bucket.tradeKey, baseLevelId, "ground", bucket.mesh, `Persisted A* MEP coordination routes (${activeStudy.routes.length} total routes across ${activeStudy.schema === "xray.service-batch-study/v1" ? `${activeStudy.zoneCount} storey zones` : "1 zone"}).`);
    }
  }
  if (!objects.length) throw Error("The design produced no solid geometry to show in Model.");
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const object of objects)
    for (let i = 0; i < object.positions.length; i++) {
      const axis = i % 3, value = object.positions[i];
      if (value < min[axis]) min[axis] = value;
      if (value > max[axis]) max[axis] = value;
    }
  for (const level of levels) {
    min[1] = Math.min(min[1], level.elevation * MM);
    max[1] = Math.max(max[1], level.elevation * MM);
  }
  const bounds = { min: [0, 0, 0] as [number, number, number], max: [0, 0, 0] as [number, number, number] };
  for (const axis of [0, 1, 2]) {
    const pad = Math.max(0.5, (1 - (max[axis] - min[axis])) / 2);
    bounds.min[axis] = round(min[axis] - pad);
    bounds.max[axis] = round(max[axis] + pad);
  }
  const elevations = [...new Set(levels.map((level) => level.elevation))],
    floorElevations = elevations.length > 1 ? { ground: round(elevations[0] * MM), upper: round(elevations[1] * MM) } : undefined;
  const scene = {
    schema: "xray.source-building/v1",
    source: { name: DESIGNED_SOURCE_NAME, sha256: sha256Hex(`xray.designed/${p.id}/${p.revision}`), pageCount: 1, title: p.name.slice(0, 300) },
    units: "m",
    coordinateSystem: "Designed project metres, Y up, origin at project origin.",
    presentation: { cameraDirection: [0.85, 0.85, 1.15], edgeOpacity: 0.55 },
    bounds,
    ...(floorElevations ? { floorElevations } : {}),
    ...(storeys ? { storeys } : {}),
    materials: DESIGNED_MATERIALS,
    objects,
    assumptions: [
      "Designed geometry authored in the X-Ray Architectural workspace; there is no source drawing and nothing here is measured from one.",
      "Every part is labelled inferred: wall assemblies, openings, slabs and roof profiles are the authored nominal dimensions, not surveyed, verified or certified.",
      "Materials are display colours for the hatch of each authored layer, not supplier specifications; glass, reinforcement and finishes are unspecified.",
      `Levels follow the design: ${levels.slice(0, 20).map((level) => `${level.name} at ${round(level.elevation * MM)} m`).join("; ")}${levels.length > 20 ? "; …" : ""}.`,
    ],
    sourceSheets: [{ page: 1, title: DESIGNED_SCENE_TITLE, image: `/models/${DESIGNED_SCENE_ID}/source-page-1.png`, width: SHEET_WIDTH, height: SHEET_HEIGHT, role: "designed" }],
    summary: {
      floors: p.levels.length, wallRuns: p.walls.length, openings: p.openings.filter(o => o.kind !== "void").length, roofFaces: roofFaceCount, objects: objects.length,
      ...(p.openings.some(o => o.kind === "void") ? { apertures: p.openings.filter(o => o.kind === "void").length } : {}),
      visibleNamedRooms: p.roomTags.length, method: "Designed geometry from the Architectural workspace.", status: "designed",
    },
  };
  const parsed = parseSourceBuilding(scene);
  registerDesignedFacets(parsed.source.sha256, designedPartFacets(p, owners));
  return parsed;
}
