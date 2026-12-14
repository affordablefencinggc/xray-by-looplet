/** Public Affordable Fencing Gold Coast / Looplet "Check Your Block" boundary & slope elevation tool. */
export const CHECK_YOUR_BLOCK_URL = "https://affordablefencinggoldcoast.com.au/check-your-block/";

const QLD_SERVICE = "https://spatial-gis.information.qld.gov.au/arcgis/rest/services";
export const QLD_ADDRESS_ENDPOINT = `${QLD_SERVICE}/PlanningCadastre/LandParcelPropertyFramework/MapServer/0/query`;
export const QLD_CADASTRE_ENDPOINT = `${QLD_SERVICE}/PlanningCadastre/LandParcelPropertyFramework/MapServer/4/query`;
export const QLD_ROADS_ENDPOINT = `${QLD_SERVICE}/Transportation/RoadsAndTracks/MapServer/10/query`;
export const QLD_DEM_SAMPLES_ENDPOINT =
  "https://spatial-img.information.qld.gov.au/arcgis/rest/services/Elevation/QldDem/ImageServer/getSamples";
export const NSW_DEM_SAMPLES_ENDPOINT =
  "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_5M_Elevation/ImageServer/getSamples";
export const AWS_TERRARIUM_TILE_BASE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
export const DEM_CACHE_DB = "xray-dem-cache";
const DEM_CACHE_STORE_PARCELS = "parcels";
const DEM_CACHE_STORE_TILES = "tiles";
const DEM_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type BoundaryGradeClass = "flat" | "raked" | "steep";

export type SiteBoundarySide = {
  /** Letter badge matching Check Your Block ("A", "B", "C", ...). */
  label: string;
  /** Horizontal run length along the surveyed boundary in metres. */
  lengthM: number;
  /** Ground elevation at start corner (m AHD). */
  startElevM: number;
  /** Ground elevation at end corner (m AHD). */
  endElevM: number;
  /** Absolute end-to-end elevation change in metres. */
  fallM: number;
  /** Maximum local slope angle along the boundary in degrees. */
  maxSlopeDeg: number;
  /** Colorbond slope verdict matching Check Your Block: <=2.5 deg flat, <=8 deg raked, >8 deg steep. */
  gradeClass: BoundaryGradeClass;
  /** Estimated 2.35 m Colorbond fence panel count along this side. */
  panels235: number;
  /** True if this boundary abuts the street frontage. */
  facesStreet: boolean;
};

export type SiteParcelElevationData = {
  lotPlan?: string;
  registeredAreaM2?: number;
  parcelSource?: string;
  elevationSource: string;
  /** Surveyed lot boundary ring in local [eastX, southZ] metres relative to site origin. */
  boundaryLocalM: [number, number][];
  /** Ground elevation (m AHD) at each boundaryLocalM corner. */
  cornerElevationsM: number[];
  /** Per-side boundary measurements and slope verdicts (A, B, C...). */
  sides: SiteBoundarySide[];
  /** Regular square elevation grid width/height covering [-gridHalfSpanM, +gridHalfSpanM]. */
  gridSize: number;
  /** Half-span of the regular elevation grid in metres from site origin. */
  gridHalfSpanM: number;
  /** Row-major ground elevations (m AHD), length === gridSize * gridSize. Row 0 = north (-gridHalfSpanM). */
  gridElevationsM: number[];
  /** Ground elevation (m AHD) at local origin (0, 0) where the X-Ray building sits. */
  originElevationM: number;
  minElevationM: number;
  maxElevationM: number;
  /** Vertical exaggeration factor for 3D terrain display (1 = Actual). */
  verticalExaggeration?: number;
  /** Show 1 m elevation contour lines draped across the 3D terrain. */
  showContours?: boolean;
  /** Tint the 3D terrain with hypsometric elevation colours (green -> tan -> amber). */
  showElevationColors?: boolean;
  /** Show colour-coded surveyed property boundary & corner AHD height badges. */
  showBoundaryOverlay?: boolean;
};

export type ParcelLookupResult = {
  lat: number;
  lng: number;
  address: string;
  lotPlan?: string;
  registeredAreaM2?: number;
  parcelSource: string;
  /** Closed-less polygon vertices as [lng, lat] WGS84 pairs. */
  ringLngLat: [number, number][];
  /** Index of the side facing the street (if detected via road centreline). */
  streetSideIndex: number | null;
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export type CachedParcelElevationRecord = {
  key: string;
  lat: number;
  lng: number;
  address: string;
  parcelElevation: SiteParcelElevationData;
  savedAt: number;
};

type CachedDemTileRecord = {
  key: string;
  rgb?: Uint8Array;
  elevationsM?: number[];
  sourceLabel?: string;
  savedAt: number;
};

function openDemCacheDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    const idb = globalThis.indexedDB;
    if (!idb) {
      resolve(null);
      return;
    }
    try {
      const req = idb.open(DEM_CACHE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DEM_CACHE_STORE_PARCELS)) {
          db.createObjectStore(DEM_CACHE_STORE_PARCELS);
        }
        if (!db.objectStoreNames.contains(DEM_CACHE_STORE_TILES)) {
          db.createObjectStore(DEM_CACHE_STORE_TILES);
        }
      };
      req.onblocked = () => resolve(null);
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
    } catch {
      resolve(null);
    }
  });
}

async function readDemStoreValue<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openDemCacheDb();
  if (!db) return null;
  try {
    return await new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        tx.oncomplete = () => resolve((req.result as T | undefined) ?? null);
        tx.onabort = () => resolve(null);
        tx.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } finally {
    db.close();
  }
}

async function writeDemStoreValue(storeName: string, key: string, value: unknown): Promise<void> {
  const db = await openDemCacheDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onabort = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } finally {
    db.close();
  }
}

