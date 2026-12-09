import * as THREE from "three";
import {
  createModelSection,
  MODEL_SECTION_STORAGE_KEY,
  modelSectionPlanes,
  normaliseModelSection,
  readStoredModelSection,
  sectionForModelBounds,
  writeStoredModelSection,
  type ModelBounds,
  type ModelSection,
  type ModelSectionPlane,
  type SectionCapSurface,
  type SectionStorage,
  type SectionVector,
} from "./modelSectionData.ts";

export {
  createModelSection,
  MODEL_SECTION_STORAGE_KEY,
  modelSectionPlanes,
  normaliseModelSection,
  readStoredModelSection,
  sectionForModelBounds,
  writeStoredModelSection,
  type ModelBounds,
  type ModelSection,
  type ModelSectionPlane,
  type SectionCapSurface,
  type SectionStorage,
  type SectionVector,
};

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
