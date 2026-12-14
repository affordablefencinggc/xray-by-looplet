import * as THREE from "three";

export type PbrSurfaceKind =
  | "render"
  | "brick"
  | "breeze-block"
  | "timber"
  | "fluted"
  | "metal-roof"
  | "concrete"
  | "asphalt"
  | "glass"
  | "dark-frame"
  | "ground";

export type PbrTexturePair = {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  normalScale: number;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  bumpScale: number;
  roughness: number;
  metalness: number;
};

export type PresentPbrLibrary = {
  get: (kind: PbrSurfaceKind) => PbrTexturePair | null;
  dispose: () => void;
};

/**
 * Classifies a SourceBuilding material key & category into a physically grounded
 * procedural architectural material family for Present Mode.
 */
export function classifyPbrSurface(materialKey: string, category: string): PbrSurfaceKind {
  const key = `${materialKey} ${category}`.toLowerCase();
  if (/glass|glaz|window|curtain|pool|water/.test(key)) return "glass";
  if (/batten-black|mullion|frame|steel|column|beam|balustrad|handrail|gutter/.test(key)) return "dark-frame";
  if (/breeze|hit-and-miss|screen-brick/.test(key)) return "breeze-block";
  if (/brick|masonry|block|stone|terracotta/.test(key)) return "brick";
  if (/timber|wood|deck|cedar|soffit|eave|batten|pergola|stair|door|leaf/.test(key)) return "timber";
  if (/flut|corrug|cladding|axon|fence|metal|colorbond/.test(key)) return "fluted";
  if (/roof|fascia/.test(key)) return "metal-roof";
  if (/asphalt|bitumen|roadway|street/.test(key)) return "asphalt";
  if (/slab|concrete|footing|pier|driveway|path|paving|floor|kerb/.test(key)) return "concrete";
  if (/terrain|ground|site|landscape|lawn/.test(key)) return "ground";
  return "render";
}

/**
 * Generates deterministic world-metre box-projected UVs onto an indexed or non-indexed
 * BufferGeometry so procedural brick courses, timber soffit planks, and fluted ribs
 * render at true architectural scale (1 UV unit = 1 metre) without distortion.
 * Call `computeCreaseNormals` before this so face normals are exact and un-smeared.
 */
export function ensureWorldBoxUVs(geometry: THREE.BufferGeometry): void {
  if (geometry.getAttribute("uv")) return;
  const pos = geometry.getAttribute("position");
  if (!pos || pos.count === 0) return;
  let norm = geometry.getAttribute("normal");
  if (!norm) {
    geometry.computeVertexNormals();
    norm = geometry.getAttribute("normal");
  }
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm ? norm.getX(i) : 0);
    const ny = Math.abs(norm ? norm.getY(i) : 1);
    const nz = Math.abs(norm ? norm.getZ(i) : 0);
    let u = x;
    let v = z;
    if (ny >= nx && ny >= nz) {
      // Horizontal surfaces (slabs, soffits, roofs)
      u = x;
      v = z;
    } else if (nx >= nz) {
      // East/West walls
      u = z;
      v = y;
    } else {
      // North/South walls
      u = x;
      v = y;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

function hash2i(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Seamless tileable periodic 2D value noise over [0, 1)^2 with integer period `period`. */
function periodicNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = (((u % 1) + 1) % 1) * period;
  const y = (((v % 1) + 1) % 1) * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x1, y0, seed);
  const n01 = hash2i(x0, y1, seed);
  const n11 = hash2i(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * fx;
  const nx1 = n01 + (n11 - n01) * fx;
  return nx0 + (nx1 - nx0) * fy;
}

/** Multi-octave seamless periodic fBM in [0, 1]. */
function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise2D(u, v, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Converts a periodic [0, 1] Float32 heightfield into tangent-space RGBA normal map bytes
 * using a 3x3 Sobel filter with seamless wrap-around boundaries.
 */
export function heightFieldToNormalRgba(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx]!;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dX * strength;
      const ny = dY * strength;
      const nz = 1;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function finalizePbrFromBuffers(
  size: number,
  albedoRgba: Uint8ClampedArray,
  heightField: Float32Array,
  roughField: Float32Array,
  opts: {
    repeatX: number;
    repeatY: number;
    normalStrength: number;
    normalScale: number;
    bumpScale: number;
    roughness: number;
    metalness: number;
  },
): PbrTexturePair {
  const [albedoC, aCtx] = makeCanvas(size);
  const aImg = aCtx.createImageData(size, size);
  aImg.data.set(albedoRgba);
  aCtx.putImageData(aImg, 0, 0);

  const [normalC, nCtx] = makeCanvas(size);
  const nImg = nCtx.createImageData(size, size);
  nImg.data.set(heightFieldToNormalRgba(heightField, size, opts.normalStrength));
  nCtx.putImageData(nImg, 0, 0);

  const [roughC, rCtx] = makeCanvas(size);
  const rImg = rCtx.createImageData(size, size);
  const [bumpC, bCtx] = makeCanvas(size);
  const bImg = bCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const rv = clampByte(roughField[i]! * 255);
    const bv = clampByte(heightField[i]! * 255);
    const o = i * 4;
    rImg.data[o] = rv;
    rImg.data[o + 1] = rv;
    rImg.data[o + 2] = rv;
    rImg.data[o + 3] = 255;
    bImg.data[o] = bv;
    bImg.data[o + 1] = bv;
    bImg.data[o + 2] = bv;
    bImg.data[o + 3] = 255;
  }
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(albedoC, opts.repeatX, opts.repeatY, true),
    normalMap: finalizeTexture(normalC, opts.repeatX, opts.repeatY, false),
    normalScale: opts.normalScale,
    roughnessMap: finalizeTexture(roughC, opts.repeatX, opts.repeatY, false),
    bumpMap: finalizeTexture(bumpC, opts.repeatX, opts.repeatY, false),
    bumpScale: opts.bumpScale,
    roughness: opts.roughness,
    metalness: opts.metalness,
  };
}

