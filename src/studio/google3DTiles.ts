import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { browserSingleton } from "./browserSingleton.ts";

const WGS84_A = 6378137.0;
const WGS84_E2 = 0.0066943799901413165;
const GOOGLE_ROOT_TILESET = "https://tile.googleapis.com/v1/3dtiles/root.json";
const keyHolder = browserSingleton("xray.google-3d-tiles-key.v1", () => ({ value: "" }));

export type Vec3 = [number, number, number];

export type TileBoundingVolume = {
  box?: number[];
  sphere?: number[];
  region?: number[];
};

export type TilesetNode = {
  boundingVolume?: TileBoundingVolume;
  geometricError?: number;
  refine?: "ADD" | "REPLACE";
  transform?: number[];
  content?: { uri?: string; url?: string };
  contents?: Array<{ uri?: string; url?: string }>;
  children?: TilesetNode[];
};

export type TilesetJson = {
  asset?: { version?: string; gltfUpAxis?: "X" | "Y" | "Z" };
  geometricError?: number;
  root?: TilesetNode;
};

export type DemolitionCutoutUniforms = {
  uXrayCutEnabled: { value: number };
  uXrayCutHalfSize: { value: T.Vector2 };
  uXrayCutFloorY: { value: number };
  uXrayOuterRadius: { value: number };
  uXrayCutInvMatrix: { value: T.Matrix4 };
};

export type PhotorealTilesHandle = {
  group: T.Group;
  tileCount: number;
  attributions: string[];
  measuredGroundY: number;
  updateCutout: (opts: {
    enabled: boolean;
    padWidthM: number;
    padDepthM: number;
    outerRadiusM: number;
    rotationDeg: number;
    originX: number;
    originY: number;
    originZ: number;
    elevationOffsetM: number;
  }) => void;
  dispose: () => void;
};

/** Session-memory Google Maps API key helper (never written to disk, localStorage, or project backups). */
export function readGoogleMapsSessionKey(): string {
  return keyHolder.value.value.trim();
}

export function writeGoogleMapsSessionKey(key: string): void {
  keyHolder.value.value = key.trim();
}

/** Converts WGS84 geodetic coordinates (degrees, metres) into ECEF [X, Y, Z] metres. */
export function geodeticToEcef(latDeg: number, lngDeg: number, altM = 0): Vec3 {
  const lat = (latDeg * Math.PI) / 180;
  const lng = (lngDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLng = Math.sin(lng);
  const cosLng = Math.cos(lng);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  return [
    (N + altM) * cosLat * cosLng,
    (N + altM) * cosLat * sinLng,
    (N * (1 - WGS84_E2) + altM) * sinLat,
  ];
}

/**
 * Builds the exact 64-bit affine transform from WGS84 ECEF (Z-up) into X-Ray's local
 * right-handed Three.js coordinate frame at (latDeg, lngDeg, altM):
 *   +X = East, +Y = Up, +Z = South (-Z = North).
 * Determinant is strictly +1 (no mirror flip).
 */
export function buildEcefToLocalFrame(latDeg: number, lngDeg: number, altM = 0): {
  origin: Vec3;
  east: Vec3;
  up: Vec3;
  south: Vec3;
  matrix: T.Matrix4;
} {
  const origin = geodeticToEcef(latDeg, lngDeg, altM);
  const lat = (latDeg * Math.PI) / 180;
  const lng = (lngDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLng = Math.sin(lng);
  const cosLng = Math.cos(lng);

  const east: Vec3 = [-sinLng, cosLng, 0];
  const up: Vec3 = [cosLat * cosLng, cosLat * sinLng, sinLat];
  const south: Vec3 = [sinLat * cosLng, sinLat * sinLng, -cosLat];

  const tx = -(east[0] * origin[0] + east[1] * origin[1] + east[2] * origin[2]);
  const ty = -(up[0] * origin[0] + up[1] * origin[1] + up[2] * origin[2]);
  const tz = -(south[0] * origin[0] + south[1] * origin[1] + south[2] * origin[2]);

  const matrix = new T.Matrix4().set(
    east[0], east[1], east[2], tx,
    up[0], up[1], up[2], ty,
    south[0], south[1], south[2], tz,
    0, 0, 0, 1,
  );
  return { origin, east, up, south, matrix };
}

/** Multiply two 4x4 column-major Float64 arrays for jitter-free Earth-scale precision. */
export function mulMat4f64(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4]!;
    const b1 = b[col * 4 + 1]!;
    const b2 = b[col * 4 + 2]!;
    const b3 = b[col * 4 + 3]!;
    out[col * 4] = a[0]! * b0 + a[4]! * b1 + a[8]! * b2 + a[12]! * b3;
    out[col * 4 + 1] = a[1]! * b0 + a[5]! * b1 + a[9]! * b2 + a[13]! * b3;
    out[col * 4 + 2] = a[2]! * b0 + a[6]! * b1 + a[10]! * b2 + a[14]! * b3;
    out[col * 4 + 3] = a[3]! * b0 + a[7]! * b1 + a[11]! * b2 + a[15]! * b3;
  }
  return out;
}

