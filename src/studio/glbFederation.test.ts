import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { glbModelId, parseGlb, readGlbModel } from "./glbFederation.ts";
import { federatedMeshData } from "./federatedScene.ts";
import { transformFederatedPoint, type FederationMember } from "./modelFederation.ts";

// R-12: an outside GLB file supplied by the person is read (triangles placed by the file's node transforms, in metres) so it can be federated; what cannot be read is refused in words.
type Json = Record<string, unknown>;
const pad = (bytes: Uint8Array, fill: number) => { const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill); out.set(bytes); return out; };
/** A GLB made by hand from a description and a binary part: header, JSON chunk, BIN chunk. */
function glb(json: Json, bin: Uint8Array | null): ArrayBuffer {
  const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20), binary = bin ? pad(bin, 0) : null;
  const total = 12 + 8 + text.length + (binary ? 8 + binary.length : 0), out = new ArrayBuffer(total), view = new DataView(out);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, total, true);
  view.setUint32(12, text.length, true); view.setUint32(16, 0x4e4f534a, true); new Uint8Array(out, 20, text.length).set(text);
  if (binary) { const at = 20 + text.length; view.setUint32(at, binary.length, true); view.setUint32(at + 4, 0x004e4942, true); new Uint8Array(out, at + 8, binary.length).set(binary); }
  return out;
}
/** A box from (0,0,0) to (w,h,d): 8 vertices, 12 triangles, as float positions and uint16 indices. */
function boxData(w: number, h: number, d: number): { positions: Float32Array; indices: Uint16Array } {
  const positions = new Float32Array([0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0, 0, 0, d, w, 0, d, w, h, d, 0, h, d]);
  const indices = new Uint16Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]);
  return { positions, indices };
}
function concat(...parts: ArrayBufferView[]) { const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0)); let at = 0; for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); at += p.byteLength; } return out; }

/** Two boxes: a 5 x 2.4 x 3 box under a node translated (1, 0, 2), and a unit cube under a node scaled 2 and translated (-3, 0, 0). */
function twoBoxes(extra: Json = {}) {
  const a = boxData(5, 2.4, 3), b = boxData(1, 1, 1);
  const bin = concat(a.positions, a.indices, b.positions, b.indices);
  const json = {
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0, 1] }],
    nodes: [{ name: "Hall", mesh: 0, translation: [1, 0, 2] }, { name: "Plinth", mesh: 1, scale: [2, 2, 2], translation: [-3, 0, 0] }],
    meshes: [{ name: "HallBox", primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }, { name: "Cube", primitives: [{ attributes: { POSITION: 2 }, indices: 3 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" },
      { bufferView: 2, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 3, componentType: 5123, count: 36, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: a.positions.byteLength }, { buffer: 0, byteOffset: a.positions.byteLength, byteLength: a.indices.byteLength },
      { buffer: 0, byteOffset: a.positions.byteLength + a.indices.byteLength, byteLength: b.positions.byteLength }, { buffer: 0, byteOffset: a.positions.byteLength + a.indices.byteLength + b.positions.byteLength, byteLength: b.indices.byteLength },
    ],
    buffers: [{ byteLength: bin.length }], ...extra,
  };
  return { json, bin, bytes: glb(json, bin) };
}
const close = (a: readonly number[], b: readonly number[], tol = 1e-5) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]!) <= tol);

test("the triangles of every mesh are placed by the node transforms of the file's scene, in the file's metres: the bounds are the hand-calculated ones", () => {
  const { bytes } = twoBoxes();
  const model = parseGlb(bytes);
  assert.equal(model.objects.length, 2);
  assert.equal(model.vertexCount, 16);
  // The hall box is 0..5, 0..2.4, 0..3 moved by (1, 0, 2): 1..6, 0..2.4, 2..5. The cube is 0..1 scaled 2 (0..2) then moved by (-3, 0, 0): -3..-1, 0..2, 0..2.
  assert.ok(close(model.bounds.min, [-3, 0, 0]) && close(model.bounds.max, [6, 2.4, 5]), JSON.stringify(model.bounds));
  const hall = model.objects.find((o) => o.id.startsWith("Hall"))!, cube = model.objects.find((o) => o.id.startsWith("Plinth"))!;
  assert.ok(close(hall.positions.slice(18, 21), [6, 2.4, 5]), "the hall's far top corner (vertex 6)");
  assert.ok(close(cube.positions.slice(18, 21), [-1, 2, 2]), "the cube's far top corner, scaled then moved");
  assert.equal(hall.indices.length, 36);
});