/** Coastal hand-trowelled lime / acrylic render — warm mineral mottling & subtle trowel relief. */
function buildRenderTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = periodicFbm(u, v, 4, 3, 11);
      const trowel = periodicFbm(u * 1.0 + macro * 0.08, v * 0.65, 8, 3, 29);
      const grain = periodicNoise2D(u, v, 96, 47);

      const h = 0.5 + (trowel - 0.5) * 0.45 + (grain - 0.5) * 0.16;
      const idx = y * size + x;
      height[idx] = Math.max(0, Math.min(1, h));
      rough[idx] = Math.max(0.76, Math.min(0.95, 0.84 + (grain - 0.5) * 0.1 + (0.5 - macro) * 0.06));

      // Warm coastal lime-wash off-white with organic clouding
      const drift = (macro - 0.5) * 16 + (trowel - 0.5) * 8 + (grain - 0.5) * 5;
      const o = idx * 4;
      albedo[o] = clampByte(241 + drift);
      albedo[o + 1] = clampByte(236 + drift * 0.96);
      albedo[o + 2] = clampByte(227 + drift * 0.9);
      albedo[o + 3] = 255;
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.55,
    repeatY: 0.55,
    normalStrength: 1.35,
    normalScale: 0.42,
    bumpScale: 0.014,
    roughness: 0.88,
    metalness: 0.01,
  });
}

