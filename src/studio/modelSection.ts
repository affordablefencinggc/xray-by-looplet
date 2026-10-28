import * as THREE from "three";

export type SectionVector = readonly [number, number, number];
export type ModelBounds = Readonly<{ min: SectionVector; max: SectionVector }>;
export type ModelSectionPlane = Readonly<{ normal: SectionVector; constant: number }>;
export type ModelSection = Readonly<{
  box: Readonly<{ enabled: boolean; min: SectionVector; max: SectionVector }>;
  plane: Readonly<{ enabled: boolean; axis: "x" | "y" | "z"; offset: number; keep: "positive" | "negative" }>;
}>;
export type SectionCapSurface = Readonly<{ planeIndex: number; positions: number[]; indices: number[] }>;
export type SectionStorage = Pick<Storage, "getItem" | "setItem">;
export const MODEL_SECTION_STORAGE_KEY = "xray.model-section/v1:";

const finiteVector = (value: unknown): value is SectionVector => Array.isArray(value) && value.length === 3 && value.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate) && Math.abs(coordinate) <= 1e12);

function assertBounds(value: unknown): asserts value is ModelBounds {
  if (!value || typeof value !== "object") throw Error("Invalid model section bounds");
  const bounds = value as ModelBounds;
  if (!finiteVector(bounds.min) || !finiteVector(bounds.max) || bounds.min.some((minimum, axis) => minimum >= bounds.max[axis]!)) throw Error("Invalid model section bounds");
}

export function createModelSection(bounds: ModelBounds): ModelSection {
  assertBounds(bounds);
  return Object.freeze({
    box: Object.freeze({ enabled: false, min: Object.freeze([...bounds.min]) as unknown as SectionVector, max: Object.freeze([...bounds.max]) as unknown as SectionVector }),
    plane: Object.freeze({ enabled: false, axis: "y" as const, offset: (bounds.min[1] + bounds.max[1]) / 2, keep: "positive" as const }),
  });
}

/** Replace the v3/v4 migration placeholder with this viewer's actual model bounds. */
export function sectionForModelBounds(value: ModelSection, bounds: ModelBounds): ModelSection {
  const section = normaliseModelSection(value);
  const placeholder = !section.box.enabled && !section.plane.enabled &&
    section.box.min.every((coordinate) => coordinate === 0) && section.box.max.every((coordinate) => coordinate === 1);
  return placeholder ? createModelSection(bounds) : section;
}

export function normaliseModelSection(value: unknown): ModelSection {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid model section");
  const raw = value as { box?: { enabled?: unknown; min?: unknown; max?: unknown }; plane?: { enabled?: unknown; axis?: unknown; offset?: unknown; keep?: unknown } };
  const box = raw.box, plane = raw.plane;
  if (!box || typeof box.enabled !== "boolean") throw Error("Invalid model section bounds");
  const minimums = box.min, maximums = box.max;
  if (!finiteVector(minimums) || !finiteVector(maximums) || minimums.some((minimum, axis) => minimum >= maximums[axis]!)) throw Error("Invalid model section bounds");
  if (!plane || typeof plane.enabled !== "boolean" || !["x", "y", "z"].includes(String(plane.axis)) || typeof plane.offset !== "number" || !Number.isFinite(plane.offset) || Math.abs(plane.offset) > 1e12 || !["positive", "negative"].includes(String(plane.keep))) throw Error("Invalid model section plane");
  return Object.freeze({
    box: Object.freeze({ enabled: box.enabled, min: Object.freeze([...minimums]) as unknown as SectionVector, max: Object.freeze([...maximums]) as unknown as SectionVector }),
    plane: Object.freeze({ enabled: plane.enabled, axis: plane.axis as "x" | "y" | "z", offset: plane.offset, keep: plane.keep as "positive" | "negative" }),
  });
}

/** Three.js clipping keeps the positive side of each plane. Box faces therefore point into the box. */
export function modelSectionPlanes(section: ModelSection): ModelSectionPlane[] {
  const planes: ModelSectionPlane[] = [];
  if (section.box.enabled) for (let axis = 0; axis < 3; axis++) {
    const minimumNormal = [0, 0, 0], maximumNormal = [0, 0, 0];
    minimumNormal[axis] = 1; maximumNormal[axis] = -1;
    const minimumConstant = -section.box.min[axis]!;
    planes.push({ normal: minimumNormal as unknown as SectionVector, constant: minimumConstant === 0 ? 0 : minimumConstant });
    planes.push({ normal: maximumNormal as unknown as SectionVector, constant: section.box.max[axis]! });
  }
  if (section.plane.enabled) {
    const normal = [0, 0, 0];
    normal["xyz".indexOf(section.plane.axis)] = section.plane.keep === "positive" ? 1 : -1;
    const constant = section.plane.keep === "positive" ? -section.plane.offset : section.plane.offset;
    planes.push({ normal: normal as unknown as SectionVector, constant: constant === 0 ? 0 : constant });
  }
  return planes;
}

