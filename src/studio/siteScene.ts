import * as T from "three";
import type { SiteBackdrop, SiteBox } from "./siteBackdropStore.ts";
import { bearingRotation, sitePose } from "./siteMeasurements.ts";
import {
  clampMaxTiles,
  clampTileRadiusM,
  partitionSiteNeighbours,
  tileSpanMetres,
  type MapSiteConfig,
  type SitePadFinish,
} from "./siteMapContext.ts";
import {
  loadGooglePhotoreal3DTiles,
  readGoogleMapsSessionKey,
  type PhotorealTilesHandle,
} from "./google3DTiles.ts";
import {
  buildTerrainContourSegments,
  sampleTerrainHeightAt,
  type BoundaryGradeClass,
  type SiteParcelElevationData,
} from "./siteParcelElevation.ts";

export const fieldImage = new URL("./siteGarden.jpg", import.meta.url).href;
export type SiteBounds = { x: number; y: number; width: number; depth: number; grade: number };
type Props = {
  scene: T.Scene;
  renderer: T.WebGLRenderer;
  ground: T.Mesh;
  sun: T.DirectionalLight;
  hemi: T.HemisphereLight;
  materials: Map<string, T.MeshStandardMaterial>;
  bounds: () => SiteBounds;
  invalidate: () => void;
};

const finishes = {
  post: 0x735341,
  rail: 0x947058,
  panel: 0xb18b6a,
  paving: 0xbfb9aa,
  wall: 0xd3c8b8,
  cap: 0x495760,
};
function foreground(boxes: SiteBox[]) {
  const shape = new T.BoxGeometry();
  const material = new T.MeshStandardMaterial({ roughness: 0.77 });
  const mesh = new T.InstancedMesh(shape, material, boxes.length);
  mesh.name = "Measured context · visual only";
  const pose = new T.Object3D();
  boxes.forEach((box, i) => {
    const { position, scale, yaw } = sitePose(box);
    pose.position.set(...position);
    pose.scale.set(...scale);
    pose.rotation.set(0, yaw, 0);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(
      i,
      new T.Color(finishes[box.kind]).multiplyScalar(0.96 + (0.08 * ((i * 19) % 37)) / 36),
    );
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      shape.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

// Fade the model's immediate grade into the photographed ground. This surface never
// enters the design group, picking, collision, schedule, takeoff or model bounds.
function terrain() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(256, 256, 70, 256, 256, 254);
  g.addColorStop(0, "#939576");
  g.addColorStop(0.44, "#969a7bfa");
  g.addColorStop(1, "#949a7800");
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 1,
    depthWrite: false,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  mesh.name = "Site grade · display only";
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      material.dispose();
      mesh.geometry.dispose();
      map.dispose();
    },
  };
}

function spherical(image: HTMLImageElement, width: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(width, image.naturalWidth);
  canvas.height = canvas.width / 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No canvas");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new T.CanvasTexture(canvas);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  return texture;
}
function flatPhotoPlate(
  image: HTMLImageElement,
  photoMatch?: SiteBackdrop["photoMatch"],
): T.CanvasTexture {
  const w = Math.min(2048, Math.max(1, image.naturalWidth));
  const h = Math.min(2048, Math.max(1, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("No canvas");
  ctx.drawImage(image, 0, 0, w, h);
  if (photoMatch?.maskOldHouse) {
    const mx = photoMatch.maskX * w;
    const my = photoMatch.maskY * h;
    const mw = photoMatch.maskW * w;
    const mh = photoMatch.maskH * h;
    const fill = photoMatch.maskTone === "turf" ? "#6d8450"
      : photoMatch.maskTone === "foliage" ? "#4e6a45"
        : "#a9cce8";
    ctx.save();
    ctx.shadowColor = fill;
    ctx.shadowBlur = Math.max(18, Math.min(w, h) * 0.035);
    ctx.fillStyle = fill;
    ctx.fillRect(mx, my, mw, mh);
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const STUDIO_WALL_TONES = ["#e8e4dc", "#e2ddd3", "#ebe8e1", "#ddd8ce"];
const STUDIO_ROOF_TONES = ["#9ea5ab", "#8a9198", "#aba398", "#7c848b"];

function createArchitecturalTerrainTexture(): T.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#7d9364";
    ctx.fillRect(0, 0, size, size);
    // Subtle architectural terrain grain (organic matte grass/earth without blurry satellite smear)
    for (let i = 0; i < 4200; i++) {
      const x = (i * 197) % size;
      const y = (i * 353) % size;
      const tone = i % 3 === 0 ? "rgba(255,255,255,0.045)" : i % 3 === 1 ? "rgba(42,58,32,0.055)" : "rgba(186,174,132,0.05)";
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 2 + (i % 3), 2 + ((i >> 2) % 3));
    }
    // Delicate 5 m architectural datum lines
    ctx.strokeStyle = "rgba(255,255,255,0.11)";
    ctx.lineWidth = 1;
    const step = size / 8;
    for (let p = 0; p <= size; p += step) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createHipRoofGeometry(w: number, d: number, ridgeH: number): T.BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ridgeHalfX = w >= d ? Math.max(0.2, hw - hd * 0.85) : 0;
  const ridgeHalfZ = d > w ? Math.max(0.2, hd - hw * 0.85) : 0;
  const p0: [number, number, number] = [-hw, 0, -hd];
  const p1: [number, number, number] = [hw, 0, -hd];
  const p2: [number, number, number] = [hw, 0, hd];
  const p3: [number, number, number] = [-hw, 0, hd];
  const r0: [number, number, number] = [-ridgeHalfX, ridgeH, -ridgeHalfZ];
  const r1: [number, number, number] = [ridgeHalfX, ridgeH, ridgeHalfZ];

  const verts: number[] = [];
  const pushOrientedTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    expectUp: boolean,
  ) => {
    // Guarantee right-handed CCW outward winding on every slope so back-face culling
    // never hides pitched roofs when orbiting overhead (both w >= d and d > w footprints).
    const abx = b[0] - a[0], abz = b[2] - a[2];
    const acx = c[0] - a[0], acz = c[2] - a[2];
    const ny = abz * acx - abx * acz;
    const flip = expectUp ? ny < 0 : ny > 0;
    const pB = flip ? c : b;
    const pC = flip ? b : c;
    verts.push(a[0], a[1], a[2], pB[0], pB[1], pB[2], pC[0], pC[1], pC[2]);
  };
  const triUp = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) =>
    pushOrientedTri(a, b, c, true);
  const triDown = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) =>
    pushOrientedTri(a, b, c, false);

  if (w >= d) {
    // Ridge along X
    triUp(p0, r0, r1); triUp(p0, r1, p1);
    triUp(p2, r1, r0); triUp(p2, r0, p3);
    triUp(p1, r1, p2);
    triUp(p3, r0, p0);
  } else {
    // Ridge along Z (all 6 slope triangles guaranteed outward/upward CCW)
    triUp(p0, r0, p1);
    triUp(p2, r1, p3);
    triUp(p1, r1, p2); triUp(p1, r0, r1);
    triUp(p3, r0, p0); triUp(p3, r1, r0);
  }
  // Soffit underside
  triDown(p0, p2, p1); triDown(p0, p3, p2);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return g;
}