/** Australian handmade coastal pale-warm face brick with bevelled sandy lime mortar. */
function buildBrickTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const rows = 12; // ~1.0 m tall = 12 standard brick courses
  const cols = 4;  // ~1.0 m wide = 4 standard 230 mm bricks + 10 mm perpends
  const palette: ReadonlyArray<[number, number, number]> = [
    [206, 179, 155],
    [194, 165, 141],
    [214, 191, 168],
    [183, 152, 129],
    [201, 175, 152],
    [173, 143, 122],
    [219, 199, 178],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const fy = v * rows;
    const r = Math.floor(fy);
    const ly = fy - r; // 0..1 within course
    const rowShift = r % 2 === 1 ? 0.5 : 0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fx = u * cols + rowShift;
      const c = Math.floor(fx);
      const lx = fx - c; // 0..1 within brick

      const mortarY = 0.13; // ~10 mm horizontal bed joint
      const mortarX = 0.044; // ~10 mm vertical perpend joint
      const bevelY = 0.045;
      const bevelX = 0.022;

      // Subtle hand-laid organic wobble on mortar edge
      const wobble = (periodicNoise2D(u, v, 32, 103) - 0.5) * 0.018;
      const dxEdge = Math.min(lx, 1 - lx) - (mortarX * 0.5 + wobble * 0.5);
      const dyEdge = Math.min(ly, 1 - ly) - (mortarY * 0.5 + wobble);

      const grain = periodicFbm(u, v, 24, 3, 131);
      const micro = periodicNoise2D(u, v, 128, 157);
      const idx = y * size + x;
      const o = idx * 4;

      if (dxEdge < 0 || dyEdge < 0) {
        // Recessed pale sandy-lime mortar bed
        const mDrift = (grain - 0.5) * 20 + (micro - 0.5) * 14;
        albedo[o] = clampByte(214 + mDrift);
        albedo[o + 1] = clampByte(206 + mDrift);
        albedo[o + 2] = clampByte(192 + mDrift);
        albedo[o + 3] = 255;
        height[idx] = Math.max(0.05, Math.min(0.32, 0.16 + (micro - 0.5) * 0.12));
        rough[idx] = 0.96;
      } else {
        const brickHash = hash2i(((c % cols) + cols) % cols, r, 73);
        const pal = palette[Math.floor(brickHash * palette.length) % palette.length]!;
        const edgeX = Math.min(1, dxEdge / bevelX);
        const edgeY = Math.min(1, dyEdge / bevelY);
        const bevel = Math.min(edgeX, edgeY);
        const kilnShade = 0.88 + 0.16 * hash2i(((c % cols) + cols) % cols, r, 191);
        const mottle = (grain - 0.5) * 26 + (micro - 0.5) * 10;
        // Subtle crevice darkening near mortar joints + soft underside shadow
        const ao = 0.86 + 0.14 * bevel - (ly > 0.78 ? 0.05 : 0);

        albedo[o] = clampByte((pal[0] * kilnShade + mottle) * ao);
        albedo[o + 1] = clampByte((pal[1] * kilnShade + mottle * 0.92) * ao);
        albedo[o + 2] = clampByte((pal[2] * kilnShade + mottle * 0.86) * ao);
        albedo[o + 3] = 255;

        const faceHeight = 0.55 + 0.34 * bevel + (grain - 0.5) * 0.12 + (micro - 0.5) * 0.05;
        height[idx] = Math.max(0.25, Math.min(1, faceHeight));
        rough[idx] = Math.max(0.72, Math.min(0.92, 0.82 + (0.5 - grain) * 0.12));
      }
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.92,
    repeatY: 0.92,
    normalStrength: 3.1,
    normalScale: 0.88,
    bumpScale: 0.035,
    roughness: 0.92,
    metalness: 0.02,
  });
}

/** Architectural hit-and-miss breeze-block screen masonry with deep recessed shadow apertures. */
function buildBreezeBlockTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const rows = 10;
  const cols = 6;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const fy = v * rows;
    const r = Math.floor(fy);
    const ly = fy - r;
    const shift = r % 2 === 1 ? 0.5 : 0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fx = u * cols + shift;
      const c = Math.floor(fx);
      const lx = fx - c;

      const grain = periodicFbm(u, v, 24, 3, 223);
      const isAperture = lx > 0.56 && lx < 0.92 && ly > 0.18 && ly < 0.84;
      const idx = y * size + x;
      const o = idx * 4;

      if (isAperture) {
        // Deep shaded void between hit-and-miss bricks
        const depthGrad = 1 - Math.min(1, (ly - 0.18) / 0.25) * 0.4;
        albedo[o] = clampByte(34 * depthGrad);
        albedo[o + 1] = clampByte(29 * depthGrad);
        albedo[o + 2] = clampByte(26 * depthGrad);
        albedo[o + 3] = 255;
        height[idx] = 0.02;
        rough[idx] = 0.98;
      } else {
        const brickTone = 0.92 + 0.14 * hash2i(((c % cols) + cols) % cols, r, 241);
        const mottle = (grain - 0.5) * 20;
        const isMortar = ly < 0.14 || ly > 0.88;
        albedo[o] = clampByte((isMortar ? 208 : 196) * brickTone + mottle);
        albedo[o + 1] = clampByte((isMortar ? 198 : 172) * brickTone + mottle * 0.9);
        albedo[o + 2] = clampByte((isMortar ? 184 : 151) * brickTone + mottle * 0.85);
        albedo[o + 3] = 255;
        height[idx] = isMortar ? 0.52 : 0.88 + (grain - 0.5) * 0.08;
        rough[idx] = isMortar ? 0.96 : 0.84;
      }
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.95,
    repeatY: 0.95,
    normalStrength: 4.0,
    normalScale: 1.0,
    bumpScale: 0.045,
    roughness: 0.92,
    metalness: 0.01,
  });
}