export function makeParcelElevationCacheKey(opts: {
  address?: string;
  lat: number;
  lng: number;
  padWidthM: number;
  padDepthM: number;
  gridSize: number;
}): string {
  const addr = (opts.address ?? "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
  const latKey = Number.isFinite(opts.lat) ? opts.lat.toFixed(4) : "0";
  const lngKey = Number.isFinite(opts.lng) ? opts.lng.toFixed(4) : "0";
  return `parcel:${latKey},${lngKey}:${Math.round(opts.padWidthM)}x${Math.round(opts.padDepthM)}:${opts.gridSize}:${addr}`;
}

export async function readCachedParcelElevation(
  key: string,
  nowMs = Date.now(),
): Promise<CachedParcelElevationRecord | null> {
  const row = await readDemStoreValue<CachedParcelElevationRecord>(DEM_CACHE_STORE_PARCELS, key);
  if (!row || typeof row !== "object") return null;
  if (
    typeof row.savedAt !== "number" ||
    !Number.isFinite(row.savedAt) ||
    nowMs - row.savedAt > DEM_CACHE_TTL_MS
  ) {
    return null;
  }
  const pe = row.parcelElevation;
  if (
    !pe ||
    typeof pe !== "object" ||
    !Array.isArray(pe.gridElevationsM) ||
    !Array.isArray(pe.boundaryLocalM) ||
    !Array.isArray(pe.cornerElevationsM) ||
    typeof pe.gridSize !== "number" ||
    pe.gridElevationsM.length !== pe.gridSize * pe.gridSize
  ) {
    return null;
  }
  return row;
}

export async function writeCachedParcelElevation(
  record: CachedParcelElevationRecord,
): Promise<void> {
  await writeDemStoreValue(DEM_CACHE_STORE_PARCELS, record.key, record);
}

async function readCachedTerrariumTile(
  tileKey: string,
  nowMs = Date.now(),
): Promise<Uint8Array | null> {
  const row = await readDemStoreValue<CachedDemTileRecord>(DEM_CACHE_STORE_TILES, `tile:${tileKey}`);
  if (!row || typeof row.savedAt !== "number" || nowMs - row.savedAt > DEM_CACHE_TTL_MS) {
    return null;
  }
  if (row.rgb instanceof Uint8Array && row.rgb.length === 256 * 256 * 3) {
    return row.rgb;
  }
  return null;
}

async function writeCachedTerrariumTile(tileKey: string, rgb: Uint8Array): Promise<void> {
  await writeDemStoreValue(DEM_CACHE_STORE_TILES, `tile:${tileKey}`, {
    key: `tile:${tileKey}`,
    rgb,
    savedAt: Date.now(),
  } satisfies CachedDemTileRecord);
}

function makeArcGisSampleCacheKey(
  sourceTag: string,
  pointsLngLat: readonly [number, number][],
): string {
  const first = pointsLngLat[0] ?? [0, 0];
  const last = pointsLngLat[pointsLngLat.length - 1] ?? [0, 0];
  return `arcgis:${sourceTag}:${pointsLngLat.length}:${first[0].toFixed(5)},${first[1].toFixed(5)}:${last[0].toFixed(5)},${last[1].toFixed(5)}`;
}

async function readCachedArcGisSamples(
  cacheKey: string,
  expectedLength: number,
  nowMs = Date.now(),
): Promise<{ elevationsM: number[]; sourceLabel: string } | null> {
  const row = await readDemStoreValue<CachedDemTileRecord>(DEM_CACHE_STORE_TILES, cacheKey);
  if (
    !row ||
    typeof row.savedAt !== "number" ||
    nowMs - row.savedAt > DEM_CACHE_TTL_MS ||
    !Array.isArray(row.elevationsM) ||
    row.elevationsM.length !== expectedLength ||
    typeof row.sourceLabel !== "string" ||
    !row.elevationsM.every((v) => typeof v === "number" && Number.isFinite(v))
  ) {
    return null;
  }
  return { elevationsM: row.elevationsM, sourceLabel: row.sourceLabel };
}

async function writeCachedArcGisSamples(
  cacheKey: string,
  elevationsM: number[],
  sourceLabel: string,
): Promise<void> {
  await writeDemStoreValue(DEM_CACHE_STORE_TILES, cacheKey, {
    key: cacheKey,
    elevationsM,
    sourceLabel,
    savedAt: Date.now(),
  } satisfies CachedDemTileRecord);
}

/** Builds a safe read-only link to AFGC's Check Your Block 3D boundary & slope tool. */
export function buildCheckYourBlockUrl(address?: string | null): string {
  const clean = (address ?? "").trim();
  if (!clean) return CHECK_YOUR_BLOCK_URL;
  const u = new URL(CHECK_YOUR_BLOCK_URL);
  u.searchParams.set("address", clean);
  return u.toString();
}

/** True when (lat, lng) sits within the Queensland Spatial QldDem / DCDB extent. */
export function isInsideQldExtent(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lng >= 137.9 && lng <= 153.7 && lat >= -29.3 && lat <= -8.9;
}

/** True when (lat, lng) sits within the NSW 5m Elevation extent (south of the QLD/NSW border). */
export function isInsideNswExtent(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lng >= 141 && lng <= 154 && lat >= -37.6 && lat <= -28.17;
}

/** Classifies a boundary slope angle using the Check Your Block Colorbond thresholds. */
export function classifyBoundarySlope(slopeDeg: number): BoundaryGradeClass {
  if (!Number.isFinite(slopeDeg) || slopeDeg <= 2.5) return "flat";
  if (slopeDeg <= 8.0) return "raked";
  return "steep";
}

/** Converts a 0-based side index into A..Z, AA..AZ labels matching Check Your Block. */
export function sideIndexToLabel(index: number): string {
  const safe = Math.max(0, Math.floor(index));
  if (safe < 26) return String.fromCharCode(65 + safe);
  return `${String.fromCharCode(65 + Math.floor(safe / 26) - 1)}${String.fromCharCode(65 + (safe % 26))}`;
}

/**
 * Removes lone LiDAR spikes (> 0.8 m jump from the median of immediate neighbours)
 * identically to Check Your Block's despiking step, preserving true retaining-wall drops.
 */
export function despikeElevations(values: readonly number[], maxSpikeM = 0.8): number[] {
  const n = values.length;
  if (n < 3) return [...values];
  const out = [...values];
  for (let i = 1; i < n - 1; i++) {
    const windowVals: number[] = [];
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) {
      if (j !== i && Number.isFinite(values[j])) windowVals.push(values[j]!);
    }
    if (windowVals.length < 2) continue;
    windowVals.sort((a, b) => a - b);
    const median = windowVals[Math.floor(windowVals.length / 2)]!;
    if (Math.abs(values[i]! - median) > maxSpikeM) {
      out[i] = median;
    }
  }
  return out;
}

/** Converts local [eastX, southZ] metres relative to (originLat, originLng) back to WGS84 [lng, lat]. */
export function localMetresToLngLat(
  originLat: number,
  originLng: number,
  eastX: number,
  southZ: number,
): [number, number] {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.max(0.05, Math.cos((originLat * Math.PI) / 180));
  const lng = originLng + eastX / mPerDegLng;
  const lat = originLat - southZ / mPerDegLat;
  return [lng, lat];
}

