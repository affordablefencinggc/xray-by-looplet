import type { FederationBounds } from "./modelFederation.ts";

/**
 * R-12: an outside model file supplied by the person, read so that it can be federated with another model. Only what federation needs is read from a GLB (glTF 2.0 binary): the triangles of every mesh, placed by the node
 * transforms of the file's own scene, in the file's own metres (glTF's unit; Y is up, as in the viewer). Materials, textures, animation and cameras are not read. No IFC and no other format is read here.
 * The file is checked before it is read: it must be a whole GLB that carries its own data (no outside file is fetched), without sparse accessors or mesh compression this reader cannot decode, and within a size limit.
 * The model's identity is the SHA-256 of the file's bytes, which is what a saved alignment compares.
 */
export type FederableModel = {
  units: "m" | "mm" | "ft";
  bounds: FederationBounds;
  objects: { id: string; positions: number[]; indices: number[] }[];
  source: { title?: string; name: string; sha256: string };
};

export const GLB_FILE_LIMIT = 40 * 1024 * 1024;
export const GLB_VERTEX_LIMIT = 4_000_000;
const MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const UNREADABLE_EXTENSIONS = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_mesh_quantization"];
type Json = Record<string, any>;
type Matrix = number[];

const identity = (): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Column-major 4 x 4 product a * b (glTF's convention: the child's matrix is applied first). */
function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[column * 4 + k]!;
    out[column * 4 + row] = sum;
  }
  return out;
}
function localMatrix(node: Json): Matrix {
  if (node.matrix !== undefined) {
    if (!Array.isArray(node.matrix) || node.matrix.length !== 16 || !node.matrix.every(Number.isFinite)) throw Error("A node of this file has a matrix that is not 16 numbers.");
    return node.matrix.slice();
  }
  const t = node.translation ?? [0, 0, 0], r = node.rotation ?? [0, 0, 0, 1], s = node.scale ?? [1, 1, 1];
  if (![t, s].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)) || !Array.isArray(r) || r.length !== 4 || !r.every(Number.isFinite)) throw Error("A node of this file has a translation, rotation or scale that is not numbers.");
  const [x, y, z, w] = r as number[], length = Math.hypot(x!, y!, z!, w!);
  if (length < 1e-9) throw Error("A node of this file has a rotation of no length.");
  const qx = x! / length, qy = y! / length, qz = z! / length, qw = w! / length;
  // Rotation matrix of a unit quaternion, columns scaled by s, translation last.
  return [
    (1 - 2 * (qy * qy + qz * qz)) * s[0], (2 * (qx * qy + qz * qw)) * s[0], (2 * (qx * qz - qy * qw)) * s[0], 0,
    (2 * (qx * qy - qz * qw)) * s[1], (1 - 2 * (qx * qx + qz * qz)) * s[1], (2 * (qy * qz + qx * qw)) * s[1], 0,
    (2 * (qx * qz + qy * qw)) * s[2], (2 * (qy * qz - qx * qw)) * s[2], (1 - 2 * (qx * qx + qy * qy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

const COMPONENT: Record<number, { size: number; read: (view: DataView, at: number) => number }> = {
  5120: { size: 1, read: (v, a) => v.getInt8(a) }, 5121: { size: 1, read: (v, a) => v.getUint8(a) },
  5122: { size: 2, read: (v, a) => v.getInt16(a, true) }, 5123: { size: 2, read: (v, a) => v.getUint16(a, true) },
  5125: { size: 4, read: (v, a) => v.getUint32(a, true) }, 5126: { size: 4, read: (v, a) => v.getFloat32(a, true) },
};
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Parse a GLB's bytes. Throws a sentence for a file that cannot be federated. */
export function parseGlb(bytes: ArrayBuffer): { objects: FederableModel["objects"]; bounds: FederationBounds; skipped: number; vertexCount: number } {
  if (bytes.byteLength < 28) throw Error("This file is too small to be a GLB model.");
  if (bytes.byteLength > GLB_FILE_LIMIT) throw Error(`Choose a GLB smaller than ${GLB_FILE_LIMIT / 1024 / 1024} MB.`);
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== MAGIC) throw Error("This is not a GLB file (glTF binary). An IFC or another format cannot be read here.");
  if (view.getUint32(4, true) !== 2) throw Error("Only glTF version 2 GLB files can be read.");
  if (view.getUint32(8, true) !== bytes.byteLength) throw Error("This GLB is incomplete or has trailing bytes: its length does not match.");
  let offset = 12, json: Json | null = null, bin: ArrayBuffer | null = null;
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true), start = offset + 8;
    if (start + length > bytes.byteLength) throw Error("A chunk of this GLB runs past the end of the file.");
    if (type === JSON_CHUNK && json === null) {
      try { json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, start, length))) as Json; } catch { throw Error("The description inside this GLB is not valid JSON."); }
    } else if (type === BIN_CHUNK && bin === null) bin = bytes.slice(start, start + length);
    offset = start + length + ((4 - (length % 4)) % 4);
  }
  if (!json || typeof json !== "object") throw Error("This GLB has no description chunk.");
  const required: string[] = Array.isArray(json.extensionsRequired) ? json.extensionsRequired : [];
  const compressed = UNREADABLE_EXTENSIONS.filter((name) => required.includes(name) || JSON.stringify(json.meshes ?? []).includes(name));
  if (compressed.length) throw Error(`This GLB uses ${compressed.join(", ")}, which this reader cannot decode. Export the model again without compression.`);
  const buffers: Json[] = json.buffers ?? [];
  if (buffers.some((b) => b.uri !== undefined)) throw Error("This GLB refers to a separate file, or to embedded text data, for its geometry. Choose a GLB that holds everything in its own binary part (export as .glb).");
  const accessors: Json[] = json.accessors ?? [], views: Json[] = json.bufferViews ?? [];
  if (accessors.reduce((sum, a) => sum + (Number.isSafeInteger(a.count) && a.count >= 0 ? a.count : Infinity), 0) > GLB_VERTEX_LIMIT * 4) throw Error("This model is too detailed to federate here.");

  const readAccessor = (index: number, allowed: number[], width: number): number[] => {
    const accessor = accessors[index];
    if (!accessor) throw Error("A mesh of this GLB refers to data that is not in the file.");
    if (accessor.sparse) throw Error("This GLB uses sparse accessors, which this reader does not support.");
    const component = COMPONENT[accessor.componentType], shape = WIDTH[accessor.type];
    if (!component || !allowed.includes(accessor.componentType) || shape !== width) throw Error("A mesh of this GLB stores its data in a form this reader does not support.");
    const bufferView = views[accessor.bufferView];
    if (!bufferView || !bin || (bufferView.buffer ?? 0) !== 0) throw Error("A mesh of this GLB refers to data that is not in the file.");
    const stride = bufferView.byteStride ?? component.size * shape, count = accessor.count as number;
    if (!Number.isSafeInteger(count) || count < 0 || stride < component.size * shape) throw Error("A mesh of this GLB has an invalid data size.");
    const base = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    if (count > 0 && base + (count - 1) * stride + component.size * shape > bin.byteLength) throw Error("A mesh of this GLB reads past the end of its data.");
    const data = new DataView(bin), out = new Array<number>(count * shape);
    for (let i = 0; i < count; i++) for (let k = 0; k < shape; k++) out[i * shape + k] = component.read(data, base + i * stride + k * component.size);
    return out;
  };

  const nodes: Json[] = json.nodes ?? [], meshes: Json[] = json.meshes ?? [];
  const scene = json.scenes?.[json.scene ?? 0];
  let roots: number[] = scene?.nodes ?? [];
  if (!scene) { const children = new Set<number>(nodes.flatMap((n) => n.children ?? [])); roots = nodes.map((_, i) => i).filter((i) => !children.has(i)); }
  const objects: FederableModel["objects"] = [];
  let vertexCount = 0, skipped = 0;
  const visited = new Set<number>();
  const visit = (index: number, parent: Matrix, path: string) => {
    const node = nodes[index];
    if (!node) throw Error("The scene of this GLB refers to a node that is not in the file.");
    if (visited.has(index)) throw Error("The nodes of this GLB loop back on themselves.");
    visited.add(index);
    const world = multiply(parent, localMatrix(node));
    const label = path + (typeof node.name === "string" && node.name ? node.name : `node${index}`);
    if (node.mesh !== undefined) {
      const mesh = meshes[node.mesh];
      if (!mesh) throw Error("A node of this GLB refers to a mesh that is not in the file.");
      (mesh.primitives ?? []).forEach((primitive: Json, p: number) => {
        if ((primitive.mode ?? 4) !== 4) { skipped++; return; }
        if (primitive.attributes?.POSITION === undefined) throw Error("A mesh of this GLB has no positions.");
        const local = readAccessor(primitive.attributes.POSITION, [5126], 3), count = local.length / 3;
        if (vertexCount + count > GLB_VERTEX_LIMIT) throw Error("This model is too detailed to federate here.");
        const positions = new Array<number>(local.length);
        for (let i = 0; i < count; i++) {
          const x = local[i * 3]!, y = local[i * 3 + 1]!, z = local[i * 3 + 2]!;
          positions[i * 3] = world[0]! * x + world[4]! * y + world[8]! * z + world[12]!;
          positions[i * 3 + 1] = world[1]! * x + world[5]! * y + world[9]! * z + world[13]!;
          positions[i * 3 + 2] = world[2]! * x + world[6]! * y + world[10]! * z + world[14]!;
        }
        if (!positions.every(Number.isFinite)) throw Error("A mesh of this GLB has a position that is not a finite number.");
        const indices = primitive.indices !== undefined ? readAccessor(primitive.indices, [5121, 5123, 5125], 1) : Array.from({ length: count }, (_, i) => i);
        if (indices.length % 3) throw Error("A mesh of this GLB does not hold whole triangles.");
        if (indices.some((v) => v >= count)) throw Error("A mesh of this GLB has a triangle that uses a point it does not have.");
        vertexCount += count;
        objects.push({ id: `${label}/${typeof mesh.name === "string" && mesh.name ? mesh.name : `mesh${node.mesh}`}/${p}`, positions, indices });
      });
    }
    for (const child of node.children ?? []) visit(child, world, label + "/");
  };
  for (const root of roots) visit(root, identity(), "");
  if (!objects.length) throw Error(skipped ? "This GLB has no triangle meshes (only points or lines)." : "This GLB has no meshes to federate.");
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const object of objects) for (let i = 0; i < object.positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {
    const value = object.positions[i + axis]!;
    if (value < min[axis]!) min[axis] = value;
    if (value > max[axis]!) max[axis] = value;
  }
  return { objects, bounds: { min, max }, skipped, vertexCount };
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The id a supplied file is federated under: its name, so a changed file of the same name reads as the same model changed. */
export const glbModelId = (fileName: string) => `glb:${fileName.replace(/^.*[\\/]/, "").slice(0, 190)}`;

/** A GLB the person supplied, read and given its identity (the SHA-256 of its bytes). */
export async function readGlbModel(bytes: ArrayBuffer, fileName: string): Promise<{ id: string; model: FederableModel; sceneSha256: string; skipped: number }> {
  const parsed = parseGlb(bytes), sceneSha256 = await sha256Hex(bytes), name = fileName.replace(/^.*[\\/]/, "");
  return {
    id: glbModelId(fileName), sceneSha256, skipped: parsed.skipped,
    model: { units: "m", bounds: parsed.bounds, objects: parsed.objects, source: { title: name.replace(/\.glb$/i, "") || name, name, sha256: sceneSha256 } },
  };
}
