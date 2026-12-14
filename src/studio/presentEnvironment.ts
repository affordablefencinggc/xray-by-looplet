import * as THREE from "three";
import { getPresentTimePreset, sunOffsetFromPreset, type PresentTimePresetId } from "./presentMode.ts";
import { createPresentPbrLibrary } from "./pbrTextures.ts";
import type { studySurfaces } from "./studySurfaces.ts";

export type SkyAtmosphereParams = {
  turbidity: number;
  rayleigh: number;
  mieCoefficient: number;
  mieDirectionalG: number;
  elevationDeg: number;
  azimuthDeg: number;
  envIntensity: number;
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  groundColor: string;
  sunHaloColor: string;
  cloudAlpha: number;
};

export function skyAtmosphereForPreset(presetId: PresentTimePresetId): SkyAtmosphereParams {
  switch (presetId) {
    case "morning":
      return {
        turbidity: 2.8,
        rayleigh: 1.55,
        mieCoefficient: 0.0045,
        mieDirectionalG: 0.82,
        elevationDeg: 28,
        azimuthDeg: 118,
        envIntensity: 1.18,
        zenithColor: "#2664b8",
        midSkyColor: "#74ade4",
        horizonColor: "#dfeefb",
        groundColor: "#7c8d66",
        sunHaloColor: "#fff6dc",
        cloudAlpha: 0.44,
      };
    case "midday":
      return {
        turbidity: 2.1,
        rayleigh: 1.15,
        mieCoefficient: 0.003,
        mieDirectionalG: 0.78,
        elevationDeg: 62,
        azimuthDeg: 165,
        envIntensity: 1.25,
        zenithColor: "#1d5cb3",
        midSkyColor: "#66a7e6",
        horizonColor: "#dcedfb",
        groundColor: "#859471",
        sunHaloColor: "#ffffff",
        cloudAlpha: 0.38,
      };
    case "golden":
      return {
        turbidity: 6.5,
        rayleigh: 2.85,
        mieCoefficient: 0.009,
        mieDirectionalG: 0.88,
        elevationDeg: 15,
        azimuthDeg: 254,
        envIntensity: 1.05,
        zenithColor: "#2f4a7c",
        midSkyColor: "#b88a7d",
        horizonColor: "#f7c78f",
        groundColor: "#736852",
        sunHaloColor: "#ffdca8",
        cloudAlpha: 0.34,
      };
    case "dusk":
      return {
        turbidity: 8.0,
        rayleigh: 3.4,
        mieCoefficient: 0.012,
        mieDirectionalG: 0.84,
        elevationDeg: 5,
        azimuthDeg: 278,
        envIntensity: 0.68,
        zenithColor: "#0e1d3b",
        midSkyColor: "#2b4675",
        horizonColor: "#756a80",
        groundColor: "#2a332d",
        sunHaloColor: "#f2a779",
        cloudAlpha: 0.24,
      };
  }
}

export type SiteBoundsLike = {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
};

export type SiteContextLayout = {
  groundY: number;
  widthX: number;
  depthZ: number;
  cx: number;
  cz: number;
  lawnRadius: number;
  driveway: { x: number; z: number; w: number; d: number };
  pool: { x: number; z: number; w: number; d: number };
  fence: { x: number; zStart: number; zEnd: number; height: number };
  trees: Array<{ x: number; z: number; height: number; canopyRadius: number; seed: number }>;
  shrubs: Array<{ x: number; z: number; radius: number }>;
  car: { x: number; z: number; yaw: number };
  figures: Array<{ x: number; z: number; height: number }>;
};

/**
 * Computes non-overlapping architectural landscaping, driveway, pool, privacy fence,
 * eucalyptus canopy trees, ornamental planter grasses, and optional scale entourage strictly
 * outside the building's real bounding box so nothing ever clips into the authored building.
 */
export function computeSiteContextLayout(bounds: SiteBoundsLike): SiteContextLayout {
  const widthX = Math.max(4, bounds.max.x - bounds.min.x);
  const depthZ = Math.max(4, bounds.max.z - bounds.min.z);
  const cx = (bounds.min.x + bounds.max.x) * 0.5;
  const cz = (bounds.min.z + bounds.max.z) * 0.5;
  const groundY = bounds.min.y;
  const margin = Math.max(2.6, Math.min(5.5, Math.max(widthX, depthZ) * 0.18));
  const lawnRadius = Math.max(widthX, depthZ) * 3.4 + 28;

  const driveW = Math.min(5.6, Math.max(3.6, widthX * 0.34));
  const driveD = Math.min(18, Math.max(8.5, depthZ * 0.72));
  const driveX = cx + widthX * 0.22;
  const driveZ = bounds.max.z + driveD * 0.5 + 0.35;

  const poolW = Math.min(8.5, Math.max(4.5, widthX * 0.45));
  const poolD = Math.min(4.2, Math.max(2.8, depthZ * 0.28));
  const poolX = cx - widthX * 0.14;
  const poolZ = bounds.min.z - margin - poolD * 0.5;

  const fenceX = bounds.min.x - margin * 0.88;
  const fenceZStart = bounds.min.z - margin * 0.6;
  const fenceZEnd = bounds.max.z + driveD * 0.72;

  const padX = widthX * 0.5 + margin + 3.2;
  const padZ = depthZ * 0.5 + margin + 2.8;
  const trees = [
    { x: cx - padX - 1.6, z: cz + padZ * 0.85, height: 8.0, canopyRadius: 2.8, seed: 1 },
    { x: cx + padX + 2.0, z: cz + padZ * 0.92, height: 7.2, canopyRadius: 2.4, seed: 2 },
    { x: cx - padX - 2.4, z: cz - padZ * 0.45, height: 9.2, canopyRadius: 3.0, seed: 3 },
    { x: cx + padX + 2.5, z: cz - padZ * 0.78, height: 7.8, canopyRadius: 2.6, seed: 4 },
    { x: cx - padX * 0.55, z: bounds.min.z - margin - poolD - 3.5, height: 8.6, canopyRadius: 2.8, seed: 5 },
    { x: cx + padX * 0.62, z: bounds.min.z - margin - poolD - 2.8, height: 7.4, canopyRadius: 2.4, seed: 6 },
  ];

  const shrubs = [
    { x: bounds.min.x + widthX * 0.14, z: bounds.max.z + 1.15, radius: 0.56 },
    { x: bounds.min.x + widthX * 0.26, z: bounds.max.z + 1.08, radius: 0.48 },
    { x: bounds.min.x + widthX * 0.39, z: bounds.max.z + 1.12, radius: 0.50 },
    { x: driveX + driveW * 0.5 + 0.85, z: bounds.max.z + 2.1, radius: 0.54 },
    { x: driveX + driveW * 0.5 + 0.8, z: bounds.max.z + 4.4, radius: 0.46 },
    { x: driveX - driveW * 0.5 - 0.85, z: bounds.max.z + 3.4, radius: 0.48 },
    { x: poolX - poolW * 0.5 - 1.1, z: poolZ, radius: 0.54 },
  ];

  return {
    groundY,
    widthX,
    depthZ,
    cx,
    cz,
    lawnRadius,
    driveway: { x: driveX, z: driveZ, w: driveW, d: driveD },
    pool: { x: poolX, z: poolZ, w: poolW, d: poolD },
    fence: { x: fenceX, zStart: fenceZStart, zEnd: fenceZEnd, height: 1.85 },
    trees,
    shrubs,
    car: { x: driveX, z: bounds.max.z + Math.min(5.2, driveD * 0.45), yaw: Math.PI },
    figures: [
      { x: bounds.min.x + widthX * 0.42, z: bounds.max.z + 2.6, height: 1.74 },
      { x: bounds.min.x + widthX * 0.42 + 0.85, z: bounds.max.z + 3.05, height: 1.66 },
    ],
  };
}

