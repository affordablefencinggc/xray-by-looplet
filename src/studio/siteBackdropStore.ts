import { z } from "zod";
import { storageWriteFailure } from "../lib/storageFailure.ts";
import { readFeatures } from "./siteMeasurements.ts";

export const SITE_BACKDROP_DB = "xray-site-backdrops-v1";
const store = "backdrops";
const maxPhotoBytes = 24 * 1024 * 1024;
const extent = z.number().finite().min(-10_000_001).max(10_000_001);
const size = z.number().finite().positive();
const box = z.object({
  kind: z.enum(["post", "rail", "panel", "paving", "wall", "cap"]),
  x: extent, y: extent, z: size.max(1_000_000),
  length: size.max(30_000_000), width: size.max(20_000_000), height: size.max(1_000_000),
  angle: z.number().finite().min(-Math.PI).max(Math.PI),
}).strict().refine(b => b.z >= b.height / 2 && b.z + b.height / 2 <= 1_000_000.000001);
const boxes = z.array(box).max(8192);
export function validSiteBoxes(value: unknown): value is SiteBox[] {
  return Array.isArray(value) && value.length <= 8192 && boxes.safeParse(value).success;
}
const neighbourFootprint = z.object({
  points: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3).max(64),
  heightM: z.number().finite().min(2).max(120),
}).strict();
const alignmentPointSchema = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
}).strict();
const photoMatchSchema = z.object({
  shadowOpacity: z.number().finite().min(0).max(1),
  opacity: z.number().finite().min(0).max(1).optional(),
  horizonY: z.number().finite().min(0).max(1).optional(),
  leftCorner: alignmentPointSchema.optional(),
  rightCorner: alignmentPointSchema.optional(),
  maskOldHouse: z.boolean(),
  maskX: z.number().finite().min(0).max(1),
  maskY: z.number().finite().min(0).max(1),
  maskW: z.number().finite().min(0.05).max(1),
  maskH: z.number().finite().min(0.05).max(1),
  maskTone: z.enum(["sky", "foliage", "turf"]),
}).strict();
export type PhotoMatchAlignmentPoint = z.infer<typeof alignmentPointSchema>;
export type PhotoMatchState = z.infer<typeof photoMatchSchema>;
export const DEFAULT_PHOTO_MATCH: PhotoMatchState = {
  shadowOpacity: 0.42,
  opacity: 0.85,
  horizonY: 0.48,
  leftCorner: { x: 0.22, y: 0.68 },
  rightCorner: { x: 0.78, y: 0.68 },
  maskOldHouse: false,
  maskX: 0.25,
  maskY: 0.28,
  maskW: 0.5,
  maskH: 0.36,
  maskTone: "sky",
};