test("a rotation, a matrix and a parent node compose in glTF's order: the child's own transform first, then its parent's", () => {
  const a = boxData(1, 1, 1), bin = concat(a.positions, a.indices);
  // Parent: translation (10, 0, 0); child: a quarter turn about Y (quaternion y = sin 45, w = cos 45), which sends (x, y, z) to (z, y, -x).
  const s = Math.SQRT1_2;
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ translation: [10, 0, 0], children: [1] }, { mesh: 0, rotation: [0, s, 0, s] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: a.positions.byteLength }, { buffer: 0, byteOffset: a.positions.byteLength, byteLength: a.indices.byteLength }], buffers: [{ byteLength: bin.length }] };
  const m = parseGlb(glb(json, bin));
  // Vertex 6 is (1,1,1): the turn gives (1, 1, -1); the parent adds (10, 0, 0): (11, 1, -1).
  assert.ok(close(m.objects[0]!.positions.slice(18, 21), [11, 1, -1]), JSON.stringify(m.objects[0]!.positions.slice(18, 21)));
  const matrix = { ...json, nodes: [{ mesh: 0, matrix: [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 5, 6, 7, 1] }], scenes: [{ nodes: [0] }] };
  const m2 = parseGlb(glb(matrix, bin));
  assert.ok(close(m2.objects[0]!.positions.slice(18, 21), [7, 9, 11]), "a column-major matrix: scale (2, 3, 4) then translation (5, 6, 7)");
});

test("a file that is not a whole GLB with its own data is refused in a sentence naming what is wrong", () => {
  const { json, bin, bytes } = twoBoxes();
  assert.throws(() => parseGlb(new ArrayBuffer(10)), /too small/);
  const notGlb = new ArrayBuffer(64); new Uint8Array(notGlb).set(new TextEncoder().encode("ISO-10303-21;"));
  assert.throws(() => parseGlb(notGlb), /not a GLB file.*IFC/);
  const v1 = bytes.slice(0); new DataView(v1).setUint32(4, 1, true);
  assert.throws(() => parseGlb(v1), /version 2/);
  const cut = bytes.slice(0, bytes.byteLength - 8);
  assert.throws(() => parseGlb(cut), /incomplete or has trailing bytes/);
  assert.throws(() => parseGlb(glb({ ...json, buffers: [{ byteLength: 10, uri: "other.bin" }] }, bin)), /separate file/);
  assert.throws(() => parseGlb(glb({ ...json, extensionsRequired: ["KHR_draco_mesh_compression"] }, bin)), /KHR_draco_mesh_compression, which this reader cannot decode/);
  assert.throws(() => parseGlb(glb({ ...json, accessors: [{ ...(json.accessors as Json[])[0], sparse: { count: 1 } }, ...(json.accessors as Json[]).slice(1)] }, bin)), /sparse accessors/);
  assert.throws(() => parseGlb(glb({ ...json, accessors: [{ ...(json.accessors as Json[])[0], count: 100000 }, ...(json.accessors as Json[]).slice(1)] }, bin)), /reads past the end/);
  assert.throws(() => parseGlb(glb({ ...json, nodes: [{ mesh: 0, children: [0] }], scenes: [{ nodes: [0] }] }, bin)), /loop back/);
  assert.throws(() => parseGlb(glb({ ...json, scenes: [{ nodes: [9] }] }, bin)), /node that is not in the file/);
  assert.throws(() => parseGlb(glb({ asset: { version: "2.0" }, scenes: [{ nodes: [] }], nodes: [] }, null)), /no meshes/);
  const bad = { ...json, nodes: [{ mesh: 0, rotation: [0, 0, 0, 0] }], scenes: [{ nodes: [0] }] };
  assert.throws(() => parseGlb(glb(bad, bin)), /rotation of no length/);
});

test("a primitive that is not triangles is skipped and counted, and a model of nothing but lines is refused", () => {
  const { json, bin } = twoBoxes();
  const lines = { ...json, meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 1 }] }, (json.meshes as Json[])[1]!], nodes: [{ mesh: 0 }, { mesh: 1, scale: [2, 2, 2] }] };
  const parsed = parseGlb(glb(lines, bin));
  assert.equal(parsed.skipped, 1);
  assert.equal(parsed.objects.length, 1, "only the cube's triangles are read");
  const onlyLines = { ...lines, nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }] };
  assert.throws(() => parseGlb(glb(onlyLines, bin)), /no triangle meshes/);
});

