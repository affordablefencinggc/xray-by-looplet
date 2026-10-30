// A synthetic GLB made by hand for the R-12 GLB federation journey: two boxes, no textures, no images. Nothing here is a customer model.
//   "Hall"   a 5 x 2.4 x 3 m box (0..5, 0..2.4, 0..3) under a node translated (1, 0, 2): in the file's scene it lies 1..6, 0..2.4, 2..5
//   "Plinth" a 1 m cube under a node scaled 2 and translated (-3, 0, 0): it lies -3..-1, 0..2, 0..2
// So the model's own bounds are (-3, 0, 0) to (6, 2.4, 5) metres, and the far top corner of the hall is (6, 2.4, 5).
// `hallLength` is 5 for the model and 5.001 for the changed file (the same name, one millimetre longer).
const pad = (bytes, fill) => { const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill); out.set(bytes); return out; };
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0)); let at = 0; for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); at += p.byteLength; } return out; };
const box = (w, h, d) => ({
  positions: new Float32Array([0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0, 0, 0, d, w, 0, d, w, h, d, 0, h, d]),
  indices: new Uint16Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]),
});

export function hallGlb({ hallLength = 5, generator = "xray r12 journey fixture", externalUri = false } = {}) {
  const a = box(hallLength, 2.4, 3), b = box(1, 1, 1), bin = concat(a.positions, a.indices, b.positions, b.indices);
  const json = {
    asset: { version: "2.0", generator }, scene: 0, scenes: [{ nodes: [0, 1] }],
    nodes: [{ name: "Hall", mesh: 0, translation: [1, 0, 2] }, { name: "Plinth", mesh: 1, scale: [2, 2, 2], translation: [-3, 0, 0] }],
    meshes: [{ name: "HallBox", primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }, { name: "Cube", primitives: [{ attributes: { POSITION: 2 }, indices: 3 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" },
      { bufferView: 2, componentType: 5126, count: 8, type: "VEC3" }, { bufferView: 3, componentType: 5123, count: 36, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: a.positions.byteLength }, { buffer: 0, byteOffset: a.positions.byteLength, byteLength: a.indices.byteLength },
      { buffer: 0, byteOffset: a.positions.byteLength + a.indices.byteLength, byteLength: b.positions.byteLength },
      { buffer: 0, byteOffset: a.positions.byteLength + a.indices.byteLength + b.positions.byteLength, byteLength: b.indices.byteLength },
    ],
    buffers: [externalUri ? { byteLength: bin.length, uri: "hall-data.bin" } : { byteLength: bin.length }],
  };
  const text = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20), binary = pad(bin, 0);
  const total = 12 + 8 + text.length + 8 + binary.length, out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(text.length, 12); out.writeUInt32LE(0x4e4f534a, 16); Buffer.from(text).copy(out, 20);
  const at = 20 + text.length;
  out.writeUInt32LE(binary.length, at); out.writeUInt32LE(0x004e4942, at + 4); Buffer.from(binary).copy(out, at + 8);
  return out;
}
/** The model's own bounds and the far top corner of the hall, by hand from the description above. */
export const HALL = { boundsMin: [-3, 0, 0], boundsMax: [6, 2.4, 5], farTopCorner: [6, 2.4, 5], vertices: 16 };