function projectToLocalMetres(
  originLat: number,
  originLng: number,
  lat: number,
  lng: number,
): [number, number] {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.max(0.05, Math.cos((originLat * Math.PI) / 180));
  const x = (lng - originLng) * mPerDegLng;
  const z = -(lat - originLat) * mPerDegLat;
  return [Math.round(x * 100) / 100, Math.round(z * 100) / 100];
}

/** Computes polygon centroid in WGS84 [lng, lat]. */
export function computeRingCentroidLngLat(ring: readonly [number, number][]): [number, number] {
  if (!ring.length) return [0, 0];
  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of ring) {
    sumLng += lng;
    sumLat += lat;
  }
  return [sumLng / ring.length, sumLat / ring.length];
}

/**
 * Simplifies dense curved cadastre polygons (e.g. 30–60 chord vertices along road arcs)
 * by collapsing near-collinear vertices (< toleranceM perpendicular deviation) so 3D overlays
 * and side breakdowns stay crisp and fast while keeping every real house-lot corner intact.
 */
export function simplifyBoundaryLocalM(
  points: readonly [number, number][],
  toleranceM = 0.55,
  maxVertices = 16,
): [number, number][] {
  if (points.length <= 6) return [...points];
  let pts = [...points];
  let tol = toleranceM;
  for (let pass = 0; pass < 4; pass++) {
    const next: [number, number][] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n]!;
      const cur = pts[i]!;
      const after = pts[(i + 1) % n]!;
      const dx = after[0] - prev[0];
      const dy = after[1] - prev[1];
      const chord = Math.hypot(dx, dy);
      if (chord < 1e-4) continue;
      // Perpendicular distance from `cur` to chord (prev -> after)
      const perp = Math.abs((cur[0] - prev[0]) * dy - (cur[1] - prev[1]) * dx) / chord;
      const distPrev = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      if (perp >= tol || distPrev >= 25) {
        next.push(cur);
      }
    }
    if (next.length >= 3 && next.length < pts.length) {
      pts = next;
    }
    if (pts.length <= maxVertices) break;
    tol *= 1.8;
  }
  return pts.length >= 3 ? pts.slice(0, maxVertices) : [...points].slice(0, maxVertices);
}

/** Simplifies closing vertex duplication on GeoJSON/Esri rings and caps vertex count cleanly. */
export function normalizeEsriRing(rawRing: unknown): [number, number][] {
  if (!Array.isArray(rawRing) || rawRing.length < 3) return [];
  const pts: [number, number][] = [];
  for (const item of rawRing) {
    if (
      Array.isArray(item) &&
      item.length >= 2 &&
      typeof item[0] === "number" &&
      typeof item[1] === "number" &&
      Number.isFinite(item[0]) &&
      Number.isFinite(item[1])
    ) {
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(item[0] - prev[0], item[1] - prev[1]) > 1e-7) {
        pts.push([item[0], item[1]]);
      }
    }
  }
  if (pts.length >= 2) {
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-7) {
      pts.pop();
    }
  }
  return pts.length >= 3 ? pts.slice(0, 64) : [];
}

async function fetchTimed(
  fetcher: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs = 6500,
): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }> {
  const controller = new AbortController();
  const ext = init.signal;
  const onAbort = () => controller.abort();
  ext?.addEventListener("abort", onAbort, { once: true });
  if (ext?.aborted) controller.abort();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    ext?.removeEventListener("abort", onAbort);
  }
}

/**
 * Fetches official Queensland Government surveyed lot boundary, Lot/Plan, registered area,
 * and street-facing side directly from Queensland Spatial (zero API key, CORS-enabled).
 */
