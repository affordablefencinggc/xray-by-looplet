export type ModelIntegrityMesh = {
  id: string;
  label?: string;
  positions: ArrayLike<number>;
  indices?: ArrayLike<number>;
  /** Optional column-major 4x4 world transform. Source-building coordinates are already world-space. */
  matrixWorld?: ArrayLike<number>;
};

export type ModelIntegrityFinding = {
  id: string;
  kind: "floating-face" | "duplicate-surface";
  message: string;
  objectIds: string[];
  faceIndices: number[];
};

export type ModelIntegrityReport = {
  tolerance: number;
  scannedFaces: number;
  skippedFaces: number;
  findings: ModelIntegrityFinding[];
  warnings: string[];
};

type Point3 = [number, number, number];
type Bounds3 = { min: Point3; max: Point3 };
type Face = {
  meshId: string;
  meshLabel: string;
  faceIndex: number;
  points: [Point3, Point3, Point3];
  normal: Point3;
  planeNormal: Point3;
  plane: number;
  bounds: Bounds3;
};

const MAX_FACES = 50_000;
const MAX_DUPLICATE_PAIR_CHECKS = 2_000_000;
const NORMAL_BIN = 0.01;
const NORMAL_DOT_TOLERANCE = 1e-6;
const TRIANGLE_PERMUTATIONS: [number, number, number][] = [
  [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
];
const dot = (a: Point3, b: Point3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vector = (a: Point3, b: Point3): Point3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const cross3 = (a: Point3, b: Point3): Point3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const magnitude = (a: Point3) => Math.hypot(a[0], a[1], a[2]);
const keyCoordinate = (value: number, tolerance: number) => Math.round(value / tolerance);

function transformedPoint(positions: ArrayLike<number>, index: number, matrix?: ArrayLike<number>): Point3 {
  const x = positions[index * 3]!, y = positions[index * 3 + 1]!, z = positions[index * 3 + 2]!;
  if (!matrix || matrix.length !== 16) return [x, y, z];
  const w = matrix[3]! * x + matrix[7]! * y + matrix[11]! * z + matrix[15]!;
  const divisor = Number.isFinite(w) && Math.abs(w) > 1e-12 ? w : 1;
  return [
    (matrix[0]! * x + matrix[4]! * y + matrix[8]! * z + matrix[12]!) / divisor,
    (matrix[1]! * x + matrix[5]! * y + matrix[9]! * z + matrix[13]!) / divisor,
    (matrix[2]! * x + matrix[6]! * y + matrix[10]! * z + matrix[14]!) / divisor,
  ];
}

function boundsFor(points: readonly Point3[]): Bounds3 {
  const min: Point3 = [Infinity, Infinity, Infinity], max: Point3 = [-Infinity, -Infinity, -Infinity];
  for (const point of points) for (const axis of [0, 1, 2]) {
    min[axis] = Math.min(min[axis]!, point[axis]!);
    max[axis] = Math.max(max[axis]!, point[axis]!);
  }
  return { min, max };
}

function boundsGap(a: Bounds3, b: Bounds3): number {
  const axisGap = [0, 1, 2].map(axis => Math.max(0, a.min[axis]! - b.max[axis]!, b.min[axis]! - a.max[axis]!));
  return Math.hypot(...axisGap);
}

function sameTriangleWithinTolerance(a: Face, b: Face, tolerance: number): boolean {
  return TRIANGLE_PERMUTATIONS.some(permutation => a.points.every((point, index) =>
    magnitude(vector(point, b.points[permutation[index]!]!)) <= tolerance));
}

function canonicalPlane(a: Point3, normal: Point3): { normal: Point3; plane: number } {
  let n = [...normal] as Point3;
  for (const component of n) {
    if (Math.abs(component) <= 1e-12) continue;
    if (component < 0) n = n.map(value => -value) as Point3;
    break;
  }
  return { normal: n, plane: dot(n, a) };
}

function faceFrom(points: [Point3, Point3, Point3], meshId: string, meshLabel: string, faceIndex: number, tolerance: number): Face | null {
  const raw = cross3(vector(points[0], points[1]), vector(points[0], points[2]));
  const doubleArea = magnitude(raw);
  if (!Number.isFinite(doubleArea) || doubleArea <= tolerance * tolerance) return null;
  const normal = raw.map(value => value / doubleArea) as Point3;
  const plane = canonicalPlane(points[0], normal);
  return { meshId, meshLabel, faceIndex, points, normal, planeNormal: plane.normal, plane: plane.plane, bounds: boundsFor(points) };
}

function componentBounds(faces: readonly Face[]): Bounds3 {
  const points = faces.flatMap(face => face.points);
  return boundsFor(points);
}

function findFloatingFaces(meshFaces: readonly Face[], tolerance: number, out: ModelIntegrityFinding[]) {
  if (meshFaces.length < 3) return;
  const parent = meshFaces.map((_, index) => index);
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]!));
  const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  const edges = new Map<string, number>();
  for (let faceIndex = 0; faceIndex < meshFaces.length; faceIndex++) {
    const face = meshFaces[faceIndex]!;
    const vertices = face.points.map(point => point.map(value => keyCoordinate(value, tolerance)).join(","));
    for (let edge = 0; edge < 3; edge++) {
      const a = vertices[edge]!, b = vertices[(edge + 1) % 3]!;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const other = edges.get(key);
      if (other !== undefined) join(faceIndex, other); else edges.set(key, faceIndex);
    }
  }
  const components = new Map<number, Face[]>();
  for (let index = 0; index < meshFaces.length; index++) {
    const root = find(index), component = components.get(root) ?? [];
    component.push(meshFaces[index]!); components.set(root, component);
  }
  const sorted = [...components.values()].sort((a, b) => b.length - a.length || a[0]!.faceIndex - b[0]!.faceIndex);
  const main = sorted[0]!;
  if (main.length < 2) return;
  const mainBounds = componentBounds(main);
  for (const component of sorted.slice(1)) {
    if (component.length > 2 || boundsGap(componentBounds(component), mainBounds) <= tolerance * 4) continue;
    const first = component[0]!;
    const indices = component.map(face => face.faceIndex).sort((a, b) => a - b);
    out.push({ id: `floating:${first.meshId}:${indices.join("-")}`, kind: "floating-face", objectIds: [first.meshId], faceIndices: indices,
      message: `Possible floating face in ${first.meshLabel}, face${indices.length === 1 ? "" : "s"} ${indices.join(", ")} is detached from that mesh's main connected surface. Isolate it and review the source geometry.` });
  }
}