/** Warm Australian Spotted-Gum / Blackbutt architectural timber soffit & cladding boards. */
function buildTimberTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const planks = 8;
  const tones: ReadonlyArray<[number, number, number]> = [
    [186, 132, 82],
    [172, 117, 70],
    [196, 144, 94],
    [160, 108, 63],
    [181, 128, 78],
    [191, 139, 89],
    [168, 114, 68],
    [177, 124, 76],
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const fp = v * planks;
    const p = Math.floor(fp);
    const lp = fp - p;
    const base = tones[p % tones.length]!;
    const plankOffset = hash2i(p, 7, 307) * 5.0;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const o = idx * 4;

      // V-groove shadow-line joint between timber boards
      const edgeDist = Math.min(lp, 1 - lp);
      const grooveW = 0.055;
      if (edgeDist < grooveW) {
        const g = edgeDist / grooveW;
        const ao = 0.34 + 0.66 * g;
        albedo[o] = clampByte(base[0] * ao * 0.68);
        albedo[o + 1] = clampByte(base[1] * ao * 0.64);
        albedo[o + 2] = clampByte(base[2] * ao * 0.58);
        albedo[o + 3] = 255;
        height[idx] = 0.1 + 0.72 * g;
        rough[idx] = 0.94 - 0.32 * g;
        continue;
      }

      // Flowing cathedral woodgrain rings stretched along board length (u)
      const warp = periodicFbm(u * 0.5 + plankOffset, lp * 0.35, 4, 3, 331 + p * 13);
      const rings = Math.sin((lp * 6.5 + warp * 4.2) * Math.PI * 2) * 0.5 + 0.5;
      const fineFiber = periodicNoise2D(u, v * 4, 32, 359 + p * 7);
      const grainShade = 0.87 + 0.22 * rings + (fineFiber - 0.5) * 0.08;

      albedo[o] = clampByte(base[0] * grainShade);
      albedo[o + 1] = clampByte(base[1] * grainShade * 0.98);
      albedo[o + 2] = clampByte(base[2] * grainShade * 0.94);
      albedo[o + 3] = 255;

      height[idx] = Math.max(0.55, Math.min(1, 0.82 + (rings - 0.5) * 0.14 + (fineFiber - 0.5) * 0.06));
      rough[idx] = Math.max(0.46, Math.min(0.76, 0.58 + (0.5 - rings) * 0.14));
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.75,
    repeatY: 0.75,
    normalStrength: 2.3,
    normalScale: 0.65,
    bumpScale: 0.024,
    roughness: 0.72,
    metalness: 0.03,
  });
}

/** Architectural fluted vertical cladding / Scyon Axon / vertical batten panels. */
function buildFlutedTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const ribs = 18;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fr = u * ribs;
      const local = fr - Math.floor(fr); // 0..1 across one batten+gap cycle
      const micro = periodicNoise2D(u, v, 64, 419);

      // Architectural chamfered vertical rib with deep shadow valley
      let profile: number;
      if (local < 0.22) {
        profile = 0.08;
      } else if (local < 0.30) {
        profile = 0.08 + ((local - 0.22) / 0.08) * 0.87;
      } else if (local < 0.86) {
        profile = 0.95;
      } else if (local < 0.94) {
        profile = 0.95 - ((local - 0.86) / 0.08) * 0.87;
      } else {
        profile = 0.08;
      }

      const idx = y * size + x;
      const o = idx * 4;
      const valleyAo = 0.42 + 0.58 * profile;
      const grain = (micro - 0.5) * 8;
      albedo[o] = clampByte(206 * valleyAo + grain);
      albedo[o + 1] = clampByte(200 * valleyAo + grain);
      albedo[o + 2] = clampByte(192 * valleyAo + grain);
      albedo[o + 3] = 255;

      height[idx] = Math.max(0.05, Math.min(1, profile + (micro - 0.5) * 0.03));
      rough[idx] = profile > 0.5 ? 0.56 + (micro - 0.5) * 0.08 : 0.94;
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 1.0,
    repeatY: 1.0,
    normalStrength: 3.4,
    normalScale: 0.92,
    bumpScale: 0.038,
    roughness: 0.72,
    metalness: 0.14,
  });
}