export async function lookupQldParcelBoundary(
  opts: { address?: string; lat?: number; lng?: number; signal?: AbortSignal },
  fetcher: FetchLike = (url, init) => fetch(url, init),
): Promise<ParcelLookupResult | null> {
  let lat = opts.lat;
  let lng = opts.lng;
  let resolvedAddress = (opts.address ?? "").trim();
  let lotPlan: string | undefined;

  // Step 1: If we have a numbered QLD street address, try the official QLD Address Register first
  // so we get the exact surveyed Lot/Plan and rooftop coordinate instead of an approximate geocoder pin.
  if (resolvedAddress && /^\d+[A-Z]?\s+/i.test(resolvedAddress)) {
    const clean = resolvedAddress
      .replace(/,/g, " ")
      .replace(/\b(QLD|QUEENSLAND|AUSTRALIA|\d{4})\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
    const safePrefix = clean.replace(/[%_']/g, "");
    if (safePrefix.length >= 6) {
      try {
        const params = new URLSearchParams({
          where: `UPPER(address) LIKE '${safePrefix}%'`,
          outFields: "lotplan,address,locality",
          returnGeometry: "true",
          outSR: "4326",
          resultRecordCount: "5",
          f: "json",
        });
        const res = await fetchTimed(fetcher, `${QLD_ADDRESS_ENDPOINT}?${params}`, {
          signal: opts.signal,
          credentials: "omit",
        });
        if (res.ok) {
          const data = (await res.json()) as {
            features?: Array<{
              attributes?: { lotplan?: string; address?: string };
              geometry?: { x?: number; y?: number };
            }>;
          };
          const hit = data.features?.find(
            (f) => typeof f.geometry?.x === "number" && typeof f.geometry?.y === "number",
          );
          if (hit?.geometry) {
            lng = hit.geometry.x!;
            lat = hit.geometry.y!;
            if (typeof hit.attributes?.lotplan === "string" && hit.attributes.lotplan.trim()) {
              lotPlan = hit.attributes.lotplan.trim();
            }
            if (typeof hit.attributes?.address === "string" && hit.attributes.address.trim()) {
              resolvedAddress = hit.attributes.address.trim();
            }
          }
        }
      } catch {
        // Fall through to spatial point-in-polygon lookup if address register didn't match spelling.
      }
    }
  }

  if (typeof lat !== "number" || typeof lng !== "number" || !isInsideQldExtent(lat, lng)) {
    return null;
  }

  // Step 2: Query QLD Cadastre (MapServer/4) by lotplan (exact) or point intersection.
  const cadastreParams = new URLSearchParams({
    f: "json",
    outSR: "4326",
    returnGeometry: "true",
    geometryPrecision: "8",
    outFields: "lotplan,lot_area,parcel_typ,locality",
  });
  if (lotPlan && /^[A-Z0-9]{3,20}$/i.test(lotPlan)) {
    cadastreParams.set("where", `lotplan='${lotPlan.toUpperCase()}'`);
  } else {
    cadastreParams.set("geometry", `${lng.toFixed(7)},${lat.toFixed(7)}`);
    cadastreParams.set("geometryType", "esriGeometryPoint");
    cadastreParams.set("inSR", "4326");
    cadastreParams.set("spatialRel", "esriSpatialRelIntersects");
  }

  const cadRes = await fetchTimed(fetcher, `${QLD_CADASTRE_ENDPOINT}?${cadastreParams}`, {
    signal: opts.signal,
    credentials: "omit",
  });
  if (!cadRes.ok) return null;
  const cadData = (await cadRes.json()) as {
    features?: Array<{
      attributes?: { lotplan?: string; lot_area?: number; parcel_typ?: string; locality?: string };
      geometry?: { rings?: unknown[] };
    }>;
  };
  const features = (cadData.features ?? []).filter((f) => {
    const t = String(f.attributes?.parcel_typ ?? "").toLowerCase();
    return !t.includes("road") && Array.isArray(f.geometry?.rings) && f.geometry!.rings!.length > 0;
  });
  if (!features.length) return null;

  // Prefer the real freehold/lot parcel (skip tiny easement slivers < 50 m² when larger lot exists).
  const sorted = [...features].sort((a, b) => {
    const aa = Number(a.attributes?.lot_area ?? 0);
    const ba = Number(b.attributes?.lot_area ?? 0);
    const aOk = aa >= 50 ? 1 : 0;
    const bOk = ba >= 50 ? 1 : 0;
    if (aOk !== bOk) return bOk - aOk;
    return aa - ba;
  });
  const chosen = sorted[0]!;
  const ringLngLat = normalizeEsriRing(chosen.geometry?.rings?.[0]);
  if (ringLngLat.length < 3) return null;

  const [cLng, cLat] = computeRingCentroidLngLat(ringLngLat);
  const resolvedLotPlan =
    typeof chosen.attributes?.lotplan === "string" && chosen.attributes.lotplan.trim()
      ? chosen.attributes.lotplan.trim()
      : lotPlan;
  const regArea = Number(chosen.attributes?.lot_area);

  // Step 3 (best-effort): Identify street frontage side via QLD Roads centreline proximity.
  let streetSideIndex: number | null = null;
  try {
    const roadParams = new URLSearchParams({
      f: "json",
      geometry: `${cLng.toFixed(6)},${cLat.toFixed(6)}`,
      geometryType: "esriGeometryPoint",
      inSR: "4326",
      distance: "90",
      units: "esriSRUnit_Meter",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "road_name_full",
      returnGeometry: "true",
      outSR: "4326",
      resultRecordCount: "6",
    });
    const roadRes = await fetchTimed(fetcher, `${QLD_ROADS_ENDPOINT}?${roadParams}`, {
      signal: opts.signal,
      credentials: "omit",
    }, 4000);
    if (roadRes.ok) {
      const roadData = (await roadRes.json()) as {
        features?: Array<{ geometry?: { paths?: number[][][] } }>;
      };
      const roadSegs: Array<[[number, number], [number, number]]> = [];
      for (const rf of roadData.features ?? []) {
        for (const path of rf.geometry?.paths ?? []) {
          for (let k = 0; k < path.length - 1; k++) {
            const p0 = path[k];
            const p1 = path[k + 1];
            if (
              Array.isArray(p0) &&
              Array.isArray(p1) &&
              typeof p0[0] === "number" &&
              typeof p0[1] === "number" &&
              typeof p1[0] === "number" &&
              typeof p1[1] === "number"
            ) {
              roadSegs.push([[p0[0], p0[1]], [p1[0], p1[1]]]);
            }
          }
        }
      }
      if (roadSegs.length > 0) {
        const distToSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
          const dx = bx - ax;
          const dy = by - ay;
          const lenSq = dx * dx + dy * dy;
          const t = lenSq > 1e-16 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
          return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
        };
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < ringLngLat.length; i++) {
          const a = ringLngLat[i]!;
          const b = ringLngLat[(i + 1) % ringLngLat.length]!;
          const midLng = (a[0] + b[0]) * 0.5;
          const midLat = (a[1] + b[1]) * 0.5;
          for (const [r0, r1] of roadSegs) {
            const d = distToSeg(midLng, midLat, r0[0], r0[1], r1[0], r1[1]);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
        }
        streetSideIndex = bestIdx;
      }
    }
  } catch {
    // Street-side hint is optional.
  }

  return {
    lat: cLat,
    lng: cLng,
    address: resolvedAddress || `${resolvedLotPlan ?? "QLD Lot"}`,
    lotPlan: resolvedLotPlan,
    registeredAreaM2: Number.isFinite(regArea) && regArea > 0 ? Math.round(regArea) : undefined,
    parcelSource: "Queensland Government cadastre (DCDB)",
    ringLngLat,
    streetSideIndex,
  };
}

/**
 * Batched JSON elevation sampling against ArcGIS ImageServer /getSamples
 * (used for QLD 1 m LiDAR QldDem and NSW 5 m DEM — zero API key, zero WASM dependency).
 */
export async function fetchArcGisElevationSamples(
  endpoint: string,
  pointsLngLat: readonly [number, number][],
  opts: { method?: "POST" | "GET"; batchSize?: number; timeoutMs?: number; signal?: AbortSignal } = {},
  fetcher: FetchLike = (url, init) => fetch(url, init),
): Promise<number[]> {
  if (!pointsLngLat.length) return [];
  const batchSize = opts.batchSize ?? 40;
  const method = opts.method ?? "POST";
  const timeoutMs = opts.timeoutMs ?? 10000;
  const out = new Array<number>(pointsLngLat.length);

  const batches: Array<{ start: number; batch: readonly [number, number][] }> = [];
  for (let start = 0; start < pointsLngLat.length; start += batchSize) {
    batches.push({ start, batch: pointsLngLat.slice(start, start + batchSize) });
  }
  await Promise.all(
    batches.map(async ({ start, batch }) => {
      const params = new URLSearchParams({
        f: "json",
        geometryType: "esriGeometryMultipoint",
        geometry: JSON.stringify({ points: batch, spatialReference: { wkid: 4326 } }),
        returnFirstValueOnly: "true",
        interpolation: "RSP_BilinearInterpolation",
        outFields: "",
      });
      const controller = new AbortController();
      const onAbort = () => controller.abort();
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res =
          method === "POST"
            ? await fetcher(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: params.toString(),
                credentials: "omit",
                signal: controller.signal,
              })
            : await fetcher(`${endpoint}?${params.toString()}`, {
                credentials: "omit",
                signal: controller.signal,
              });
        if (!res.ok) throw Error(`Elevation endpoint returned HTTP ${res.status}.`);
        const data = (await res.json()) as {
          error?: { message?: string };
          samples?: Array<{ locationId?: number; value?: number | string }>;
        };
        if (!data || data.error || !Array.isArray(data.samples) || data.samples.length !== batch.length) {
          throw Error("Incomplete elevation coverage from government DEM.");
        }
        for (const s of data.samples) {
          const idx = typeof s.locationId === "number" ? s.locationId : -1;
          const val = typeof s.value === "number" ? s.value : Number(s.value);
          if (idx < 0 || idx >= batch.length || !Number.isFinite(val) || val < -500 || val > 5000) {
            throw Error("Invalid ground height sample in government DEM.");
          }
          out[start + idx] = Math.round(val * 1000) / 1000;
        }
      } finally {
        clearTimeout(timer);
        opts.signal?.removeEventListener("abort", onAbort);
      }
    }),
  );
  return out;
}