/** Derives camera horizon tilt (-20..20°), bearing offset (0..360°), and baseline roll from 3-point Photo Match handles. */
export function computePhotoMatchAlignment(
  pm: Pick<PhotoMatchState, "horizonY" | "leftCorner" | "rightCorner">,
): { horizonDeg: number; yawDeg: number; baselineRollDeg: number; cornerSpan: number } {
  const horizonY = pm.horizonY ?? DEFAULT_PHOTO_MATCH.horizonY!;
  const left = pm.leftCorner ?? DEFAULT_PHOTO_MATCH.leftCorner!;
  const right = pm.rightCorner ?? DEFAULT_PHOTO_MATCH.rightCorner!;
  const horizonDeg = Math.max(-20, Math.min(20, Math.round((0.5 - horizonY) * 40 * 10) / 10));
  const midX = (left.x + right.x) * 0.5;
  const rawYaw = ((midX - 0.5) * 120) % 360;
  const yawDeg = Math.round(((rawYaw + 360) % 360) * 10) / 10;
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const baselineRollDeg =
    Math.abs(dx) > 1e-4 ? Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10 : 0;
  const cornerSpan = Math.round(Math.hypot(dx, dy) * 1000) / 1000;
  return { horizonDeg, yawDeg, baselineRollDeg, cornerSpan };
}
const boundarySideSchema = z.object({
  label: z.string().min(1).max(8),
  lengthM: z.number().finite().min(0).max(5000),
  startElevM: z.number().finite().min(-500).max(5000),
  endElevM: z.number().finite().min(-500).max(5000),
  fallM: z.number().finite().min(0).max(5000),
  maxSlopeDeg: z.number().finite().min(0).max(90),
  gradeClass: z.enum(["flat", "raked", "steep"]),
  panels235: z.number().int().min(0).max(5000),
  facesStreet: z.boolean(),
}).strict();
const parcelElevationSchema = z.object({
  lotPlan: z.string().max(64).optional(),
  registeredAreaM2: z.number().finite().positive().max(10_000_000).optional(),
  parcelSource: z.string().max(240).optional(),
  elevationSource: z.string().max(240),
  boundaryLocalM: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3).max(64),
  cornerElevationsM: z.array(z.number().finite().min(-500).max(5000)).min(3).max(64),
  sides: z.array(boundarySideSchema).max(64),
  gridSize: z.number().int().min(5).max(17),
  gridHalfSpanM: z.number().finite().min(10).max(250),
  gridElevationsM: z.array(z.number().finite().min(-500).max(5000)).min(25).max(289),
  originElevationM: z.number().finite().min(-500).max(5000),
  minElevationM: z.number().finite().min(-500).max(5000),
  maxElevationM: z.number().finite().min(-500).max(5000),
  verticalExaggeration: z.number().finite().min(0.5).max(4).optional(),
  showContours: z.boolean().optional(),
  showElevationColors: z.boolean().optional(),
  showBoundaryOverlay: z.boolean().optional(),
}).strict();
const mapSiteSchema = z.object({
  address: z.string().max(300),
  lat: z.number().finite().min(-85).max(85),
  lng: z.number().finite().min(-180).max(180),
  zoom: z.number().int().min(15).max(20),
  rotationDeg: z.number().finite().min(-180).max(180),
  clearOldHouse: z.boolean(),
  padWidthM: z.number().finite().min(4).max(120),
  padDepthM: z.number().finite().min(4).max(120),
  padFinish: z.enum(["turf", "earth", "concrete"]),
  showNeighbours: z.boolean(),
  neighbours: z.array(neighbourFootprint).max(120),
  engine: z.enum(["google-3d-tiles", "street-3d"]).optional(),
  tileRadiusM: z.number().finite().min(40).max(150).optional(),
  maxTiles: z.number().int().min(4).max(18).optional(),
  elevationOffsetM: z.number().finite().min(-25).max(25).optional(),
  parcelElevation: parcelElevationSchema.optional(),
}).strict();
const backdrop = z.object({
  photo: z.instanceof(Blob).refine(v => v.size > 0 && v.size <= maxPhotoBytes).nullable(), name: z.string().max(512),
  yaw: z.number().min(0).max(360), horizon: z.number().min(-20).max(20),
  light: z.enum(["day", "dusk", "night"]), enabled: z.boolean(),
  boxes,
  measurements: z.string().max(65536).refine(text => {
    if (!text) return true;
    if (text.length > 65536) return false;
    try { readFeatures(text); return true; } catch { return false; }
  }),
  mode: z.enum(["panorama", "photo-match", "address-map"]).optional(),
  photoMatch: photoMatchSchema.optional(),
  mapSite: mapSiteSchema.optional(),
}).strict();
export type SiteBox = z.infer<typeof box>;
export type SiteBackdrop = z.infer<typeof backdrop>;
const record = z.object({
  projectId: z.string(), value: backdrop, sha256: z.string().regex(/^[0-9a-f]{64}$/),
}).strict();
const prepared = new WeakSet<Blob>();
const invalid = "Choose a valid JPEG, PNG or WebP panorama.";
const ratio = "Use a 2:1 equirectangular panorama up to 8192 × 4096 pixels.";

/** Preflight before allocating decoded pixels. The decoder is authoritative and must
 * agree with the header after allowing for a portrait EXIF orientation. */
