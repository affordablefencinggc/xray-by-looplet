import {
  buildPresetParcelElevation,
  type SiteParcelElevationData,
} from "./siteParcelElevation.ts";

export type MapNeighbourFootprint = {
  /** Local metre [x, z] footprint vertices relative to site origin (lat, lng). */
  points: [number, number][];
  /** Extruded nominal height in metres (from OSM building:levels / height, default 4.2 m). */
  heightM: number;
};

export type SitePadFinish = "turf" | "earth" | "concrete";

export type SiteMapEngine = "google-3d-tiles" | "street-3d";

export type MapSiteConfig = {
  address: string;
  lat: number;
  lng: number;
  zoom: number;
  rotationDeg: number;
  clearOldHouse: boolean;
  padWidthM: number;
  padDepthM: number;
  padFinish: SitePadFinish;
  showNeighbours: boolean;
  neighbours: MapNeighbourFootprint[];
  engine?: SiteMapEngine;
  tileRadiusM?: number;
  maxTiles?: number;
  elevationOffsetM?: number;
  parcelElevation?: SiteParcelElevationData;
};

/** Clamps Google 3D Tiles nearby block radius to 40..150 m (default 85 m). */
export function clampTileRadiusM(value?: number): number {
  return Math.max(40, Math.min(150, typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 85));
}

/** Clamps Google 3D Tiles concurrent tile budget to 4..18 tiles (default 14). */
export function clampMaxTiles(value?: number): number {
  return Math.max(4, Math.min(18, typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 14));
}

export const SAMPLE_AUSTRALIAN_SITES: ReadonlyArray<{
  label: string;
  address: string;
  lat: number;
  lng: number;
  zoom: number;
  neighbours: MapNeighbourFootprint[];
  parcelElevation: SiteParcelElevationData;
}> = [
  {
    label: "Mermaid Beach QLD (Coastal)",
    address: "2A Coastal Parade, Mermaid Beach QLD 4218",
    lat: -28.0416,
    lng: 153.4352,
    zoom: 19,
    neighbours: [
      // Existing house on the lot (centred at 0,0) — removed automatically when Clear old house is ON!
      { points: [[-6.5, -5.2], [6.5, -5.2], [6.5, 5.2], [-6.5, 5.2]], heightM: 4.8 },
      // West neighbour
      { points: [[-24, -6.5], [-12.5, -6.5], [-12.5, 6.2], [-24, 6.2]], heightM: 6.4 },
      // East neighbour
      { points: [[12.5, -7.0], [25.0, -7.0], [25.0, 5.8], [12.5, 5.8]], heightM: 5.8 },
      // Rear neighbour
      { points: [[-9.0, -26.0], [9.5, -26.0], [9.5, -15.5], [-9.0, -15.5]], heightM: 6.2 },
      // Across-street neighbour
      { points: [[-14.0, 22.0], [2.5, 22.0], [2.5, 33.5], [-14.0, 33.5]], heightM: 5.5 },
    ],
    parcelElevation: buildPresetParcelElevation({
      lotPlan: "52RP841206",
      registeredAreaM2: 405,
      parcelSource: "Queensland Government cadastre (DCDB · preset)",
      elevationSource: "QLD Government DEM (1 m LiDAR · AHD · preset)",
      boundaryLocalM: [
        [-9.0, 11.2],
        [9.0, 11.2],
        [9.0, -11.3],
        [-9.0, -11.3],
      ],
      heightFn: (x, z) => 4.82 - x * 0.008 - z * 0.012,
      streetSideIndex: 0,
    }),
  },
  {
    label: "Currumbin QLD (Sloped 6 m)",
    address: "10 Panorama Drive, Currumbin QLD 4223",
    lat: -28.1332,
    lng: 153.4796,
    zoom: 19,
    neighbours: [
      { points: [[-6.0, -4.2], [6.0, -4.2], [6.0, 4.2], [-6.0, 4.2]], heightM: 4.6 },
      { points: [[-25.5, -8.0], [-14.0, -8.0], [-14.0, 4.5], [-25.5, 4.5]], heightM: 6.1 },
      { points: [[15.0, -5.5], [27.0, -5.5], [27.0, 6.5], [15.0, 6.5]], heightM: 5.4 },
      { points: [[-8.5, -26.5], [9.0, -26.5], [9.0, -16.0], [-8.5, -16.0]], heightM: 5.8 },
    ],
    parcelElevation: buildPresetParcelElevation({
      lotPlan: "11RP85864",
      registeredAreaM2: 486,
      parcelSource: "Queensland Government cadastre (DCDB · preset)",
      elevationSource: "QLD Government DEM (1 m LiDAR · AHD · preset)",
      boundaryLocalM: [
        [-14.8, 10.6],
        [16.2, 13.8],
        [14.0, -9.8],
        [11.2, -12.6],
        [-13.5, -9.2],
      ],
      heightFn: (x, z) => 8.85 - x * 0.115 - z * 0.125 + Math.sin(x * 0.08) * 0.18,
      streetSideIndex: 0,
    }),
  },
  {
    label: "Claremont TAS (Sloped)",
    address: "15 Ebden Street, Claremont TAS 7011",
    lat: -42.7931,
    lng: 147.2554,
    zoom: 19,
    neighbours: [
      { points: [[-7.0, -4.5], [7.0, -4.5], [7.0, 4.5], [-7.0, 4.5]], heightM: 4.2 },
      { points: [[-26.0, -5.0], [-14.0, -5.0], [-14.0, 5.5], [-26.0, 5.5]], heightM: 4.5 },
      { points: [[14.0, -5.5], [27.5, -5.5], [27.5, 5.0], [14.0, 5.0]], heightM: 4.8 },
      { points: [[-10.0, -25.0], [8.0, -25.0], [8.0, -15.0], [-10.0, -15.0]], heightM: 4.2 },
    ],
    parcelElevation: buildPresetParcelElevation({
      lotPlan: "TAS-EBDEN-15",
      registeredAreaM2: 612,
      parcelSource: "Tasmania parcel preset (verify against title survey)",
      elevationSource: "Open Terrain DEM (Claremont slope · AHD · preset)",
      boundaryLocalM: [
        [-10.5, 14.5],
        [10.5, 14.5],
        [10.5, -14.5],
        [-10.5, -14.5],
      ],
      heightFn: (x, z) => 30.5 - x * 0.045 - z * 0.115,
      streetSideIndex: 0,
    }),
  },
];

