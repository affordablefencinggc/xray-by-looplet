import * as THREE from "three";

export type PbrSurfaceKind =
  | "render"
  | "brick"
  | "timber"
  | "fluted"
  | "metal-roof"
  | "concrete"
  | "glass"
  | "dark-frame"
  | "ground";

export type PbrTexturePair = {
  map: THREE.CanvasTexture;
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
  if (/mullion|frame|steel|column|beam|balustrad|handrail|gutter/.test(key)) return "dark-frame";
  if (/brick|masonry|block|stone|terracotta/.test(key)) return "brick";
  if (/timber|wood|deck|cedar|soffit|eave|batten|pergola|stair|door|leaf/.test(key)) return "timber";
  if (/flut|corrug|cladding|axon|fence|metal|colorbond/.test(key)) return "fluted";
  if (/roof|fascia/.test(key)) return "metal-roof";
  if (/slab|concrete|footing|pier|driveway|path|paving|floor/.test(key)) return "concrete";
  if (/terrain|ground|site|landscape|lawn/.test(key)) return "ground";
  return "render";
}

/**
 * Generates deterministic world-metre box-projected UVs onto an indexed or non-indexed
 * BufferGeometry so procedural brick courses, timber soffit planks, and fluted ribs
 * render at true architectural scale (1 UV unit = 1 metre) without distortion.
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

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildRenderTextures(): PbrTexturePair {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  aCtx.fillStyle = "#f2eee6";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Fine hand-trowelled architectural plaster grain
  for (let i = 0; i < 4200; i += 1) {
    const x = Math.floor(deterministicHash(i * 3 + 1) * size);
    const y = Math.floor(deterministicHash(i * 3 + 2) * size);
    const tone = deterministicHash(i * 3 + 3);
    const shade = 232 + Math.floor(tone * 18);
    aCtx.fillStyle = `rgb(${shade},${shade - 3},${shade - 8})`;
    aCtx.fillRect(x, y, 2, 2);
    const bShade = 114 + Math.floor(tone * 28);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, 2, 2);
  }
  return {
    map: finalizeTexture(albedoC, 0.8, 0.8, true),
    bumpMap: finalizeTexture(bumpC, 0.8, 0.8, false),
    bumpScale: 0.012,
    roughness: 0.84,
    metalness: 0.02,
  };
}

function buildBrickTextures(): PbrTexturePair {
  const size = 512;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  // Mortar bed
  aCtx.fillStyle = "#d9d2c5";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#484848";
  bCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const mortar = 4;

  // Handmade coastal pale-warm face brick palette
  const palette = ["#c8b39e", "#bea68f", "#cbb9a4", "#b49b85", "#d2c2ae", "#a98f79"];
  for (let r = 0; r < rows; r += 1) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0;
    for (let c = -1; c <= cols; c += 1) {
      const x = c * colW + offset + mortar * 0.5;
      const y = r * rowH + mortar * 0.5;
      const w = colW - mortar;
      const h = rowH - mortar;
      const pick = Math.floor(deterministicHash(r * 31 + c * 17 + 5) * palette.length);
      aCtx.fillStyle = palette[pick]!;
      aCtx.fillRect(x, y, w, h);

      // Subtle brick surface mottling
      const bright = 175 + Math.floor(deterministicHash(r * 19 + c * 43) * 45);
      bCtx.fillStyle = `rgb(${bright},${bright},${bright})`;
      bCtx.fillRect(x, y, w, h);

      aCtx.fillStyle = "rgba(92, 72, 56, 0.09)";
      aCtx.fillRect(x, y + h - 3, w, 3);
    }
  }
  return {
    map: finalizeTexture(albedoC, 0.95, 0.95, true),
    bumpMap: finalizeTexture(bumpC, 0.95, 0.95, false),
    bumpScale: 0.032,
    roughness: 0.86,
    metalness: 0.02,
  };
}

function buildTimberTextures(): PbrTexturePair {
  const size = 512;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  const planks = 8;
  const plankH = size / planks;
  const tones = ["#b37f4f", "#a67142", "#bc8959", "#9b673b", "#ad7848"];

  for (let p = 0; p < planks; p += 1) {
    const y = p * plankH;
    const base = tones[p % tones.length]!;
    aCtx.fillStyle = base;
    aCtx.fillRect(0, y, size, plankH);
    bCtx.fillStyle = "#a6a6a6";
    bCtx.fillRect(0, y, size, plankH);

    // Fine linear wood grain streaks
    for (let g = 0; g < 18; g += 1) {
      const gy = y + 3 + deterministicHash(p * 53 + g * 11) * (plankH - 6);
      aCtx.fillStyle = g % 2 === 0 ? "rgba(74, 42, 18, 0.14)" : "rgba(235, 198, 152, 0.12)";
      aCtx.fillRect(0, gy, size, 1.5);
      bCtx.fillStyle = g % 2 === 0 ? "#8a8a8a" : "#bebebe";
      bCtx.fillRect(0, gy, size, 1.5);
    }

    // Shadow-line seam between boards
    aCtx.fillStyle = "#52341b";
    aCtx.fillRect(0, y + plankH - 3, size, 3);
    bCtx.fillStyle = "#262626";
    bCtx.fillRect(0, y + plankH - 3, size, 3);
  }
  return {
    map: finalizeTexture(albedoC, 0.9, 0.9, true),
    bumpMap: finalizeTexture(bumpC, 0.9, 0.9, false),
    bumpScale: 0.022,
    roughness: 0.64,
    metalness: 0.04,
  };
}

function buildFlutedTextures(): PbrTexturePair {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  const ribs = 16;
  const ribW = size / ribs;
  for (let x = 0; x < size; x += 1) {
    const phase = ((x % ribW) / ribW) * Math.PI * 2;
    const wave = 0.5 + 0.5 * Math.sin(phase);
    const c = Math.round(188 + wave * 34);
    aCtx.fillStyle = `rgb(${c},${c - 4},${c - 9})`;
    aCtx.fillRect(x, 0, 1, size);
    const b = Math.round(64 + wave * 165);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(x, 0, 1, size);
  }
  return {
    map: finalizeTexture(albedoC, 1.1, 1.1, true),
    bumpMap: finalizeTexture(bumpC, 1.1, 1.1, false),
    bumpScale: 0.036,
    roughness: 0.68,
    metalness: 0.16,
  };
}

function buildMetalRoofTextures(): PbrTexturePair {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  const seams = 8;
  const seamW = size / seams;
  aCtx.fillStyle = "#d5dadf";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#909090";
  bCtx.fillRect(0, 0, size, size);

  for (let s = 0; s < seams; s += 1) {
    const x = s * seamW;
    aCtx.fillStyle = "#b8c0c6";
    aCtx.fillRect(x, 0, 5, size);
    aCtx.fillStyle = "#eef1f4";
    aCtx.fillRect(x + 5, 0, 3, size);
    bCtx.fillStyle = "#e8e8e8";
    bCtx.fillRect(x + 1, 0, 5, size);
    bCtx.fillStyle = "#505050";
    bCtx.fillRect(x + 6, 0, 2, size);
  }
  return {
    map: finalizeTexture(albedoC, 0.85, 0.85, true),
    bumpMap: finalizeTexture(bumpC, 0.85, 0.85, false),
    bumpScale: 0.025,
    roughness: 0.44,
    metalness: 0.38,
  };
}

function buildConcreteTextures(): PbrTexturePair {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  aCtx.fillStyle = "#dedad2";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3600; i += 1) {
    const x = Math.floor(deterministicHash(i * 5 + 1) * size);
    const y = Math.floor(deterministicHash(i * 5 + 2) * size);
    const v = 204 + Math.floor(deterministicHash(i * 5 + 3) * 32);
    aCtx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    aCtx.fillRect(x, y, 2, 2);
    const bv = 112 + Math.floor(deterministicHash(i * 5 + 4) * 36);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }
  // Subtle expansion joint grid
  aCtx.fillStyle = "rgba(110, 106, 98, 0.28)";
  aCtx.fillRect(0, size - 2, size, 2);
  aCtx.fillRect(size - 2, 0, 2, size);
  bCtx.fillStyle = "#404040";
  bCtx.fillRect(0, size - 2, size, 2);
  bCtx.fillRect(size - 2, 0, 2, size);

  return {
    map: finalizeTexture(albedoC, 0.45, 0.45, true),
    bumpMap: finalizeTexture(bumpC, 0.45, 0.45, false),
    bumpScale: 0.018,
    roughness: 0.82,
    metalness: 0.03,
  };
}

function buildGroundTextures(): PbrTexturePair {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);

  aCtx.fillStyle = "#c9cbbd";
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4500; i += 1) {
    const x = Math.floor(deterministicHash(i * 7 + 1) * size);
    const y = Math.floor(deterministicHash(i * 7 + 2) * size);
    const t = deterministicHash(i * 7 + 3);
    const r = Math.round(186 + t * 24);
    const g = Math.round(192 + t * 22);
    const b = Math.round(176 + t * 18);
    aCtx.fillStyle = `rgb(${r},${g},${b})`;
    aCtx.fillRect(x, y, 2, 2);
    const bv = Math.round(108 + t * 40);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }
  return {
    map: finalizeTexture(albedoC, 0.35, 0.35, true),
    bumpMap: finalizeTexture(bumpC, 0.35, 0.35, false),
    bumpScale: 0.015,
    roughness: 0.95,
    metalness: 0,
  };
}

/**
 * Lazily builds & caches CC0 procedural PBR CanvasTextures for Present Mode.
 * Always dispose when the 3D scene unmounts.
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
      case "timber":
        return buildTimberTextures();
      case "fluted":
        return buildFlutedTextures();
      case "metal-roof":
        return buildMetalRoofTextures();
      case "concrete":
        return buildConcreteTextures();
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
        entry.bumpMap.dispose();
      }
      cache.clear();
    },
  };
}