function imageDimensions(view: DataView, mime: string): [number, number] {
  const n = view.byteLength;
  const tag = (i: number, text: string) => i + text.length <= n &&
    [...text].every((c, j) => view.getUint8(i + j) === c.charCodeAt(0));
  if ((!mime || mime === "image/png") && n >= 33 && tag(0, "\x89PNG\r\n\x1a\n") &&
      view.getUint32(8) === 13 && tag(12, "IHDR")) {
    return [view.getUint32(16), view.getUint32(20)];
  }
  if ((!mime || mime === "image/jpeg") && n >= 12 && view.getUint16(0) === 0xffd8) {
    let p = 2;
    while (p + 4 <= n && view.getUint8(p) === 0xff) {
      while (p < n && view.getUint8(p) === 0xff) p++;
      if (p + 3 > n) break;
      const marker = view.getUint8(p++), length = view.getUint16(p);
      if (length < 2 || p + length > n || marker === 0xda) break;
      if (marker >= 0xc0 && marker <= 0xc3 && length >= 8)
        return [view.getUint16(p + 5), view.getUint16(p + 3)];
      p += length;
    }
  }
  if ((!mime || mime === "image/webp") && n >= 25 && tag(0, "RIFF") && tag(8, "WEBP") && view.getUint32(4, true) === n - 8) {
    let canvas: number[] | undefined;
    for (let p = 12; p + 8 <= n;) {
      const length = view.getUint32(p + 4, true), data = p + 8;
      if (data + length > n) break;
      let frame: [number, number] | undefined;
      if (tag(p, "VP8X") && length === 10) {
        if (view.getUint8(data) & 2) throw Error("Choose a still panorama rather than an animation.");
        const dim = (i: number) => 1 + view.getUint16(i, true) + 65536 * view.getUint8(i + 2);
        canvas = [dim(data + 4), dim(data + 7)];
      } else if (tag(p, "VP8L") && length >= 5) {
        const bits = view.getUint32(data + 1, true);
        frame = [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1];
      } else if (tag(p, "VP8 ") && length >= 10) {
        frame = [view.getUint16(data + 6, true) & 16383, view.getUint16(data + 8, true) & 16383];
      }
      if (frame) {
        if (canvas && (canvas[0] !== frame[0] || canvas[1] !== frame[1])) throw Error(invalid);
        return frame;
      }
      p = data + length + (length % 2);
    }
  }
  throw Error(invalid);
}

async function decode(photo: Blob, limit: number, requirePanorama = true): Promise<ImageBitmap> {
  if (!(photo instanceof Blob) || photo.size === 0 || photo.size > maxPhotoBytes)
    throw Error("Choose a panorama up to 24 MiB.");
  const [w, h] = imageDimensions(new DataView(await photo.arrayBuffer()), photo.type);
  const width = Math.max(w, h);
  if (!width || width > limit) throw Error(requirePanorama ? ratio : "Choose an image up to 4096 pixels wide.");
  if (requirePanorama && width !== 2 * Math.min(w, h)) throw Error(ratio);
  if (typeof createImageBitmap !== "function") throw Error("Image decoding is unavailable on this device.");
  const bitmap = await createImageBitmap(photo).catch(() => { throw Error(invalid); });
  if (requirePanorama && (bitmap.width !== width || bitmap.height * 2 !== width)) {
    bitmap.close();
    throw Error(ratio);
  }
  return bitmap;
}

/** Re-encode locally to strip camera metadata, limit GPU allocation and freeze a single frame. */
async function normalise(photo: Blob, requirePanorama = true): Promise<Blob> {
  const image = await decode(photo, 8192, requirePanorama);
  let canvas: HTMLCanvasElement | undefined;
  try {
    canvas = document.createElement("canvas");
    if (requirePanorama) {
      canvas.width = Math.min(4096, image.width);
      canvas.height = canvas.width / 2;
    } else {
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error("Photo processing is unavailable on this device.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = await new Promise<Blob | null>(resolve => canvas!.toBlob(resolve, "image/jpeg", .92));
    if (!encoded?.size || encoded.size > maxPhotoBytes || encoded.type !== "image/jpeg")
      throw Error("Could not prepare this photo. Try a smaller image.");
    prepared.add(encoded);
    return encoded;
  } finally {
    image.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function prepareSitePhoto(file: File): Promise<Blob> {
  return normalise(file, true);
}

/** Prepares any standard iPhone, camera, or drone street photo (any aspect ratio) for Photo Match mode. */
export async function prepareSitePhotoMatch(file: File): Promise<Blob> {
  return normalise(file, false);
}

/** Marks a locally generated satellite map Blob as already normalised so saving does not re-encode it. */
export function markPreparedSiteBlob(blob: Blob): Blob {
  prepared.add(blob);
  return blob;
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(Error("Device backdrop storage is unavailable."));
    const open = indexedDB.open(SITE_BACKDROP_DB, 1);
    let blocked = false;
    open.onupgradeneeded = () => open.result.createObjectStore(store);
    open.onblocked = () => { blocked = true; reject(Error("Close other X-Ray windows and try backdrop storage again.")); };
    open.onerror = () => reject(open.error ?? Error("Could not open device backdrop storage."));
    open.onsuccess = () => {
      if (blocked) return open.result.close();
      open.result.onversionchange = () => open.result.close();
      resolve(open.result);
    };
  });
}

/** Complete the transaction, including any late quota failure, before confirming Apply. */
async function access(projectId: string, row?: z.infer<typeof record> | null): Promise<unknown> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, row === undefined ? "readonly" : "readwrite");
      const target = tx.objectStore(store);
      const request = row === undefined ? target.get(projectId) : row === null ? target.delete(projectId) : target.put(row, projectId);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? Error("Backdrop storage was interrupted."));
    });
  } finally { db.close(); }
}