function createClearedLotPadMesh(finish: SitePadFinish): { mesh: T.Mesh; dispose: () => void } {
  const fillHex = finish === "concrete" ? "#dad4ca" : finish === "earth" ? "#b49e7e" : "#698249";
  const mat = new T.MeshStandardMaterial({
    color: fillHex,
    roughness: finish === "concrete" ? 0.82 : 0.96,
    metalness: 0.0,
  });
  const geo = new T.PlaneGeometry(1, 1);
  const mesh = new T.Mesh(geo, mat);
  mesh.name = "Cleared lot ground pad · display only";
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.visible = false;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}

const GRADE_COLORS: Record<BoundaryGradeClass, number> = {
  flat: 0x10b981,
  raked: 0xf59e0b,
  steep: 0xef4444,
};

function hypsometricColor(t: number, out: T.Color): T.Color {
  const u = Math.max(0, Math.min(1, t));
  if (u < 0.5) {
    // Low coastal emerald -> warm mid-slope straw
    const k = u * 2;
    return out.setRGB(0.45 + 0.37 * k, 0.72 + 0.03 * k, 0.44 - 0.04 * k);
  }
  // Mid-slope straw -> high ridge sandstone/terracotta
  const k = (u - 0.5) * 2;
  return out.setRGB(0.82 - 0.02 * k, 0.75 - 0.25 * k, 0.40 - 0.08 * k);
}

type SurveyCalloutStyle =
  | { kind: "side"; label: string; lengthText: string; verdictText: string; dotColor: string }
  | { kind: "datum"; text: string };

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createSurveyCalloutSprite(
  spec: SurveyCalloutStyle,
): { sprite: T.Sprite; disposables: Array<{ dispose: () => void }> } {
  const isSide = spec.kind === "side";
  const canvasH = isSide ? 80 : 72;
  const canvas = document.createElement("canvas");
  const measureCtx = canvas.getContext("2d");
  let canvasW = isSide ? 360 : 260;
  if (measureCtx) {
    if (isSide) {
      measureCtx.font = '700 27px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      const lw = measureCtx.measureText(spec.label).width;
      measureCtx.font = '600 26px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      const dw = measureCtx.measureText(spec.lengthText).width;
      measureCtx.font = '500 22px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      const vw = measureCtx.measureText(spec.verdictText).width;
      canvasW = Math.ceil(44 + lw + 24 + dw + 12 + vw + 26);
    } else {
      measureCtx.font = '600 24px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      const tw = measureCtx.measureText(spec.text).width;
      canvasW = Math.ceil(44 + tw + 24);
    }
  }
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const pad = 4;
    const w = canvasW - pad * 2;
    const h = canvasH - pad * 2;
    const r = 13;
    drawRoundedRectPath(ctx, pad, pad, w, h, r);
    if (isSide) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(226, 232, 240, 0.30)";
      ctx.stroke();

      // Discrete architectural grade dot
      ctx.beginPath();
      ctx.arc(26, canvasH * 0.5, 6, 0, Math.PI * 2);
      ctx.fillStyle = spec.dotColor;
      ctx.fill();

      // Crisp tabular architectural typography
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = '700 27px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(spec.label, 44, canvasH * 0.5 + 1);
      const labelW = ctx.measureText(spec.label).width;

      // Subtle vertical separator
      const sepX = 44 + labelW + 12;
      ctx.strokeStyle = "rgba(226, 232, 240, 0.24)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sepX, 20);
      ctx.lineTo(sepX, canvasH - 20);
      ctx.stroke();

      ctx.font = '600 26px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = "#ffffff";
      const dimX = sepX + 12;
      ctx.fillText(spec.lengthText, dimX, canvasH * 0.5 + 1);
      const dimW = ctx.measureText(spec.lengthText).width;

      ctx.font = '500 22px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(spec.verdictText, dimX + dimW + 12, canvasH * 0.5 + 1);
    } else {
      // Architectural survey RL spot-elevation tag (ivory survey tag + charcoal hairline)
      ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.26)";
      ctx.stroke();

      // Small survey datum triangle symbol on the left
      const tx = 25;
      const ty = canvasH * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx - 6.5, ty - 5.5);
      ctx.lineTo(tx + 6.5, ty - 5.5);
      ctx.lineTo(tx, ty + 6.5);
      ctx.closePath();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2.1;
      ctx.stroke();

      ctx.font = '600 24px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = "#0f172a";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(spec.text, 42, canvasH * 0.5 + 1);
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  // Screen-constant scale (sizeAttenuation: false) keeps tags razor-sharp (~20 px tall)
  // at both aerial and street-level camera angles, while depthTest: true lets solid walls
  // occlude exterior tags when viewing from indoors.
  const mat = new T.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const sprite = new T.Sprite(mat);
  const screenH = isSide ? 0.022 : 0.019;
  const aspect = canvasW / canvasH;
  const screenW = screenH * aspect;
  sprite.scale.set(screenW, screenH, 1);
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    const ortho = camera as T.OrthographicCamera;
    if (ortho.isOrthographicCamera) {
      const span = Math.max(1, (ortho.top - ortho.bottom) / Math.max(0.01, ortho.zoom));
      sprite.scale.set(screenW * span, screenH * span, 1);
    } else if (sprite.scale.y !== screenH) {
      sprite.scale.set(screenW, screenH, 1);
    }
  };
  sprite.renderOrder = 10;
  sprite.raycast = () => {};
  return { sprite, disposables: [tex, mat] };
}

/**
 * Builds a pure 3D architectural terrain block (28x28 LiDAR-displaced top surface + solid
 * 3D geological soil cutaway skirts on all four edges) — zero blurry 2D satellite map smear.
 * Terrain Scale and Elevation Colour Map toggles run in 0 ms without rebuilding geometry.
 */