test("a supplied file gets the SHA-256 of its bytes as its identity, its name as its id and title, and metres as its units; a changed file of the same name has the same id and another identity", async () => {
  const { bytes } = twoBoxes();
  const read = await readGlbModel(bytes, "C:\\Users\\someone\\Hall plan.glb");
  assert.equal(read.sceneSha256, createHash("sha256").update(Buffer.from(bytes)).digest("hex"));
  assert.equal(read.id, "glb:Hall plan.glb");
  assert.equal(glbModelId("/tmp/Hall plan.glb"), read.id);
  assert.equal(read.model.units, "m");
  assert.deepEqual([read.model.source.title, read.model.source.name, read.model.source.sha256], ["Hall plan", "Hall plan.glb", read.sceneSha256]);
  const changed = twoBoxes({ asset: { version: "2.0", generator: "another export" } });
  const again = await readGlbModel(changed.bytes, "Hall plan.glb");
  assert.equal(again.id, read.id);
  assert.notEqual(again.sceneSha256, read.sceneSha256);
});

test("a supplied model federates like any other: placed by its stated origin and rotation, a point of the file lands where the hand calculation puts it, on a drawn vertex", async () => {
  const { bytes } = twoBoxes();
  const { model } = await readGlbModel(bytes, "Hall.glb");
  const member: FederationMember = { id: "glb:Hall.glb", name: "Hall", version: "v1", discipline: "Structure", units: "m", origin: [30, 0.5, -8], rotationDeg: [0, 90, 0], bounds: model.bounds };
  const mesh = federatedMeshData(model, member);
  // A turn of 90 degrees about Y sends (x, y, z) to (z, y, -x); then the origin is added. The hall's far top corner (6, 2.4, 5) lands at (5 + 30, 2.4 + 0.5, -6 - 8).
  const corner = transformFederatedPoint([6, 2.4, 5], member);
  assert.ok(close(corner, [35, 2.9, -14]), JSON.stringify(corner));
  let nearest = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) nearest = Math.min(nearest, Math.hypot(mesh.positions[i]! - corner[0], mesh.positions[i + 1]! - corner[1], mesh.positions[i + 2]! - corner[2]));
  assert.ok(nearest < 1e-4, `a drawn vertex is ${nearest} m from the placed corner`);
  assert.ok(close(mesh.bounds.min, [30, 0.5, -14]) && close(mesh.bounds.max, [35, 2.9, -5]), JSON.stringify(mesh.bounds));
});

test("positions stored with a byte stride (interleaved with another attribute) are read vertex by vertex, and a uint32 index and a uint8 index are read", () => {
  // Eight vertices of a unit cube, each followed by one padding float (stride 16 bytes).
  const cube = boxData(1, 1, 1), interleaved = new Float32Array(8 * 4);
  for (let i = 0; i < 8; i++) interleaved.set(cube.positions.subarray(i * 3, i * 3 + 3), i * 4);
  const idx32 = new Uint32Array(cube.indices), bin = concat(interleaved, idx32);
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 1, componentType: 5125, count: 36, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: interleaved.byteLength, byteStride: 16 }, { buffer: 0, byteOffset: interleaved.byteLength, byteLength: idx32.byteLength }], buffers: [{ byteLength: bin.length }] };
  const m = parseGlb(glb(json, bin));
  assert.ok(close(m.objects[0]!.positions.slice(18, 21), [1, 1, 1]), "vertex 6 is read from its own stride");
  assert.deepEqual(m.objects[0]!.indices.slice(0, 6), [0, 2, 1, 0, 3, 2]);
  const idx8 = new Uint8Array(cube.indices), bin8 = concat(cube.positions, idx8);
  const json8 = { ...json, accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 1, componentType: 5121, count: 36, type: "SCALAR" }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: cube.positions.byteLength }, { buffer: 0, byteOffset: cube.positions.byteLength, byteLength: idx8.byteLength }], buffers: [{ byteLength: bin8.length }] };
  assert.deepEqual(parseGlb(glb(json8, bin8)).objects[0]!.indices.slice(0, 6), [0, 2, 1, 0, 3, 2]);
});

test("a triangle that uses a point the mesh does not have, indices that are not whole triangles, and a bound set by the last vertex of a mesh", () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 10]);
  const make = (indices: number[], count = indices.length) => {
    const idx = new Uint16Array(indices), bin = concat(positions, idx);
    return glb({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }, { bufferView: 1, componentType: 5123, count, type: "SCALAR" }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength }, { buffer: 0, byteOffset: positions.byteLength, byteLength: idx.byteLength }], buffers: [{ byteLength: bin.length }] }, bin);
  };
  const whole = parseGlb(make([0, 1, 2]));
  assert.ok(close(whole.bounds.max, [1, 0, 10]), "the third vertex, the last of the mesh, sets the bound along z");
  assert.throws(() => parseGlb(make([0, 1, 9])), /uses a point it does not have/);
  assert.throws(() => parseGlb(make([0, 1, 2, 0])), /whole triangles/);
});