const IDENTITY_MAT4: readonly number[] = [
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
];

/** glTF (Y-up) -> 3D Tiles ECEF (Z-up): (x, y, z) -> (x, -z, y), column-major. */
export const GLTF_YUP_TO_ZUP_F64: readonly number[] = [
  1, 0, 0, 0,
  0, 0, 1, 0,
  0, -1, 0, 0,
  0, 0, 0, 1,
];

function transformPointF64(m: readonly number[], p: Vec3): Vec3 {
  return [
    m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!,
    m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!,
    m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!,
  ];
}

function transformVectorF64(m: readonly number[], v: Vec3): Vec3 {
  return [
    m[0]! * v[0] + m[4]! * v[1] + m[8]! * v[2],
    m[1]! * v[0] + m[5]! * v[1] + m[9]! * v[2],
    m[2]! * v[0] + m[6]! * v[1] + m[10]! * v[2],
  ];
}

/** Exact Euclidean distance in metres from a target ECEF point to a 3D Tiles bounding volume. */
export function distanceToBoundingVolume(
  bv: TileBoundingVolume | undefined,
  tileWorldMatrix: readonly number[],
  targetEcef: Vec3,
): number {
  if (!bv) return 0;
  if (Array.isArray(bv.box) && bv.box.length === 12) {
    const center = transformPointF64(tileWorldMatrix, [bv.box[0]!, bv.box[1]!, bv.box[2]!]);
    const axes: Vec3[] = [
      transformVectorF64(tileWorldMatrix, [bv.box[3]!, bv.box[4]!, bv.box[5]!]),
      transformVectorF64(tileWorldMatrix, [bv.box[6]!, bv.box[7]!, bv.box[8]!]),
      transformVectorF64(tileWorldMatrix, [bv.box[9]!, bv.box[10]!, bv.box[11]!]),
    ];
    const d: Vec3 = [targetEcef[0] - center[0], targetEcef[1] - center[1], targetEcef[2] - center[2]];
    let distSq = 0;
    for (const ax of axes) {
      const len = Math.hypot(ax[0], ax[1], ax[2]);
      if (len < 1e-6) continue;
      const proj = (d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]) / len;
      const excess = Math.max(0, Math.abs(proj) - len);
      distSq += excess * excess;
    }
    return Math.sqrt(distSq);
  }
  if (Array.isArray(bv.sphere) && bv.sphere.length === 4) {
    const center = transformPointF64(tileWorldMatrix, [bv.sphere[0]!, bv.sphere[1]!, bv.sphere[2]!]);
    const scaleX = Math.hypot(tileWorldMatrix[0]!, tileWorldMatrix[1]!, tileWorldMatrix[2]!);
    const scaleY = Math.hypot(tileWorldMatrix[4]!, tileWorldMatrix[5]!, tileWorldMatrix[6]!);
    const scaleZ = Math.hypot(tileWorldMatrix[8]!, tileWorldMatrix[9]!, tileWorldMatrix[10]!);
    const radius = bv.sphere[3]! * Math.max(scaleX, scaleY, scaleZ);
    const dist = Math.hypot(targetEcef[0] - center[0], targetEcef[1] - center[1], targetEcef[2] - center[2]);
    return Math.max(0, dist - radius);
  }
  if (Array.isArray(bv.region) && bv.region.length === 6) {
    const [west, south, east, north, minH, maxH] = bv.region as [number, number, number, number, number, number];
    const midLat = ((south + north) * 0.5 * 180) / Math.PI;
    const midLng = ((west + east) * 0.5 * 180) / Math.PI;
    const center = geodeticToEcef(midLat, midLng, (minH + maxH) * 0.5);
    const c1 = geodeticToEcef((south * 180) / Math.PI, (west * 180) / Math.PI, minH);
    const c2 = geodeticToEcef((north * 180) / Math.PI, (east * 180) / Math.PI, maxH);
    const radius = Math.hypot(c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]) * 0.65;
    const dist = Math.hypot(targetEcef[0] - center[0], targetEcef[1] - center[1], targetEcef[2] - center[2]);
    return Math.max(0, dist - radius);
  }
  return 0;
}