/** Standing-seam Colorbond architectural metal roof sheeting. */
function buildMetalRoofTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const seams = 8;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fs = u * seams;
      const local = fs - Math.floor(fs);
      const micro = periodicNoise2D(u, v, 48, 503);

      let rib = 0.28;
      if (local < 0.07) {
        rib = 0.28 + (local / 0.07) * 0.67;
      } else if (local < 0.14) {
        rib = 0.95;
      } else if (local < 0.20) {
        rib = 0.95 - ((local - 0.14) / 0.06) * 0.67;
      } else if (local > 0.48 && local < 0.52) {
        // Subtle mid-pan stiffener flute
        rib = 0.38;
      }

      const idx = y * size + x;
      const o = idx * 4;
      const shade = 208 + (rib - 0.28) * 32 + (micro - 0.5) * 7;
      albedo[o] = clampByte(shade);
      albedo[o + 1] = clampByte(shade + 3);
      albedo[o + 2] = clampByte(shade + 7);
      albedo[o + 3] = 255;

      height[idx] = Math.max(0.1, Math.min(1, rib));
      rough[idx] = Math.max(0.32, Math.min(0.54, 0.42 + (micro - 0.5) * 0.08));
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.85,
    repeatY: 0.85,
    normalStrength: 2.8,
    normalScale: 0.72,
    bumpScale: 0.026,
    roughness: 0.46,
    metalness: 0.36,
  });
}

/** Honed / brushed architectural concrete for cantilevers, driveways, stairs & kerbs. */
function buildConcreteTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cloud = periodicFbm(u, v, 4, 3, 601);
      const agg = periodicNoise2D(u, v, 96, 617);
      const isJoint = x >= size - 3 || y >= size - 3;

      const idx = y * size + x;
      const o = idx * 4;
      if (isJoint) {
        albedo[o] = 152;
        albedo[o + 1] = 148;
        albedo[o + 2] = 140;
        albedo[o + 3] = 255;
        height[idx] = 0.14;
        rough[idx] = 0.96;
      } else {
        const drift = (cloud - 0.5) * 22 + (agg - 0.5) * 14;
        albedo[o] = clampByte(226 + drift);
        albedo[o + 1] = clampByte(222 + drift);
        albedo[o + 2] = clampByte(214 + drift);
        albedo[o + 3] = 255;
        height[idx] = Math.max(0.25, Math.min(0.95, 0.65 + (cloud - 0.5) * 0.18 + (agg - 0.5) * 0.15));
        rough[idx] = Math.max(0.72, Math.min(0.94, 0.82 + (agg - 0.5) * 0.12));
      }
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.42,
    repeatY: 0.42,
    normalStrength: 1.8,
    normalScale: 0.5,
    bumpScale: 0.018,
    roughness: 0.86,
    metalness: 0.02,
  });
}

/** Weathered coastal suburban road asphalt with subtle fine aggregate sparkle & tyre-track tonal variation. */
function buildAsphaltTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wear = periodicFbm(u * 0.5, v, 4, 3, 701);
      const gravel = periodicNoise2D(u, v, 128, 727);
      const fine = hash2i(x, y, 743);

      const idx = y * size + x;
      const o = idx * 4;
      const base = 78 + (wear - 0.5) * 22 + (gravel - 0.5) * 26 + (fine - 0.5) * 16;
      albedo[o] = clampByte(base);
      albedo[o + 1] = clampByte(base + 2);
      albedo[o + 2] = clampByte(base + 6);
      albedo[o + 3] = 255;

      height[idx] = Math.max(0.1, Math.min(1, 0.5 + (gravel - 0.5) * 0.42 + (fine - 0.5) * 0.28));
      rough[idx] = Math.max(0.72, Math.min(0.98, 0.88 - (wear - 0.5) * 0.14 + (fine - 0.5) * 0.08));
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.55,
    repeatY: 0.55,
    normalStrength: 2.2,
    normalScale: 0.62,
    bumpScale: 0.022,
    roughness: 0.92,
    metalness: 0.03,
  });
}