function createEquirectangularSkyTexture(
  params: SkyAtmosphereParams,
  sunDir: THREE.Vector3,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, params.zenithColor);
  grad.addColorStop(0.32, params.midSkyColor);
  grad.addColorStop(0.495, params.horizonColor);
  grad.addColorStop(0.515, params.groundColor);
  grad.addColorStop(1.0, params.groundColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft distant atmospheric coastal horizon ridge (seamless 360° wrap, misty low-contrast — never cartoon semicircles)
  ctx.fillStyle = params.elevationDeg < 10 ? "rgba(28, 38, 48, 0.55)" : "rgba(116, 138, 128, 0.34)";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.515);
  for (let x = 0; x <= w; x += 4) {
    const a = (x / w) * Math.PI * 2;
    const ridge =
      4.5 +
      Math.sin(a * 3 + 0.4) * 3.2 +
      Math.sin(a * 7 + 1.9) * 1.8 +
      Math.cos(a * 13 + 0.8) * 1.1;
    ctx.lineTo(x, h * 0.506 - Math.max(0.5, ridge));
  }
  ctx.lineTo(w, h * 0.515);
  ctx.closePath();
  ctx.fill();

  // Sun atmospheric bloom halo at exact solar azimuth & elevation (drawn with seamless 360° wrap-around)
  const az = Math.atan2(sunDir.x, sunDir.z);
  const el = Math.asin(Math.max(-1, Math.min(1, sunDir.y)));
  const sunU = (((az / (Math.PI * 2)) + 0.5) % 1 + 1) % 1;
  const sunV = 0.5 - el / Math.PI;
  const sx = sunU * w;
  const sy = sunV * h;

  const haloR = w * 0.22;
  for (const wrapOffset of [-w, 0, w]) {
    const hx = sx + wrapOffset;
    if (hx + haloR < 0 || hx - haloR > w) continue;
    const halo = ctx.createRadialGradient(hx, sy, 4, hx, sy, haloR);
    halo.addColorStop(0, params.sunHaloColor);
    halo.addColorStop(0.18, `${params.sunHaloColor}aa`);
    halo.addColorStop(0.5, `${params.sunHaloColor}33`);
    halo.addColorStop(1, `${params.sunHaloColor}00`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h * 0.51);
  }

  // Layered wispy Australian coastal cirrus & soft cumulus bands (drawn with seamless 360° wrap-around)
  let seed = 9187;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 48; i++) {
    const cx = rand() * w;
    const cy = h * (0.07 + rand() * 0.34);
    const rx = 55 + rand() * 155;
    const ry = 7 + rand() * 19;
    const rot = (rand() - 0.5) * 0.14;
    const alphaCore = (params.cloudAlpha * (0.55 + rand() * 0.45)).toFixed(3);
    const alphaMid = (params.cloudAlpha * 0.32).toFixed(3);
    for (const wrapOffset of [-w, 0, w]) {
      const wx = cx + wrapOffset;
      if (wx + rx < 0 || wx - rx > w) continue;
      ctx.save();
      ctx.translate(wx, cy);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      cg.addColorStop(0, `rgba(255, 253, 248, ${alphaCore})`);
      cg.addColorStop(0.55, `rgba(245, 248, 255, ${alphaMid})`);
      cg.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an alpha-perforated Australian eucalyptus leaf-sprig cluster texture.
 * Open gaps between individual lance-shaped leaves let sunlight filter through naturally,
 * casting genuine dappled speckled leaf shadows across the lawn, kerb, and asphalt road.
 */
function makeEucalyptusLeafAtlas(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Fine branching woody twigs radiating from center
  ctx.strokeStyle = "#5c5043";
  ctx.lineCap = "round";
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const len = 115 + rand() * 90;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.5);
    ctx.quadraticCurveTo(
      size * 0.5 + Math.cos(ang + 0.25) * len * 0.55,
      size * 0.5 + Math.sin(ang + 0.25) * len * 0.55,
      size * 0.5 + Math.cos(ang) * len,
      size * 0.5 + Math.sin(ang) * len,
    );
    ctx.stroke();
  }

  // Slender lance-shaped eucalyptus leaves clustered organically with open sky perforations
  const leafPalette = [
    "#587347",
    "#6a8450",
    "#49633c",
    "#7b9358",
    "#5e794c",
    "#86995d",
    "#425b37",
  ];
  for (let i = 0; i < 155; i++) {
    const r = Math.pow(rand(), 0.62) * (size * 0.42);
    const theta = rand() * Math.PI * 2;
    const lx = size * 0.5 + Math.cos(theta) * r;
    const ly = size * 0.5 + Math.sin(theta) * r;
    const leafLen = 28 + rand() * 34;
    const leafW = 7 + rand() * 7;
    const rot = theta + (rand() - 0.5) * 1.4;
    const col = leafPalette[Math.floor(rand() * leafPalette.length)]!;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.5, 0);
    ctx.quadraticCurveTo(0, -leafW, leafLen * 0.5, 0);
    ctx.quadraticCurveTo(0, leafW, -leafLen * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp sunlit leaf midrib highlight
    ctx.strokeStyle = "rgba(218, 232, 174, 0.28)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.42, 0);
    ctx.lineTo(leafLen * 0.42, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial contact-shadow gradient apron anchored beneath the building perimeter. */
function makeContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.24, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, "rgba(18, 24, 18, 0.44)");
  grad.addColorStop(0.65, "rgba(18, 24, 18, 0.22)");
  grad.addColorStop(1, "rgba(18, 24, 18, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeWaterRippleTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const wave =
        Math.sin((x / size) * Math.PI * 6 + Math.cos((y / size) * Math.PI * 4) * 1.2) * 0.5 +
        Math.cos((y / size) * Math.PI * 8 - (x / size) * Math.PI * 2) * 0.5;
      const v = Math.max(0, Math.min(255, Math.round(128 + wave * 42)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/** Builds a gracefully arching tapered single ornamental grass blade geometry for InstancedMesh planters. */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 5;
  const positions: number[] = [];
  const indices: number[] = [];
  const baseW = 0.032;
  const height = 0.58;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = baseW * (1 - t * 0.92);
    const y = Math.sin(t * Math.PI * 0.56) * height;
    const bend = t * t * 0.34;
    positions.push(-w * 0.5, y, bend, w * 0.5, y, bend);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Lightweight 5-blade radiating coastal turf tuft cluster (15 triangles per instance)
 * used to give the lawn real 3D physical blade silhouette & micro-shadow volume at eye level.
 */
function createTurfTuftClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const blades = 7;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + (b % 2) * 0.37;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = -sa;
    const tz = ca;
    const ox = ca * 0.024;
    const oz = sa * 0.024;
    const w = 0.0075;
    const h = 0.042 + (b % 3) * 0.014;
    const lean = 0.022 + (b % 2) * 0.012;
    const base = positions.length / 3;
    positions.push(
      ox - tx * w, 0, oz - tz * w,
      ox + tx * w, 0, oz + tz * w,
      ox + ca * lean * 0.45 - tx * w * 0.55, h * 0.55, oz + sa * lean * 0.45 - tz * w * 0.55,
      ox + ca * lean * 0.45 + tx * w * 0.55, h * 0.55, oz + sa * lean * 0.45 + tz * w * 0.55,
      ox + ca * lean, h, oz + sa * lean,
    );
    for (let k = 0; k < 5; k++) {
      normals.push(ca * 0.18, 0.96, sa * 0.18);
    }
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return g;
}

/** Procedural dark organic Australian eucalyptus bark mulch texture for foundation garden beds. */
function makeMulchTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#31261e";
  ctx.fillRect(0, 0, size, size);
  let seed = 6143;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const chips = ["#46362a", "#564333", "#2b2018", "#65503d", "#3a2d22", "#75604b"];
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 3 + rand() * 9;
    const h = 1.5 + rand() * 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)]!;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a subdivided, subtly undulating coastal terrain lawn mesh with baked multi-scale
 * organic macro color variation (warm sunlit olive patches, cool hollows, golden verge near
 * the kerb, dark earth AO around the building & trees) so zero tiled carpet look remains.
 */
function createCoastalLawnGeometry(
  layout: SiteContextLayout,
  bounds: THREE.Box3,
): THREE.BufferGeometry {
  const span = layout.lawnRadius * 2;
  const segs = 72;
  const geo = new THREE.PlaneGeometry(span, span, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const streetZ = layout.driveway.z + layout.driveway.d * 0.5 + 3.4;
  const bMinX = bounds.min.x - 1.2;
  const bMaxX = bounds.max.x + 1.2;
  const bMinZ = bounds.min.z - 1.2;
  const bMaxZ = bounds.max.z + 1.2;
  const dMinX = layout.driveway.x - layout.driveway.w * 0.5 - 1.6;
  const dMaxX = layout.driveway.x + layout.driveway.w * 0.5 + 0.8;
  const dMinZ = layout.driveway.z - layout.driveway.d * 0.5 - 0.8;
  const dMaxZ = layout.driveway.z + layout.driveway.d * 0.5 + 0.8;
  const pMinX = layout.pool.x - layout.pool.w * 0.5 - 1.2;
  const pMaxX = layout.pool.x + layout.pool.w * 0.5 + 1.2;
  const pMinZ = layout.pool.z - layout.pool.d * 0.5 - 1.2;
  const pMaxZ = layout.pool.z + layout.pool.d * 0.5 + 1.2;

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = layout.cx + lx;
    const wz = layout.cz + lz;

    // True world-metre UVs (1 UV tile = ~2.6 m) so grass blades look natural without distant moire striping
    uv.setXY(i, wx / 2.6, wz / 2.6);

    // Compute clearance from flat architectural pads (house, driveway, pool, street)
    const dxB = Math.max(bMinX - wx, 0, wx - bMaxX);
    const dzB = Math.max(bMinZ - wz, 0, wz - bMaxZ);
    const distBuilding = Math.hypot(dxB, dzB);
    const dxD = Math.max(dMinX - wx, 0, wx - dMaxX);
    const dzD = Math.max(dMinZ - wz, 0, wz - dMaxZ);
    const distDrive = Math.hypot(dxD, dzD);
    const dxP = Math.max(pMinX - wx, 0, wx - pMaxX);
    const dzP = Math.max(pMinZ - wz, 0, wz - pMaxZ);
    const distPool = Math.hypot(dxP, dzP);
    const distStreet = Math.abs(wz - streetZ);

    const flatMask =
      smoothstep(0.4, 3.2, distBuilding) *
      smoothstep(0.2, 2.0, distDrive) *
      smoothstep(0.2, 2.0, distPool) *
      smoothstep(3.4, 6.2, distStreet);

    // Gentle organic coastal undulation strictly outside architectural pads
    const waveA = Math.sin(wx * 0.14 + 0.6) * Math.cos(wz * 0.12 - 0.4);
    const waveB = Math.sin(wx * 0.31 - wz * 0.24 + 1.7) * 0.45;
    const rollY = (waveA * 0.085 + waveB * 0.04) * flatMask;
    pos.setY(i, rollY);

    // Multi-scale organic lawn macro coloration (breaks 100% of tile repetition!)
    const macro1 = Math.sin(wx * 0.17 + 0.5) * Math.cos(wz * 0.15 + 1.1) * 0.5 + 0.5;
    const macro2 = Math.sin(wx * 0.43 - wz * 0.37 + 2.3) * 0.5 + 0.5;
    const sunDry = Math.max(0, macro1 * 0.65 + macro2 * 0.35 - 0.45) * 1.4;
    // Slight warm earthy verge wear near street kerb
    const kerbProximity = 1 - smoothstep(0.3, 4.2, Math.abs(wz - (streetZ - 3.0)));
    // Soft rich earthy root darkening around house foundation & trees
    let shadeAo = 0.72 + 0.28 * smoothstep(0.0, 2.2, distBuilding);
    for (const t of layout.trees) {
      const td = Math.hypot(wx - t.x, wz - t.z);
      shadeAo *= 0.78 + 0.22 * smoothstep(0.6, t.canopyRadius * 1.45, td);
    }

    // Natural sunlit coastal olive/sage/straw variation (never flat uniform lime!)
    const cr = Math.min(1.18, (0.86 + sunDry * 0.24 + kerbProximity * 0.12) * shadeAo);
    const cg = Math.min(1.12, (0.9 + (macro2 - 0.5) * 0.14 + sunDry * 0.08 - kerbProximity * 0.04) * shadeAo);
    const cb = Math.min(1.05, (0.78 + (1 - macro1) * 0.1 - sunDry * 0.08) * shadeAo);
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export type PresentEnvironmentController = {
  update: (
    enabled: boolean,
    presetId: PresentTimePresetId,
    showLandscape: boolean,
    showEntourage: boolean,
  ) => void;
  tick: () => boolean;
  getPlanterCasters?: () => { casters: THREE.Object3D[]; casterBox: THREE.Box3 };
  dispose: () => void;
};

/**
 * Manages the physical coastal sky equirectangular background + baked PMREM IBL reflections,
 * PBR-textured coastal lawn, concrete driveway & bevelled kerb, weathered asphalt street,
 * slatted architectural privacy fence, alpha-perforated eucalyptus trees & dappled street
 * shadow gobo, instanced ornamental coastal planter grasses, and reflective lap pool.
 * Everything created here is strictly excluded from model takeoff meshMap.
 */
export function createPresentEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  bounds: THREE.Box3,
  center: THREE.Vector3,
  _span: number,
  surfaces?: ReturnType<typeof studySurfaces> | null,
): PresentEnvironmentController {
  const disposables: Array<{ dispose: () => void }> = [];
  const sitePbr = createPresentPbrLibrary();
  disposables.push(sitePbr);

  const root = new THREE.Group();
  root.name = "present-environment-root";
  root.userData.visualContextOnly = true;
  root.visible = false;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  let currentSkyTex: THREE.CanvasTexture | null = null;
  let currentEnvRT: THREE.WebGLRenderTarget | null = null;
  let lastBakedPreset: PresentTimePresetId | null = null;
  const savedOriginalEnv = scene.environment;

  const layout = computeSiteContextLayout(bounds);
  const landscapeGroup = new THREE.Group();
  landscapeGroup.name = "present-landscape-context";
  landscapeGroup.userData.visualContextOnly = true;
  root.add(landscapeGroup);

  // 1. Undulating PBR-Textured Coastal Lawn with Multi-Scale Macro Vertex Coloration (zero tiled carpet!)
  const lawnPbr = sitePbr.get("ground");
  const lawnMap = lawnPbr?.map.clone() ?? null;
  const lawnNormal = lawnPbr?.normalMap.clone() ?? null;
  const lawnRough = lawnPbr?.roughnessMap.clone() ?? null;
  for (const t of [lawnMap, lawnNormal, lawnRough]) {
    if (!t) continue;
    t.repeat.set(1, 1);
    t.needsUpdate = true;
    disposables.push(t);
  }
  const lawnGeo = createCoastalLawnGeometry(layout, bounds);
  const lawnMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    map: lawnMap,
    normalMap: lawnNormal,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: lawnRough,
    roughness: 0.96,
    metalness: 0.0,
  });
  const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
  lawnMesh.position.set(layout.cx, layout.groundY - 0.018, layout.cz);
  lawnMesh.receiveShadow = true;
  landscapeGroup.add(lawnMesh);
  disposables.push(lawnGeo, lawnMat);

  // Grounded contact-shadow plinth apron under the building perimeter
  const contactTex = makeContactShadowTexture();
  if (contactTex) {
    disposables.push(contactTex);
    const apronGeo = new THREE.PlaneGeometry(layout.widthX + 2.4, layout.depthZ + 2.4);
    const apronMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(layout.cx, layout.groundY - 0.008, layout.cz);
    landscapeGroup.add(apron);
    disposables.push(apronGeo, apronMat);
  }

  // Soft radial alpha-feathered root shadow under planted shrubs (never hard dark circles!)
  const shrubShadowMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.44,
  });
  const mulchDiskGeo = new THREE.PlaneGeometry(1.5, 1.5);
  mulchDiskGeo.rotateX(-Math.PI / 2);
  disposables.push(shrubShadowMat, mulchDiskGeo);

  // 2. PBR-Textured Brushed Concrete Driveway, Entry Pavers & Garden Edging
  const concPbr = sitePbr.get("concrete");
  const driveMat = new THREE.MeshStandardMaterial({
    color: "#e6e1d7",
    map: concPbr?.map ?? null,
    normalMap: concPbr?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: concPbr?.roughnessMap ?? null,
    roughness: 0.86,
    metalness: 0.02,
  });
  const driveGeo = new THREE.BoxGeometry(layout.driveway.w, 0.08, layout.driveway.d);
  const driveMesh = new THREE.Mesh(driveGeo, driveMat);
  driveMesh.position.set(layout.driveway.x, layout.groundY + 0.015, layout.driveway.z);
  driveMesh.receiveShadow = true;
  landscapeGroup.add(driveMesh);
  disposables.push(driveGeo, driveMat);

  // Architectural saw-cut expansion joints across the concrete driveway (subtle dark recess grooves)
  const jointMat = new THREE.MeshStandardMaterial({ color: "#767168", roughness: 0.96, metalness: 0.0 });
  const jointCrossGeo = new THREE.BoxGeometry(layout.driveway.w + 0.01, 0.008, 0.022);
  const jointStep = 2.4;
  const driveStartZ = layout.driveway.z - layout.driveway.d * 0.5 + jointStep;
  const driveEndZ = layout.driveway.z + layout.driveway.d * 0.5 - 0.6;
  for (let jz = driveStartZ; jz < driveEndZ; jz += jointStep) {
    const jMesh = new THREE.Mesh(jointCrossGeo, jointMat);
    jMesh.position.set(layout.driveway.x, layout.groundY + 0.056, jz);
    jMesh.receiveShadow = true;
    landscapeGroup.add(jMesh);
  }
  const jointCenterGeo = new THREE.BoxGeometry(0.022, 0.008, layout.driveway.d - 0.1);
  const jointCenter = new THREE.Mesh(jointCenterGeo, jointMat);
  jointCenter.position.set(layout.driveway.x, layout.groundY + 0.056, layout.driveway.z);
  jointCenter.receiveShadow = true;
  landscapeGroup.add(jointCenter);
  disposables.push(jointMat, jointCrossGeo, jointCenterGeo);

  // Dark organic eucalyptus bark-mulch foundation garden beds with matte charcoal steel edging
  const mulchTex = makeMulchTexture();
  if (mulchTex) disposables.push(mulchTex);
  const mulchMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: mulchTex,
    roughness: 0.98,
    metalness: 0.0,
  });
  const bedEdgeMat = new THREE.MeshStandardMaterial({
    color: "#2b2f33",
    roughness: 0.58,
    metalness: 0.35,
  });
  const rightBedGeo = new THREE.BoxGeometry(1.18, 0.045, layout.depthZ + 0.9);
  const rightBedMesh = new THREE.Mesh(rightBedGeo, mulchMat);
  rightBedMesh.position.set(bounds.max.x + 0.62, layout.groundY + 0.006, layout.cz + 0.15);
  rightBedMesh.receiveShadow = true;
  landscapeGroup.add(rightBedMesh);
  const rightBedEdgeGeo = new THREE.BoxGeometry(0.03, 0.07, layout.depthZ + 0.94);
  const rightBedEdge = new THREE.Mesh(rightBedEdgeGeo, bedEdgeMat);
  rightBedEdge.position.set(bounds.max.x + 1.22, layout.groundY + 0.018, layout.cz + 0.15);
  rightBedEdge.castShadow = true;
  rightBedEdge.receiveShadow = true;
  landscapeGroup.add(rightBedEdge);
  disposables.push(mulchMat, bedEdgeMat, rightBedGeo, rightBedEdgeGeo);

  const paverGeo = new THREE.BoxGeometry(1.48, 0.055, 0.78);
  for (let i = 0; i < 4; i++) {
    const paver = new THREE.Mesh(paverGeo, driveMat);
    paver.position.set(
      layout.driveway.x - layout.driveway.w * 0.5 - 1.28,
      layout.groundY + 0.016,
      bounds.max.z + 1.25 + i * 1.15,
    );
    paver.receiveShadow = true;
    paver.castShadow = true;
    landscapeGroup.add(paver);
  }
  disposables.push(paverGeo);

  // Low architectural coastal planter wall along the left frontage with dark mulch fill
  const planterW = Math.max(2.2, layout.widthX * 0.44);
  const planterGeo = new THREE.BoxGeometry(planterW, 0.34, 1.08);
  const planterMat = new THREE.MeshStandardMaterial({
    color: "#eae4da",
    map: sitePbr.get("render")?.map ?? null,
    normalMap: sitePbr.get("render")?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
    metalness: 0.01,
  });
  const planterMesh = new THREE.Mesh(planterGeo, planterMat);
  planterMesh.position.set(bounds.min.x + planterW * 0.52, layout.groundY + 0.14, bounds.max.z + 1.05);
  planterMesh.castShadow = true;
  planterMesh.receiveShadow = true;
  landscapeGroup.add(planterMesh);
  const planterSoilGeo = new THREE.BoxGeometry(planterW - 0.18, 0.04, 0.88);
  const planterSoil = new THREE.Mesh(planterSoilGeo, mulchMat);
  planterSoil.position.set(bounds.min.x + planterW * 0.52, layout.groundY + 0.3, bounds.max.z + 1.05);
  planterSoil.receiveShadow = true;
  landscapeGroup.add(planterSoil);
  disposables.push(planterGeo, planterMat, planterSoilGeo);

  // Matching architectural slatted dark-charcoal right boundary fence (crisp thin profile, never blocky hedge slabs)
  const rightBoundaryX = bounds.max.x + Math.max(3.6, layout.widthX * 0.28);
  const rightFenceLen = Math.max(8, layout.fence.zEnd - layout.fence.zStart);
  const rightFenceZ = (layout.fence.zStart + layout.fence.zEnd) * 0.5;
  const rightFenceGeo = new THREE.BoxGeometry(0.075, layout.fence.height, rightFenceLen);
  const rightFenceMat = new THREE.MeshStandardMaterial({
    color: "#3f413f",
    map: sitePbr.get("fluted")?.map ?? null,
    normalMap: sitePbr.get("fluted")?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: sitePbr.get("fluted")?.roughnessMap ?? null,
    roughness: 0.68,
    metalness: 0.18,
  });
  const rightFence = new THREE.Mesh(rightFenceGeo, rightFenceMat);
  rightFence.position.set(rightBoundaryX, layout.groundY + layout.fence.height * 0.5, rightFenceZ);
  rightFence.castShadow = true;
  rightFence.receiveShadow = true;
  landscapeGroup.add(rightFence);

  const rightRailGeo = new THREE.BoxGeometry(0.11, 0.055, rightFenceLen);
  const rightRail = new THREE.Mesh(rightRailGeo, rightFenceMat);
  rightRail.position.set(rightBoundaryX, layout.groundY + layout.fence.height + 0.01, rightFenceZ);
  rightRail.castShadow = true;
  landscapeGroup.add(rightRail);

  const rearFenceW = Math.max(layout.widthX + 8, rightBoundaryX - layout.fence.x);
  const rearFenceGeo = new THREE.BoxGeometry(rearFenceW, layout.fence.height, 0.075);
  const rearFence = new THREE.Mesh(rearFenceGeo, rightFenceMat);
  rearFence.position.set(
    (layout.fence.x + rightBoundaryX) * 0.5,
    layout.groundY + layout.fence.height * 0.5,
    layout.fence.zStart,
  );
  rearFence.castShadow = true;
  rearFence.receiveShadow = true;
  landscapeGroup.add(rearFence);
  disposables.push(rightFenceMat, rightFenceGeo, rightRailGeo, rearFenceGeo);

  // 3. Architectural Slatted Dark-Charcoal Side Privacy Fence with Posts & Top Capping Rail
  const fenceLen = Math.max(6, layout.fence.zEnd - layout.fence.zStart);
  const flutedPbr = sitePbr.get("fluted");
  const fenceGeo = new THREE.BoxGeometry(0.075, layout.fence.height, fenceLen);
  const fenceMat = new THREE.MeshStandardMaterial({
    color: "#3f413f",
    map: flutedPbr?.map ?? null,
    normalMap: flutedPbr?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: flutedPbr?.roughnessMap ?? null,
    roughness: 0.68,
    metalness: 0.18,
  });
  const fenceMesh = new THREE.Mesh(fenceGeo, fenceMat);
  fenceMesh.position.set(
    layout.fence.x,
    layout.groundY + layout.fence.height * 0.5,
    (layout.fence.zStart + layout.fence.zEnd) * 0.5,
  );
  fenceMesh.castShadow = true;
  fenceMesh.receiveShadow = true;
  landscapeGroup.add(fenceMesh);

  const railGeo = new THREE.BoxGeometry(0.11, 0.055, fenceLen);
  const railMesh = new THREE.Mesh(railGeo, fenceMat);
  railMesh.position.set(layout.fence.x, layout.groundY + layout.fence.height + 0.01, (layout.fence.zStart + layout.fence.zEnd) * 0.5);
  railMesh.castShadow = true;
  landscapeGroup.add(railMesh);
  disposables.push(fenceGeo, railGeo, fenceMat);

  // 4. Coastal Lap Pool (light stone coping + sky-reflecting turquoise water)
  const copingGeo = new THREE.BoxGeometry(layout.pool.w + 0.75, 0.14, layout.pool.d + 0.75);
  const copingMat = new THREE.MeshStandardMaterial({
    color: "#ece6db",
    map: concPbr?.map ?? null,
    normalMap: concPbr?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.78,
    metalness: 0.02,
  });
  const copingMesh = new THREE.Mesh(copingGeo, copingMat);
  copingMesh.position.set(layout.pool.x, layout.groundY + 0.04, layout.pool.z);
  copingMesh.receiveShadow = true;
  copingMesh.castShadow = true;
  landscapeGroup.add(copingMesh);
  disposables.push(copingGeo, copingMat);

  const waterRipple = makeWaterRippleTexture();
  if (waterRipple) disposables.push(waterRipple);
  const waterGeo = new THREE.PlaneGeometry(layout.pool.w, layout.pool.d);
  const waterMat = new THREE.MeshStandardMaterial({
    color: "#2ea4ba",
    bumpMap: waterRipple,
    bumpScale: 0.028,
    roughness: 0.05,
    metalness: 0.34,
    envMapIntensity: 2.1,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(layout.pool.x, layout.groundY + 0.12, layout.pool.z);
  waterMesh.receiveShadow = true;
  landscapeGroup.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 5. Realistic Australian Eucalyptus Trees (Organic Forked Limbs + Instanced Alpha-Perforated Leaf Cards)
  const trunkMat = new THREE.MeshStandardMaterial({
    color: "#9e9285",
    map: sitePbr.get("render")?.map ?? null,
    normalMap: sitePbr.get("render")?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.92,
    metalness: 0.0,
  });
  const trunkUnitGeo = new THREE.CylinderGeometry(0.075, 0.19, 1, 10);
  const branchUnitGeo = new THREE.CylinderGeometry(0.028, 0.072, 1, 8);
  disposables.push(trunkMat, trunkUnitGeo, branchUnitGeo);

  const leafAtlas = makeEucalyptusLeafAtlas();
  if (leafAtlas) disposables.push(leafAtlas);
  const leafCardGeo = new THREE.PlaneGeometry(1, 1);
  const leafCardMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: leafAtlas,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });
  disposables.push(leafCardGeo, leafCardMat);

  const leafTransforms: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; tint: THREE.Color }> = [];
  const leafTints = [
    new THREE.Color("#d5e2bf"),
    new THREE.Color("#b7cc9c"),
    new THREE.Color("#9db888"),
    new THREE.Color("#c8d6ab"),
  ];

  for (const t of layout.trees) {
    const tg = new THREE.Group();
    tg.position.set(t.x, layout.groundY, t.z);
    const trunkH = t.height * 0.52;
    const trunk = new THREE.Mesh(trunkUnitGeo, trunkMat);
    trunk.scale.set(1, trunkH, 1);
    trunk.position.y = trunkH * 0.5;
    trunk.rotation.z = ((t.seed % 3) - 1) * 0.05;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tg.add(trunk);

    // 4 spreading forked eucalyptus limbs
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI * 2) / 4 + t.seed * 0.65;
      const bLen = t.canopyRadius * (0.85 + (b % 2) * 0.2);
      const br = new THREE.Mesh(branchUnitGeo, trunkMat);
      br.scale.set(1, bLen, 1);
      br.position.set(Math.cos(ang) * bLen * 0.24, trunkH + bLen * 0.22, Math.sin(ang) * bLen * 0.24);
      br.rotation.z = -Math.cos(ang) * 0.58;
      br.rotation.x = Math.sin(ang) * 0.58;
      br.castShadow = true;
      tg.add(br);
    }
    landscapeGroup.add(tg);

    // 26 crossed multi-angle alpha leaf-sprig cards per tree -> airy organic silhouettes & dappled shadows
    for (let k = 0; k < 26; k++) {
      const a = k * 2.39996 + t.seed * 1.1;
      const radial = k === 0 ? 0.15 : t.canopyRadius * (0.22 + 0.68 * Math.sqrt(k / 26));
      const lift = t.canopyRadius * (0.72 - 0.52 * (k / 26)) + Math.sin(k * 1.7 + t.seed) * 0.25;
      const cardScale = t.canopyRadius * (0.68 + ((k + t.seed) % 3) * 0.14);
      leafTransforms.push({
        pos: new THREE.Vector3(t.x + Math.cos(a) * radial, layout.groundY + trunkH + lift, t.z + Math.sin(a) * radial),
        rot: new THREE.Euler(
          0.35 + ((k * 0.7 + t.seed) % 1.4) - 0.5,
          a + k * 0.5,
          ((k * 1.3) % 1.2) - 0.6,
        ),
        scale: cardScale,
        tint: leafTints[(k + t.seed) % leafTints.length]!,
      });
    }
  }

  // 6. Real Planted Foreground Street-Verge Eucalyptus Tree (anchored trunk + overhanging canopy casting dappled street & lawn shadows)
  const streetZ = layout.driveway.z + layout.driveway.d * 0.5 + 3.4;
  const streetTreeX = layout.cx + layout.widthX * 0.62 + 3.5;
  const streetTreeZ = streetZ - 3.6;
  const stGroup = new THREE.Group();
  stGroup.position.set(streetTreeX, layout.groundY, streetTreeZ);
  const stTrunkH = 4.9;
  const stTrunk = new THREE.Mesh(trunkUnitGeo, trunkMat);
  stTrunk.scale.set(1.15, stTrunkH, 1.15);
  stTrunk.position.y = stTrunkH * 0.5;
  stTrunk.rotation.z = 0.08;
  stTrunk.castShadow = true;
  stTrunk.receiveShadow = true;
  stGroup.add(stTrunk);
  for (let b = 0; b < 4; b++) {
    const ang = (b * Math.PI * 2) / 4 + 0.5;
    const bLen = 2.9;
    const br = new THREE.Mesh(branchUnitGeo, trunkMat);
    br.scale.set(1.05, bLen, 1.05);
    br.position.set(Math.cos(ang) * 0.85, stTrunkH + 0.72, Math.sin(ang) * 0.85);
    br.rotation.z = -Math.cos(ang) * 0.65;
    br.rotation.x = Math.sin(ang) * 0.65;
    br.castShadow = true;
    stGroup.add(br);
  }
  landscapeGroup.add(stGroup);

  for (let gi = 0; gi < 28; gi++) {
    const ang = gi * 2.39996;
    const rad = 0.35 + Math.sqrt(gi / 28) * 3.1;
    leafTransforms.push({
      pos: new THREE.Vector3(
        streetTreeX + Math.cos(ang) * rad * 1.15,
        layout.groundY + stTrunkH + 1.55 - (gi / 28) * 1.05 + (gi % 3) * 0.25,
        streetTreeZ + Math.sin(ang) * rad * 1.05,
      ),
      rot: new THREE.Euler(0.45 + (gi % 4) * 0.22, ang, (gi % 3) * 0.24),
      scale: 1.95 + (gi % 3) * 0.35,
      tint: leafTints[gi % leafTints.length]!,
    });
  }

  // Build single ultra-fast InstancedMesh for all eucalyptus leaf-sprig cards
  const leafInstanced = new THREE.InstancedMesh(leafCardGeo, leafCardMat, leafTransforms.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < leafTransforms.length; i++) {
    const tr = leafTransforms[i]!;
    dummy.position.copy(tr.pos);
    dummy.rotation.copy(tr.rot);
    dummy.scale.setScalar(tr.scale);
    dummy.updateMatrix();
    leafInstanced.setMatrixAt(i, dummy.matrix);
    leafInstanced.setColorAt(i, tr.tint);
  }
  leafInstanced.instanceMatrix.needsUpdate = true;
  if (leafInstanced.instanceColor) leafInstanced.instanceColor.needsUpdate = true;
  leafInstanced.castShadow = true;
  leafInstanced.receiveShadow = true;
  landscapeGroup.add(leafInstanced);

  // 7. Instanced Lush Multi-Species Coastal Native Garden Border + Planter Grasses (Lomandra / Poa + Westringia)
  const bladeGeo = createGrassBladeGeometry();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(bladeGeo, bladeMat);

  // Add coastal native clumps along BOTH the planter bed AND the right/front brick foundation mulch border!
  const gardenClumps: Array<{ x: number; z: number; radius: number; baseY: number }> = layout.shrubs.map((s, si) => ({
    x: s.x,
    z: s.z,
    radius: s.radius,
    baseY: layout.groundY + (si < 3 ? 0.21 : 0.02),
  }));
  // Foundation garden bed plantings along the right & front walls (matching coastal architectural photography)
  const rightBedCount = Math.max(4, Math.round(layout.depthZ / 1.5));
  for (let ri = 0; ri < rightBedCount; ri++) {
    const f = (ri + 0.5) / rightBedCount;
    gardenClumps.push({
      x: bounds.max.x + 0.52 + ((ri % 2) * 0.14 - 0.06),
      z: bounds.min.z + 0.6 + f * (layout.depthZ - 1.0),
      radius: 0.42 + (ri % 3) * 0.1,
      baseY: layout.groundY + 0.02,
    });
  }
  const frontRightStart = layout.driveway.x + layout.driveway.w * 0.5 + 0.5;
  if (frontRightStart < bounds.max.x + 0.4) {
    for (let fi = 0; fi < 3; fi++) {
      gardenClumps.push({
        x: frontRightStart + fi * 0.95,
        z: bounds.max.z + 0.58 + (fi % 2) * 0.12,
        radius: 0.44 + (fi % 2) * 0.1,
        baseY: layout.groundY + 0.02,
      });
    }
  }
  // Low silvery-sage coastal bushes along the mulch border using crossed alpha leaf cards
  const bushTransforms: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; tint: THREE.Color }> = [];
  for (let ri = 0; ri < rightBedCount; ri += 2) {
    const f = (ri + 0.4) / rightBedCount;
    const bx = bounds.max.x + 0.56;
    const bz = bounds.min.z + 0.8 + f * (layout.depthZ - 1.2);
    for (let k = 0; k < 4; k++) {
      bushTransforms.push({
        pos: new THREE.Vector3(bx + ((k % 3) - 1) * 0.16, layout.groundY + 0.3 + (k % 2) * 0.12, bz + ((k + 1) % 3 - 1) * 0.16),
        rot: new THREE.Euler(0.25 + k * 0.35, k * 1.65 + ri, 0.18),
        scale: 0.68 + (k % 2) * 0.18,
        tint: new THREE.Color(k % 2 === 0 ? "#8d9d7e" : "#748766"),
      });
    }
  }
  let bushInstancedRef: THREE.InstancedMesh | null = null;
  if (bushTransforms.length > 0) {
    const bushInstanced = new THREE.InstancedMesh(leafCardGeo, leafCardMat, bushTransforms.length);
    for (let i = 0; i < bushTransforms.length; i++) {
      const bt = bushTransforms[i]!;
      dummy.position.copy(bt.pos);
      dummy.rotation.copy(bt.rot);
      dummy.scale.setScalar(bt.scale);
      dummy.updateMatrix();
      bushInstanced.setMatrixAt(i, dummy.matrix);
      bushInstanced.setColorAt(i, bt.tint);
    }
    bushInstanced.instanceMatrix.needsUpdate = true;
    if (bushInstanced.instanceColor) bushInstanced.instanceColor.needsUpdate = true;
    bushInstanced.castShadow = true;
    bushInstanced.receiveShadow = true;
    bushInstanced.userData.planterCaster = true;
    bushInstancedRef = bushInstanced;
    landscapeGroup.add(bushInstanced);
  }

  // Soft feathered radial contact shadow beneath each planted coastal clump (blends organically into grass)
  if (contactTex) {
    for (let si = 3; si < gardenClumps.length; si++) {
      const c = gardenClumps[si]!;
      const disk = new THREE.Mesh(mulchDiskGeo, shrubShadowMat);
      disk.position.set(c.x, layout.groundY - 0.008, c.z);
      disk.scale.set(c.radius * 1.65, 1, c.radius * 1.55);
      landscapeGroup.add(disk);
    }
  }

  const bladesPerTuft = 32;
  const totalBlades = gardenClumps.length * bladesPerTuft;
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, bladeMat, totalBlades);
  const grassPalette = [
    new THREE.Color("#5c703b"),
    new THREE.Color("#74864b"),
    new THREE.Color("#4e6234"),
    new THREE.Color("#8f945c"),
    new THREE.Color("#687a45"),
    new THREE.Color("#828f6a"), // silvery coastal sage accent
  ];
  let bladeIdx = 0;
  for (let si = 0; si < gardenClumps.length; si++) {
    const s = gardenClumps[si]!;
    for (let bi = 0; bi < bladesPerTuft; bi++) {
      const a = (bi / bladesPerTuft) * Math.PI * 2 + si * 0.9 + (bi % 3) * 0.12;
      const spread = (bi % 5) * 0.075 * s.radius;
      dummy.position.set(s.x + Math.cos(a) * spread, s.baseY, s.z + Math.sin(a) * spread);
      dummy.rotation.set(0.16 + ((bi % 6) * 0.13), a, ((bi % 3) - 1) * 0.09);
      const sc = s.radius * (1.2 + ((bi * 7 + si) % 5) * 0.24);
      dummy.scale.set(sc * 0.8, sc * 1.12, sc * 1.05);
      dummy.updateMatrix();
      grassInstanced.setMatrixAt(bladeIdx, dummy.matrix);
      grassInstanced.setColorAt(bladeIdx, grassPalette[(bi + si) % grassPalette.length]!);
      bladeIdx++;
    }
  }
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  grassInstanced.castShadow = true;
  grassInstanced.receiveShadow = true;
  grassInstanced.userData.planterCaster = true;
  landscapeGroup.add(grassInstanced);

  // 7B. Fine Mown Lawn Edge Feathering (delicate 4-6 cm micro grass blades clustered strictly along concrete edges & garden beds!)
  const turfGeo = createTurfTuftClusterGeometry();
  const turfMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(turfGeo, turfMat);

  const turfPlacements: Array<{ x: number; z: number; yaw: number; sx: number; sy: number; tint: THREE.Color }> = [];
  const turfPalette = [
    new THREE.Color("#4c5d30"),
    new THREE.Color("#586937"),
    new THREE.Color("#43532a"),
    new THREE.Color("#63723d"),
    new THREE.Color("#526234"),
  ];
  let turfSeed = 31337;
  const turfRand = () => {
    turfSeed = (turfSeed * 1664525 + 1013904223) >>> 0;
    return turfSeed / 4294967296;
  };
  const insideNoGrass = (wx: number, wz: number) => {
    if (wx > bounds.min.x - 0.3 && wx < bounds.max.x + 0.3 && wz > bounds.min.z - 0.3 && wz < bounds.max.z + 0.3) return true;
    if (
      wx > layout.driveway.x - layout.driveway.w * 0.5 - 0.05 &&
      wx < layout.driveway.x + layout.driveway.w * 0.5 + 0.05 &&
      wz > layout.driveway.z - layout.driveway.d * 0.5 - 0.05 &&
      wz < layout.driveway.z + layout.driveway.d * 0.5 + 0.05
    ) return true;
    if (
      wx > layout.pool.x - layout.pool.w * 0.5 - 0.4 &&
      wx < layout.pool.x + layout.pool.w * 0.5 + 0.4 &&
      wz > layout.pool.z - layout.pool.d * 0.5 - 0.4 &&
      wz < layout.pool.z + layout.pool.d * 0.5 + 0.4
    ) return true;
    if (wz > streetZ - 3.05) return true;
    return false;
  };

  // Feather lawn softly around garden clumps, driveway border, stepping pavers, and street kerb
  for (const clump of gardenClumps) {
    for (let k = 0; k < 28; k++) {
      const a = turfRand() * Math.PI * 2;
      const r = clump.radius * (0.75 + turfRand() * 1.15);
      const wx = clump.x + Math.cos(a) * r;
      const wz = clump.z + Math.sin(a) * r;
      if (insideNoGrass(wx, wz)) continue;
      turfPlacements.push({
        x: wx,
        z: wz,
        yaw: turfRand() * Math.PI * 2,
        sx: 0.85 + turfRand() * 0.75,
        sy: 0.75 + turfRand() * 0.65,
        tint: turfPalette[Math.floor(turfRand() * turfPalette.length)]!,
      });
    }
  }
  // Along both sides of driveway & street kerb edge
  for (let i = 0; i < 240; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const wx = layout.driveway.x + side * (layout.driveway.w * 0.5 + 0.08 + turfRand() * 0.55);
    const wz = layout.driveway.z - layout.driveway.d * 0.5 + turfRand() * layout.driveway.d;
    if (insideNoGrass(wx, wz)) continue;
    turfPlacements.push({
      x: wx,
      z: wz,
      yaw: turfRand() * Math.PI * 2,
      sx: 0.8 + turfRand() * 0.65,
      sy: 0.65 + turfRand() * 0.55,
      tint: turfPalette[Math.floor(turfRand() * turfPalette.length)]!,
    });
  }
  for (let i = 0; i < 260; i++) {
    const wx = layout.cx + (turfRand() - 0.5) * Math.max(layout.widthX * 2.2, 28);
    const wz = streetZ - 3.2 - turfRand() * 0.85;
    if (insideNoGrass(wx, wz)) continue;
    turfPlacements.push({
      x: wx,
      z: wz,
      yaw: turfRand() * Math.PI * 2,
      sx: 0.8 + turfRand() * 0.65,
      sy: 0.65 + turfRand() * 0.55,
      tint: turfPalette[Math.floor(turfRand() * turfPalette.length)]!,
    });
  }

  const turfInstanced = new THREE.InstancedMesh(turfGeo, turfMat, turfPlacements.length);
  for (let i = 0; i < turfPlacements.length; i++) {
    const tp = turfPlacements[i]!;
    dummy.position.set(tp.x, layout.groundY - 0.015, tp.z);
    dummy.rotation.set((turfRand() - 0.5) * 0.12, tp.yaw, (turfRand() - 0.5) * 0.12);
    dummy.scale.set(tp.sx, tp.sy, tp.sx);
    dummy.updateMatrix();
    turfInstanced.setMatrixAt(i, dummy.matrix);
    turfInstanced.setColorAt(i, tp.tint);
  }
  turfInstanced.instanceMatrix.needsUpdate = true;
  if (turfInstanced.instanceColor) turfInstanced.instanceColor.needsUpdate = true;
  turfInstanced.castShadow = false; // Lawn receives shadows cleanly; 1800 micro-tufts add silhouette & depth at 60+ fps
  turfInstanced.receiveShadow = true;
  landscapeGroup.add(turfInstanced);

  // 8. Foreground Bevelled Concrete Kerb + PBR-Textured Weathered Asphalt Suburban Street
  const streetWidth = Math.max(layout.widthX * 3.8, 60);
  const kerbGeo = new THREE.BoxGeometry(streetWidth, 0.17, 0.44);
  const kerbMat = new THREE.MeshStandardMaterial({
    color: "#dbd6cc",
    map: concPbr?.map ?? null,
    normalMap: concPbr?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: concPbr?.roughnessMap ?? null,
    roughness: 0.88,
    metalness: 0.02,
  });
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.position.set(layout.cx, layout.groundY + 0.025, streetZ - 2.95);
  kerbMesh.receiveShadow = true;
  kerbMesh.castShadow = true;
  landscapeGroup.add(kerbMesh);

  // Concrete kerb gutter apron lip meeting asphalt road
  const gutterLipGeo = new THREE.BoxGeometry(streetWidth, 0.06, 0.36);
  const gutterLip = new THREE.Mesh(gutterLipGeo, kerbMat);
  gutterLip.position.set(layout.cx, layout.groundY - 0.02, streetZ - 2.6);
  gutterLip.receiveShadow = true;
  landscapeGroup.add(gutterLip);

  const asphaltPbr = sitePbr.get("asphalt");
  const roadMap = asphaltPbr?.map.clone() ?? null;
  const roadNorm = asphaltPbr?.normalMap.clone() ?? null;
  const roadRough = asphaltPbr?.roughnessMap.clone() ?? null;
  for (const t of [roadMap, roadNorm, roadRough]) {
    if (!t) continue;
    t.repeat.set(Math.max(8, Math.round(streetWidth * 0.25)), 2.2);
    t.needsUpdate = true;
    disposables.push(t);
  }
  const roadGeo = new THREE.BoxGeometry(streetWidth, 0.06, 6.2);
  const roadMat = new THREE.MeshStandardMaterial({
    color: "#7e8289",
    map: roadMap,
    normalMap: roadNorm,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: roadRough,
    roughness: 0.92,
    metalness: 0.03,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.set(layout.cx, layout.groundY - 0.035, streetZ + 0.2);
  roadMesh.receiveShadow = true;
  landscapeGroup.add(roadMesh);
  disposables.push(kerbGeo, gutterLipGeo, kerbMat, roadGeo, roadMat);

  // 9. Refined Architectural Entourage (sculpted modern fastback SUV, warm 2700K bronze bollard lights,
  // curved rendered street letterbox, and spotted-gum courtyard bench — zero boxy toys or grey capsule figures!)
  const entourageGroup = new THREE.Group();
  entourageGroup.name = "present-entourage-context";
  entourageGroup.userData.visualContextOnly = true;
  root.add(entourageGroup);

  // 9A. Sculpted aerodynamic modern architectural SUV silhouette (bevelled ExtrudeGeometry profile)
  const carGroup = new THREE.Group();
  carGroup.position.set(layout.car.x, layout.groundY + 0.06, layout.car.z);
  carGroup.rotation.y = layout.car.yaw;

  const carBodyMat = new THREE.MeshPhysicalMaterial({
    color: "#2b3138", // Satin graphite metallic — blends cleanly into editorial architecture photography
    roughness: 0.24,
    metalness: 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.85,
  });
  const carSillMat = new THREE.MeshStandardMaterial({ color: "#191c20", roughness: 0.72, metalness: 0.2 });
  const carGlassMat = new THREE.MeshPhysicalMaterial({
    color: "#0b131a",
    roughness: 0.02,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    envMapIntensity: 2.8,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: "#1c1e22", roughness: 0.86, metalness: 0.06 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: "#aeb5bd", roughness: 0.28, metalness: 0.82 });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: "#fff7e6",
    emissive: "#ffe6b8",
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: "#991b1b",
    emissive: "#dc2626",
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  // Lower sculpted body profile extruded along X width (centered at X = 0)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.18, 0.24);
  bodyShape.lineTo(2.14, 0.24);
  bodyShape.quadraticCurveTo(2.26, 0.28, 2.24, 0.56);
  bodyShape.quadraticCurveTo(2.22, 0.82, 1.98, 0.88);
  bodyShape.lineTo(1.12, 0.95);
  bodyShape.lineTo(-1.82, 0.98);
  bodyShape.quadraticCurveTo(-2.18, 0.94, -2.24, 0.62);
  bodyShape.quadraticCurveTo(-2.25, 0.30, -2.18, 0.24);
  const bodyExtrude = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  bodyExtrude.translate(0, 0, -0.86);
  bodyExtrude.rotateY(Math.PI / 2);

  // Tapered raked greenhouse cabin profile
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.55, 0.92);
  cabinShape.lineTo(1.06, 0.91);
  cabinShape.quadraticCurveTo(0.62, 1.38, 0.18, 1.44);
  cabinShape.lineTo(-1.02, 1.42);
  cabinShape.quadraticCurveTo(-1.42, 1.36, -1.55, 0.92);
  const cabinExtrude = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.42,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  cabinExtrude.translate(0, 0, -0.71);
  cabinExtrude.rotateY(Math.PI / 2);

  const sillGeo = new THREE.BoxGeometry(1.76, 0.12, 4.18);
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 24);
  const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.255, 16);
  const headBarGeo = new THREE.BoxGeometry(1.56, 0.055, 0.06);
  const tailBarGeo = new THREE.BoxGeometry(1.62, 0.05, 0.06);
  disposables.push(
    carBodyMat,
    carSillMat,
    carGlassMat,
    tireMat,
    alloyMat,
    headLightMat,
    tailLightMat,
    bodyExtrude,
    cabinExtrude,
    sillGeo,
    wheelGeo,
    rimGeo,
    headBarGeo,
    tailBarGeo,
  );

  const bodyMesh = new THREE.Mesh(bodyExtrude, carBodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  const cabinMesh = new THREE.Mesh(cabinExtrude, carGlassMat);
  cabinMesh.castShadow = true;
  const sillMesh = new THREE.Mesh(sillGeo, carSillMat);
  sillMesh.position.set(0, 0.25, -0.02);
  const headBar = new THREE.Mesh(headBarGeo, headLightMat);
  headBar.position.set(0, 0.72, 2.22);
  const tailBar = new THREE.Mesh(tailBarGeo, tailLightMat);
  tailBar.position.set(0, 0.78, -2.23);
  carGroup.add(bodyMesh, cabinMesh, sillMesh, headBar, tailBar);

  for (const [wx, wz] of [[-0.86, 1.38], [0.86, 1.38], [-0.86, -1.36], [0.86, -1.36]]) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, 0.35, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.35, wz);
    carGroup.add(tire, rim);
  }
  if (contactTex) {
    const carShadowGeo = new THREE.PlaneGeometry(2.55, 5.15);
    carShadowGeo.rotateX(-Math.PI / 2);
    const carShadowMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    });
    const carShadow = new THREE.Mesh(carShadowGeo, carShadowMat);
    carShadow.position.set(0, 0.012, 0);
    carGroup.add(carShadow);
    disposables.push(carShadowGeo, carShadowMat);
  }
  entourageGroup.add(carGroup);

  // 9B. Curved Rendered Street Letterbox (echoing Hillside's crisp architectural street frontage)
  const letterX = layout.driveway.x - layout.driveway.w * 0.5 - 0.85;
  const letterZ = streetZ - 3.65;
  const letterBaseGeo = new THREE.BoxGeometry(0.42, 0.96, 0.34);
  const letterArchGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.34, 18, 1, false, 0, Math.PI);
  letterArchGeo.rotateX(Math.PI / 2);
  letterArchGeo.rotateZ(Math.PI / 2);
  const letterSlotGeo = new THREE.BoxGeometry(0.26, 0.045, 0.03);
  const letterPost = new THREE.Mesh(letterBaseGeo, planterMat);
  letterPost.position.set(letterX, layout.groundY + 0.48, letterZ);
  letterPost.castShadow = true;
  letterPost.receiveShadow = true;
  const letterTop = new THREE.Mesh(letterArchGeo, planterMat);
  letterTop.position.set(letterX, layout.groundY + 0.96, letterZ);
  letterTop.castShadow = true;
  const letterSlot = new THREE.Mesh(letterSlotGeo, bedEdgeMat);
  letterSlot.position.set(letterX, layout.groundY + 0.78, letterZ + 0.17);
  entourageGroup.add(letterPost, letterTop, letterSlot);
  disposables.push(letterBaseGeo, letterArchGeo, letterSlotGeo);

  // 9C. Warm 2700K Matte-Bronze Architectural Garden Bollard Lights along the Entry Pavers
  const bollardMat = new THREE.MeshStandardMaterial({ color: "#2b2824", roughness: 0.48, metalness: 0.55 });
  const bollardLensMat = new THREE.MeshStandardMaterial({
    color: "#fff3d6",
    emissive: "#ffba66",
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const bollardBodyGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12);
  const bollardLensGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.1, 12);
  const bollardCapGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.05, 12);
  disposables.push(bollardMat, bollardLensMat, bollardBodyGeo, bollardLensGeo, bollardCapGeo);

  for (let i = 0; i < 3; i++) {
    const bx = layout.driveway.x - layout.driveway.w * 0.5 - 2.22;
    const bz = bounds.max.z + 1.45 + i * 1.55;
    const bg = new THREE.Group();
    bg.position.set(bx, layout.groundY, bz);
    const stem = new THREE.Mesh(bollardBodyGeo, bollardMat);
    stem.position.y = 0.31;
    stem.castShadow = true;
    const lens = new THREE.Mesh(bollardLensGeo, bollardLensMat);
    lens.position.y = 0.64;
    const cap = new THREE.Mesh(bollardCapGeo, bollardMat);
    cap.position.y = 0.715;
    cap.castShadow = true;
    bg.add(stem, lens, cap);
    entourageGroup.add(bg);
  }

  // 9D. Minimalist Spotted-Gum Timber & Steel Architectural Bench (replaces cartoon capsule figures)
  const benchTimberMat = new THREE.MeshStandardMaterial({
    color: "#9b6b42",
    map: sitePbr.get("timber")?.map ?? null,
    normalMap: sitePbr.get("timber")?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.64,
    metalness: 0.04,
  });
  const benchSeatGeo = new THREE.BoxGeometry(1.65, 0.065, 0.46);
  const benchLegGeo = new THREE.BoxGeometry(0.055, 0.42, 0.42);
  const benchGroup = new THREE.Group();
  const benchAnchor = layout.figures[0] ?? { x: layout.cx, z: bounds.max.z + 2.6, height: 1.7 };
  benchGroup.position.set(benchAnchor.x, layout.groundY, benchAnchor.z);
  const benchSeat = new THREE.Mesh(benchSeatGeo, benchTimberMat);
  benchSeat.position.y = 0.44;
  benchSeat.castShadow = true;
  benchSeat.receiveShadow = true;
  const benchLegL = new THREE.Mesh(benchLegGeo, bollardMat);
  benchLegL.position.set(-0.68, 0.21, 0);
  benchLegL.castShadow = true;
  const benchLegR = new THREE.Mesh(benchLegGeo, bollardMat);
  benchLegR.position.set(0.68, 0.21, 0);
  benchLegR.castShadow = true;
  benchGroup.add(benchSeat, benchLegL, benchLegR);
  entourageGroup.add(benchGroup);
  disposables.push(benchTimberMat, benchSeatGeo, benchLegGeo);

  scene.add(root);

  if (surfaces) {
    surfaces.attach(lawnMat, "lawn", { preserveBaseInCompare: true });
    surfaces.attach(driveMat, "concrete-path", { preserveBaseInCompare: true });
    surfaces.attach(planterMat, "lime", { preserveBaseInCompare: true });
    surfaces.attach(kerbMat, "concrete-kerb", { preserveBaseInCompare: true });
    surfaces.attach(roadMat, "asphalt", { preserveBaseInCompare: true });
  }

  const planterCasters: THREE.Object3D[] = [grassInstanced];
  if (bushInstancedRef) planterCasters.push(bushInstancedRef);
  const planterCasterBox = new THREE.Box3(
    new THREE.Vector3(bounds.min.x - 0.6, layout.groundY - 0.15, bounds.max.z - 0.4),
    new THREE.Vector3(bounds.min.x + planterW + 1.2, layout.groundY + 1.1, bounds.max.z + 2.4),
  );

  let active = false;
  let landscapeVisible = true;
  let lastTick = performance.now();

  void center;

  return {
    getPlanterCasters() {
      return { casters: planterCasters, casterBox: planterCasterBox.clone() };
    },
    update(
      enabled: boolean,
      presetId: PresentTimePresetId,
      showLandscape: boolean,
      showEntourage: boolean,
    ) {
      active = enabled;
      landscapeVisible = showLandscape;
      root.visible = enabled;
      landscapeGroup.visible = enabled && showLandscape;
      entourageGroup.visible = enabled && showLandscape && showEntourage;

      if (!enabled) {
        scene.environment = savedOriginalEnv;
        return;
      }

      const atm = skyAtmosphereForPreset(presetId);
      const preset = getPresentTimePreset(presetId);
      const offset = sunOffsetFromPreset(preset, 100);
      const sunVec = new THREE.Vector3(offset[0], Math.max(2, offset[1]), offset[2]).normalize();

      if (lastBakedPreset !== presetId || !currentEnvRT || !currentSkyTex) {
        const nextSky = createEquirectangularSkyTexture(atm, sunVec);
        if (nextSky) {
          try {
            const nextRT = pmremGenerator.fromEquirectangular(nextSky);
            currentEnvRT?.dispose();
            currentSkyTex?.dispose();
            currentSkyTex = nextSky;
            currentEnvRT = nextRT;
            lastBakedPreset = presetId;
          } catch {
            nextSky.dispose();
          }
        }
      }
      if (currentSkyTex) {
        scene.background = currentSkyTex;
      }
      if (currentEnvRT) {
        scene.environment = currentEnvRT.texture;
        if ("environmentIntensity" in scene) {
          (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = atm.envIntensity;
        }
      }

      lawnMat.color.set(presetId === "dusk" ? "#6d7b79" : presetId === "golden" ? "#f4e6c8" : "#ffffff");
      turfMat.color.set(presetId === "dusk" ? "#6d7b79" : presetId === "golden" ? "#f4e6c8" : "#ffffff");
      waterMat.color.set(presetId === "dusk" ? "#1d4f63" : presetId === "golden" ? "#348ca0" : "#2ea4ba");
      roadMat.color.set(presetId === "dusk" ? "#505660" : presetId === "golden" ? "#8b857e" : "#7e8289");
      bollardLensMat.emissiveIntensity = presetId === "dusk" ? 2.8 : presetId === "golden" ? 1.35 : 0.25;
      headLightMat.emissiveIntensity = presetId === "dusk" ? 1.8 : presetId === "golden" ? 0.75 : 0.2;
      tailLightMat.emissiveIntensity = presetId === "dusk" ? 1.6 : presetId === "golden" ? 0.7 : 0.2;
    },
    tick() {
      if (!active || !landscapeVisible || !waterRipple) return false;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      waterRipple.offset.x = (waterRipple.offset.x + dt * 0.025) % 1;
      waterRipple.offset.y = (waterRipple.offset.y + dt * 0.018) % 1;
      return false;
    },
    dispose() {
      scene.environment = savedOriginalEnv;
      currentEnvRT?.dispose();
      currentSkyTex?.dispose();
      pmremGenerator.dispose();
      for (const item of disposables) item.dispose();
      root.removeFromParent();
    },
  };
}
