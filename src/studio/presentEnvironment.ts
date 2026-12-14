import * as THREE from "three";
import { getPresentTimePreset, sunOffsetFromPreset, type PresentTimePresetId } from "./presentMode.ts";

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
        envIntensity: 1.15,
        zenithColor: "#2d68b8",
        midSkyColor: "#7ab0e3",
        horizonColor: "#dce9f5",
        groundColor: "#7e8e68",
        sunHaloColor: "#fff6dc",
        cloudAlpha: 0.42,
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
        zenithColor: "#1f5fb5",
        midSkyColor: "#6caae6",
        horizonColor: "#d9eaf8",
        groundColor: "#859471",
        sunHaloColor: "#ffffff",
        cloudAlpha: 0.36,
      };
    case "golden":
      return {
        turbidity: 6.5,
        rayleigh: 2.85,
        mieCoefficient: 0.009,
        mieDirectionalG: 0.88,
        elevationDeg: 15,
        azimuthDeg: 254,
        envIntensity: 1.0,
        zenithColor: "#334d7d",
        midSkyColor: "#b88a7d",
        horizonColor: "#f7c78f",
        groundColor: "#736852",
        sunHaloColor: "#ffdca8",
        cloudAlpha: 0.32,
      };
    case "dusk":
      return {
        turbidity: 8.0,
        rayleigh: 3.4,
        mieCoefficient: 0.012,
        mieDirectionalG: 0.84,
        elevationDeg: 5,
        azimuthDeg: 278,
        envIntensity: 0.65,
        zenithColor: "#0e1d3b",
        midSkyColor: "#2b4675",
        horizonColor: "#756a80",
        groundColor: "#2a332d",
        sunHaloColor: "#f2a779",
        cloudAlpha: 0.22,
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
 * eucalyptus canopy trees, and optional scale entourage strictly outside the building's
 * real bounding box so nothing ever clips into the authored building.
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
    { x: cx - padX - 1.6, z: cz + padZ * 0.85, height: 7.6, canopyRadius: 2.5, seed: 1 },
    { x: cx + padX + 2.0, z: cz + padZ * 0.92, height: 6.8, canopyRadius: 2.2, seed: 2 },
    { x: cx - padX - 2.4, z: cz - padZ * 0.45, height: 8.8, canopyRadius: 2.8, seed: 3 },
    { x: cx + padX + 2.5, z: cz - padZ * 0.78, height: 7.4, canopyRadius: 2.4, seed: 4 },
    { x: cx - padX * 0.55, z: bounds.min.z - margin - poolD - 3.5, height: 8.2, canopyRadius: 2.6, seed: 5 },
    { x: cx + padX * 0.62, z: bounds.min.z - margin - poolD - 2.8, height: 7.0, canopyRadius: 2.2, seed: 6 },
  ];

  const shrubs = [
    { x: bounds.min.x + widthX * 0.15, z: bounds.max.z + 1.35, radius: 0.52 },
    { x: bounds.min.x + widthX * 0.32, z: bounds.max.z + 1.25, radius: 0.44 },
    { x: driveX + driveW * 0.5 + 0.85, z: bounds.max.z + 2.4, radius: 0.5 },
    { x: driveX + driveW * 0.5 + 0.8, z: bounds.max.z + 4.8, radius: 0.42 },
    { x: driveX - driveW * 0.5 - 0.85, z: bounds.max.z + 3.6, radius: 0.46 },
    { x: poolX - poolW * 0.5 - 1.1, z: poolZ, radius: 0.52 },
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

/**
 * Generates a guaranteed-finite, zero-NaN equirectangular coastal sky + wispy cirrus cloud
 * panorama used BOTH for the visible background sky AND for baked PMREM IBL glass/metal reflections.
 * Works identically on NVIDIA, Apple Silicon, Intel iGPU, and headless SwiftShader WebGL2.
 */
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

  // Vertical atmospheric gradient (top=zenith, middle=horizon, bottom=nadir ground bounce)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, params.zenithColor);
  grad.addColorStop(0.32, params.midSkyColor);
  grad.addColorStop(0.495, params.horizonColor);
  grad.addColorStop(0.515, params.groundColor);
  grad.addColorStop(1.0, params.groundColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle sun atmospheric bloom halo positioned at the real sun azimuth & elevation
  const az = Math.atan2(sunDir.x, sunDir.z); // -PI..PI
  const el = Math.asin(Math.max(-1, Math.min(1, sunDir.y))); // -PI/2..PI/2
  const sunU = (((az / (Math.PI * 2)) + 0.5) % 1 + 1) % 1;
  const sunV = 0.5 - el / Math.PI;
  const sx = sunU * w;
  const sy = sunV * h;

  const haloR = w * 0.22;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, haloR);
  halo.addColorStop(0, params.sunHaloColor);
  halo.addColorStop(0.18, `${params.sunHaloColor}aa`);
  halo.addColorStop(0.5, `${params.sunHaloColor}33`);
  halo.addColorStop(1, `${params.sunHaloColor}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h * 0.52);

  // Wispy Australian coastal cirrus clouds across the upper dome (never blocking the sun)
  let seed = 9187;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 42; i++) {
    const cx = rand() * w;
    const cy = h * (0.08 + rand() * 0.34);
    const rx = 55 + rand() * 145;
    const ry = 8 + rand() * 20;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rand() - 0.5) * 0.14);
    ctx.scale(1, ry / rx);
    const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    cg.addColorStop(0, `rgba(255, 253, 248, ${(params.cloudAlpha * (0.55 + rand() * 0.45)).toFixed(3)})`);
    cg.addColorStop(0.55, `rgba(245, 248, 255, ${(params.cloudAlpha * 0.32).toFixed(3)})`);
    cg.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

function makeLawnTexture(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#6a834c";
  ctx.fillRect(0, 0, size, size);
  let seed = 4817;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.fillStyle = "rgba(255, 255, 240, 0.04)";
  ctx.fillRect(0, 0, size / 2, size);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const g = 112 + Math.floor(rand() * 36);
    const r = 82 + Math.floor(rand() * 26);
    const b = 56 + Math.floor(rand() * 18);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y, 2, 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(36, 36);

  const bc = document.createElement("canvas");
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext("2d")!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const v = 90 + Math.floor(rand() * 80);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(36, 36);
  return { map, bump };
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

export type PresentEnvironmentController = {
  update: (
    enabled: boolean,
    presetId: PresentTimePresetId,
    showLandscape: boolean,
    showEntourage: boolean,
  ) => void;
  tick: () => boolean;
  dispose: () => void;
};

/**
 * Manages the physical coastal sky equirectangular background + baked PMREM IBL reflections
 * (guaranteed zero-NaN on every GPU), architectural landscaping (coastal lawn, brushed concrete
 * driveway, fluted privacy fence, layered eucalyptus canopy trees casting dappled sunlight
 * shadows, reflective coastal lap pool), and optional scale entourage.
 * Everything created here is strictly excluded from model takeoff meshMap.
 */
export function createPresentEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  bounds: THREE.Box3,
  center: THREE.Vector3,
  _span: number,
): PresentEnvironmentController {
  const disposables: Array<{ dispose: () => void }> = [];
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

  // Architectural Site & Landscape Context
  const layout = computeSiteContextLayout(bounds);
  const landscapeGroup = new THREE.Group();
  landscapeGroup.name = "present-landscape-context";
  landscapeGroup.userData.visualContextOnly = true;
  root.add(landscapeGroup);

  const lawnTex = makeLawnTexture();
  if (lawnTex) disposables.push(lawnTex.map, lawnTex.bump);
  const lawnGeo = new THREE.CircleGeometry(layout.lawnRadius, 64);
  const lawnMat = new THREE.MeshStandardMaterial({
    color: "#869d66",
    map: lawnTex?.map ?? null,
    bumpMap: lawnTex?.bump ?? null,
    bumpScale: 0.035,
    roughness: 0.94,
    metalness: 0.0,
  });
  const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
  lawnMesh.rotation.x = -Math.PI / 2;
  lawnMesh.position.set(layout.cx, layout.groundY - 0.018, layout.cz);
  lawnMesh.receiveShadow = true;
  landscapeGroup.add(lawnMesh);
  disposables.push(lawnGeo, lawnMat);

  // Brushed architectural concrete driveway
  const driveGeo = new THREE.BoxGeometry(layout.driveway.w, 0.08, layout.driveway.d);
  const driveMat = new THREE.MeshStandardMaterial({
    color: "#e6e0d6",
    roughness: 0.84,
    metalness: 0.02,
  });
  const driveMesh = new THREE.Mesh(driveGeo, driveMat);
  driveMesh.position.set(layout.driveway.x, layout.groundY + 0.015, layout.driveway.z);
  driveMesh.receiveShadow = true;
  landscapeGroup.add(driveMesh);
  disposables.push(driveGeo, driveMat);

  // Entry stepping pavers
  const paverGeo = new THREE.BoxGeometry(1.35, 0.06, 0.72);
  for (let i = 0; i < 4; i++) {
    const paver = new THREE.Mesh(paverGeo, driveMat);
    paver.position.set(
      layout.driveway.x - layout.driveway.w * 0.5 - 1.25,
      layout.groundY + 0.02,
      bounds.max.z + 1.2 + i * 1.15,
    );
    paver.receiveShadow = true;
    landscapeGroup.add(paver);
  }
  disposables.push(paverGeo);

  // Side architectural slatted/corrugated privacy fence (catches dappled eucalyptus shadows)
  const fenceLen = Math.max(6, layout.fence.zEnd - layout.fence.zStart);
  const fenceGeo = new THREE.BoxGeometry(0.09, layout.fence.height, fenceLen);
  const fenceMat = new THREE.MeshStandardMaterial({
    color: "#575a58",
    roughness: 0.58,
    metalness: 0.24,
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
  disposables.push(fenceGeo, fenceMat);

  // Coastal Lap Pool (light stone coping + sky-reflecting turquoise water)
  const copingGeo = new THREE.BoxGeometry(layout.pool.w + 0.75, 0.14, layout.pool.d + 0.75);
  const copingMat = new THREE.MeshStandardMaterial({ color: "#eae4d8", roughness: 0.76, metalness: 0.02 });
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
    color: "#32a7bc",
    bumpMap: waterRipple,
    bumpScale: 0.03,
    roughness: 0.07,
    metalness: 0.32,
    envMapIntensity: 1.85,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(layout.pool.x, layout.groundY + 0.12, layout.pool.z);
  waterMesh.receiveShadow = true;
  landscapeGroup.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // Architectural Australian Eucalyptus / Coastal Canopy Trees (delicate flat-shaded leaf clusters + forked boughs)
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#9c9184", roughness: 0.9, metalness: 0.0 });
  const foliageMatLight = new THREE.MeshStandardMaterial({ color: "#617d52", roughness: 0.85, metalness: 0.0, flatShading: true });
  const foliageMatMid = new THREE.MeshStandardMaterial({ color: "#4d6a43", roughness: 0.87, metalness: 0.0, flatShading: true });
  const foliageMatDeep = new THREE.MeshStandardMaterial({ color: "#3d5738", roughness: 0.89, metalness: 0.0, flatShading: true });
  const shrubMat = new THREE.MeshStandardMaterial({ color: "#5e7c4b", roughness: 0.86, metalness: 0.0, flatShading: true });
  disposables.push(trunkMat, foliageMatLight, foliageMatMid, foliageMatDeep, shrubMat);

  const trunkUnitGeo = new THREE.CylinderGeometry(0.08, 0.18, 1, 7);
  const branchUnitGeo = new THREE.CylinderGeometry(0.035, 0.075, 1, 6);
  const tuftGeo = new THREE.IcosahedronGeometry(1, 0);
  disposables.push(trunkUnitGeo, branchUnitGeo, tuftGeo);

  const foliageMats = [foliageMatLight, foliageMatMid, foliageMatDeep];
  for (const t of layout.trees) {
    const tg = new THREE.Group();
    tg.position.set(t.x, layout.groundY, t.z);
    const trunkH = t.height * 0.54;
    const trunk = new THREE.Mesh(trunkUnitGeo, trunkMat);
    trunk.scale.set(1, trunkH, 1);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tg.add(trunk);

    // 3 organic spreading eucalyptus branches
    for (let b = 0; b < 3; b++) {
      const ang = (b * Math.PI * 2) / 3 + t.seed * 0.7;
      const bLen = t.canopyRadius * 0.9;
      const br = new THREE.Mesh(branchUnitGeo, trunkMat);
      br.scale.set(1, bLen, 1);
      br.position.set(Math.cos(ang) * bLen * 0.25, trunkH + bLen * 0.24, Math.sin(ang) * bLen * 0.25);
      br.rotation.z = -Math.cos(ang) * 0.52;
      br.rotation.x = Math.sin(ang) * 0.52;
      br.castShadow = true;
      tg.add(br);
    }

    // 11 airy layered leaf tufts creating natural dappled sunlight shadows
    for (let k = 0; k < 11; k++) {
      const a = k * 2.39996 + t.seed * 1.1; // golden-angle phyllotaxis
      const radial = k === 0 ? 0 : t.canopyRadius * (0.28 + 0.58 * Math.sqrt(k / 11));
      const lift = t.canopyRadius * (0.62 - 0.36 * (k / 11));
      const tuftR = t.canopyRadius * (0.34 + 0.14 * ((k + t.seed) % 3) * 0.5);
      const tuft = new THREE.Mesh(tuftGeo, foliageMats[(k + t.seed) % 3]!);
      tuft.position.set(Math.cos(a) * radial, trunkH + lift, Math.sin(a) * radial);
      tuft.scale.set(tuftR * 1.25, tuftR * 0.65, tuftR * 1.15);
      tuft.rotation.set(k * 0.4, a, t.seed * 0.3);
      tuft.castShadow = true;
      tuft.receiveShadow = true;
      tg.add(tuft);
    }
    landscapeGroup.add(tg);
  }

  for (const s of layout.shrubs) {
    const shrub = new THREE.Mesh(tuftGeo, shrubMat);
    shrub.position.set(s.x, layout.groundY + s.radius * 0.5, s.z);
    shrub.scale.set(s.radius * 1.35, s.radius * 0.68, s.radius * 1.2);
    shrub.castShadow = true;
    shrub.receiveShadow = true;
    landscapeGroup.add(shrub);
  }

  // Slice 10: Foreground coastal kerb + sunlit asphalt street + overhead dappled tree-shadow caster
  // Anchors the building to an authentic Australian suburban streetscape (excluded from takeoff).
  const streetZ = layout.driveway.z + layout.driveway.d * 0.5 + 3.4;
  const streetWidth = Math.max(layout.widthX * 3.6, 56);
  const kerbGeo = new THREE.BoxGeometry(streetWidth, 0.16, 0.42);
  const kerbMat = new THREE.MeshStandardMaterial({ color: "#dad6cc", roughness: 0.86, metalness: 0.02 });
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.position.set(layout.cx, layout.groundY + 0.02, streetZ - 2.95);
  kerbMesh.receiveShadow = true;
  kerbMesh.castShadow = true;
  landscapeGroup.add(kerbMesh);

  const roadGeo = new THREE.BoxGeometry(streetWidth, 0.06, 5.6);
  const roadMat = new THREE.MeshStandardMaterial({ color: "#4e5258", roughness: 0.94, metalness: 0.02 });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.set(layout.cx, layout.groundY - 0.03, streetZ);
  roadMesh.receiveShadow = true;
  landscapeGroup.add(roadMesh);
  disposables.push(kerbGeo, kerbMat, roadGeo, roadMat);

  // Foreground dappled street-tree shadow gobo (high overhanging canopy positioned off-camera along the street)
  const goboGroup = new THREE.Group();
  goboGroup.position.set(layout.cx + layout.widthX * 0.35, layout.groundY + 6.4, streetZ + 2.8);
  for (let gi = 0; gi < 9; gi++) {
    const ang = gi * 2.39996;
    const rad = 0.7 + (gi % 3) * 0.95;
    const leafCluster = new THREE.Mesh(tuftGeo, foliageMats[gi % 3]!);
    leafCluster.position.set(Math.cos(ang) * rad * 1.4, (gi % 2) * 0.5, Math.sin(ang) * rad * 0.9);
    leafCluster.scale.set(1.15, 0.42, 1.0);
    leafCluster.castShadow = true;
    goboGroup.add(leafCluster);
  }
  landscapeGroup.add(goboGroup);

  // Optional Minimal Architectural Entourage
  const entourageGroup = new THREE.Group();
  entourageGroup.name = "present-entourage-context";
  entourageGroup.userData.visualContextOnly = true;
  root.add(entourageGroup);

  const carGroup = new THREE.Group();
  carGroup.position.set(layout.car.x, layout.groundY + 0.06, layout.car.z);
  carGroup.rotation.y = layout.car.yaw;
  const carBodyMat = new THREE.MeshStandardMaterial({ color: "#dfdcd4", roughness: 0.22, metalness: 0.48 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: "#253442", roughness: 0.06, metalness: 0.72 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: "#222428", roughness: 0.82, metalness: 0.1 });
  const chassisGeo = new THREE.BoxGeometry(1.88, 0.54, 4.45);
  const cabinGeo = new THREE.BoxGeometry(1.54, 0.46, 2.25);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
  disposables.push(carBodyMat, carGlassMat, wheelMat, chassisGeo, cabinGeo, wheelGeo);

  const chassis = new THREE.Mesh(chassisGeo, carBodyMat);
  chassis.position.set(0, 0.52, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  const cabin = new THREE.Mesh(cabinGeo, carGlassMat);
  cabin.position.set(0, 0.99, -0.18);
  cabin.castShadow = true;
  carGroup.add(chassis, cabin);
  for (const [wx, wz] of [[-0.9, 1.38], [0.9, 1.38], [-0.9, -1.38], [0.9, -1.38]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    w.castShadow = true;
    carGroup.add(w);
  }
  entourageGroup.add(carGroup);

  const figMat = new THREE.MeshStandardMaterial({ color: "#3c434a", roughness: 0.72, metalness: 0.05 });
  const torsoGeo = new THREE.CapsuleGeometry(0.15, 0.82, 6, 12);
  const headGeo = new THREE.SphereGeometry(0.12, 12, 10);
  disposables.push(figMat, torsoGeo, headGeo);
  for (const fig of layout.figures) {
    const fg = new THREE.Group();
    fg.position.set(fig.x, layout.groundY, fig.z);
    const torso = new THREE.Mesh(torsoGeo, figMat);
    torso.position.y = fig.height * 0.52;
    torso.castShadow = true;
    const head = new THREE.Mesh(headGeo, figMat);
    head.position.y = fig.height - 0.14;
    head.castShadow = true;
    fg.add(torso, head);
    entourageGroup.add(fg);
  }

  scene.add(root);

  let active = false;
  let landscapeVisible = true;
  let lastTick = performance.now();

  // Keep unused parameter reference clean
  void center;

  return {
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

      lawnMat.color.set(presetId === "dusk" ? "#3b4c39" : presetId === "golden" ? "#8c8f58" : "#869d66");
      waterMat.color.set(presetId === "dusk" ? "#1d4f63" : presetId === "golden" ? "#348ca0" : "#32a7bc");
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