/** Natural Australian coastal Kikuyu / Buffalo lawn turf — authentic olive-earth blades, thatch flecks & deep root shadow. */
function buildGroundTextures(): PbrTexturePair {
  const size = 512;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  // Start with rich dark earthy root-soil bed + broad organic tonal mottling
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const patch = periodicFbm(u, v, 3, 3, 811);
      const tuft = periodicFbm(u, v, 12, 3, 829);
      const micro = hash2i(x, y, 853);
      const dryPatch = Math.max(0, periodicFbm(u, v, 5, 2, 877) - 0.54) * 2.1;

      const idx = y * size + x;
      const o = idx * 4;
      // Earthy olive-sage coastal turf (no cartoon lime green!) with warm dry-thatch undertone
      const r = 74 + (patch - 0.5) * 24 + (tuft - 0.5) * 22 + dryPatch * 34 + (micro - 0.5) * 16;
      const g = 92 + (patch - 0.5) * 22 + (tuft - 0.5) * 24 + dryPatch * 22 + (micro - 0.5) * 18;
      const b = 46 + (patch - 0.5) * 12 + (tuft - 0.5) * 14 + dryPatch * 10 + (micro - 0.5) * 10;
      albedo[o] = clampByte(r);
      albedo[o + 1] = clampByte(g);
      albedo[o + 2] = clampByte(b);
      albedo[o + 3] = 255;

      height[idx] = Math.max(0.06, Math.min(0.65, 0.28 + (tuft - 0.5) * 0.3 + (micro - 0.5) * 0.2));
      rough[idx] = Math.max(0.88, Math.min(0.99, 0.94 + (0.5 - micro) * 0.08));
    }
  }

  // Stamp 7,500 crisp individual organic overlapping grass & thatch blades with directional weave (seamless wrap)
  let seed = 8893;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bladeTones: ReadonlyArray<[number, number, number]> = [
    [98, 118, 56],   // sunlit olive blade
    [82, 102, 48],   // mid coastal turf
    [66, 84, 40],    // shaded deep green blade
    [114, 126, 66],  // warm yellow-olive tip
    [126, 118, 76],  // natural dry kikuyu thatch strand
    [52, 68, 34],    // dense under-canopy blade
  ];

  for (let i = 0; i < 7500; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 5 + rand() * 11;
    const ang = rand() * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const col = bladeTones[Math.floor(rand() * bladeTones.length)]!;
    const bladeH = 0.55 + rand() * 0.42;
    const steps = Math.ceil(len);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = ((Math.round(x0 + dx * s) % size) + size) % size;
      const py = ((Math.round(y0 + dy * s) % size) + size) % size;
      const idx = py * size + px;
      const o = idx * 4;
      // Blend blade smoothly from shaded root (t=0) to brighter tip (t=1)
      const tipLift = 0.78 + t * 0.34;
      const alpha = 0.65;
      albedo[o] = clampByte(albedo[o]! * (1 - alpha) + col[0] * tipLift * alpha);
      albedo[o + 1] = clampByte(albedo[o + 1]! * (1 - alpha) + col[1] * tipLift * alpha);
      albedo[o + 2] = clampByte(albedo[o + 2]! * (1 - alpha) + col[2] * tipLift * alpha);
      height[idx] = Math.max(height[idx]!, Math.min(1, bladeH * (0.65 + 0.35 * t)));
      rough[idx] = Math.min(0.98, 0.86 + (1 - t) * 0.1);
    }
  }

  return finalizePbrFromBuffers(size, albedo, height, rough, {
    repeatX: 0.62,
    repeatY: 0.62,
    normalStrength: 3.2,
    normalScale: 0.92,
    bumpScale: 0.032,
    roughness: 0.96,
    metalness: 0.0,
  });
}

/**
 * Lazily builds & caches CC0 procedural PBR CanvasTextures (albedo + tangent-space normal +
 * roughness + bump) for Present Mode. Always dispose when the 3D scene unmounts.
 */
export function createPresentPbrLibrary(): PresentPbrLibrary {
  const cache = new Map<PbrSurfaceKind, PbrTexturePair | null>();

  const build = (kind: PbrSurfaceKind): PbrTexturePair | null => {
    if (typeof document === "undefined") return null;
    switch (kind) {
      case "render":
        return buildRenderTextures();
      case "brick":
        return buildBrickTextures();
      case "breeze-block":
        return buildBreezeBlockTextures();
      case "timber":
        return buildTimberTextures();
      case "fluted":
        return buildFlutedTextures();
      case "metal-roof":
        return buildMetalRoofTextures();
      case "concrete":
        return buildConcreteTextures();
      case "asphalt":
        return buildAsphaltTextures();
      case "ground":
        return buildGroundTextures();
      case "glass":
      case "dark-frame":
        return null;
    }
  };

  return {
    get(kind) {
      if (!cache.has(kind)) cache.set(kind, build(kind));
      return cache.get(kind) ?? null;
    },
    dispose() {
      for (const entry of cache.values()) {
        if (!entry) continue;
        entry.map.dispose();
        entry.normalMap.dispose();
        entry.roughnessMap.dispose();
        entry.bumpMap.dispose();
      }
      cache.clear();
    },
  };
}