/** Resolves a Google 3D Tiles child URI, preserving session token and API key safely. */
export function resolveGoogleTileUrl(
  baseUrl: string,
  childUri: string,
  apiKey: string,
  sessionToken: string | null,
): { url: string; session: string | null } {
  const resolved = new URL(childUri, baseUrl);
  const foundSession = resolved.searchParams.get("session") || sessionToken;
  if (foundSession && !resolved.searchParams.has("session")) {
    resolved.searchParams.set("session", foundSession);
  }
  if (apiKey && !resolved.searchParams.has("key")) {
    resolved.searchParams.set("key", apiKey);
  }
  return { url: resolved.toString(), session: foundSession };
}

/**
 * Patches any Three.js material on loaded Google Photorealistic 3D Tiles so pixels
 * inside the oriented "Clear old house" lot box are discarded live at 60 fps while
 * every neighbouring 3D roof, tree, street, and slope stays 100% intact.
 */
export function applyDemolitionCutoutShader(
  material: T.Material,
  uniforms: DemolitionCutoutUniforms,
): void {
  const prevCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () => "xray-google-3d-cutout-v2";
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);
    shader.uniforms.uXrayCutEnabled = uniforms.uXrayCutEnabled;
    shader.uniforms.uXrayCutHalfSize = uniforms.uXrayCutHalfSize;
    shader.uniforms.uXrayCutFloorY = uniforms.uXrayCutFloorY;
    shader.uniforms.uXrayOuterRadius = uniforms.uXrayOuterRadius;
    shader.uniforms.uXrayCutInvMatrix = uniforms.uXrayCutInvMatrix;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform mat4 uXrayCutInvMatrix;
varying vec3 vXrayCutLocal;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
vec4 xrayWp = modelMatrix * vec4(transformed, 1.0);
vXrayCutLocal = (uXrayCutInvMatrix * xrayWp).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uXrayCutEnabled;
uniform vec2 uXrayCutHalfSize;
uniform float uXrayCutFloorY;
uniform float uXrayOuterRadius;
varying vec3 vXrayCutLocal;`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
if (uXrayOuterRadius > 1.0 && length(vXrayCutLocal.xz) > uXrayOuterRadius) {
  discard;
}
if (uXrayCutEnabled > 0.5 &&
    abs(vXrayCutLocal.x) < uXrayCutHalfSize.x &&
    abs(vXrayCutLocal.z) < uXrayCutHalfSize.y &&
    vXrayCutLocal.y > uXrayCutFloorY) {
  discard;
}`,
      );
  };
  material.needsUpdate = true;
}

/**
 * Estimates local street/lot ground elevation in ENU metres by raycasting downward
 * around the cleared lot perimeter (front verge & side setbacks).
 */