/** Decodes Terrarium RGB pixel into metres above sea level (Mapzen / AWS Open Data formula). */
export function decodeTerrariumRgb(r: number, g: number, b: number): number {
  return Math.round((r * 256 + g + b / 256 - 32768) * 100) / 100;
}

/**
 * Fallback Australia-wide & global DEM elevation sampler using AWS Open Data Terrarium PNG tiles
 * (CORS `*`, decoded via HTML Canvas with zero external libraries).
 */
export async function fetchAwsTerrariumElevations(
  pointsLngLat: readonly [number, number][],
  zoom = 15,
): Promise<number[]> {
  if (!pointsLngLat.length) return [];
  const n = 2 ** zoom;
  type TileJob = { z: number; x: number; y: number; items: Array<{ index: number; px: number; py: number }> };
  const byTile = new Map<string, TileJob>();
  pointsLngLat.forEach(([lng, lat], index) => {
    const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
    const latRad = (clampedLat * Math.PI) / 180;
    const fx = ((lng + 180) / 360) * n;
    const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const tx = Math.floor(fx);
    const ty = Math.floor(fy);
    const px = Math.max(0, Math.min(255, Math.floor((fx - tx) * 256)));
    const py = Math.max(0, Math.min(255, Math.floor((fy - ty) * 256)));
    const key = `${zoom}/${tx}/${ty}`;
    if (!byTile.has(key)) byTile.set(key, { z: zoom, x: tx, y: ty, items: [] });
    byTile.get(key)!.items.push({ index, px, py });
  });

  const out = new Array<number>(pointsLngLat.length);
  for (const [tileKey, job] of byTile.entries()) {
    const cachedRgb = await readCachedTerrariumTile(tileKey);
    if (cachedRgb) {
      for (const item of job.items) {
        const off = (item.py * 256 + item.px) * 3;
        out[item.index] = decodeTerrariumRgb(cachedRgb[off]!, cachedRgb[off + 1]!, cachedRgb[off + 2]!);
      }
      continue;
    }
    if (typeof document === "undefined" || typeof Image === "undefined") {
      throw Error("Terrarium tile decoding requires a browser canvas.");
    }
    const url = `${AWS_TERRARIUM_TILE_BASE}/${job.z}/${job.x}/${job.y}.png`;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(Error("Open terrain tile unavailable."));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas 2D unavailable.");
    ctx.drawImage(img, 0, 0, 256, 256);
    const pixels = ctx.getImageData(0, 0, 256, 256).data;
    const rgb = new Uint8Array(256 * 256 * 3);
    for (let p = 0, q = 0; p < pixels.length; p += 4, q += 3) {
      rgb[q] = pixels[p]!;
      rgb[q + 1] = pixels[p + 1]!;
      rgb[q + 2] = pixels[p + 2]!;
    }
    void writeCachedTerrariumTile(tileKey, rgb);
    for (const item of job.items) {
      const off = (item.py * 256 + item.px) * 4;
      out[item.index] = decodeTerrariumRgb(pixels[off]!, pixels[off + 1]!, pixels[off + 2]!);
    }
  }
  return out;
}

/**
 * Fetches ground elevations for a list of WGS84 [lng, lat] points using the best available
 * zero-key public source: QLD 1 m LiDAR -> NSW 5 m DEM -> AWS Terrarium DEM, caching tiles
 * and sample batches in `xray-dem-cache`.
 */
export async function fetchBestElevations(
  pointsLngLat: readonly [number, number][],
  opts: { signal?: AbortSignal; bypassCache?: boolean; onProgress?: (status: string) => void } = {},
  fetcher?: FetchLike,
): Promise<{ elevationsM: number[]; sourceLabel: string; fromCache: boolean }> {
  if (!pointsLngLat.length) return { elevationsM: [], sourceLabel: "No points", fromCache: false };
  const [sampleLng, sampleLat] = pointsLngLat[0]!;
  if (isInsideQldExtent(sampleLat, sampleLng)) {
    const cacheKey = makeArcGisSampleCacheKey("qld", pointsLngLat);
    if (!opts.bypassCache) {
      const cached = await readCachedArcGisSamples(cacheKey, pointsLngLat.length);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }
    try {
      opts.onProgress?.("Sampling QLD Government 1 m LiDAR DEM…");
      const elevationsM = await fetchArcGisElevationSamples(
        QLD_DEM_SAMPLES_ENDPOINT,
        pointsLngLat,
        { method: "POST", batchSize: 80, timeoutMs: 8000, signal: opts.signal },
        fetcher,
      );
      const sourceLabel = "QLD Government DEM (1 m LiDAR · AHD)";
      await writeCachedArcGisSamples(cacheKey, elevationsM, sourceLabel);
      return { elevationsM, sourceLabel, fromCache: false };
    } catch {
      const cached = await readCachedArcGisSamples(cacheKey, pointsLngLat.length);
      if (cached) {
        return {
          elevationsM: cached.elevationsM,
          sourceLabel: `${cached.sourceLabel} (cached)`,
          fromCache: true,
        };
      }
      // Fall through to NSW/Terrarium if QLD DEM temporarily times out.
    }
  }
  if (isInsideNswExtent(sampleLat, sampleLng)) {
    const cacheKey = makeArcGisSampleCacheKey("nsw", pointsLngLat);
    if (!opts.bypassCache) {
      const cached = await readCachedArcGisSamples(cacheKey, pointsLngLat.length);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }
    try {
      opts.onProgress?.("Sampling NSW Spatial Services 5 m DEM…");
      const elevationsM = await fetchArcGisElevationSamples(
        NSW_DEM_SAMPLES_ENDPOINT,
        pointsLngLat,
        { method: "GET", batchSize: 60, timeoutMs: 6500, signal: opts.signal },
        fetcher,
      );
      const sourceLabel = "NSW Spatial Services 5 m DEM (AHD)";
      await writeCachedArcGisSamples(cacheKey, elevationsM, sourceLabel);
      return { elevationsM, sourceLabel, fromCache: false };
    } catch {
      const cached = await readCachedArcGisSamples(cacheKey, pointsLngLat.length);
      if (cached) {
        return {
          elevationsM: cached.elevationsM,
          sourceLabel: `${cached.sourceLabel} (cached)`,
          fromCache: true,
        };
      }
      // Fall through to AWS Terrarium.
    }
  }
  opts.onProgress?.("Sampling Open Terrain DEM (Terrarium)…");
  const elevationsM = await fetchAwsTerrariumElevations(pointsLngLat, 15);
  return {
    elevationsM,
    sourceLabel: "Open Terrain DEM (Terrarium · approximate)",
    fromCache: false,
  };
}

