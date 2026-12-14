import * as THREE from "three";
import { zipSync, strToU8 } from "fflate";
import { classifyPbrSurface, type PbrSurfaceKind } from "./pbrTextures.ts";

export const GEOMETRY_LOCK_PACK_SCHEMA = "geometry-lock-passes/v1" as const;

export type MaterialIdEntry = {
  kind: PbrSurfaceKind | "sky";
  label: string;
  hex: string;
};

/**
 * Deterministic high-contrast semantic segmentation palette for the Material-ID pass.
 * Every surface class receives a distinct, non-ambiguous RGB mask color suitable for
 * studio compositing, ControlNet / regional conditioning, and architectural QA.
 */
export const MATERIAL_ID_PALETTE: Readonly<Record<PbrSurfaceKind | "sky", MaterialIdEntry>> = {
  render: { kind: "render", label: "Rendered Wall / Plaster", hex: "#f2d5a0" },
  brick: { kind: "brick", label: "Face Brick / Masonry", hex: "#c9543a" },
  "breeze-block": { kind: "breeze-block", label: "Breeze Block Screen", hex: "#e87a48" },
  timber: { kind: "timber", label: "Timber / Soffit / Deck", hex: "#8c5a2b" },
  fluted: { kind: "fluted", label: "Fluted / Batten Cladding", hex: "#6e7b8b" },
  "metal-roof": { kind: "metal-roof", label: "Metal Roof / Fascia", hex: "#3b526b" },
  concrete: { kind: "concrete", label: "Concrete Slab / Kerb", hex: "#9ca3af" },
  asphalt: { kind: "asphalt", label: "Road Asphalt", hex: "#52525b" },
  glass: { kind: "glass", label: "Architectural Glazing", hex: "#00b4d8" },
  "dark-frame": { kind: "dark-frame", label: "Frames / Mullions / Steel", hex: "#1e293b" },
  ground: { kind: "ground", label: "Landscape / Lawn / Foliage", hex: "#4d9b51" },
  sky: { kind: "sky", label: "Sky / Background", hex: "#000000" },
} as const;

export function materialIdColorForSurface(materialKey: string, category: string): MaterialIdEntry {
  const kind = classifyPbrSurface(materialKey, category);
  return MATERIAL_ID_PALETTE[kind];
}

export function buildMaterialIdLegend(kinds: Iterable<PbrSurfaceKind | "sky">): MaterialIdEntry[] {
  const seen = new Set<PbrSurfaceKind | "sky">();
  const out: MaterialIdEntry[] = [];
  for (const k of kinds) {
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(MATERIAL_ID_PALETTE[k]);
  }
  if (!seen.has("sky")) out.push(MATERIAL_ID_PALETTE.sky);
  return out;
}

export type GeometryLockCameraMeta = {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  tiltShift: boolean;
};

export type GeometryLockPassBundle = {
  schema: typeof GEOMETRY_LOCK_PACK_SCHEMA;
  projectId: string;
  projectName: string;
  width: number;
  height: number;
  capturedAt: string;
  camera: GeometryLockCameraMeta;
  legend: MaterialIdEntry[];
  beautyDataUrl: string;
  depthDataUrl: string;
  edgesDataUrl: string;
  materialMaskDataUrl: string;
  contactSheetDataUrl: string;
};

const DEPTH_ENCODE_VERT = /* glsl */ `
  varying float vViewDepth;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DEPTH_ENCODE_FRAG = /* glsl */ `
  uniform float uNear;
  uniform float uFar;
  varying float vViewDepth;
  void main() {
    float normD = clamp((vViewDepth - uNear) / max(0.001, uFar - uNear), 0.0, 1.0);
    float s = normD * 255.0;
    float r = floor(s);
    float rem1 = (s - r) * 255.0;
    float g = floor(rem1);
    float b = floor((rem1 - g) * 255.0);
    gl_FragColor = vec4(r / 255.0, g / 255.0, b / 255.0, 1.0);
  }