const EARTH_CIRCUMFERENCE_M = 40075016.686;

/** Converts WGS-84 latitude/longitude into fractional slippy-map Web Mercator tile coordinates. */
export function latLngToTileCoords(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = ((lng + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

/** Ground span of a single Web Mercator tile in real-world metres at the given latitude and zoom. */
export function tileSpanMetres(lat: number, zoom: number): number {
  const cosLat = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  return (EARTH_CIRCUMFERENCE_M * cosLat) / Math.pow(2, zoom);
}

/** Projects a WGS-84 point to local right-handed Y-up metres [eastX, southZ] relative to site origin. */
export function projectLatLngToLocalMetres(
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

/**
 * Determines whether an existing building footprint sits inside the "Clear old house"
 * demolition pad rectangle (centred at [0,0], width `padWidthM`, depth `padDepthM`,
 * rotated by `rotationDeg`). Used to remove the old house cleanly while preserving neighbours.
 */
export function isBuildingInsideDemolitionPad(
  points: readonly [number, number][],
  padWidthM: number,
  padDepthM: number,
  rotationDeg: number,
): boolean {
  if (points.length < 3) return false;
  const halfW = padWidthM * 0.5;
  const halfD = padDepthM * 0.5;
  const rad = (-rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  let cx = 0;
  let cz = 0;
  for (const [x, z] of points) {
    cx += x;
    cz += z;
  }
  cx /= points.length;
  cz /= points.length;

  const testPoint = (x: number, z: number) => {
    const rx = x * cos - z * sin;
    const rz = x * sin + z * cos;
    return Math.abs(rx) <= halfW && Math.abs(rz) <= halfD;
  };

  if (testPoint(cx, cz)) return true;
  let insideCount = 0;
  for (const [x, z] of points) {
    if (testPoint(x, z)) insideCount += 1;
  }
  return insideCount >= Math.ceil(points.length * 0.5);
}

/** Splits site buildings into those cleared by the demolition pad vs retained neighbouring houses. */
export function partitionSiteNeighbours(config: Pick<MapSiteConfig, "neighbours" | "clearOldHouse" | "padWidthM" | "padDepthM" | "rotationDeg">): {
  kept: MapNeighbourFootprint[];
  clearedCount: number;
} {
  if (!config.clearOldHouse) {
    return { kept: [...config.neighbours], clearedCount: 0 };
  }
  const kept: MapNeighbourFootprint[] = [];
  let clearedCount = 0;
  for (const b of config.neighbours) {
    if (isBuildingInsideDemolitionPad(b.points, config.padWidthM, config.padDepthM, config.rotationDeg)) {
      clearedCount += 1;
    } else {
      kept.push(b);
    }
  }
  return { kept, clearedCount };
}

/** Geocode a street address via OpenStreetMap Nominatim. Fails gracefully if offline. */
export async function geocodeStreetAddress(
  query: string,
): Promise<{ lat: number; lng: number; displayName: string }> {
  const clean = query.trim();
  if (!clean) throw Error("Enter a street address or suburb to locate.");
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw Error(`Address lookup returned HTTP ${res.status}.`);
  const rows = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
  const first = rows?.[0];
  const lat = Number(first?.lat);
  const lng = Number(first?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw Error("Address was not found. Try adding suburb and state (e.g. 'Mermaid Beach QLD').");
  }
  return { lat, lng, displayName: first?.display_name || clean };
}

/** Fetches real neighbouring building footprints around (lat, lng) from OpenStreetMap Overpass. */
export async function fetchNearbyOsmBuildings(
  lat: number,
  lng: number,
  radiusM = 75,
): Promise<MapNeighbourFootprint[]> {
  const query = `[out:json][timeout:10];(way["building"](around:${Math.round(radiusM)},${lat.toFixed(6)},${lng.toFixed(6)}););out body;>;out skel qt;`;
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: `data=${encodeURIComponent(query)}`,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    elements?: Array<{
      type: string;
      id: number;
      lat?: number;
      lon?: number;
      nodes?: number[];
      tags?: Record<string, string>;
    }>;
  };
  const nodes = new Map<number, [number, number]>();
  for (const el of data.elements ?? []) {
    if (el.type === "node" && typeof el.lat === "number" && typeof el.lon === "number") {
      nodes.set(el.id, projectLatLngToLocalMetres(lat, lng, el.lat, el.lon));
    }
  }
  const out: MapNeighbourFootprint[] = [];
  for (const el of data.elements ?? []) {
    if (el.type !== "way" || !el.nodes || el.nodes.length < 4) continue;
    const pts: [number, number][] = [];
    for (let i = 0; i < el.nodes.length - 1 && pts.length < 60; i++) {
      const pt = nodes.get(el.nodes[i]!);
      if (pt) pts.push(pt);
    }
    if (pts.length < 3) continue;
    const rawH = Number(el.tags?.height?.replace(/[^0-9.]/g, ""));
    const levels = Number(el.tags?.["building:levels"]);
    const heightM = Number.isFinite(rawH) && rawH >= 2.2 && rawH <= 120
      ? rawH
      : Number.isFinite(levels) && levels >= 1 && levels <= 40
        ? Math.round(levels * 3.1 * 10) / 10
        : 4.5;
    out.push({ points: pts, heightM });
    if (out.length >= 90) break;
  }
  return out;
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 6500);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

function drawClearedLotPad(
  ctx: CanvasRenderingContext2D,
  canvasSize: number,
  worldSpanM: number,
  config: MapSiteConfig,
): void {
  if (!config.clearOldHouse) return;
  const pxPerM = canvasSize / Math.max(1, worldSpanM);
  const wPx = config.padWidthM * pxPerM;
  const dPx = config.padDepthM * pxPerM;
  const fillHex =
    config.padFinish === "concrete" ? "#ded8ce"
      : config.padFinish === "earth" ? "#b49e7e"
        : "#6e864e";

  ctx.save();
  ctx.translate(canvasSize / 2, canvasSize / 2);
  ctx.rotate((config.rotationDeg * Math.PI) / 180);

  // Soft feathered edge so cleared pad blends organically into the surrounding aerial lot
  ctx.shadowColor = fillHex;
  ctx.shadowBlur = Math.max(8, pxPerM * 1.1);
  ctx.fillStyle = fillHex;
  ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
  ctx.shadowBlur = 0;

  // Subtle turf/pad micro-grain so cleared lot never looks like a flat sticker
  for (let i = 0; i < 600; i++) {
    const rx = (((i * 73) % 1000) / 1000 - 0.5) * wPx;
    const ry = (((i * 139) % 1000) / 1000 - 0.5) * dPx;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Faint lot boundary dashed outline
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);
  ctx.restore();
}

/**
 * Stitches a real 3×3 satellite aerial map centred on `(lat, lng, zoom)` into a 1024×1024
 * JPEG Blob (supporting Esri World Imagery free out-of-the-box, or Google Maps Static Satellite
 * when a session Google API key is provided), applies the "Clear old house" cleared-lot pad,
 * and falls back gracefully to a crisp real-scale cadastral/site lot map when offline.
 */
export async function buildAddressSatelliteBlob(
  config: MapSiteConfig,
  googleMapsApiKey?: string,
): Promise<{ blob: Blob; worldSpanM: number; liveSatelliteLoaded: boolean }> {
  const size = 1536;
  const tileM = tileSpanMetres(config.lat, config.zoom);
  const worldSpanM = tileM * 3;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas is unavailable on this device.");

  let liveSatelliteLoaded = false;

  // Fallback clean cadastral/suburban base (shown if offline or blocked by corporate firewall)
  ctx.fillStyle = "#6c7f58";
  ctx.fillRect(0, 0, size, size);
  const pxPerM = size / worldSpanM;
  // Subtle street ribbon across the front verge
  const roadY = size * 0.5 + Math.max(12, config.padDepthM * 0.5 + 4) * pxPerM;
  ctx.fillStyle = "#4d5258";
  ctx.fillRect(0, roadY, size, 8 * pxPerM);
  ctx.fillStyle = "#dad5ca";
  ctx.fillRect(0, roadY - 0.5 * pxPerM, size, 0.5 * pxPerM);
  ctx.fillRect(0, roadY + 8 * pxPerM, size, 0.5 * pxPerM);
  // 10 m cadastral grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  const stepPx = 10 * pxPerM;
  for (let p = (size / 2) % stepPx; p < size; p += stepPx) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  // Try optional Google Maps Static Satellite first if key provided
  const cleanKey = googleMapsApiKey?.trim();
  if (cleanKey) {
    const gUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${config.lat.toFixed(6)},${config.lng.toFixed(6)}&zoom=${config.zoom}&size=640x640&scale=2&maptype=satellite&key=${encodeURIComponent(cleanKey)}`;
    const gImg = await loadCorsImage(gUrl);
    if (gImg) {
      ctx.drawImage(gImg, 0, 0, size, size);
      liveSatelliteLoaded = true;
    }
  }

  // Default free Esri World Imagery 3×3 orthophoto stitch centred cleanly on (lat, lng)
  if (!liveSatelliteLoaded) {
    const frac = latLngToTileCoords(config.lat, config.lng, config.zoom);
    const centerTileX = Math.floor(frac.x);
    const centerTileY = Math.floor(frac.y);
    const offsetX = (frac.x - centerTileX - 0.5) * (size / 3);
    const offsetY = (frac.y - centerTileY - 0.5) * (size / 3);
    const cell = size / 3;
    const jobs: Array<Promise<{ dx: number; dy: number; img: HTMLImageElement | null }>> = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${config.zoom}/${ty}/${tx}`;
        jobs.push(loadCorsImage(url).then((img) => ({ dx, dy, img })));
      }
    }
    const loaded = await Promise.all(jobs);
    const successCount = loaded.filter((t) => t.img !== null).length;
    if (successCount >= 4) {
      for (const t of loaded) {
        if (!t.img) continue;
        ctx.drawImage(
          t.img,
          Math.round((t.dx + 1) * cell - offsetX),
          Math.round((t.dy + 1) * cell - offsetY),
          Math.ceil(cell + 1),
          Math.ceil(cell + 1),
        );
      }
      liveSatelliteLoaded = true;
    }
  }

  // Paint the "Clear old house" lot pad directly over the existing house on the aerial photo
  drawClearedLotPad(ctx, size, worldSpanM, config);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  canvas.width = canvas.height = 0;
  if (!blob) throw Error("Could not encode satellite site ground image.");
  return { blob, worldSpanM, liveSatelliteLoaded };
}