/**
 * Bilinearly samples ground elevation (m AHD) at local coordinate (eastX, southZ) metres
 * from a regular SiteParcelElevationData grid, clamping smoothly at grid borders.
 */
export function sampleTerrainHeightAt(
  data: Pick<SiteParcelElevationData, "gridSize" | "gridHalfSpanM" | "gridElevationsM" | "originElevationM">,
  eastX: number,
  southZ: number,
): number {
  const n = data.gridSize;
  const half = data.gridHalfSpanM;
  if (n < 2 || half <= 0 || data.gridElevationsM.length < n * n) return data.originElevationM;
  const u = Math.max(0, Math.min(1, (eastX + half) / (2 * half)));
  const v = Math.max(0, Math.min(1, (southZ + half) / (2 * half)));
  const fx = u * (n - 1);
  const fz = v * (n - 1);
  const x0 = Math.min(n - 2, Math.floor(fx));
  const z0 = Math.min(n - 2, Math.floor(fz));
  const tx = fx - x0;
  const tz = fz - z0;
  const h00 = data.gridElevationsM[z0 * n + x0]!;
  const h10 = data.gridElevationsM[z0 * n + x0 + 1]!;
  const h01 = data.gridElevationsM[(z0 + 1) * n + x0]!;
  const h11 = data.gridElevationsM[(z0 + 1) * n + x0 + 1]!;
  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return top + (bot - top) * tz;
}

/**
 * Builds complete per-side boundary analysis (length, Colorbond 2.35 m panel count,
 * fall, max slope angle, Flat/Raked/Steep grade) from boundary vertices + elevations.
 */
export function analyseBoundarySides(
  boundaryLocalM: readonly [number, number][],
  cornerElevationsM: readonly number[],
  dataForProfile: Pick<SiteParcelElevationData, "gridSize" | "gridHalfSpanM" | "gridElevationsM" | "originElevationM">,
  streetSideIndex: number | null = 0,
): SiteBoundarySide[] {
  const count = boundaryLocalM.length;
  if (count < 3) return [];
  const sides: SiteBoundarySide[] = [];
  for (let i = 0; i < count; i++) {
    const a = boundaryLocalM[i]!;
    const b = boundaryLocalM[(i + 1) % count]!;
    const lengthM = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 10) / 10;
    const startElevM = Math.round((cornerElevationsM[i] ?? dataForProfile.originElevationM) * 100) / 100;
    const endElevM =
      Math.round((cornerElevationsM[(i + 1) % count] ?? dataForProfile.originElevationM) * 100) / 100;
    const fallM = Math.round(Math.abs(endElevM - startElevM) * 100) / 100;

    // Evaluate steepest local 2 m segment along the run (matching Check Your Block slope sensitivity)
    const steps = Math.max(2, Math.min(30, Math.ceil(lengthM / 2)));
    const samples: number[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sx = a[0] + (b[0] - a[0]) * t;
      const sz = a[1] + (b[1] - a[1]) * t;
      samples.push(sampleTerrainHeightAt(dataForProfile, sx, sz));
    }
    const clean = despikeElevations(samples);
    const stepLen = lengthM / steps;
    let maxSlopeDeg = lengthM > 0.1 ? (Math.atan2(fallM, lengthM) * 180) / Math.PI : 0;
    if (stepLen > 0.25) {
      for (let s = 1; s < clean.length; s++) {
        const segDeg = (Math.atan2(Math.abs(clean[s]! - clean[s - 1]!), stepLen) * 180) / Math.PI;
        if (segDeg > maxSlopeDeg) maxSlopeDeg = segDeg;
      }
    }
    const roundedSlope = Math.round(maxSlopeDeg * 10) / 10;
    sides.push({
      label: sideIndexToLabel(i),
      lengthM,
      startElevM,
      endElevM,
      fallM,
      maxSlopeDeg: roundedSlope,
      gradeClass: classifyBoundarySlope(roundedSlope),
      panels235: Math.max(1, Math.ceil(lengthM / 2.35)),
      facesStreet: streetSideIndex === i,
    });
  }
  return sides;
}

/**
 * Generates marching-squares 3D elevation contour line segments at `intervalM` spacing
 * directly in X-Ray local metres [x1, y1, z1, x2, y2, z2, ...] relative to originElevationM.
 */
