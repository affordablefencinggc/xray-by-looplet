import * as T from "three";
import type { SiteBackdrop, SiteBox } from "./siteBackdropStore.ts";
import { bearingRotation, sitePose } from "./siteMeasurements.ts";
import { partitionSiteNeighbours, tileSpanMetres, type MapSiteConfig, type SitePadFinish } from "./siteMapContext.ts";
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

const AU_WALL_TONES = ["#e8e0d4", "#cbb59d", "#ded6c7", "#c4c8cb", "#efe9dc", "#d6b99d"];
const AU_ROOF_TONES = ["#333940", "#4d555c", "#96543d", "#6d7479", "#2a3036", "#7a6d5e"];

function createHipRoofGeometry(w: number, d: number, ridgeH: number): T.BufferGeometry {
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
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  if (w >= d) {
    // Ridge along X
    tri(p0, r0, r1); tri(p0, r1, p1);
    tri(p2, r1, r0); tri(p2, r0, p3);
    tri(p1, r1, p2);
    tri(p3, r0, p0);
  } else {
    // Ridge along Z
    tri(p0, p1, r0);
    tri(p2, p3, r1);
    tri(p1, p2, r1); tri(p1, r1, r0);
    tri(p3, p0, r0); tri(p3, r0, r1);
  }
  // Soffit underside
  tri(p0, p2, p1); tri(p0, p3, p2);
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

function createBadgeSprite(
  text: string,
  bgHex: string,
  borderHex: string,
  widthM: number,
): { sprite: T.Sprite; disposables: Array<{ dispose: () => void }> } {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 4;
    const r = 14;
    ctx.beginPath();
    ctx.moveTo(r + 4, 6);
    ctx.lineTo(252 - r, 6);
    ctx.quadraticCurveTo(252, 6, 252, 6 + r);
    ctx.lineTo(252, 58 - r);
    ctx.quadraticCurveTo(252, 58, 252 - r, 58);
    ctx.lineTo(r + 4, 58);
    ctx.quadraticCurveTo(4, 58, 4, 58 - r);
    ctx.lineTo(4, 6 + r);
    ctx.quadraticCurveTo(4, 6, r + 4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 33, 232);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(widthM, widthM * 0.25, 1);
  sprite.renderOrder = 14;
  sprite.raycast = () => {};
  return { sprite, disposables: [tex, mat] };
}

/**
 * Builds the real 3D sloped satellite ground mesh (48x48 subdivisions) when DEM elevations
 * are loaded, or a crisp flat aerial ground when no terrain grid is attached.
 */
function buildMapGroundMesh(
  tex: T.Texture,
  spanM: number,
  parcelElevation?: SiteParcelElevationData,
): T.Mesh {
  const exag = parcelElevation?.verticalExaggeration ?? 1;
  const hasSlope =
    Boolean(parcelElevation) &&
    parcelElevation!.gridSize >= 5 &&
    parcelElevation!.maxElevationM - parcelElevation!.minElevationM > 0.05;

  const geo = new T.PlaneGeometry(spanM, spanM, hasSlope ? 48 : 1, hasSlope ? 48 : 1);
  geo.rotateX(-Math.PI / 2);

  let useVertexColors = false;
  if (parcelElevation && hasSlope) {
    const pos = geo.attributes.position as T.BufferAttribute;
    const elevSpan = Math.max(0.25, parcelElevation.maxElevationM - parcelElevation.minElevationM);
    const colors = parcelElevation.showElevationColors ? new Float32Array(pos.count * 3) : null;
    const tmpColor = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const hAbs = sampleTerrainHeightAt(parcelElevation, vx, vz);
      const hRel = (hAbs - parcelElevation.originElevationM) * exag;
      pos.setY(i, hRel);
      if (colors) {
        hypsometricColor((hAbs - parcelElevation.minElevationM) / elevSpan, tmpColor);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
    }
    if (colors) {
      geo.setAttribute("color", new T.BufferAttribute(colors, 3));
      useVertexColors = true;
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const mat = new T.MeshStandardMaterial({
    map: useVertexColors ? null : tex,
    vertexColors: useVertexColors,
    roughness: 0.92,
    metalness: 0.0,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = "Satellite site ground · display only";
  mesh.receiveShadow = true;
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}

/**
 * Draped 3D property boundary overlay (colour-coded Flat/Raked/Steep matching Check Your Block),
 * 1 m marching-squares terrain contours, survey pegs, and corner AHD height badges.
 */
function buildParcelTerrainOverlayGroup(
  pe: SiteParcelElevationData,
): { group: T.Group; dispose: () => void } {
  const group = new T.Group();
  group.name = "Property boundary & elevation contours · display only";
  const disposables: Array<{ dispose: () => void }> = [];
  const exag = pe.verticalExaggeration ?? 1;
  const relY = (x: number, z: number) => (sampleTerrainHeightAt(pe, x, z) - pe.originElevationM) * exag;

  // 1. 1 m Elevation Contours draped over the 3D terrain
  if (pe.showContours !== false && pe.maxElevationM - pe.minElevationM >= 0.5) {
    const { positions } = buildTerrainContourSegments(pe, 1.0, exag);
    if (positions.length >= 6) {
      const cGeo = new T.BufferGeometry();
      cGeo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      const cMat = new T.LineBasicMaterial({
        color: pe.showElevationColors ? 0x1e293b : 0xfef3c7,
        transparent: true,
        opacity: pe.showElevationColors ? 0.65 : 0.85,
      });
      const lines = new T.LineSegments(cGeo, cMat);
      lines.renderOrder = 6;
      lines.raycast = () => {};
      group.add(lines);
      disposables.push(cGeo, cMat);
    }
  }

  // 2. Surveyed Property Boundary colour-coded by Flat / Raked / Steep + Corner AHD Badges
  if (pe.showBoundaryOverlay !== false && pe.boundaryLocalM.length >= 3) {
    const pts = pe.boundaryLocalM;
    const pegGeo = new T.CylinderGeometry(0.14, 0.14, 0.9, 8);
    const pegMat = new T.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4, metalness: 0.1 });
    disposables.push(pegGeo, pegMat);

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const side = pe.sides[i];
      const grade: BoundaryGradeClass = side?.gradeClass ?? "flat";
      const segColor = GRADE_COLORS[grade];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(4, Math.min(28, Math.ceil(len / 1.5)));
      const lineVerts: number[] = [];
      const ribbonVerts: number[] = [];
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = a[0] + (b[0] - a[0]) * t;
        const pz = a[1] + (b[1] - a[1]) * t;
        const py = relY(px, pz);
        lineVerts.push(px, py + 0.18, pz);
        if (s < steps) {
          const nt = (s + 1) / steps;
          const nx = a[0] + (b[0] - a[0]) * nt;
          const nz = a[1] + (b[1] - a[1]) * nt;
          const ny = relY(nx, nz);
          // Thin translucent vertical boundary wall marker (0.45 m tall) so slope is readable from any orbit angle
          ribbonVerts.push(
            px, py + 0.04, pz,
            nx, ny + 0.04, nz,
            nx, ny + 0.48, nz,
            px, py + 0.04, pz,
            nx, ny + 0.48, nz,
            px, py + 0.48, pz,
          );
        }
      }
      const lineGeo = new T.BufferGeometry();
      lineGeo.setAttribute("position", new T.Float32BufferAttribute(lineVerts, 3));
      const lineMat = new T.LineBasicMaterial({ color: segColor });
      const line = new T.Line(lineGeo, lineMat);
      line.renderOrder = 8;
      line.raycast = () => {};
      group.add(line);
      disposables.push(lineGeo, lineMat);

      if (ribbonVerts.length > 0) {
        const rGeo = new T.BufferGeometry();
        rGeo.setAttribute("position", new T.Float32BufferAttribute(ribbonVerts, 3));
        rGeo.computeVertexNormals();
        const rMat = new T.MeshBasicMaterial({
          color: segColor,
          transparent: true,
          opacity: 0.34,
          side: T.DoubleSide,
          depthWrite: false,
        });
        const ribbon = new T.Mesh(rGeo, rMat);
        ribbon.renderOrder = 7;
        ribbon.raycast = () => {};
        group.add(ribbon);
        disposables.push(rGeo, rMat);
      }

      // Midpoint side length + slope verdict pill (e.g. "A · 33.7m · Steep")
      if (side && len >= 2.5) {
        const mx = (a[0] + b[0]) * 0.5;
        const mz = (a[1] + b[1]) * 0.5;
        const my = relY(mx, mz) + 1.05;
        const borderHex = grade === "steep" ? "#ef4444" : grade === "raked" ? "#f59e0b" : "#10b981";
        const verdict = grade === "steep" ? "Steep" : grade === "raked" ? "Raked" : "Flat";
        const badge = createBadgeSprite(`${side.label} · ${side.lengthM.toFixed(1)}m ${verdict}`, "rgba(15, 23, 42, 0.88)", borderHex, 4.6);
        badge.sprite.position.set(mx, my, mz);
        group.add(badge.sprite);
        disposables.push(...badge.disposables);
      }

      // Corner survey peg & AHD ground elevation pill (e.g. "10.7m AHD")
      const cornerY = relY(a[0], a[1]);
      const peg = new T.Mesh(pegGeo, pegMat);
      peg.position.set(a[0], cornerY + 0.45, a[1]);
      peg.raycast = () => {};
      group.add(peg);

      const elevM = pe.cornerElevationsM[i];
      if (typeof elevM === "number" && Number.isFinite(elevM)) {
        const cBadge = createBadgeSprite(`${elevM.toFixed(1)}m AHD`, "rgba(17, 94, 89, 0.90)", "#99f6e4", 3.4);
        cBadge.sprite.position.set(a[0], cornerY + 1.55, a[1]);
        group.add(cBadge.sprite);
        disposables.push(...cBadge.disposables);
      }
    }
  }

  return {
    group,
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
      color: AU_WALL_TONES[idx % AU_WALL_TONES.length],
      roughness: 0.84,
      metalness: 0.03,
    });
    const roofMat = new T.MeshStandardMaterial({
      color: AU_ROOF_TONES[idx % AU_ROOF_TONES.length],
      roughness: 0.58,
      metalness: 0.22,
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
  let active: SiteBackdrop | null = null,
    imageKey: Blob | string | null = null,
    imageRenderKey = "";
  let sky: T.Texture | null = null,
    light: T.Texture | null = null,
    photoPlate: T.Texture | null = null,
    shadowCatcher: ReturnType<typeof createShadowCatcher> | null = null,
    mapGroundMesh: T.Mesh | null = null,
    mapGroundTex: T.Texture | null = null,
    mapNeighbours: ReturnType<typeof buildNeighbourMassingGroup> | null = null,
    parcelOverlay: ReturnType<typeof buildParcelTerrainOverlayGroup> | null = null,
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
  function clearPhoto() {
    cancelLoad?.();
    cancelLoad = null;
    imageKey = null;
    imageRenderKey = "";
    sky?.dispose();
    light?.dispose();
    photoPlate?.dispose();
    shadowCatcher?.dispose();
    if (mapGroundMesh) {
      mapGroundMesh.removeFromParent();
      mapGroundMesh.geometry.dispose();
      (mapGroundMesh.material as T.Material).dispose();
      mapGroundMesh = null;
    }
    mapGroundTex?.dispose();
    mapGroundTex = null;
    mapNeighbours?.dispose();
    mapNeighbours = null;
    parcelOverlay?.dispose();
    parcelOverlay = null;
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
    const desiredTilesKey =
      useGoogle3D && mapSite && sessionGoogleKey
        ? `${mapSite.lat.toFixed(5)}|${mapSite.lng.toFixed(5)}|${Math.round(mapSite.tileRadiusM ?? 85)}|${sessionGoogleKey.slice(-6)}`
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
          radiusM: mapSite.tileRadiusM ?? 85,
          maxTiles: 14,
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
        photorealPadFinish = mapSite.padFinish;
        scene.add(photorealPad.mesh);
      }
    } else if (photorealPad) {
      photorealPad.dispose();
      photorealPad = null;
      photorealPadFinish = null;
    }

    // Keep satellite + built-in 3D street synced (ignore pure cutout/elevation slider tweaks while Google 3D is active so sliders run at 60 fps!).
    const mapVisualKey = mapSite
      ? useGoogle3D
        ? `${mapSite.lat.toFixed(5)}|${mapSite.lng.toFixed(5)}|g3d|${JSON.stringify(mapSite.parcelElevation ?? null)}`
        : JSON.stringify(mapSite)
      : null;
    const renderKey = `${nextMode}|${JSON.stringify(next?.photoMatch ?? null)}|${mapVisualKey}`;
    if (key !== imageKey || renderKey !== imageRenderKey) {
      clearPhoto();
      imageKey = key;
      imageRenderKey = renderKey;
      status.sitePhoto = key ? "loading" : "off";
      report("");
      if (nextMode === "address-map" && next?.mapSite) {
        mapNeighbours = buildNeighbourMassingGroup(next.mapSite);
        mapNeighbours.group.visible = false;
        scene.add(mapNeighbours.group);
        if (next.mapSite.parcelElevation) {
          parcelOverlay = buildParcelTerrainOverlayGroup(next.mapSite.parcelElevation);
          parcelOverlay.group.visible = false;
          scene.add(parcelOverlay.group);
        }
      }
      if (key) {
        const remote = typeof key === "string";
        const url = remote ? key : URL.createObjectURL(key);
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
            : "The site image could not be displayed. Choose another photo or reload the address map.");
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
            if (nextMode === "address-map") {
              const tex = new T.Texture(image);
              tex.colorSpace = T.SRGBColorSpace;
              tex.anisotropy = 4;
              tex.needsUpdate = true;
              mapGroundTex = tex;
              const spanM = next?.mapSite
                ? tileSpanMetres(next.mapSite.lat, next.mapSite.zoom) * 3
                : 120;
              const mesh = buildMapGroundMesh(tex, spanM, next?.mapSite?.parcelElevation);
              mapGroundMesh = mesh;
              scene.add(mesh);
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
      (!objects && !sky && !photoPlate && !mapGroundMesh && !mapNeighbours && !parcelOverlay && !photorealTiles)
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
            outerRadiusM: active.mapSite.tileRadiusM ?? 85,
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
          if (parcelOverlay) {
            parcelOverlay.group.position.set(b.x, b.grade + (active.mapSite.elevationOffsetM ?? 0), b.y);
            parcelOverlay.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
            parcelOverlay.group.visible = true;
          }
        } else {
          if (mapGroundMesh) {
            mapGroundMesh.position.set(b.x, b.grade - 0.015, b.y);
            mapGroundMesh.rotation.set(0, T.MathUtils.degToRad(-active.mapSite.rotationDeg), 0);
            mapGroundMesh.visible = true;
            ground.visible = false;
          }
          if (mapNeighbours) {
            mapNeighbours.group.position.set(b.x, b.grade, b.y);
            mapNeighbours.group.rotation.y = T.MathUtils.degToRad(-active.mapSite.rotationDeg);
            mapNeighbours.group.visible = true;
          }
          if (parcelOverlay) {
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
      if (mapGroundMesh) mapGroundMesh.visible = false;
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
      clearPhoto();
      objects?.dispose();
      objects = null;
      active = null;
    },
  };
}
export type SiteScene = ReturnType<typeof createSiteScene>;
