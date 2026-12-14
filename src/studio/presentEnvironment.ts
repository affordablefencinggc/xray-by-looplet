import * as THREE from "three";
import { getPresentTimePreset, sunOffsetFromPreset, type PresentTimePresetId } from "./presentMode.ts";
import { createPresentPbrLibrary } from "./pbrTextures.ts";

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

  // 1. PBR-Textured Coastal Lawn
  const lawnPbr = sitePbr.get("ground");
  const lawnRepeat = Math.max(12, Math.round(layout.lawnRadius * 0.48));
  const lawnMap = lawnPbr?.map.clone() ?? null;
  const lawnNormal = lawnPbr?.normalMap.clone() ?? null;
  const lawnRough = lawnPbr?.roughnessMap.clone() ?? null;
  for (const t of [lawnMap, lawnNormal, lawnRough]) {
    if (!t) continue;
    t.repeat.set(lawnRepeat, lawnRepeat);
    t.needsUpdate = true;
    disposables.push(t);
  }
  const lawnGeo = new THREE.CircleGeometry(layout.lawnRadius, 72);
  const lawnMat = new THREE.MeshStandardMaterial({
    color: "#99ad74",
    map: lawnMap,
    normalMap: lawnNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: lawnRough,
    roughness: 0.96,
    metalness: 0.0,
  });
  const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat);
  lawnMesh.rotation.x = -Math.PI / 2;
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

  const paverGeo = new THREE.BoxGeometry(1.35, 0.06, 0.72);
  for (let i = 0; i < 4; i++) {
    const paver = new THREE.Mesh(paverGeo, driveMat);
    paver.position.set(
      layout.driveway.x - layout.driveway.w * 0.5 - 1.25,
      layout.groundY + 0.02,
      bounds.max.z + 1.2 + i * 1.15,
    );
    paver.receiveShadow = true;
    paver.castShadow = true;
    landscapeGroup.add(paver);
  }
  disposables.push(paverGeo);

  // Low architectural coastal planter wall along the left frontage (matches Picture 2's concrete garden beds)
  const planterW = Math.max(2.2, layout.widthX * 0.44);
  const planterGeo = new THREE.BoxGeometry(planterW, 0.24, 1.05);
  const planterMat = new THREE.MeshStandardMaterial({
    color: "#eae4da",
    map: sitePbr.get("render")?.map ?? null,
    normalMap: sitePbr.get("render")?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
    metalness: 0.01,
  });
  const planterMesh = new THREE.Mesh(planterGeo, planterMat);
  planterMesh.position.set(bounds.min.x + planterW * 0.52, layout.groundY + 0.1, bounds.max.z + 1.05);
  planterMesh.castShadow = true;
  planterMesh.receiveShadow = true;
  landscapeGroup.add(planterMesh);
  disposables.push(planterGeo, planterMat);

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

  // 7. Instanced Ornamental Coastal Planter Grasses (Lomandra / Poa — replacing blocky polygon shrubs!)
  const bladeGeo = createGrassBladeGeometry();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  disposables.push(bladeGeo, bladeMat);

  const bladesPerTuft = 22;
  const totalBlades = layout.shrubs.length * bladesPerTuft;
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, bladeMat, totalBlades);
  const grassPalette = [
    new THREE.Color("#6e8448"),
    new THREE.Color("#889a56"),
    new THREE.Color("#5c743f"),
    new THREE.Color("#9ca868"),
    new THREE.Color("#7a8d52"),
  ];
  let bladeIdx = 0;
  for (let si = 0; si < layout.shrubs.length; si++) {
    const s = layout.shrubs[si]!;
    const isPlanterBed = si < 3;
    const baseY = layout.groundY + (isPlanterBed ? 0.2 : 0.0);
    for (let bi = 0; bi < bladesPerTuft; bi++) {
      const a = (bi / bladesPerTuft) * Math.PI * 2 + si * 0.9;
      const spread = (bi % 4) * 0.085 * s.radius;
      dummy.position.set(s.x + Math.cos(a) * spread, baseY, s.z + Math.sin(a) * spread);
      dummy.rotation.set(0.18 + ((bi % 5) * 0.14), a, ((bi % 3) - 1) * 0.08);
      const sc = s.radius * (1.35 + ((bi * 7 + si) % 5) * 0.22);
      dummy.scale.set(sc * 0.85, sc * 1.15, sc * 1.1);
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
  landscapeGroup.add(grassInstanced);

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

  // 9. Optional Minimal Architectural Entourage (scale vehicle + figures)
  const entourageGroup = new THREE.Group();
  entourageGroup.name = "present-entourage-context";
  entourageGroup.userData.visualContextOnly = true;
  root.add(entourageGroup);

  const carGroup = new THREE.Group();
  carGroup.position.set(layout.car.x, layout.groundY + 0.06, layout.car.z);
  carGroup.rotation.y = layout.car.yaw;
  const carBodyMat = new THREE.MeshStandardMaterial({ color: "#dfdcd4", roughness: 0.22, metalness: 0.48 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: "#1d2a36", roughness: 0.04, metalness: 0.76 });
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

      lawnMat.color.set(presetId === "dusk" ? "#455641" : presetId === "golden" ? "#a6a468" : "#a0b47c");
      waterMat.color.set(presetId === "dusk" ? "#1d4f63" : presetId === "golden" ? "#348ca0" : "#2ea4ba");
      roadMat.color.set(presetId === "dusk" ? "#505660" : presetId === "golden" ? "#8b857e" : "#7e8289");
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