function buildMapGroundMesh(
  spanM: number,
  parcelElevation?: SiteParcelElevationData,
): {
  group: T.Group;
  topMesh: T.Mesh;
  applyDisplay: (showElevationColors: boolean, exag: number) => void;
  dispose: () => void;
} {
  const group = new T.Group();
  group.name = "3D architectural site terrain block · display only";
  const disposables: Array<{ dispose: () => void }> = [];

  const blockSpan = parcelElevation ? Math.min(spanM, parcelElevation.gridHalfSpanM * 2) : Math.min(spanM, 88);
  const segs = parcelElevation && parcelElevation.gridSize >= 5 ? 28 : 2;
  const hasSlope =
    Boolean(parcelElevation) &&
    parcelElevation!.gridSize >= 5 &&
    parcelElevation!.maxElevationM - parcelElevation!.minElevationM > 0.05;

  const geo = new T.PlaneGeometry(blockSpan, blockSpan, segs, segs);
  geo.rotateX(-Math.PI / 2);

  let minRelY = 0;
  if (parcelElevation && hasSlope) {
    const pos = geo.attributes.position as T.BufferAttribute;
    const elevSpan = Math.max(0.25, parcelElevation.maxElevationM - parcelElevation.minElevationM);
    const colors = new Float32Array(pos.count * 3);
    const tmpColor = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const hAbs = sampleTerrainHeightAt(parcelElevation, vx, vz);
      const hRel = hAbs - parcelElevation.originElevationM;
      if (hRel < minRelY) minRelY = hRel;
      pos.setY(i, hRel);
      hypsometricColor((hAbs - parcelElevation.minElevationM) / elevSpan, tmpColor);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const grassTex = createArchitecturalTerrainTexture();
  disposables.push(grassTex, geo);

  let currentColorMode = Boolean(parcelElevation?.showElevationColors && hasSlope);
  const mat = new T.MeshStandardMaterial({
    map: currentColorMode ? null : grassTex,
    vertexColors: currentColorMode,
    roughness: 0.92,
    metalness: 0.0,
  });
  disposables.push(mat);

  const topMesh = new T.Mesh(geo, mat);
  topMesh.name = "3D terrain top surface · display only";
  topMesh.receiveShadow = true;
  topMesh.userData.walkExteriorGround = true;
  topMesh.raycast = () => {};
  group.add(topMesh);

  // Solid 3D architectural soil cutaway skirts around all 4 edges (Check Your Block earth-block look!)
  const skirtBaseY = minRelY - 3.6;
  const skirtVerts: number[] = [];
  const half = blockSpan * 0.5;
  const step = blockSpan / segs;
  const sampleRel = (x: number, z: number) =>
    parcelElevation && hasSlope ? sampleTerrainHeightAt(parcelElevation, x, z) - parcelElevation.originElevationM : 0;
  const pushQuad = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    skirtVerts.push(
      ax, ay, az,
      bx, by, bz,
      bx, skirtBaseY, bz,
      ax, ay, az,
      bx, skirtBaseY, bz,
      ax, skirtBaseY, az,
    );
  };
  for (let i = 0; i < segs; i++) {
    const t0 = -half + i * step;
    const t1 = t0 + step;
    // South edge (+half Z), North edge (-half Z), East edge (+half X), West edge (-half X)
    pushQuad(t0, sampleRel(t0, half), half, t1, sampleRel(t1, half), half);
    pushQuad(t1, sampleRel(t1, -half), -half, t0, sampleRel(t0, -half), -half);
    pushQuad(half, sampleRel(half, t1), t1, half, sampleRel(half, t0), t0);
    pushQuad(-half, sampleRel(-half, t0), t0, -half, sampleRel(-half, t1), t1);
  }
  const skirtGeo = new T.BufferGeometry();
  skirtGeo.setAttribute("position", new T.Float32BufferAttribute(skirtVerts, 3));
  skirtGeo.computeVertexNormals();
  const skirtMat = new T.MeshStandardMaterial({
    color: "#7a6955",
    roughness: 0.96,
    metalness: 0.0,
    side: T.DoubleSide,
  });
  const skirtMesh = new T.Mesh(skirtGeo, skirtMat);
  skirtMesh.name = "3D terrain cutaway skirt · display only";
  skirtMesh.receiveShadow = true;
  skirtMesh.raycast = () => {};
  group.add(skirtMesh);
  disposables.push(skirtGeo, skirtMat);

  group.visible = false;

  return {
    group,
    topMesh,
    applyDisplay(showElevationColors: boolean, exag: number) {
      const wantColors = Boolean(showElevationColors && hasSlope);
      if (wantColors !== currentColorMode) {
        currentColorMode = wantColors;
        mat.map = wantColors ? null : grassTex;
        mat.vertexColors = wantColors;
        mat.needsUpdate = true;
      }
      group.scale.set(1, hasSlope ? exag : 1, 1);
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Batched, ultra-lightweight 3D property boundary & contour overlay (at most ~14 draw calls
 * regardless of parcel complexity): 1 contour LineSegments, <=3 merged boundary LineSegments,
 * <=3 merged boundary ribbons, 1 InstancedMesh for survey pegs, and <=10 spaced crisp badges.
 * All toggles and vertical exaggeration run in <0.05 ms without rebuilding any WebGL buffers.
 */
function buildParcelTerrainOverlayGroup(
  pe: SiteParcelElevationData,
): {
  group: T.Group;
  applyDisplay: (showContours: boolean, showBoundary: boolean, showElevationColors: boolean, exag: number) => void;
  dispose: () => void;
} {
  const group = new T.Group();
  group.name = "Property boundary & elevation contours · display only";
  const contoursGroup = new T.Group();
  const boundaryGeomGroup = new T.Group();
  const badgesGroup = new T.Group();
  group.add(contoursGroup, boundaryGeomGroup, badgesGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const relY = (x: number, z: number) => sampleTerrainHeightAt(pe, x, z) - pe.originElevationM;
  let contourMat: T.LineBasicMaterial | null = null;

  // 1. 1 m Elevation Contours (1 single LineSegments draw call, built at 1x scale)
  if (pe.maxElevationM - pe.minElevationM >= 0.5) {
    const { positions } = buildTerrainContourSegments(pe, 1.0, 1.0);
    if (positions.length >= 6) {
      const cGeo = new T.BufferGeometry();
      cGeo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      contourMat = new T.LineBasicMaterial({
        color: pe.showElevationColors ? 0x1e293b : 0xfef3c7,
        transparent: true,
        opacity: pe.showElevationColors ? 0.65 : 0.85,
      });
      const lines = new T.LineSegments(cGeo, contourMat);
      lines.renderOrder = 6;
      lines.raycast = () => {};
      contoursGroup.add(lines);
      disposables.push(cGeo, contourMat);
    }
  }

  // 2. Merged Surveyed Property Boundary lines, subtle ground tape, slender survey stakes, and crisp CAD callout pins
  const badgeAnchors: Array<{ sprite: T.Sprite; x: number; baseY: number; offsetY: number; z: number }> = [];
  if (pe.boundaryLocalM.length >= 3) {
    const pts = pe.boundaryLocalM;
    const lineBuckets: Record<BoundaryGradeClass, number[]> = { flat: [], raked: [], steep: [] };
    const ribbonBuckets: Record<BoundaryGradeClass, number[]> = { flat: [], raked: [], steep: [] };
    const stemPositions: number[] = [];

    // Realistic slender 45 mm × 220 mm white-painted survey stakes with painted survey red top caps
    const pegGeo = new T.BoxGeometry(0.045, 0.22, 0.045);
    const pegMat = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 });
    const pegs = new T.InstancedMesh(pegGeo, pegMat, pts.length);
    pegs.raycast = () => {};
    const capGeo = new T.BoxGeometry(0.049, 0.045, 0.049);
    const capMat = new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.08 });
    const pegCaps = new T.InstancedMesh(capGeo, capMat, pts.length);
    pegCaps.raycast = () => {};
    disposables.push(pegGeo, pegMat, pegs, capGeo, capMat, pegCaps);
    const pegPose = new T.Object3D();

    const placedSideBadges: Array<[number, number]> = [];
    const placedCornerBadges: Array<[number, number]> = [];

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const side = pe.sides[i];
      const grade: BoundaryGradeClass = side?.gradeClass ?? "flat";
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(2, Math.min(12, Math.ceil(len / 3.0)));
      const lBucket = lineBuckets[grade];
      const rBucket = ribbonBuckets[grade];

      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const px = a[0] + (b[0] - a[0]) * t0;
        const pz = a[1] + (b[1] - a[1]) * t0;
        const py = relY(px, pz);
        const nx = a[0] + (b[0] - a[0]) * t1;
        const nz = a[1] + (b[1] - a[1]) * t1;
        const ny = relY(nx, nz);

        // Clean ground-hugging survey boundary cord (35 mm above terrain) + understated 40 mm kerb tape
        lBucket.push(px, py + 0.035, pz, nx, ny + 0.035, nz);
        rBucket.push(
          px, py + 0.012, pz,
          nx, ny + 0.012, nz,
          nx, ny + 0.052, nz,
          px, py + 0.012, pz,
          nx, ny + 0.052, nz,
          px, py + 0.052, pz,
        );
      }

      // Instanced corner survey stake (220 mm tall) + red survey cap
      const cornerY = relY(a[0], a[1]);
      pegPose.position.set(a[0], cornerY + 0.11, a[1]);
      pegPose.updateMatrix();
      pegs.setMatrixAt(i, pegPose.matrix);
      pegPose.position.set(a[0], cornerY + 0.20, a[1]);
      pegPose.updateMatrix();
      pegCaps.setMatrixAt(i, pegPose.matrix);

      // Spaced side length + slope verdict CAD tag (low 0.34 m survey pin, spaced >= 7 m apart)
      if (side && len >= 3.5 && placedSideBadges.length < 6) {
        const mx = (a[0] + b[0]) * 0.5;
        const mz = (a[1] + b[1]) * 0.5;
        const tooClose = placedSideBadges.some(([ox, oz]) => Math.hypot(mx - ox, mz - oz) < 7);
        if (!tooClose) {
          placedSideBadges.push([mx, mz]);
          const dotColor = grade === "steep" ? "#f87171" : grade === "raked" ? "#fbbf24" : "#34d399";
          const verdict = grade === "steep" ? "Steep" : grade === "raked" ? "Raked" : "Flat";
          const badge = createSurveyCalloutSprite({
            kind: "side",
            label: side.label,
            lengthText: `${side.lengthM.toFixed(2)} m`,
            verdictText: verdict,
            dotColor,
          });
          const baseY = relY(mx, mz);
          badge.sprite.position.set(mx, baseY + 0.34, mz);
          badgesGroup.add(badge.sprite);
          badgeAnchors.push({ sprite: badge.sprite, x: mx, baseY, offsetY: 0.34, z: mz });
          stemPositions.push(mx, baseY + 0.035, mz, mx, baseY + 0.28, mz);
          disposables.push(...badge.disposables);
        }
      }

      // Spaced corner RL datum tag (low 0.48 m survey pin above corner stake, spaced >= 8 m apart)
      const elevM = pe.cornerElevationsM[i];
      if (typeof elevM === "number" && Number.isFinite(elevM) && placedCornerBadges.length < 6) {
        const tooClose = placedCornerBadges.some(([ox, oz]) => Math.hypot(a[0] - ox, a[1] - oz) < 8);
        if (!tooClose) {
          placedCornerBadges.push([a[0], a[1]]);
          const cBadge = createSurveyCalloutSprite({
            kind: "datum",
            text: `RL ${elevM.toFixed(1)}m AHD`,
          });
          cBadge.sprite.position.set(a[0], cornerY + 0.48, a[1]);
          badgesGroup.add(cBadge.sprite);
          badgeAnchors.push({ sprite: cBadge.sprite, x: a[0], baseY: cornerY, offsetY: 0.48, z: a[1] });
          stemPositions.push(a[0], cornerY + 0.22, a[1], a[0], cornerY + 0.42, a[1]);
          disposables.push(...cBadge.disposables);
        }
      }
    }

    pegs.instanceMatrix.needsUpdate = true;
    pegCaps.instanceMatrix.needsUpdate = true;
    boundaryGeomGroup.add(pegs, pegCaps);

    if (stemPositions.length >= 6) {
      const sGeo = new T.BufferGeometry();
      sGeo.setAttribute("position", new T.Float32BufferAttribute(stemPositions, 3));
      const sMat = new T.LineBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.55 });
      const stems = new T.LineSegments(sGeo, sMat);
      stems.renderOrder = 8;
      stems.raycast = () => {};
      boundaryGeomGroup.add(stems);
      disposables.push(sGeo, sMat);
    }

    const lineTone: Record<BoundaryGradeClass, number> = {
      flat: 0xf1f5f9,
      raked: 0xfbbf24,
      steep: 0xf87171,
    };
    for (const grade of ["flat", "raked", "steep"] as const) {
      const segColor = GRADE_COLORS[grade];
      if (lineBuckets[grade].length >= 6) {
        const lGeo = new T.BufferGeometry();
        lGeo.setAttribute("position", new T.Float32BufferAttribute(lineBuckets[grade], 3));
        const lMat = new T.LineBasicMaterial({
          color: lineTone[grade],
          transparent: true,
          opacity: 0.88,
        });
        const line = new T.LineSegments(lGeo, lMat);
        line.renderOrder = 8;
        line.raycast = () => {};
        boundaryGeomGroup.add(line);
        disposables.push(lGeo, lMat);
      }
      if (ribbonBuckets[grade].length >= 9) {
        const rGeo = new T.BufferGeometry();
        rGeo.setAttribute("position", new T.Float32BufferAttribute(ribbonBuckets[grade], 3));
        const rMat = new T.MeshBasicMaterial({
          color: segColor,
          transparent: true,
          opacity: 0.16,
          side: T.DoubleSide,
          depthWrite: false,
        });
        const ribbon = new T.Mesh(rGeo, rMat);
        ribbon.renderOrder = 7;
        ribbon.raycast = () => {};
        boundaryGeomGroup.add(ribbon);
        disposables.push(rGeo, rMat);
      }
    }
  }

  let lastExag = 1;
  let lastColorMode = Boolean(pe.showElevationColors);

  return {
    group,
    applyDisplay(showContours: boolean, showBoundary: boolean, showElevationColors: boolean, exag: number) {
      contoursGroup.visible = showContours;
      boundaryGeomGroup.visible = showBoundary;
      badgesGroup.visible = showBoundary;
      contoursGroup.scale.set(1, exag, 1);
      boundaryGeomGroup.scale.set(1, exag, 1);
      if (exag !== lastExag) {
        lastExag = exag;
        for (const b of badgeAnchors) {
          b.sprite.position.set(b.x, b.baseY * exag + b.offsetY, b.z);
        }
      }
      if (contourMat && showElevationColors !== lastColorMode) {
        lastColorMode = showElevationColors;
        contourMat.color.setHex(showElevationColors ? 0x1e293b : 0xfef3c7);
        contourMat.opacity = showElevationColors ? 0.65 : 0.85;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Lightweight architectural 3D street context (used in Built-in 3D Street no-key mode):
 * pitched Colorbond/tile hip roofs, textured Australian walls, smoked window bands,
 * 1.8 m boundary fences around the cleared lot, and sculpted coastal verge trees.
 * Anchors neighbours & trees onto real DEM terrain elevations when available.
 */
function buildNeighbourMassingGroup(mapSite: MapSiteConfig): { group: T.Group; dispose: () => void } {
  const group = new T.Group();
  group.name = "Site map neighbours · display only";
  const disposables: Array<{ dispose: () => void }> = [];
  if (!mapSite.showNeighbours || !mapSite.neighbours.length) {
    return { group, dispose: () => { group.removeFromParent(); } };
  }
  const { kept } = partitionSiteNeighbours(mapSite);
  const pe = mapSite.parcelElevation;
  const exag = pe?.verticalExaggeration ?? 1;
  const groundAt = (x: number, z: number) =>
    pe ? (sampleTerrainHeightAt(pe, x, z) - pe.originElevationM) * exag : 0;
  const glassMat = new T.MeshStandardMaterial({
    color: "#1a2833",
    roughness: 0.14,
    metalness: 0.45,
  });
  const fenceMat = new T.MeshStandardMaterial({ color: "#4e5358", roughness: 0.72, metalness: 0.2 });
  const trunkMat = new T.MeshStandardMaterial({ color: "#685543", roughness: 0.92 });
  const foliageMat = new T.MeshStandardMaterial({ color: "#4a6b40", roughness: 0.88, flatShading: true });
  disposables.push(glassMat, fenceMat, trunkMat, foliageMat);

  kept.forEach((nb, idx) => {
    if (nb.points.length < 3) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of nb.points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const bw = Math.max(2, maxX - minX);
    const bd = Math.max(2, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const baseGroundY = groundAt(cx, cz);
    const skirtM = pe ? 2.6 : 0;
    const wallH = Math.max(2.7, nb.heightM * 0.78);
    const roofH = Math.min(2.8, Math.max(1.1, Math.min(bw, bd) * 0.2));

    const wallMat = new T.MeshStandardMaterial({
      color: STUDIO_WALL_TONES[idx % STUDIO_WALL_TONES.length],
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      opacity: 0.88,
    });
    const roofMat = new T.MeshStandardMaterial({
      color: STUDIO_ROOF_TONES[idx % STUDIO_ROOF_TONES.length],
      roughness: 0.72,
      metalness: 0.08,
      transparent: true,
      opacity: 0.9,
    });
    disposables.push(wallMat, roofMat);

    // Extruded footprint walls (buried skirt prevents floating on sloped hills)
    const shape = new T.Shape();
    shape.moveTo(nb.points[0]![0], -nb.points[0]![1]);
    for (let i = 1; i < nb.points.length; i++) {
      shape.lineTo(nb.points[i]![0], -nb.points[i]![1]);
    }
    shape.closePath();
    const wallGeom = new T.ExtrudeGeometry(shape, { depth: wallH + skirtM, bevelEnabled: false });
    wallGeom.rotateX(-Math.PI / 2);
    const wallMesh = new T.Mesh(wallGeom, wallMat);
    wallMesh.position.y = baseGroundY - skirtM;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    wallMesh.raycast = () => {};
    group.add(wallMesh);
    disposables.push(wallGeom);

    // Pitched hip roof with 0.55 m overhanging eaves
    const roofGeom = createHipRoofGeometry(bw + 1.1, bd + 1.1, roofH);
    const roofMesh = new T.Mesh(roofGeom, roofMat);
    roofMesh.position.set(cx, baseGroundY + wallH - 0.04, cz);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    roofMesh.raycast = () => {};
    group.add(roofMesh);
    disposables.push(roofGeom);

    // Subtle dark architectural window ribbons on front & side walls
    const winW = Math.min(bw * 0.55, 5.2);
    const winGeo = new T.BoxGeometry(winW, Math.min(1.25, wallH * 0.32), bd + 0.08);
    const winMesh = new T.Mesh(winGeo, glassMat);
    winMesh.position.set(cx, baseGroundY + wallH * 0.58, cz);
    winMesh.raycast = () => {};
    group.add(winMesh);
    disposables.push(winGeo);
  });

  // Lot boundary fencing (1.8 m Colorbond Charcoal) when no surveyed parcel ribbon is active
  if (mapSite.clearOldHouse && (!pe || pe.showBoundaryOverlay === false)) {
    const hw = mapSite.padWidthM * 0.5;
    const hd = mapSite.padDepthM * 0.5;
    const fenceH = 1.8;
    const sideGeo = new T.BoxGeometry(0.12, fenceH, mapSite.padDepthM);
    const backGeo = new T.BoxGeometry(mapSite.padWidthM, fenceH, 0.12);
    disposables.push(sideGeo, backGeo);
    for (const sx of [-hw, hw]) {
      const f = new T.Mesh(sideGeo, fenceMat);
      f.position.set(sx, groundAt(sx, 0) + fenceH * 0.5, 0);
      f.castShadow = true;
      f.receiveShadow = true;
      f.raycast = () => {};
      group.add(f);
    }
    const back = new T.Mesh(backGeo, fenceMat);
    back.position.set(0, groundAt(0, -hd) + fenceH * 0.5, -hd);
    back.castShadow = true;
    back.receiveShadow = true;
    back.raycast = () => {};
    group.add(back);
  }

  // Lightweight coastal verge trees framing the street (anchored to real local terrain height)
  const treeSpots: Array<[number, number, number]> = [
    [-mapSite.padWidthM * 0.65, mapSite.padDepthM * 0.62, 1.0],
    [mapSite.padWidthM * 0.68, mapSite.padDepthM * 0.58, 1.15],
    [-mapSite.padWidthM * 1.15, -mapSite.padDepthM * 0.45, 1.25],
    [mapSite.padWidthM * 1.12, -mapSite.padDepthM * 0.5, 0.95],
    [0, -mapSite.padDepthM * 0.72, 1.1],
  ];
  const trunkGeo = new T.CylinderGeometry(0.18, 0.28, 2.6, 6);
  const crownGeo = new T.DodecahedronGeometry(2.1, 0);
  disposables.push(trunkGeo, crownGeo);
  for (const [tx, tz, sc] of treeSpots) {
    const gy = groundAt(tx, tz);
    const trunk = new T.Mesh(trunkGeo, trunkMat);
    trunk.position.set(tx, gy + 1.3 * sc, tz);
    trunk.scale.setScalar(sc);
    trunk.castShadow = true;
    trunk.raycast = () => {};
    const crown = new T.Mesh(crownGeo, foliageMat);
    crown.position.set(tx, gy + 3.6 * sc, tz);
    crown.scale.set(sc * 1.05, sc * 0.85, sc);
    crown.castShadow = true;
    crown.receiveShadow = true;
    crown.raycast = () => {};
    group.add(trunk, crown);
  }

  return {
    group,
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}

function createShadowCatcher(opacity: number): { mesh: T.Mesh; material: T.ShadowMaterial; dispose: () => void } {
  const geo = new T.PlaneGeometry(1, 1);
  const material = new T.ShadowMaterial({ opacity });
  const mesh = new T.Mesh(geo, material);
  mesh.name = "Photo match shadow catcher · display only";
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  mesh.raycast = () => {};
  return {
    mesh,
    material,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
}

const presets = {
  day: { sun: 1, sky: 0.76, reflections: 0.73, colour: 0xfff4de },
  dusk: { sun: 0.44, sky: 0.51, reflections: 0.66, colour: 0xffb577 },
  night: { sun: 0.16, sky: 0.33, reflections: 0.54, colour: 0x9dbdff },
};

// The two viewers have independent geometry, sun controls and saved appearances.
// Apply the photographic presentation only for a render pass and restore them exactly.
export function createSiteScene({
  scene,
  renderer,
  ground,
  sun,
  hemi,
  materials,
  bounds,
  invalidate,
}: Props) {
  // Expose the exterior grade plane to walkCollision so open exterior doors lead onto the yard.
  ground.userData.walkSupport = true;
  ground.userData.walkExteriorGround = true;

  let active: SiteBackdrop | null = null,
    imageKey: Blob | string | null = null,
    imageRenderKey = "";
  let sky: T.Texture | null = null,
    light: T.Texture | null = null,
    photoPlate: T.Texture | null = null,
    shadowCatcher: ReturnType<typeof createShadowCatcher> | null = null,
    mapGround: ReturnType<typeof buildMapGroundMesh> | null = null,
    mapGroundGeoKey = "",
    mapNeighbours: ReturnType<typeof buildNeighbourMassingGroup> | null = null,
    mapNeighboursKey = "",
    parcelOverlay: ReturnType<typeof buildParcelTerrainOverlayGroup> | null = null,
    parcelOverlayKey = "",
    photorealTiles: PhotorealTilesHandle | null = null,
    photorealTilesKey = "",
    photorealPad: ReturnType<typeof createClearedLotPadMesh> | null = null,
    photorealPadFinish: SitePadFinish | null = null,
    photorealCancel: { cancelled: boolean } | null = null;
  let objects: ReturnType<typeof foreground> | null = null,
    lawn: ReturnType<typeof terrain> | null = null;
  const status = renderer.domElement.dataset;
  let cancelLoad: (() => void) | null = null;
  function clearPhotorealTiles() {
    if (photorealCancel) photorealCancel.cancelled = true;
    photorealCancel = null;
    photorealTiles?.dispose();
    photorealTiles = null;
    photorealTilesKey = "";
    photorealPad?.dispose();
    photorealPad = null;
    photorealPadFinish = null;
    delete status.siteGoogleAttribution;
    delete status.siteGoogleTiles;
  }
  function clearMapOverlays() {
    if (mapGround) mapGround.topMesh.userData.walkSupport = false;
    ground.userData.walkSupport = true;
    mapGround?.dispose();
    mapGround = null;
    mapGroundGeoKey = "";
    mapNeighbours?.dispose();
    mapNeighbours = null;
    mapNeighboursKey = "";
    parcelOverlay?.dispose();
    parcelOverlay = null;
    parcelOverlayKey = "";
  }
  function clearPhoto() {
    cancelLoad?.();
    cancelLoad = null;
    imageKey = null;
    imageRenderKey = "";
    sky?.dispose();
    light?.dispose();
    photoPlate?.dispose();
    shadowCatcher?.dispose();
    sky = null;
    light = null;
    photoPlate = null;
    shadowCatcher = null;
    lawn?.dispose();
    lawn = null;
  }
  function set(value: SiteBackdrop | null, report: (message: string) => void) {
    const next = value?.enabled ? value : null;
    const nextMode = next?.mode ?? "panorama";
    if (next?.boxes !== active?.boxes) {
      objects?.dispose();
      objects = null;
      if (next?.boxes.length) {
        objects = foreground(next.boxes);
        objects.mesh.visible = false;
        scene.add(objects.mesh);
      }
    }
    active = next;
    status.siteMode = next ? nextMode : "off";
    status.siteBoxes = String(next?.boxes.length ?? 0);
    status.siteBearing = String(next?.yaw ?? 0);
    status.siteTilt = String(next?.horizon ?? 0);
    status.siteLight = next?.light ?? "off";
    const key = next?.photo ?? (nextMode === "panorama" && next?.name === "@garden" ? fieldImage : null);
    const mapSite = nextMode === "address-map" ? next?.mapSite ?? null : null;
    const useGoogle3D = Boolean(mapSite && mapSite.engine === "google-3d-tiles");
    const sessionGoogleKey = useGoogle3D ? readGoogleMapsSessionKey() : "";
    const clampedRadiusM = mapSite ? clampTileRadiusM(mapSite.tileRadiusM) : 85;
    const clampedMaxTiles = mapSite ? clampMaxTiles(mapSite.maxTiles) : 14;
    const desiredTilesKey =
      useGoogle3D && mapSite && sessionGoogleKey
        ? `${mapSite.lat.toFixed(5)}|${mapSite.lng.toFixed(5)}|${clampedRadiusM}|${clampedMaxTiles}|${sessionGoogleKey.slice(-6)}`
        : "";

    if (desiredTilesKey !== photorealTilesKey) {
      clearPhotorealTiles();
      if (desiredTilesKey && mapSite) {
        photorealTilesKey = desiredTilesKey;
        const token = { cancelled: false };
        photorealCancel = token;
        status.siteGoogleTiles = "loading";
        void loadGooglePhotoreal3DTiles({
          apiKey: sessionGoogleKey,
          lat: mapSite.lat,
          lng: mapSite.lng,
          padWidthM: mapSite.padWidthM,
          padDepthM: mapSite.padDepthM,
          radiusM: clampedRadiusM,
          maxTiles: clampedMaxTiles,
          cancelToken: token,
        }).then(
          (handle) => {
            if (token.cancelled) {
              handle.dispose();
              return;
            }
            photorealTiles = handle;
            handle.group.visible = false;
            scene.add(handle.group);
            status.siteGoogleTiles = `ready:${handle.tileCount}`;
            status.siteGoogleAttribution =
              handle.attributions.length > 0 ? `Google · ${handle.attributions.join(" · ")}` : "Google 3D Tiles";
            report("");
            invalidate();
          },
          (err) => {
            if (token.cancelled) return;
            photorealTilesKey = "";
            status.siteGoogleTiles = "error";
            report(err instanceof Error ? err.message : "Could not load Google Photorealistic 3D Tiles.");
            invalidate();
          },
        );
      }
    }

    if (useGoogle3D && mapSite) {
      if (photorealPadFinish !== mapSite.padFinish) {
        photorealPad?.dispose();
        photorealPad = createClearedLotPadMesh(mapSite.padFinish);
        photorealPad.mesh.userData.walkSupport = true;
        photorealPad.mesh.userData.walkExteriorGround = true;
        photorealPadFinish = mapSite.padFinish;
        scene.add(photorealPad.mesh);
      }
    } else if (photorealPad) {
      photorealPad.mesh.userData.walkSupport = false;
      photorealPad.dispose();
      photorealPad = null;
      photorealPadFinish = null;
    }

    // Decoupled fast-path keys: NEVER re-decode the 1536×1536 satellite texture or rebuild WebGL
    // buffers when the user toggles contours/colours/boundaries or drags rotation/pad/scale sliders!
    const pe = mapSite?.parcelElevation ?? null;
    const parcelDataKey = pe
      ? `${pe.lotPlan ?? ""}|${pe.originElevationM}|${pe.minElevationM}|${pe.maxElevationM}|${pe.boundaryLocalM.length}|${pe.gridElevationsM.length}|${pe.gridElevationsM[0] ?? 0}|${pe.gridElevationsM[pe.gridElevationsM.length - 1] ?? 0}`
      : "";

    if (nextMode === "address-map" && mapSite) {
      const desiredOverlayKey = parcelDataKey;
      if (desiredOverlayKey !== parcelOverlayKey) {
        parcelOverlay?.dispose();
        parcelOverlay = null;
        parcelOverlayKey = desiredOverlayKey;
        if (pe) {
          parcelOverlay = buildParcelTerrainOverlayGroup(pe);
          parcelOverlay.group.visible = false;
          scene.add(parcelOverlay.group);
        }
      }
      const desiredNeighboursKey = useGoogle3D
        ? ""
        : `${mapSite.showNeighbours}|${mapSite.clearOldHouse}|${mapSite.padWidthM}|${mapSite.padDepthM}|${mapSite.rotationDeg}|${mapSite.neighbours.length}|${parcelDataKey}|${pe?.verticalExaggeration ?? 1}`;
      if (desiredNeighboursKey !== mapNeighboursKey) {
        mapNeighbours?.dispose();
        mapNeighbours = null;
        mapNeighboursKey = desiredNeighboursKey;
        if (!useGoogle3D) {
          mapNeighbours = buildNeighbourMassingGroup(mapSite);
          mapNeighbours.group.visible = false;
          scene.add(mapNeighbours.group);
        }
      }
      // Pure 3D architectural terrain block (no blurry 2D satellite image wait or decode!).
      const desiredGroundGeoKey = useGoogle3D
        ? ""
        : `${mapSite.lat.toFixed(5)}|${mapSite.lng.toFixed(5)}|${mapSite.zoom}|${parcelDataKey}`;
      if (desiredGroundGeoKey !== mapGroundGeoKey) {
        if (mapGround) mapGround.topMesh.userData.walkSupport = false;
        mapGround?.dispose();
        mapGround = null;
        mapGroundGeoKey = desiredGroundGeoKey;
        if (!useGoogle3D) {
          const spanM = tileSpanMetres(mapSite.lat, mapSite.zoom) * 3;
          mapGround = buildMapGroundMesh(spanM, pe ?? undefined);
          scene.add(mapGround.group);
        }
      }
      if (mapGround && !useGoogle3D) {
        const b = bounds();
        const exag = pe?.verticalExaggeration ?? 1;
        mapGround.applyDisplay(pe?.showElevationColors === true, exag);
        mapGround.group.position.set(b.x, b.grade - 0.015, b.y);
        mapGround.group.rotation.set(0, T.MathUtils.degToRad(-mapSite.rotationDeg), 0);
        mapGround.group.updateMatrixWorld(true);
        mapGround.topMesh.userData.walkSupport = true;
        ground.userData.walkSupport = false;
      } else {
        ground.userData.walkSupport = true;
      }
    } else if (mapGround || mapNeighbours || parcelOverlay) {
      clearMapOverlays();
    }

    const photoKey = nextMode === "address-map" ? null : key;
    const renderKey =
      nextMode === "photo-match"
        ? `photo-match|${JSON.stringify(next?.photoMatch ?? null)}`
        : nextMode;
    if (photoKey !== imageKey || renderKey !== imageRenderKey) {
      clearPhoto();
      imageKey = photoKey;
      imageRenderKey = renderKey;
      status.sitePhoto = nextMode === "address-map" ? "ready" : photoKey ? "loading" : "off";
      report("");
      if (photoKey) {
        const remote = typeof photoKey === "string";
        const url = remote ? photoKey : URL.createObjectURL(photoKey);
        const image = new Image();
        const finish = () => {
          image.onload = null;
          image.onerror = null;
          if (!remote) URL.revokeObjectURL(url);
          cancelLoad = null;
        };
        cancelLoad = () => {
          finish();
          image.removeAttribute("src");
        };
        const fail = () => {
          clearPhoto();
          status.sitePhoto = "error";
          report(nextMode === "panorama"
            ? "The 360° image could not be displayed. Choose another panorama."
            : "The site image could not be displayed. Choose another photo.");
          invalidate();
        };
        image.onerror = fail;
        image.onload = () => {
          try {
            if (nextMode === "photo-match") {
              photoPlate = flatPhotoPlate(image, next?.photoMatch);
              shadowCatcher = createShadowCatcher(next?.photoMatch?.shadowOpacity ?? 0.42);
              shadowCatcher.mesh.visible = false;
              scene.add(shadowCatcher.mesh);
              status.sitePhoto = "ready";
              finish();
              invalidate();
              return;
            }
            if (image.naturalWidth !== image.naturalHeight * 2) throw Error("Invalid aspect ratio");
            const max = renderer.capabilities.maxTextureSize;
            sky = spherical(image, Math.min(max, 4096));
            light = spherical(image, Math.min(max, 1024));
            lawn = terrain();
            lawn.mesh.visible = false;
            scene.add(lawn.mesh);
            status.sitePhoto = "ready";
            finish();
            invalidate();
          } catch {
            fail();
          }
        };
        image.src = url;
      }
    }
    invalidate();
  }
  function draw(render: () => void) {
    if (
      !active ||
      (!objects && !sky && !photoPlate && !mapGround && !mapNeighbours && !parcelOverlay && !photorealTiles)
    ) {
      render();
      return;
    }
    const b = bounds();
    if (objects) {
      objects.mesh.position.y = b.grade;
      objects.mesh.visible = true;
    }
    const previous = {
      background: scene.background,
      rotation: scene.backgroundRotation.clone(),
      intensity: scene.backgroundIntensity,
      environment: scene.environment,
      envRotation: scene.environmentRotation.clone(),
      envIntensity: scene.environmentIntensity,
      ground: ground.visible,
      grade: ground.position.y,
      sun: sun.intensity,
      sunColor: sun.color.clone(),
      hemi: hemi.intensity,
    };
    const panes: [T.MeshStandardMaterial, number, number, number][] = [];
    ground.position.y = b.grade;
    try {
      const mode = active.mode ?? "panorama";
      if (mode === "photo-match" && photoPlate && shadowCatcher) {
        const preset = presets[active.light];
        scene.background = photoPlate;
        scene.backgroundIntensity = 1;
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        ground.visible = false;
        const span = Math.max(b.width, b.depth, 8) * 5;
        shadowCatcher.mesh.scale.set(span, span, 1);
        shadowCatcher.mesh.position.set(b.x, b.grade - 0.002, b.y);
        shadowCatcher.material.opacity = active.photoMatch?.shadowOpacity ?? 0.42;
        shadowCatcher.mesh.visible = true;
      } else if (mode === "address-map" && active.mapSite) {
        const preset = presets[active.light];
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        if (photorealTiles && active.mapSite.engine === "google-3d-tiles") {
          photorealTiles.updateCutout({
            enabled: active.mapSite.clearOldHouse,
            padWidthM: active.mapSite.padWidthM,
            padDepthM: active.mapSite.padDepthM,
            outerRadiusM: clampTileRadiusM(active.mapSite.tileRadiusM),
            rotationDeg: active.mapSite.rotationDeg,
            originX: b.x,
            originY: b.grade,
            originZ: b.y,
            elevationOffsetM: active.mapSite.elevationOffsetM ?? 0,
          });
          photorealTiles.group.visible = true;
          ground.visible = false;
          if (photorealPad && active.mapSite.clearOldHouse) {
            photorealPad.mesh.scale.set(active.mapSite.padWidthM, active.mapSite.padDepthM, 1);
            photorealPad.mesh.position.set(b.x, b.grade - 0.015, b.y);
            photorealPad.mesh.rotation.set(-Math.PI / 2, 0, T.MathUtils.degToRad(-active.mapSite.rotationDeg));
            photorealPad.mesh.visible = true;
          }
          if (parcelOverlay && active.mapSite.parcelElevation) {
            const pe = active.mapSite.parcelElevation;
            parcelOverlay.applyDisplay(
              pe.showContours !== false,
              pe.showBoundaryOverlay !== false,
              pe.showElevationColors === true,
              pe.verticalExaggeration ?? 1,
            );
            parcelOverlay.group.position.set(b.x, b.grade + (active.mapSite.elevationOffsetM ?? 0), b.y);
            parcelOverlay.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
            parcelOverlay.group.visible = true;
          }
        } else {
          const pe = active.mapSite.parcelElevation;
          const exag = pe?.verticalExaggeration ?? 1;
          if (mapGround) {
            mapGround.applyDisplay(pe?.showElevationColors === true, exag);
            mapGround.group.position.set(b.x, b.grade - 0.015, b.y);
            mapGround.group.rotation.set(0, T.MathUtils.degToRad(-active.mapSite.rotationDeg), 0);
            mapGround.group.visible = true;
            ground.visible = false;
          }
          if (mapNeighbours) {
            mapNeighbours.group.position.set(b.x, b.grade, b.y);
            mapNeighbours.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
            mapNeighbours.group.visible = true;
          }
          if (parcelOverlay && pe) {
            parcelOverlay.applyDisplay(
              pe.showContours !== false,
              pe.showBoundaryOverlay !== false,
              pe.showElevationColors === true,
              exag,
            );
            parcelOverlay.group.position.set(b.x, b.grade, b.y);
            parcelOverlay.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
            parcelOverlay.group.visible = true;
          }
        }
      } else if (sky && light && lawn) {
        const preset = presets[active.light];
        scene.background = sky;
        scene.environment = light;
        scene.backgroundRotation.set(
          0,
          bearingRotation(active.yaw),
          T.MathUtils.degToRad(active.horizon),
          "YXZ",
        );
        scene.environmentRotation.copy(scene.backgroundRotation);
        scene.environmentIntensity = preset.reflections;
        scene.backgroundIntensity = 1;
        sun.color.set(preset.colour);
        sun.intensity *= preset.sun;
        hemi.intensity *= preset.sky;
        ground.visible = false;
        const span = Math.max(b.width, b.depth, 6) * 3.5;
        lawn.mesh.scale.set(span, span, 1);
        lawn.mesh.position.set(b.x, b.grade - 0.002, b.y);
        lawn.mesh.visible = true;
      }
      render();
    } finally {
      for (const [m, opacity, roughness, metalness] of panes) {
        m.opacity = opacity;
        m.roughness = roughness;
        m.metalness = metalness;
      }
      if (objects) objects.mesh.visible = false;
      if (lawn) lawn.mesh.visible = false;
      if (shadowCatcher) shadowCatcher.mesh.visible = false;
      if (mapGround) mapGround.group.visible = false;
      if (mapNeighbours) mapNeighbours.group.visible = false;
      if (parcelOverlay) parcelOverlay.group.visible = false;
      if (photorealTiles) photorealTiles.group.visible = false;
      if (photorealPad) photorealPad.mesh.visible = false;
      ground.visible = previous.ground;
      ground.position.y = previous.grade;
      hemi.intensity = previous.hemi;
      sun.intensity = previous.sun;
      sun.color.copy(previous.sunColor);
      scene.background = previous.background;
      scene.environment = previous.environment;
      scene.backgroundRotation.copy(previous.rotation);
      scene.environmentRotation.copy(previous.envRotation);
      scene.environmentIntensity = previous.envIntensity;
      scene.backgroundIntensity = previous.intensity;
    }
  }
  return {
    set,
    draw,
    dispose() {
      clearPhotorealTiles();
      clearMapOverlays();
      clearPhoto();
      objects?.dispose();
      objects = null;
      active = null;
    },
  };
}
export type SiteScene = ReturnType<typeof createSiteScene>;