export function buildTerrainContourSegments(
  data: Pick<
    SiteParcelElevationData,
    "gridSize" | "gridHalfSpanM" | "gridElevationsM" | "originElevationM" | "minElevationM" | "maxElevationM"
  >,
  intervalM = 1.0,
  verticalExaggeration = 1.0,
): { positions: Float32Array; levelsM: number[] } {
  const n = data.gridSize;
  const half = data.gridHalfSpanM;
  if (n < 2 || intervalM <= 0 || data.gridElevationsM.length < n * n) {
    return { positions: new Float32Array(0), levelsM: [] };
  }
  const firstLevel = Math.ceil(data.minElevationM / intervalM) * intervalM;
  const levelsM: number[] = [];
  for (let lvl = firstLevel; lvl <= data.maxElevationM - 0.05 && levelsM.length < 40; lvl += intervalM) {
    levelsM.push(Math.round(lvl * 100) / 100);
  }
  if (!levelsM.length) return { positions: new Float32Array(0), levelsM: [] };

  const step = (2 * half) / (n - 1);
  const segs: number[] = [];
  const interp = (v1: number, v2: number, level: number) => {
    const denom = v2 - v1;
    if (Math.abs(denom) < 1e-6) return 0.5;
    return Math.max(0, Math.min(1, (level - v1) / denom));
  };

  for (const level of levelsM) {
    const y = (level - data.originElevationM) * verticalExaggeration + 0.05;
    for (let r = 0; r < n - 1; r++) {
      const z0 = -half + r * step;
      const z1 = z0 + step;
      for (let c = 0; c < n - 1; c++) {
        const x0 = -half + c * step;
        const x1 = x0 + step;
        const h00 = data.gridElevationsM[r * n + c]!;
        const h10 = data.gridElevationsM[r * n + c + 1]!;
        const h11 = data.gridElevationsM[(r + 1) * n + c + 1]!;
        const h01 = data.gridElevationsM[(r + 1) * n + c]!;

        const hits: [number, number][] = [];
        if ((h00 < level) !== (h10 < level)) hits.push([x0 + interp(h00, h10, level) * step, z0]);
        if ((h10 < level) !== (h11 < level)) hits.push([x1, z0 + interp(h10, h11, level) * step]);
        if ((h11 < level) !== (h01 < level)) hits.push([x1 - interp(h11, h01, level) * step, z1]);
        if ((h01 < level) !== (h00 < level)) hits.push([x0, z1 - interp(h01, h00, level) * step]);

        if (hits.length >= 2) {
          segs.push(hits[0]![0], y, hits[0]![1], hits[1]![0], y, hits[1]![1]);
        }
        if (hits.length === 4) {
          segs.push(hits[2]![0], y, hits[2]![1], hits[3]![0], y, hits[3]![1]);
        }
      }
    }
  }
  return { positions: new Float32Array(segs), levelsM };
}

/**
 * Full one-click pipeline: fetches official parcel boundary (QLD DCDB when in QLD, otherwise
 * rectangular lot fallback from padWidthM × padDepthM) + 9×9 government DEM elevation grid +
 * corner elevations + Flat/Raked/Steep boundary slope analysis.
 */