`;

/**
 * Pure CPU pass generator from a captured 24-bit linear depth RGBA buffer (bottom-up WebGL):
 * builds BOTH:
 *  - Auto-ranged linear Depth Map (white = nearest foreground geometry, black = far/sky)
 *  - Architectural Edge Map (crisp Sobel depth + normal-discontinuity blueprint edges, white on black)
 */
export function buildDepthAndEdgePixels(
  packedDepthRgba: Uint8Array,
  width: number,
  height: number,
  near: number,
  far: number,
): { depthRgba: Uint8ClampedArray; edgeRgba: Uint8ClampedArray; minDepth: number; maxDepth: number } {
  const count = width * height;
  const linear = new Float32Array(count);
  const skyThreshold = far * 0.95;

  let minD = Infinity;
  let maxD = -Infinity;

  // Decode bottom-up WebGL pixels into top-down linear metre depths
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const srcIdx = (srcY * width + x) * 4;
      const r = packedDepthRgba[srcIdx]!;
      const g = packedDepthRgba[srcIdx + 1]!;
      const b = packedDepthRgba[srcIdx + 2]!;
      const norm = (r + g / 255 + b / 65025) / 255;
      const d = near + norm * (far - near);
      linear[y * width + x] = d;
      if (d < skyThreshold) {
        if (d < minD) minD = d;
        if (d > maxD) maxD = d;
      }
    }
  }

  if (!Number.isFinite(minD) || !Number.isFinite(maxD)) {
    minD = near;
    maxD = Math.max(near + 10, far * 0.5);
  } else if (maxD <= minD + 0.05) {
    minD = Math.max(near, minD * 0.92);
    maxD = Math.min(far, minD * 3.0 + 10);
  }
  const invMin = 1 / Math.max(0.1, maxD);
  const invMax = 1 / Math.max(0.1, minD);
  const invRange = Math.max(1e-5, invMax - invMin);

  const depthRgba = new Uint8ClampedArray(count * 4);
  const edgeRgba = new Uint8ClampedArray(count * 4);

  const depthAt = (x: number, y: number) => {
    const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
    const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
    return linear[cy * width + cx]!;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      const d = linear[idx]!;

      // 1. Inverse-depth disparity map (ControlNet / MiDaS / Depth-Anything standard: white=near hero building, smooth mid-grey recession, black=sky)
      if (d >= skyThreshold) {
        depthRgba[o] = 0;
        depthRgba[o + 1] = 0;
        depthRgba[o + 2] = 0;
        depthRgba[o + 3] = 255;
      } else {
        const inv = 1 / Math.max(0.1, d);
        const t = Math.max(0, Math.min(1, (inv - invMin) / invRange));
        // Gentle gamma lift keeps foreground architectural depth steps distinct across balconies, drums & reveals
        const val = Math.round((0.06 + Math.pow(t, 0.85) * 0.94) * 255);
        depthRgba[o] = val;
        depthRgba[o + 1] = val;
        depthRgba[o + 2] = val;
        depthRgba[o + 3] = 255;
      }

      // 2. Crisp architectural edge detector: depth silhouette jump + second-derivative crease corner detector
      const dL = depthAt(x - 1, y);
      const dR = depthAt(x + 1, y);
      const dU = depthAt(x, y - 1);
      const dD = depthAt(x, y + 1);
      const scaleTol = Math.max(0.08, Math.min(d, skyThreshold) * 0.022);
      const gradX = Math.abs(dR - dL) / (scaleTol * 2);
      const gradY = Math.abs(dD - dU) / (scaleTol * 2);
      const lapX = Math.abs(dL + dR - 2 * d) / (scaleTol * 0.75);
      const lapY = Math.abs(dU + dD - 2 * d) / (scaleTol * 0.75);
      const strength = Math.max(Math.hypot(gradX, gradY), Math.hypot(lapX, lapY));

      // Threshold cleanly into sharp white lines on pure black
      const edgeNorm = strength < 0.42 ? 0 : Math.min(1, (strength - 0.42) / 0.85);
      const eVal = Math.round(edgeNorm * 255);
      edgeRgba[o] = eVal;
      edgeRgba[o + 1] = eVal;
      edgeRgba[o + 2] = eVal;
      edgeRgba[o + 3] = 255;
    }
  }

  return { depthRgba, edgeRgba, minDepth: minD, maxDepth: maxD };
}

function rgbaToPngDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

function classifySceneMeshForMaterialMask(mesh: THREE.Mesh): PbrSurfaceKind {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const ud = mat?.userData ?? {};
  if (typeof ud.pbrKind === "string" && ud.pbrKind in MATERIAL_ID_PALETTE) {
    return ud.pbrKind as PbrSurfaceKind;
  }
  const mKey = String(ud.materialKey ?? mesh.name ?? "");
  if (ud.siteGlass) return "glass";
  if (mesh.userData?.visualContextOnly || mesh.parent?.userData?.visualContextOnly) {
    if (mesh instanceof THREE.InstancedMesh) return "ground";
    const colHex = mat && "color" in mat && mat.color instanceof THREE.Color ? mat.color.getHexString() : "";
    if (colHex === "7e8289" || colHex === "4e5258" || colHex === "505660") return "asphalt";
    if (colHex === "2ea4ba" || colHex === "32a7bc" || colHex === "1d4f63") return "glass";
    if (colHex === "e6e1d7" || colHex === "dbd6cc" || colHex === "ece6db") return "concrete";
    return "ground";
  }
  return classifyPbrSurface(mKey, "");
}

export type CaptureGeometryLockPassesOptions = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  projectId: string;
  projectName: string;
  cameraMeta: GeometryLockCameraMeta;
  width?: number;
  height?: number;
};

/**
 * Captures 4 pixel-aligned geometry-lock passes from the exact live Three.js camera:
 *   1. Beauty (Present Mode shaded render)
 *   2. Linear Depth Map (white=near, black=far/sky)
 *   3. Architectural Edge Map (white silhouette & crease lines on black)
 *   4. Material-ID Segmentation Mask (semantic flat colors per architectural material)
 * Plus composes a 2x2 Geometry-Lock Proof Contact Sheet PNG.
 */
export function captureGeometryLockPasses(
  opts: CaptureGeometryLockPassesOptions,
): GeometryLockPassBundle | null {
  if (typeof document === "undefined") return null;
  const { renderer, scene, camera, projectId, projectName, cameraMeta } = opts;
  const width = Math.max(320, Math.min(1920, Math.round(opts.width ?? 1280)));
  const height = Math.max(180, Math.min(1080, Math.round(opts.height ?? 720)));

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevRatio = renderer.getPixelRatio();
  const prevAspect = camera.aspect;
  const prevOverride = scene.overrideMaterial;
  const prevBackground = scene.background;
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();

  let depthRT: THREE.WebGLRenderTarget | null = null;
  let depthMat: THREE.ShaderMaterial | null = null;
  const tempMaskMats = new Map<PbrSurfaceKind, THREE.MeshBasicMaterial>();
  const extraMaskMats: THREE.Material[] = [];
  const savedMeshMaterials: Array<{ mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }> = [];
  const hiddenLines: THREE.Object3D[] = [];

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (cameraMeta.tiltShift) {
      camera.projectionMatrix.elements[9] = -0.14;
    }

    // Pass 1: Beauty PNG
    renderer.render(scene, camera);
    const beautyCanvas = document.createElement("canvas");
    beautyCanvas.width = width;
    beautyCanvas.height = height;
    const bCtx = beautyCanvas.getContext("2d")!;
    bCtx.drawImage(renderer.domElement, 0, 0, width, height);
    const beautyDataUrl = beautyCanvas.toDataURL("image/png");

    // Hide wireframe/CAD lines for clean geometric depth & material masks
    scene.traverse((obj) => {
      if ((obj instanceof THREE.LineSegments || obj instanceof THREE.Line) && obj.visible) {
        hiddenLines.push(obj);
        obj.visible = false;
      }
    });

    // Pass 2 & 3: 24-bit Linear Depth -> Auto-ranged Depth PNG + Architectural Edge PNG
    const near = Math.max(0.05, camera.near);
    const far = Math.min(Math.max(near + 25, camera.far), 240);
    depthRT = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
    });
    depthMat = new THREE.ShaderMaterial({
      vertexShader: DEPTH_ENCODE_VERT,
      fragmentShader: DEPTH_ENCODE_FRAG,
      uniforms: { uNear: { value: near }, uFar: { value: far } },
      side: THREE.DoubleSide,
    });
    scene.background = null;
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(depthRT);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    const packedDepth = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(depthRT, 0, 0, width, height, packedDepth);
    scene.overrideMaterial = prevOverride;
    renderer.setRenderTarget(null);

    const { depthRgba, edgeRgba } = buildDepthAndEdgePixels(packedDepth, width, height, near, far);
    const depthDataUrl = rgbaToPngDataUrl(depthRgba, width, height);
    const edgesDataUrl = rgbaToPngDataUrl(edgeRgba, width, height);

    // Pass 4: Flat Semantic Material-ID Segmentation Mask PNG (preserves alpha cutouts for foliage!)
    const usedKinds = new Set<PbrSurfaceKind | "sky">(["sky"]);
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
      const kind = classifySceneMeshForMaterialMask(obj);
      usedKinds.add(kind);
      const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const hasAlphaCutout =
        origMat instanceof THREE.MeshStandardMaterial && origMat.alphaTest > 0 && origMat.map !== null;
      let flatMat: THREE.Material;
      if (hasAlphaCutout) {
        // Mask material that honors alpha cutouts of eucalyptus leaf cards with solid flat semantic green
        const col = new THREE.Color(MATERIAL_ID_PALETTE[kind].hex);
        flatMat = new THREE.ShaderMaterial({
          uniforms: {
            tAlpha: { value: origMat.map },
            uAlphaTest: { value: origMat.alphaTest },
            uColor: { value: col },
          },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec4 mv = vec4(position, 1.0);
              #ifdef USE_INSTANCING
                mv = instanceMatrix * mv;
              #endif
              gl_Position = projectionMatrix * modelViewMatrix * mv;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D tAlpha;
            uniform float uAlphaTest;
            uniform vec3 uColor;
            varying vec2 vUv;
            void main() {
              float a = texture2D(tAlpha, vUv).a;
              if (a < uAlphaTest) discard;
              gl_FragColor = vec4(uColor, 1.0);
            }
          `,
          side: THREE.DoubleSide,
        });
        extraMaskMats.push(flatMat);
      } else {
        let cached = tempMaskMats.get(kind);
        if (!cached) {
          cached = new THREE.MeshBasicMaterial({
            color: MATERIAL_ID_PALETTE[kind].hex,
            side: THREE.DoubleSide,
          });
          tempMaskMats.set(kind, cached);
        }
        flatMat = cached;
      }
      savedMeshMaterials.push({ mesh: obj, material: obj.material });
      obj.material = flatMat;
    });

    scene.background = new THREE.Color("#000000");
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = width;
    maskCanvas.height = height;
    const mCtx = maskCanvas.getContext("2d")!;
    mCtx.drawImage(renderer.domElement, 0, 0, width, height);
    const materialMaskDataUrl = maskCanvas.toDataURL("image/png");

    // Pass 5: 2x2 Proof Contact Sheet (Beauty | Depth | Edges | Material-ID)
    const sheetW = width;
    const sheetH = height;
    const halfW = Math.floor(sheetW / 2);
    const halfH = Math.floor(sheetH / 2);
    const sheetCanvas = document.createElement("canvas");
    sheetCanvas.width = sheetW;
    sheetCanvas.height = sheetH;
    const sCtx = sheetCanvas.getContext("2d")!;
    sCtx.fillStyle = "#0f172a";
    sCtx.fillRect(0, 0, sheetW, sheetH);

    const depthCanvas = document.createElement("canvas");
    depthCanvas.width = width;
    depthCanvas.height = height;
    const dCtx = depthCanvas.getContext("2d")!;
    const dImg = dCtx.createImageData(width, height);
    dImg.data.set(depthRgba);
    dCtx.putImageData(dImg, 0, 0);

    const edgeCanvas = document.createElement("canvas");
    edgeCanvas.width = width;
    edgeCanvas.height = height;
    const eCtx = edgeCanvas.getContext("2d")!;
    const eImg = eCtx.createImageData(width, height);
    eImg.data.set(edgeRgba);
    eCtx.putImageData(eImg, 0, 0);

    const panels: Array<[HTMLCanvasElement, string, number, number]> = [
      [beautyCanvas, "1 · BEAUTY (PRESENT PBR)", 0, 0],
      [depthCanvas, "2 · DEPTH MAP (INVERSE Z)", halfW, 0],
      [edgeCanvas, "3 · ARCHITECTURAL EDGES", 0, halfH],
      [maskCanvas, "4 · MATERIAL-ID MASK", halfW, halfH],
    ];
    for (const [src, label, ox, oy] of panels) {
      sCtx.drawImage(src, ox, oy, halfW, halfH);
      sCtx.fillStyle = "rgba(15, 23, 42, 0.78)";
      sCtx.fillRect(ox + 10, oy + 10, 220, 26);
      sCtx.fillStyle = "#f8fafc";
      sCtx.font = "600 13px system-ui, -apple-system, Segoe UI, sans-serif";
      sCtx.textBaseline = "middle";
      sCtx.fillText(label, ox + 18, oy + 23);
    }
    const contactSheetDataUrl = sheetCanvas.toDataURL("image/png");

    return {
      schema: GEOMETRY_LOCK_PACK_SCHEMA,
      projectId,
      projectName,
      width,
      height,
      capturedAt: new Date().toISOString(),
      camera: cameraMeta,
      legend: buildMaterialIdLegend(usedKinds),
      beautyDataUrl,
      depthDataUrl,
      edgesDataUrl,
      materialMaskDataUrl,
      contactSheetDataUrl,
    };
  } finally {
    for (const { mesh, material } of savedMeshMaterials) mesh.material = material;
    for (const mat of tempMaskMats.values()) mat.dispose();
    for (const mat of extraMaskMats) mat.dispose();
    for (const line of hiddenLines) line.visible = true;
    depthRT?.dispose();
    depthMat?.dispose();
    scene.overrideMaterial = prevOverride;
    scene.background = prevBackground;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.setPixelRatio(prevRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    if (cameraMeta.tiltShift) {
      camera.projectionMatrix.elements[9] = -0.14;
    }
    renderer.render(scene, camera);
  }
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const [, b64 = ""] = dataUrl.split(",", 2);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Packages all 4 geometry-lock passes + 2x2 contact sheet + camera/material manifest into one ZIP.
 */
export function buildGeometryLockPackZip(bundle: GeometryLockPassBundle): { fileName: string; bytes: Uint8Array } {
  const slug = bundle.projectName.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 48) || "xray-scene";
  const manifest = {
    schema: bundle.schema,
    projectId: bundle.projectId,
    projectName: bundle.projectName,
    capturedAt: bundle.capturedAt,
    resolution: { width: bundle.width, height: bundle.height },
    camera: bundle.camera,
    materialIdLegend: bundle.legend,
    provenance: "Pixel-aligned 3D geometry-lock render passes exported directly from the X-Ray Three.js camera. Any downstream AI illustration rendered from these passes must remain labelled 'Illustration — geometry locked to X-Ray camera' and is not measured geometry.",
    files: [
      "01-beauty.png",
      "02-depth.png",
      "03-edges.png",
      "04-material-id.png",
      "05-contact-sheet.png",
    ],
  };

  const bytes = zipSync(
    {
      "manifest.json": strToU8(JSON.stringify(manifest, null, 2) + "\n"),
      "01-beauty.png": dataUrlToBytes(bundle.beautyDataUrl),
      "02-depth.png": dataUrlToBytes(bundle.depthDataUrl),
      "03-edges.png": dataUrlToBytes(bundle.edgesDataUrl),
      "04-material-id.png": dataUrlToBytes(bundle.materialMaskDataUrl),
      "05-contact-sheet.png": dataUrlToBytes(bundle.contactSheetDataUrl),
    },
    { level: 6, mtime: new Date(bundle.capturedAt) },
  );

  return { fileName: `${slug}-geometry-lock-passes.zip`, bytes };
}

// Lightweight session-only store so RenderStudio can inspect & reuse the latest captured Geometry-Lock Pass Pack.
let latestPassBundle: GeometryLockPassBundle | null = null;
const passListeners = new Set<() => void>();

export function setLatestGeometryLockBundle(bundle: GeometryLockPassBundle | null): void {
  latestPassBundle = bundle;
  for (const listener of passListeners) listener();
}

export function getLatestGeometryLockBundle(): GeometryLockPassBundle | null {
  return latestPassBundle;
}

export function subscribeGeometryLockBundle(listener: () => void): () => void {
  passListeners.add(listener);
  return () => {
    passListeners.delete(listener);
  };
}