function estimateLocalGroundY(tilesGroup: T.Group, padWidthM: number, padDepthM: number): number {
  tilesGroup.updateMatrixWorld(true);
  const raycaster = new T.Raycaster();
  const down = new T.Vector3(0, -1, 0);
  const ringX = Math.max(8, padWidthM * 0.55 + 3);
  const ringZ = Math.max(8, padDepthM * 0.55 + 3);
  const samples: Array<[number, number]> = [
    [0, ringZ],
    [-ringX * 0.5, ringZ],
    [ringX * 0.5, ringZ],
    [0, -ringZ],
    [-ringX, 0],
    [ringX, 0],
    [-ringX, ringZ],
    [ringX, ringZ],
    [0, 0],
  ];
  const hits: number[] = [];
  for (const [sx, sz] of samples) {
    raycaster.set(new T.Vector3(sx, 280, sz), down);
    const inter = raycaster.intersectObject(tilesGroup, true);
    if (inter.length > 0 && Number.isFinite(inter[0]!.point.y)) {
      hits.push(inter[0]!.point.y);
    }
  }
  if (!hits.length) return 0;
  hits.sort((a, b) => a - b);
  // 25th percentile picks road/ground level rather than rooftop or tree-canopy hits.
  return hits[Math.floor(hits.length * 0.25)]!;
}

type LeafCandidate = {
  url: string;
  tileWorldMatrix: number[];
  gltfUpAxis: "X" | "Y" | "Z";
  distanceM: number;
  geometricError: number;
};

/**
 * Streams Google Photorealistic 3D Tiles around (lat, lng) directly into Three.js,
 * aligns them into local ENU metres, calibrates ground elevation, and attaches the
 * live 60 fps "Clear old house" demolition cutout shader.
 */