export async function fetchSiteParcelAndElevations(
  opts: {
    address?: string;
    lat: number;
    lng: number;
    padWidthM: number;
    padDepthM: number;
    gridSize?: number;
    gridHalfSpanM?: number;
    signal?: AbortSignal;
    bypassCache?: boolean;
    onProgress?: (status: string) => void;
    allowOfflineFallback?: boolean;
  },
  fetcher?: FetchLike,
): Promise<{
  lat: number;
  lng: number;
  address: string;
  parcelElevation: SiteParcelElevationData;
  fromCache?: boolean;
  offlineFallback?: boolean;
}> {
  const gridSize = Math.max(5, Math.min(13, opts.gridSize ?? 7));
  let lat = opts.lat;
  let lng = opts.lng;
  let address = (opts.address ?? "").trim();
  const cacheKey = makeParcelElevationCacheKey({
    address,
    lat,
    lng,
    padWidthM: opts.padWidthM,
    padDepthM: opts.padDepthM,
    gridSize,
  });

  if (!opts.bypassCache) {
    opts.onProgress?.("Checking local DEM cache…");
    const cached = await readCachedParcelElevation(cacheKey);
    if (cached) {
      opts.onProgress?.("Loaded cached property boundary & DEM elevations.");
      return {
        lat: cached.lat,
        lng: cached.lng,
        address: cached.address,
        parcelElevation: cached.parcelElevation,
        fromCache: true,
        offlineFallback: false,
      };
    }
  }

  let lotPlan: string | undefined;
  let registeredAreaM2: number | undefined;
  let parcelSource: string | undefined;
  let streetSideIndex: number | null = 0;
  let boundaryLocalM: [number, number][] = [];

  opts.onProgress?.("Querying official property boundary…");
  const qldParcel = await lookupQldParcelBoundary(
    { address, lat, lng, signal: opts.signal },
    fetcher,
  ).catch(() => null);

  if (opts.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  if (qldParcel && qldParcel.ringLngLat.length >= 3) {
    lat = qldParcel.lat;
    lng = qldParcel.lng;
    address = qldParcel.address;
    lotPlan = qldParcel.lotPlan;
    registeredAreaM2 = qldParcel.registeredAreaM2;
    parcelSource = qldParcel.parcelSource;
    streetSideIndex = qldParcel.streetSideIndex ?? 0;
    const rawLocal = qldParcel.ringLngLat.map(([pLng, pLat]) =>
      projectToLocalMetres(lat, lng, pLat, pLng),
    );
    boundaryLocalM = simplifyBoundaryLocalM(rawLocal, 0.55, 16);
  } else {
    const hw = opts.padWidthM * 0.5;
    const hd = opts.padDepthM * 0.5;
    boundaryLocalM = [
      [-hw, hd],
      [hw, hd],
      [hw, -hd],
      [-hw, -hd],
    ];
    parcelSource = "Estimated lot pad outline (verify against title survey)";
  }

  // Size elevation grid to cover both the entire surveyed parcel + generous street verge context.
  let maxRadiusM = 28;
  for (const [bx, bz] of boundaryLocalM) {
    maxRadiusM = Math.max(maxRadiusM, Math.abs(bx) + 12, Math.abs(bz) + 12);
  }
  const gridHalfSpanM = Math.min(90, Math.max(28, opts.gridHalfSpanM ?? Math.ceil(maxRadiusM)));

  // Build regular grid points + exact corner points in one combined elevation query.
  const queryPts: [number, number][] = [];
  const step = (2 * gridHalfSpanM) / (gridSize - 1);
  for (let r = 0; r < gridSize; r++) {
    const sz = -gridHalfSpanM + r * step;
    for (let c = 0; c < gridSize; c++) {
      const ex = -gridHalfSpanM + c * step;
      queryPts.push(localMetresToLngLat(lat, lng, ex, sz));
    }
  }
  const cornerStartIndex = queryPts.length;
  for (const [bx, bz] of boundaryLocalM) {
    queryPts.push(localMetresToLngLat(lat, lng, bx, bz));
  }

  try {
    const { elevationsM, sourceLabel, fromCache } = await fetchBestElevations(
      queryPts,
      { signal: opts.signal, bypassCache: opts.bypassCache, onProgress: opts.onProgress },
      fetcher,
    );
    const rawGrid = elevationsM.slice(0, cornerStartIndex);
    // Despike each row to remove single-pixel LiDAR roof/tree artifacts while keeping real slopes.
    const gridElevationsM: number[] = [];
    for (let r = 0; r < gridSize; r++) {
      const row = rawGrid.slice(r * gridSize, (r + 1) * gridSize);
      gridElevationsM.push(...despikeElevations(row));
    }
    const cornerElevationsM = elevationsM.slice(cornerStartIndex);
    const centerIdx = Math.floor(gridSize / 2) * gridSize + Math.floor(gridSize / 2);
    const originElevationM = Math.round((gridElevationsM[centerIdx] ?? 0) * 100) / 100;

    let minElevationM = Infinity;
    let maxElevationM = -Infinity;
    for (const h of [...gridElevationsM, ...cornerElevationsM]) {
      if (h < minElevationM) minElevationM = h;
      if (h > maxElevationM) maxElevationM = h;
    }
    minElevationM = Math.round(minElevationM * 100) / 100;
    maxElevationM = Math.round(maxElevationM * 100) / 100;

    const baseForProfile = { gridSize, gridHalfSpanM, gridElevationsM, originElevationM };
    const sides = analyseBoundarySides(boundaryLocalM, cornerElevationsM, baseForProfile, streetSideIndex);

    const parcelElevation: SiteParcelElevationData = {
      lotPlan,
      registeredAreaM2,
      parcelSource,
      elevationSource: sourceLabel,
      boundaryLocalM,
      cornerElevationsM,
      sides,
      gridSize,
      gridHalfSpanM,
      gridElevationsM,
      originElevationM,
      minElevationM,
      maxElevationM,
      verticalExaggeration: 1,
      showContours: true,
      showElevationColors: false,
      showBoundaryOverlay: true,
    };

    const resolvedKey = makeParcelElevationCacheKey({
      address,
      lat,
      lng,
      padWidthM: opts.padWidthM,
      padDepthM: opts.padDepthM,
      gridSize,
    });
    const record: CachedParcelElevationRecord = {
      key: cacheKey,
      lat,
      lng,
      address,
      parcelElevation,
      savedAt: Date.now(),
    };
    await writeCachedParcelElevation(record);
    if (resolvedKey !== cacheKey) {
      await writeCachedParcelElevation({ ...record, key: resolvedKey });
    }
    opts.onProgress?.(`Loaded ${sourceLabel}.`);

    return {
      lat,
      lng,
      address,
      parcelElevation,
      fromCache,
      offlineFallback: false,
    };
  } catch (error) {
    if (opts.signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      throw error;
    }
    const cached = await readCachedParcelElevation(cacheKey);
    if (cached) {
      opts.onProgress?.("Offline — restored cached DEM elevations.");
      return {
        lat: cached.lat,
        lng: cached.lng,
        address: cached.address,
        parcelElevation: {
          ...cached.parcelElevation,
          elevationSource: `${cached.parcelElevation.elevationSource} (cached offline)`.slice(0, 240),
        },
        fromCache: true,
        offlineFallback: true,
      };
    }
    if (opts.allowOfflineFallback === false) {
      throw error;
    }
    opts.onProgress?.("Offline — using synthetic flat/graded terrain fallback.");
    const fallback = buildPresetParcelElevation({
      lotPlan: lotPlan ?? "OFFLINE-EST",
      registeredAreaM2: registeredAreaM2 ?? Math.round(opts.padWidthM * opts.padDepthM),
      parcelSource: parcelSource ?? "Estimated lot pad outline (offline fallback)",
      elevationSource: "Offline synthetic fallback (graded/flat · verify online)",
      boundaryLocalM,
      gridSize,
      gridHalfSpanM,
      heightFn: (x, z) => Math.round((10 - x * 0.015 - z * 0.025) * 100) / 100,
      streetSideIndex: streetSideIndex ?? 0,
    });
    return {
      lat,
      lng,
      address,
      parcelElevation: fallback,
      fromCache: false,
      offlineFallback: true,
    };
  }
}

/**
 * Helper to generate deterministic realistic sloped terrain elevation data for built-in
 * Australian site presets so offline & instant demos immediately show real 3D sloped ground,
 * 1 m contours, and Check Your Block Flat/Raked/Steep boundary grading.
 */
export function buildPresetParcelElevation(opts: {
  lotPlan: string;
  registeredAreaM2: number;
  parcelSource: string;
  elevationSource: string;
  boundaryLocalM: [number, number][];
  gridSize?: number;
  gridHalfSpanM?: number;
  heightFn: (eastX: number, southZ: number) => number;
  streetSideIndex?: number;
}): SiteParcelElevationData {
  const gridSize = opts.gridSize ?? 9;
  const gridHalfSpanM = opts.gridHalfSpanM ?? 36;
  const step = (2 * gridHalfSpanM) / (gridSize - 1);
  const gridElevationsM: number[] = [];
  for (let r = 0; r < gridSize; r++) {
    const sz = -gridHalfSpanM + r * step;
    for (let c = 0; c < gridSize; c++) {
      const ex = -gridHalfSpanM + c * step;
      gridElevationsM.push(Math.round(opts.heightFn(ex, sz) * 100) / 100);
    }
  }
  const cornerElevationsM = opts.boundaryLocalM.map(
    ([bx, bz]) => Math.round(opts.heightFn(bx, bz) * 100) / 100,
  );
  const originElevationM = Math.round(opts.heightFn(0, 0) * 100) / 100;
  let minElevationM = Infinity;
  let maxElevationM = -Infinity;
  for (const h of [...gridElevationsM, ...cornerElevationsM]) {
    if (h < minElevationM) minElevationM = h;
    if (h > maxElevationM) maxElevationM = h;
  }
  const base = { gridSize, gridHalfSpanM, gridElevationsM, originElevationM };
  const sides = analyseBoundarySides(
    opts.boundaryLocalM,
    cornerElevationsM,
    base,
    opts.streetSideIndex ?? 0,
  );
  return {
    lotPlan: opts.lotPlan,
    registeredAreaM2: opts.registeredAreaM2,
    parcelSource: opts.parcelSource,
    elevationSource: opts.elevationSource,
    boundaryLocalM: opts.boundaryLocalM,
    cornerElevationsM,
    sides,
    gridSize,
    gridHalfSpanM,
    gridElevationsM,
    originElevationM,
    minElevationM: Math.round(minElevationM * 100) / 100,
    maxElevationM: Math.round(maxElevationM * 100) / 100,
    verticalExaggeration: 1,
    showContours: true,
    showElevationColors: false,
    showBoundaryOverlay: true,
  };
}