function scope(id: string) {
  if (typeof id !== "string" || !id.trim() || id.length > 200) throw Error("Choose a project before working with a backdrop.");
}

async function checksum(projectId: string, value: SiteBackdrop) {
  const { photo, ...details } = value;
  const bytes = new Blob([JSON.stringify([projectId, details, photo?.type ?? null]), photo ?? ""]);
  const hash = await crypto.subtle.digest("SHA-256", await bytes.arrayBuffer());
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

// Serialize operations per project so an earlier slow photo conversion cannot undo a later removal.
const pending = new Map<string, Promise<unknown>>();
function ordered<T>(id: string, action: () => Promise<T>): Promise<T> {
  const work = (pending.get(id) ?? Promise.resolve()).then(action, action);
  pending.set(id, work);
  return work.finally(() => { if (pending.get(id) === work) pending.delete(id); });
}

export async function readSiteBackdrop(jobId: string): Promise<SiteBackdrop | null> {
  scope(jobId);
  return ordered(jobId, async () => {
    const raw = await access(jobId);
    if (raw === undefined) return null;
    const row = record.safeParse(raw);
    if (!row.success || row.data.projectId !== jobId || await checksum(jobId, row.data.value) !== row.data.sha256)
      throw Error("The saved backdrop is damaged or belongs to another project. Its stored copy was preserved.");
    const { photo, mode } = row.data.value;
    if (photo) {
      const requirePanorama = !mode || mode === "panorama";
      (await decode(photo, 4096, requirePanorama)).close();
      prepared.add(photo);
    }
    return row.data.value;
  });
}

export async function saveSiteBackdrop(jobId: string, value: SiteBackdrop | null): Promise<void> {
  scope(jobId);
  const input = backdrop.nullable().safeParse(value);
  if (!input.success) throw Error("Check the backdrop settings, measurement data and box dimensions before applying.");
  const snapshot = input.data;
  return ordered(jobId, async () => {
    const requirePanorama = !snapshot?.mode || snapshot.mode === "panorama";
    if (snapshot?.photo && !prepared.has(snapshot.photo)) snapshot.photo = await normalise(snapshot.photo, requirePanorama);
    const row = snapshot && { projectId: jobId, value: snapshot, sha256: await checksum(jobId, snapshot) };
    try { await access(jobId, row); }
    catch (error) { throw Error(storageWriteFailure("The site backdrop", error)); }
  });
}

export type SerializedSiteBackdropConfig = Omit<SiteBackdrop, "photo"> & { photo: null };

/** Serializes SiteBackdrop settings (including Photo Match 3-point alignment & opacity) for JSON backup round-trip. */
export function serializeSiteBackdropConfig(value: SiteBackdrop): string {
  const validated = backdrop.parse({ ...value, photo: null });
  return JSON.stringify(validated);
}

/** Parses and validates a JSON-serialized SiteBackdrop configuration (Photo Match alignment, opacity, mapSite, boxes). */
export function parseSiteBackdropConfig(raw: string): SerializedSiteBackdropConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("The site backdrop configuration is not valid JSON.");
  }
  const result = backdrop.safeParse(parsed);
  if (!result.success || result.data.photo !== null) {
    throw Error("The site backdrop configuration failed validation.");
  }
  return result.data as SerializedSiteBackdropConfig;
}