type Point3 = [number, number, number];
const pointKey = (point: Point3, tolerance: number) => point.map((coordinate) => Math.round(coordinate / tolerance)).join(",");
const dot = (a: SectionVector, p: Point3) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
const distanceTo = (plane: ModelSectionPlane, point: Point3) => dot(plane.normal, point) + plane.constant;
const signedArea = (points: readonly THREE.Vector2[]) => points.reduce((sum, point, index) => {
  const next = points[(index + 1) % points.length]!;
  return sum + point.x * next.y - next.x * point.y;
}, 0) / 2;
function insidePolygon(point: THREE.Vector2, polygon: readonly THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Build closed cap surfaces for triangle meshes. Open or non-manifold cuts are omitted instead of filled by guess. */
export function sectionCapSurfaces(positions: readonly number[], indices: readonly number[], planes: readonly ModelSectionPlane[], tolerance = 1e-5): SectionCapSurface[] {
  if (!Number.isFinite(tolerance) || tolerance <= 0 || positions.length % 3 || indices.length % 3) return [];
  const extents = [0, 1, 2].map((axis) => {
    let minimum = Infinity, maximum = -Infinity;
    for (let offset = axis; offset < positions.length; offset += 3) {
      const value = positions[offset]!;
      if (!Number.isFinite(value)) continue;
      minimum = Math.min(minimum, value); maximum = Math.max(maximum, value);
    }
    return Number.isFinite(minimum) && Number.isFinite(maximum) ? maximum - minimum : 0;
  });
  const epsilon = Math.max(tolerance, Math.max(...extents) * 1e-7, 1e-7);
  const output: SectionCapSurface[] = [];
  for (let planeIndex = 0; planeIndex < planes.length; planeIndex++) {
    const plane = planes[planeIndex]!;
    const segments = new Map<string, [Point3, Point3]>();
    for (let offset = 0; offset < indices.length; offset += 3) {
      const triangle: Point3[] = [];
      let valid = true;
      for (let vertex = 0; vertex < 3; vertex++) {
        const index = indices[offset + vertex]!;
        if (!Number.isInteger(index) || index < 0 || index * 3 + 2 >= positions.length) { valid = false; break; }
        const point: Point3 = [positions[index * 3]!, positions[index * 3 + 1]!, positions[index * 3 + 2]!];
        if (!point.every(Number.isFinite)) { valid = false; break; }
        triangle.push(point);
      }
      if (!valid) continue;
      const distances = triangle.map((point) => distanceTo(plane, point));
      if (distances.every((distance) => Math.abs(distance) <= epsilon)) continue;
      const crossings: Point3[] = [];
      for (let edge = 0; edge < 3; edge++) {
        const a = triangle[edge]!, b = triangle[(edge + 1) % 3]!, da = distances[edge]!, db = distances[(edge + 1) % 3]!;
        const aOn = Math.abs(da) <= epsilon, bOn = Math.abs(db) <= epsilon;
        if (aOn && bOn) { crossings.push(a, b); continue; }
        if (aOn) crossings.push(a);
        else if (bOn) crossings.push(b);
        else if ((da < 0) !== (db < 0)) {
          const ratio = da / (da - db);
          crossings.push([a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio, a[2] + (b[2] - a[2]) * ratio]);
        }
      }
      const unique = new Map<string, Point3>();
      for (const point of crossings) unique.set(pointKey(point, epsilon), point);
      const points = [...unique.values()];
      if (points.length !== 2) continue;
      const first = pointKey(points[0]!, epsilon), second = pointKey(points[1]!, epsilon);
      if (first === second) continue;
      const key = first < second ? `${first}|${second}` : `${second}|${first}`;
      if (!segments.has(key)) segments.set(key, [points[0]!, points[1]!]);
    }
    const nodes = new Map<string, Point3>(), adjacency = new Map<string, Set<string>>();
    const connect = (a: Point3, b: Point3) => {
      const ka = pointKey(a, epsilon), kb = pointKey(b, epsilon);
      nodes.set(ka, a); nodes.set(kb, b);
      const aa = adjacency.get(ka) ?? new Set<string>(), bb = adjacency.get(kb) ?? new Set<string>();
      aa.add(kb); bb.add(ka); adjacency.set(ka, aa); adjacency.set(kb, bb);
    };
    for (const [a, b] of segments.values()) connect(a, b);
    const loops: Point3[][] = [], visited = new Set<string>();
    for (const [start, neighbours] of adjacency) {
      if (visited.has(start) || neighbours.size !== 2) continue;
      const loop: Point3[] = [], local = new Set<string>();
      let current = start, prior: string | null = null;
      while (!local.has(current)) {
        local.add(current); visited.add(current); loop.push(nodes.get(current)!);
        const neighbours = [...(adjacency.get(current) ?? [])];
        if (neighbours.length !== 2) break;
        const next = neighbours.find((key) => key !== prior);
        if (!next) break;
        prior = current; current = next;
      }
      if (current === start && loop.length >= 3) loops.push(loop);
    }
    if (!loops.length) continue;

    const normal = new THREE.Vector3(...plane.normal).normalize();
    const reference = Math.abs(normal.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = reference.clone().cross(normal).normalize(), v = normal.clone().cross(u).normalize();
    const projected = loops.map((loop) => loop.map((point) => new THREE.Vector2(u.dot(new THREE.Vector3(...point)), v.dot(new THREE.Vector3(...point)))));
    const areas = projected.map(signedArea);
    const parents = projected.map((polygon, index) => {
      const sample = polygon[0]!;
      let parent = -1, parentArea = Infinity;
      for (let candidate = 0; candidate < projected.length; candidate++) {
        if (candidate === index || Math.abs(areas[candidate]!) <= Math.abs(areas[index]!)) continue;
        if (Math.abs(areas[candidate]!) < parentArea && insidePolygon(sample, projected[candidate]!)) { parent = candidate; parentArea = Math.abs(areas[candidate]!); }
      }
      return parent;
    });
    const depth = (index: number) => { let value = 0, parent = parents[index]!; while (parent !== -1) { value++; parent = parents[parent]!; } return value; };
    const vertices: THREE.Vector2[] = [], vertexPoints: Point3[] = [], triangles: number[] = [];
    for (let outer = 0; outer < loops.length; outer++) {
      if (depth(outer) % 2) continue;
      const contour = [...projected[outer]!];
      if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
      const holes: THREE.Vector2[][] = [];
      for (let hole = 0; hole < loops.length; hole++) if (parents[hole] === outer && depth(hole) % 2 === 1) {
        const points = [...projected[hole]!];
        if (!THREE.ShapeUtils.isClockWise(points)) points.reverse();
        holes.push(points);
      }
      const points2d = [...contour, ...holes.flat()];
      const base = vertices.length;
      const rawTriangles = THREE.ShapeUtils.triangulateShape(contour, holes);
      for (const point of points2d) vertices.push(point);
      const worldByPoint = new Map<string, Point3>();
      for (let loopIndex = 0; loopIndex < loops.length; loopIndex++) {
        for (let pointIndex = 0; pointIndex < loops[loopIndex]!.length; pointIndex++) {
          const point = loops[loopIndex]![pointIndex]!;
          const projectedPoint = projected[loopIndex]![pointIndex]!;
          worldByPoint.set(`${projectedPoint.x.toFixed(6)},${projectedPoint.y.toFixed(6)}`, point);
        }
      }
      for (const point of points2d) {
        const world = worldByPoint.get(`${point.x.toFixed(6)},${point.y.toFixed(6)}`);
        if (world) vertexPoints.push(world);
        else vertexPoints.push([u.x * point.x + v.x * point.y, u.y * point.x + v.y * point.y, u.z * point.x + v.z * point.y]);
      }
      for (const triangle of rawTriangles) triangles.push(base + triangle[0], base + triangle[1], base + triangle[2]);
    }
    if (!triangles.length) continue;
    output.push({ planeIndex, positions: vertexPoints.flat(), indices: triangles });
  }
  return output;
}

export function threeSectionPlanes(section: ModelSection): THREE.Plane[] {
  return modelSectionPlanes(section).map((plane) => new THREE.Plane(new THREE.Vector3(...plane.normal), plane.constant));
}

const sectionKey = (projectId: string, revision: number) => MODEL_SECTION_STORAGE_KEY + `${encodeURIComponent(projectId)}:${revision}`;
/** Architect3D sections are isolated by authored project revision. A changed model receives an uncut box until the person sets it again. */
export function readStoredModelSection(storage: Pick<Storage, "getItem"> | null, projectId: string, revision: number, bounds: ModelBounds): ModelSection {
  const fallback = createModelSection(bounds);
  if (!storage || !projectId || projectId.length > 300 || !Number.isSafeInteger(revision) || revision < 0) return fallback;
  try {
    const raw = storage.getItem(sectionKey(projectId, revision));
    if (!raw || raw.length > 8000) return fallback;
    const value = JSON.parse(raw) as { schema?: unknown; projectId?: unknown; revision?: unknown; section?: unknown };
    if (value.schema !== "xray.model-section/v1" || value.projectId !== projectId || value.revision !== revision) return fallback;
    return normaliseModelSection(value.section);
  } catch { return fallback; }
}
export function writeStoredModelSection(storage: SectionStorage | null, projectId: string, revision: number, section: ModelSection): boolean {
  try {
    if (!storage || !projectId || projectId.length > 300 || !Number.isSafeInteger(revision) || revision < 0) return false;
    const value = JSON.stringify({ schema: "xray.model-section/v1", projectId, revision, section: normaliseModelSection(section) });
    if (value.length > 8000) return false;
    storage.setItem(sectionKey(projectId, revision), value);
    return true;
  } catch { return false; }
}
