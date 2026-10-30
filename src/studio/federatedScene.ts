import { placeFederatedPositions, type FederationBounds, type FederationMember, type FederationPoint } from "./modelFederation.ts";

type MeshSource = { objects: readonly { positions: readonly number[]; indices: readonly number[] }[] };

/**
 * R-12: one model's whole mesh placed in the shared frame by its stated units, rotation and origin, as a single vertex and index array for
 * the federated view, with the bounds of the placed vertices. Nothing is merged with the other model; each keeps its own arrays.
 */
export function federatedMeshData(model: MeshSource, member: FederationMember): { positions: Float32Array; indices: Uint32Array; bounds: FederationBounds; vertexCount: number } {
  let vertexTotal = 0, indexTotal = 0;
  for (const object of model.objects) { vertexTotal += object.positions.length; indexTotal += object.indices.length; }
  const local = new Float64Array(vertexTotal), indices = new Uint32Array(indexTotal);
  let vertexOffset = 0, indexOffset = 0;
  for (const object of model.objects) {
    local.set(object.positions, vertexOffset);
    const base = vertexOffset / 3;
    for (let i = 0; i < object.indices.length; i++) {
      const index = object.indices[i]!;
      if (!Number.isInteger(index) || index < 0 || index * 3 >= object.positions.length) throw Error("A model part has an index outside its vertices.");
      indices[indexOffset + i] = base + index;
    }
    vertexOffset += object.positions.length; indexOffset += object.indices.length;
  }
  const positions = placeFederatedPositions(local, member);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {
    const value = positions[i + axis]!;
    if (value < min[axis]!) min[axis] = value;
    if (value > max[axis]!) max[axis] = value;
  }
  if (!positions.length) throw Error("The model has no vertices to place.");
  return { positions, indices, bounds: { min: min as unknown as FederationBounds["min"], max: max as unknown as FederationBounds["max"] }, vertexCount: positions.length / 3 };
}

/**
 * R-12 point check: the drawn (placed) vertex nearest a point in the shared frame, and how far away it is in metres. A known point of a model,
 * placed by its stated transform, should land on one of that model's drawn vertices (distance 0); a wrong offset in the drawing leaves it metres away.
 */
export function nearestPlacedVertex(positions: ArrayLike<number>, point: FederationPoint): { index: number; distance: number; vertex: [number, number, number] } {
  if (positions.length % 3) throw Error("A vertex array must hold whole x, y, z triples.");
  if (!positions.length) throw Error("The model has no drawn vertices to measure against.");
  let best = -1, bestSquared = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const dx = positions[i]! - point[0], dy = positions[i + 1]! - point[1], dz = positions[i + 2]! - point[2];
    const squared = dx * dx + dy * dy + dz * dz;
    if (squared < bestSquared) { bestSquared = squared; best = i; }
  }
  return { index: best / 3, distance: Math.sqrt(bestSquared), vertex: [positions[best]!, positions[best + 1]!, positions[best + 2]!] };
}
