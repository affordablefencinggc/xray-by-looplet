import * as T from "three";

// Merge the miniature into shared vertex buffers. Cloning a storey reuses all three
// meshes' geometry and materials. There are no per-window textures or real lights.
class Batch {
  xyz: number[] = [];
  rgba: number[] = [];
  indices: number[] = [];
  vertex(x: number, y: number, z: number, colour: T.Color, alpha = 1, light = 1) {
    this.xyz.push(x, y, z);
    this.rgba.push(colour.r * light, colour.g * light, colour.b * light, alpha);
    return this.xyz.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, c, d, a);
  }
  mesh(name: string, order: number) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(this.rgba, 4));
    geometry.setIndex(this.indices);
    const material = new T.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      transparent: order > 0,
      depthWrite: order === 0,
      side: order === 0 ? T.FrontSide : T.DoubleSide,
    });
    material.forceSinglePass = true;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.renderOrder = order;
    return mesh;
  }
}

/** A low-detail night interior between the supplied slab and soffit, in metres. */
export function createTowerLevel(): T.Group {
  const level = new T.Group();
  const solid = new Batch(),
    pools = new Batch(),
    glass = new Batch();
  const cube = new T.BoxGeometry();
  const { position, normal } = cube.attributes;
  const oak = 0xe9ad6e,
    dark = 0x273441,
    steel = 0x53687a,
    lamp = 0xffedbe;
  function box(
    rgb: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    lit = false,
  ) {
    const colour = new T.Color(rgb),
      offset = solid.xyz.length / 3;
    // Cooler edges face the windows. Warm tops and a dark plinth read even in a thin slice.
    for (let i = 0; i < position.count; i++) {
      const dy = position.getY(i);
      const side = normal.getY(i) ? 0.58 + normal.getY(i) * 0.42 : normal.getX(i) ? 0.42 : 0.69;
      solid.vertex(
        x + position.getX(i) * w,
        y + dy * h,
        z + position.getZ(i) * d,
        colour,
        1,
        lit ? 1 : side * (0.82 + dy * 0.36),
      );
    }
    for (const i of cube.index!.array) solid.indices.push(offset + i);
  }

  // Smooth falloff on the floor without sampling a texture or enabling shadows.
  function pool(x: number, z: number, rx: number, rz: number) {
    const gold = new T.Color(0xffac54),
      centre = pools.vertex(x, 0.012, z, gold, 0.58);
    for (let j = 0; j <= 16; j++) {
      const a = (Math.PI * j) / 8,
        u = rx * Math.cos(a),
        v = rz * Math.sin(a);
      const p = pools.vertex(x + 0.45 * u, 0.012, z + 0.45 * v, gold, 0.29);
      pools.vertex(x + u, 0.012, z + v, gold, 0);
      if (j) {
        pools.indices.push(centre, p - 2, p);
        pools.quad(p - 2, p - 1, p + 1, p);
      }
    }
  }

  for (const z of [2.04, 5.91]) {
    box(dark, 4.02, 0.66, z, 4.16, 0.115, 1.3);
    for (const x of [2.03, 4.02, 6.01]) box(steel, x, 0.31, z, 0.074, 0.62, 1.15);
    for (const x of [2.62, 4.02, 5.42]) {
      box(oak, x, 0.735, z, 1.38, 0.065, 1.48);
      box(0x497783, x, 0.9, z, 1.39, 0.28, 0.05);
      for (const s of [-1, 1]) {
        box(0x102335, x, 0.984, z + s * 0.19, 0.591, 0.44, 0.07);
        box(0x2a5874, x, 1.038, z + s * 0.23, 0.548, 0.29, 0.016);
        box(
          s === 1 ? 0x8ee8ff : 0xf6c47f,
          x - 0.062,
          1.105,
          z + s * 0.241,
          0.34,
          0.042,
          0.008,
          true,
        );
        box(steel, x, 0.218, z + s * 1.16, 0.115, 0.436, 0.105);
        box(dark, x, 0.45, z + s * 1.16, 0.49, 0.112, 0.46);
        box(x === 4.02 ? 0x377e83 : 0x46657c, x, 0.73, z + s * 1.375, 0.452, 0.562, 0.108);
      }
    }
    const suspension = z < 4 ? 1.62 : 5.82;
    for (const x of [2.22, 5.76]) box(steel, x, 2.753, suspension, 0.016, 0.894, 0.016);
    box(dark, 4, 2.314, suspension, 3.91, 0.063, 0.116);
    box(lamp, 4, 2.267, suspension, 3.89, 0.045, 0.102, true);
    pool(4.02, z, 2.92, 1.92);
  }

  // Warm joinery and two illuminated shelving niches on the back of the open office.
  box(0xad673e, 0.72, 0.44, 4, 0.62, 0.88, 5.4);
  box(oak, 0.72, 0.9, 4, 0.69, 0.055, 5.46);
  for (const z of [2.12, 5.88]) {
    for (let i = -3; i <= 3; i++)
      box(i % 2 ? oak : 0xbe804e, 0.35, 1.7, z + i * 0.22, 0.1, 1.56, 0.124);
    box(0xffc77e, 0.62, 1.54, z, 0.5, 0.045, 1.55, true);
  }
  // Boardroom with a luminous wall display, suspended diffuser and leather chairs.
  box(0x865331, 9.84, 1.19, 0.62, 3.29, 2.38, 0.17);
  box(0x15293e, 9.84, 1.41, 0.734, 1.98, 1.09, 0.08);
  box(0x599eb4, 9.84, 1.41, 0.781, 1.83, 0.922, 0.025, true);
  for (const z of [0.55, 2.36, 4.18, 5.26]) box(steel, 8.21, 1.21, z, 0.055, 2.42, 0.048);
  box(steel, 8.21, 2.42, 2.9, 0.062, 0.051, 4.76);
  box(oak, 9.84, 0.729, 3.04, 1.15, 0.081, 2.72);
  for (const z of [2.21, 3.87]) {
    box(0x9c633b, 9.84, 0.35, z, 0.32, 0.7, 0.32);
    box(steel, 9.84, 2.656, z, 0.018, 1.088, 0.018);
  }
  for (const s of [-1, 1])
    for (const z of [2.17, 3.04, 3.91]) {
      box(steel, 9.84 + s * 0.93, 0.22, z, 0.145, 0.44, 0.13);
      box(0x296065, 9.84 + s * 0.93, 0.445, z, 0.48, 0.115, 0.503);
      box(0x548081, 9.84 + s * 1.14, 0.694, z, 0.094, 0.513, 0.485);
    }
  box(lamp, 9.84, 2.103, 3.04, 0.111, 0.071, 2.33, true);
  pool(9.84, 3.04, 2.12, 2.25);

  box(0x855940, 9.65, 0.019, 6.87, 3.15, 0.038, 1.84);
  box(0xf3d3a6, 9.25, 0.241, 6.03, 2.29, 0.438, 0.85);
  box(0xffe1ba, 9.25, 0.567, 5.73, 2.29, 0.394, 0.251);
  box(0xce7344, 10.74, 0.34, 7.14, 0.82, 0.62, 0.8);
  box(0x835641, 9.58, 0.215, 7.03, 0.39, 0.354, 0.39);
  box(0xead6be, 9.58, 0.389, 7.03, 0.785, 0.063, 0.785);
  pool(7.15, 3.91, 1.18, 2.58);
  pool(7.16, 6.64, 0.84, 1.26);
  // Faceted fans keep a recognisable organic silhouette at tower scale.
  for (const [x, z] of [
    [0.89, 7.21],
    [11.22, 1.03],
    [7.32, 7.28],
    [7.56, 0.85],
    [10.97, 6.03],
  ]) {
    box(0xc69368, x, 0.208, z, 0.35, 0.416, 0.35);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        u = Math.cos(a),
        v = Math.sin(a),
        h = 1.53 - i * 0.108,
        r = 0.12 + i * 0.059;
      const shade = new T.Color(i % 2 ? 0x57945f : 0x357962);
      const b = solid.vertex(x, 0.35, z, shade, 1, 0.36);
      solid.vertex(
        x + r * u * 0.49 - 0.125 * v,
        h * 0.76,
        z + r * v * 0.49 + 0.125 * u,
        shade,
        1,
        0.65,
      );
      solid.vertex(x + r * u, h, z + r * v, shade);
      solid.vertex(x + r * u * 0.49 + 0.125 * v, h * 0.76, z + r * v * 0.49 - 0.125 * u, shade);
      solid.quad(b, b + 1, b + 2, b + 3);
      solid.quad(b, b + 3, b + 2, b + 1);
    }
  }

  // Two continuous curtain walls. Narrow highlights and broad reflections fall off
  // around eye level, leaving the interior legible from the opposite corner too.
  for (const front of [true, false]) {
    const n = front ? 12 : 8;
    const trim = (
      colour: number,
      u: number,
      y: number,
      w: number,
      h: number,
      d: number,
      lit = false,
    ) =>
      box(colour, front ? u : 11.955, y, front ? 7.955 : u, front ? w : d, h, front ? d : w, lit);
    for (let i = 0; i <= n; i++) {
      if (i === n && !front) break;
      trim(0x435e74, 0.045 + (i * (n - 0.09)) / n, 1.6, 0.05, 3.2, 0.079);
    }
    trim(0x425976, n / 2, 0.075, n, 0.15, 0.087);
    trim(lamp, n / 2, 3.144, n, 0.079, 0.089, true);
    trim(0x85a7c0, n / 2, 0.17, n, 0.025, 0.088);
    for (let i = 0; i < n; i++) {
      const cool = new T.Color([0x65bbf7, 0x527fbe, 0x91c5ee, 0x337dbe, 0x82bdec][i % 5]);
      const rim = new T.Color(0xffc279);
      const alpha = 0.084 + ((i * 7) % 5) * 0.017;
      for (const [j, u] of [i + 0.025, i + 0.076, i + 0.18, i + 0.975].entries()) {
        const glint = j === 1 ? 0.22 : 0;
        for (const [k, y] of [0.167, 0.58, 2.27, 2.8, 3.11].entries()) {
          const p = glass.vertex(
            front ? u : 11.95,
            y,
            front ? 7.95 : u,
            k === 4 ? rim : cool,
            [alpha + 0.075, alpha * 0.63, alpha, alpha * 0.36, 0.31][k] + glint,
          );
          if (j && k) glass.quad(p - 6, p - 5, p, p - 1);
        }
      }
    }
  }
  cube.dispose();
  level.add(
    solid.mesh("Night office", 0),
    pools.mesh("Downlight pools", 1),
    glass.mesh("Curtain walls", 2),
  );
  return level;
}