function planeBucket(face: Face, tolerance: number): [number, number, number, number] {
  return [
    Math.round(face.planeNormal[0] / NORMAL_BIN), Math.round(face.planeNormal[1] / NORMAL_BIN), Math.round(face.planeNormal[2] / NORMAL_BIN),
    Math.round(face.plane / tolerance),
  ];
}

/**
 * Checks a bounded triangle set for small detached face components and matching same-facing triangle duplicates.
 * Results are review findings, not structural, fabrication, or code-compliance judgments.
 */
export function analyzeModelIntegrity(meshes: readonly ModelIntegrityMesh[], options: { tolerance?: number } = {}): ModelIntegrityReport {
  const tolerance = options.tolerance ?? 0.001;
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance > 1)
    throw Error("Model integrity tolerance must be a finite distance greater than 0 and at most 1 in the model's coordinate units.");
  const warnings: string[] = [], findings: ModelIntegrityFinding[] = [], allFaces: Face[] = [], facesByMesh = new Map<string, Face[]>();
  let skippedFaces = 0, faceLimitReached = false;
  for (const mesh of meshes) {
    const label = mesh.label?.trim() || mesh.id;
    if (!mesh.id.trim()) { warnings.push("A model mesh without an object identity was skipped."); continue; }
    if (mesh.positions.length % 3 !== 0 || (mesh.indices && mesh.indices.length % 3 !== 0) || (mesh.matrixWorld && mesh.matrixWorld.length !== 16)) {
      warnings.push(`Model part ${label} has an invalid mesh shape and was skipped.`); continue;
    }
    let invalid = false;
    for (let i = 0; i < mesh.positions.length; i++) if (!Number.isFinite(mesh.positions[i])) { invalid = true; break; }
    if (invalid) { warnings.push(`Model part ${label} has non-finite coordinates and was skipped.`); continue; }
    const vertexCount = mesh.positions.length / 3, indexCount = mesh.indices?.length ?? vertexCount;
    const meshFaces: Face[] = [];
    for (let offset = 0; offset + 2 < indexCount; offset += 3) {
      if (allFaces.length >= MAX_FACES) { faceLimitReached = true; break; }
      const ids = mesh.indices ? [mesh.indices[offset]!, mesh.indices[offset + 1]!, mesh.indices[offset + 2]!] : [offset, offset + 1, offset + 2];
      if (ids.some(index => !Number.isInteger(index) || index < 0 || index >= vertexCount)) {
        skippedFaces++; warnings.push(`Model part ${label} has an out-of-range face index; that face was skipped.`); continue;
      }
      const points = ids.map(index => transformedPoint(mesh.positions, index, mesh.matrixWorld)) as [Point3, Point3, Point3];
      const face = faceFrom(points, mesh.id, label, offset / 3, tolerance);
      if (!face) { skippedFaces++; continue; }
      meshFaces.push(face); allFaces.push(face);
    }
    if (meshFaces.length) facesByMesh.set(mesh.id, meshFaces);
    if (faceLimitReached) break;
  }
  if (faceLimitReached) warnings.push(`Integrity scan stopped at ${MAX_FACES.toLocaleString()} faces; the remaining model geometry was not checked.`);
  for (const meshFaces of facesByMesh.values()) findFloatingFaces(meshFaces, tolerance, findings);

  const buckets = new Map<string, Face[]>();
  let pairChecks = 0, pairLimitReached = false;
  for (const face of allFaces) {
    const bucket = planeBucket(face, tolerance);
    for (let nx = -1; nx <= 1 && !pairLimitReached; nx++) for (let ny = -1; ny <= 1 && !pairLimitReached; ny++)
      for (let nz = -1; nz <= 1 && !pairLimitReached; nz++) for (let nd = -1; nd <= 1 && !pairLimitReached; nd++) {
        const candidates = buckets.get(`${bucket[0] + nx},${bucket[1] + ny},${bucket[2] + nz},${bucket[3] + nd}`) ?? [];
        for (const other of candidates) {
          pairChecks++;
          if (pairChecks > MAX_DUPLICATE_PAIR_CHECKS) { pairLimitReached = true; break; }
          // Opposite-facing faces commonly meet at a solid's internal boundary (for example wall height slices).
          // Keep their raw winding for this check so those shared caps do not flood the reviewer with false positives.
          if (dot(face.normal, other.normal) < 1 - NORMAL_DOT_TOLERANCE || Math.abs(face.plane - other.plane) > tolerance) continue;
          if (!sameTriangleWithinTolerance(face, other, tolerance)) continue;
          const objectIds = [...new Set([other.meshId, face.meshId])].sort();
          const refs = [{ id: other.meshId, face: other.faceIndex }, { id: face.meshId, face: face.faceIndex }].sort((a, b) => a.id.localeCompare(b.id) || a.face - b.face);
          const isolateText = objectIds.length === 1 ? "Isolate the affected part" : "Isolate both affected parts";
          findings.push({ id: `duplicate:${refs.map(ref => `${ref.id}:${ref.face}`).join("|")}`, kind: "duplicate-surface", objectIds,
            faceIndices: refs.map(ref => ref.face), message: `Same-facing coplanar triangle faces in ${other.meshLabel}, face ${other.faceIndex}, and ${face.meshLabel}, face ${face.faceIndex}, have matching corners within ${tolerance} model units. ${isolateText} and review the model.` });
        }
      }
    const key = bucket.join(","), group = buckets.get(key) ?? [];
    group.push(face); buckets.set(key, group);
  }
  if (pairLimitReached) warnings.push(`Duplicate-surface comparisons stopped at ${MAX_DUPLICATE_PAIR_CHECKS.toLocaleString()} face pairs; the remaining coplanar pairs were not checked.`);
  return { tolerance, scannedFaces: allFaces.length, skippedFaces, findings, warnings };
}