export async function loadGooglePhotoreal3DTiles(opts: {
  apiKey: string;
  lat: number;
  lng: number;
  padWidthM: number;
  padDepthM: number;
  radiusM?: number;
  maxTiles?: number;
  cancelToken?: { cancelled: boolean };
  onProgress?: (status: string) => void;
}): Promise<PhotorealTilesHandle> {
  const apiKey = opts.apiKey.trim();
  if (!apiKey) throw Error("Enter a Google Maps API key with Map Tiles API enabled.");
  const cancel = opts.cancelToken ?? { cancelled: false };
  // Lightweight nearby street block only (nothing heavy on PC/GPU).
  const radiusM = Math.max(40, Math.min(150, opts.radiusM ?? 85));
  const maxTiles = Math.max(4, Math.min(18, opts.maxTiles ?? 14));

  opts.onProgress?.("Connecting to Google Photorealistic 3D Tiles…");
  const rootUrl = `${GOOGLE_ROOT_TILESET}?key=${encodeURIComponent(apiKey)}`;
  const rootRes = await fetch(rootUrl);
  if (!rootRes.ok) {
    const bodyText = await rootRes.text().catch(() => "");
    if (rootRes.status === 403 || rootRes.status === 401) {
      throw Error("Google Maps API key rejected (HTTP " + rootRes.status + "). Enable 'Map Tiles API' in Google Cloud Console and allow localhost.");
    }
    throw Error(`Google 3D Tiles request failed (HTTP ${rootRes.status}): ${bodyText.slice(0, 140)}`);
  }
  if (cancel.cancelled) throw Error("Cancelled");

  const rootJson = (await rootRes.json()) as TilesetJson;
  if (!rootJson.root) throw Error("Google 3D Tiles returned an empty root tileset.");

  const targetEcef = geodeticToEcef(opts.lat, opts.lng, 0);
  const frame = buildEcefToLocalFrame(opts.lat, opts.lng, 0);
  const ecefToLocalF64 = Array.from(frame.matrix.elements);

  let sessionToken: string | null = null;
  const leaves: LeafCandidate[] = [];
  const visitedJson = new Set<string>();
  let fetchedJsonCount = 0;

  async function walkNode(
    node: TilesetNode,
    parentMat: readonly number[],
    baseUrl: string,
    upAxis: "X" | "Y" | "Z",
    depth: number,
  ): Promise<void> {
    if (cancel.cancelled || depth > 26 || leaves.length >= maxTiles * 2) return;
    const nodeMat =
      Array.isArray(node.transform) && node.transform.length === 16
        ? mulMat4f64(parentMat, node.transform)
        : parentMat;

    const dist = distanceToBoundingVolume(node.boundingVolume, nodeMat, targetEcef);
    if (dist > radiusM) return;

    const geomErr = typeof node.geometricError === "number" && Number.isFinite(node.geometricError) ? node.geometricError : 0;
    const targetErr = dist < 42 ? 1.6 : 4.5;

    const uri = node.content?.uri || node.content?.url || node.contents?.[0]?.uri || node.contents?.[0]?.url || "";
    const isSubTileset = Boolean(uri && /\.json(\?|$)/i.test(uri));
    const isGltf = Boolean(uri && /\.(glb|gltf)(\?|$)/i.test(uri));
    const hasChildren = Array.isArray(node.children) && node.children.length > 0;

    if (isSubTileset && fetchedJsonCount < 48) {
      const next = resolveGoogleTileUrl(baseUrl, uri, apiKey, sessionToken);
      sessionToken = next.session;
      if (!visitedJson.has(next.url)) {
        visitedJson.add(next.url);
        fetchedJsonCount += 1;
        try {
          const subRes = await fetch(next.url);
          if (subRes.ok && !cancel.cancelled) {
            const subJson = (await subRes.json()) as TilesetJson;
            if (subJson.root) {
              await walkNode(subJson.root, nodeMat, next.url, subJson.asset?.gltfUpAxis ?? upAxis, depth + 1);
            }
          }
        } catch {
          // Skip unreachable sub-tileset branch cleanly.
        }
      }
      return;
    }

    if (hasChildren && geomErr > targetErr) {
      const beforeCount = leaves.length;
      for (const child of node.children!) {
        await walkNode(child, nodeMat, baseUrl, upAxis, depth + 1);
        if (cancel.cancelled) return;
      }
      if (leaves.length > beforeCount) return;
    }

    if (isGltf) {
      const next = resolveGoogleTileUrl(baseUrl, uri, apiKey, sessionToken);
      sessionToken = next.session;
      leaves.push({
        url: next.url,
        tileWorldMatrix: Array.from(nodeMat),
        gltfUpAxis: upAxis,
        distanceM: dist,
        geometricError: geomErr,
      });
    }
  }

  opts.onProgress?.("Locating high-resolution 3D street tiles…");
  await walkNode(rootJson.root, IDENTITY_MAT4, rootUrl, rootJson.asset?.gltfUpAxis ?? "Y", 0);
  if (cancel.cancelled) throw Error("Cancelled");
  if (!leaves.length) {
    throw Error("No Google Photorealistic 3D Tiles were found at this address (coverage may not include 3D photogrammetry here yet).");
  }

  // Prioritize closest, highest-detail tiles around the lot first.
  leaves.sort((a, b) => a.distanceM - b.distanceM || a.geometricError - b.geometricError);
  const selected = leaves.slice(0, maxTiles);

  const uniforms: DemolitionCutoutUniforms = {
    uXrayCutEnabled: { value: 1 },
    uXrayCutHalfSize: { value: new T.Vector2(opts.padWidthM * 0.5, opts.padDepthM * 0.5) },
    uXrayCutFloorY: { value: -2.5 },
    uXrayOuterRadius: { value: radiusM },
    uXrayCutInvMatrix: { value: new T.Matrix4() },
  };

  const rootGroup = new T.Group();
  rootGroup.name = "Google Photorealistic 3D Tiles · display only";
  const tilePivot = new T.Group();
  rootGroup.add(tilePivot);

  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/");
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);

  const attributionSet = new Set<string>();
  let loadedCount = 0;

  opts.onProgress?.(`Streaming ${selected.length} Google 3D photogrammetry tiles…`);

  // Fetch and parse in bounded batches of 6 so UI stays responsive.
  for (let i = 0; i < selected.length; i += 6) {
    if (cancel.cancelled) break;
    const batch = selected.slice(i, i + 6);
    await Promise.all(
      batch.map(async (leaf) => {
        try {
          const res = await fetch(leaf.url);
          if (!res.ok || cancel.cancelled) return;
          const buf = await res.arrayBuffer();
          if (cancel.cancelled) return;
          const gltf = await loader.parseAsync(buf, "");
          if (cancel.cancelled) return;

          const copyright = gltf.asset?.copyright;
          if (typeof copyright === "string" && copyright.trim()) {
            for (const part of copyright.split(";")) {
              const trimmed = part.trim();
              if (trimmed) attributionSet.add(trimmed);
            }
          }

          // Compute exact double-precision glTF -> Local ENU matrix so vertices have zero Earth-radius jitter!
          let combined = leaf.tileWorldMatrix;
          const rtc = (gltf.parser?.json as { extensions?: { CESIUM_RTC?: { center?: number[] } } } | undefined)
            ?.extensions?.CESIUM_RTC?.center;
          if (Array.isArray(rtc) && rtc.length === 3) {
            const rtcMat: number[] = [
              1, 0, 0, 0,
              0, 1, 0, 0,
              0, 0, 1, 0,
              rtc[0]!, rtc[1]!, rtc[2]!, 1,
            ];
            combined = mulMat4f64(combined, rtcMat);
          }
          if (leaf.gltfUpAxis === "Y") {
            combined = mulMat4f64(combined, GLTF_YUP_TO_ZUP_F64);
          }
          const localMatF64 = mulMat4f64(ecefToLocalF64, combined);

          const tileScene = gltf.scene;
          const m4 = new T.Matrix4().fromArray(localMatF64);
          tileScene.matrixAutoUpdate = false;
          tileScene.matrix.copy(m4);
          tileScene.updateMatrixWorld(true);

          tileScene.traverse((obj) => {
            if ((obj as T.Mesh).isMesh) {
              const mesh = obj as T.Mesh;
              mesh.receiveShadow = true;
              mesh.castShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of mats) {
                if (mat) applyDemolitionCutoutShader(mat, uniforms);
              }
            }
          });
          tilePivot.add(tileScene);
          loadedCount += 1;
        } catch {
          // Individual tile failure never crashes the whole street scene.
        }
      }),
    );
    opts.onProgress?.(`Loaded ${loadedCount} / ${selected.length} Google 3D tiles…`);
  }

  draco.dispose();
  if (cancel.cancelled || loadedCount === 0) {
    disposeGroupDeep(rootGroup);
    if (cancel.cancelled) throw Error("Cancelled");
    throw Error("Google 3D Tiles could not be decoded for this location.");
  }

  // Calibrate street ground height before disabling raycasting so the 3D scene never blocks model picking!
  const measuredGroundY = estimateLocalGroundY(tilePivot, opts.padWidthM, opts.padDepthM);
  tilePivot.position.y = -measuredGroundY;
  rootGroup.traverse((obj) => {
    if ((obj as T.Mesh).isMesh) {
      obj.raycast = () => {};
    }
  });

  const attributions = Array.from(attributionSet);
  const padMatrix = new T.Matrix4();
  const padPos = new T.Vector3();
  const padQuat = new T.Quaternion();
  const padScale = new T.Vector3(1, 1, 1);
  const yAxis = new T.Vector3(0, 1, 0);

  return {
    group: rootGroup,
    tileCount: loadedCount,
    attributions,
    measuredGroundY,
    updateCutout({ enabled, padWidthM, padDepthM, outerRadiusM, rotationDeg, originX, originY, originZ, elevationOffsetM }) {
      const rotRad = T.MathUtils.degToRad(-rotationDeg);
      rootGroup.position.set(originX, originY + elevationOffsetM, originZ);
      rootGroup.rotation.y = rotRad;
      uniforms.uXrayCutEnabled.value = enabled ? 1 : 0;
      uniforms.uXrayCutHalfSize.value.set(padWidthM * 0.5, padDepthM * 0.5);
      uniforms.uXrayCutFloorY.value = -3.0;
      uniforms.uXrayOuterRadius.value = Math.max(40, Math.min(160, outerRadiusM));
      padPos.set(originX, originY, originZ);
      padQuat.setFromAxisAngle(yAxis, rotRad);
      padMatrix.compose(padPos, padQuat, padScale);
      uniforms.uXrayCutInvMatrix.value.copy(padMatrix).invert();
    },
    dispose() {
      disposeGroupDeep(rootGroup);
    },
  };
}

function disposeGroupDeep(root: T.Object3D): void {
  root.removeFromParent();
  root.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as T.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        m.dispose();
      }
    }
  });
}
