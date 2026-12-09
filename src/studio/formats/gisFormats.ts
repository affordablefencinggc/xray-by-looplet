/**
 * Pure-TypeScript GIS & Geospatial Survey Format Importers:
 * - KML (.kml): Google Earth / council placemarks, boundaries, polygons, and polylines in WGS84.
 * - ESRI Shapefile (.shp or zipped .zip/.shp.zip): binary SHP + optional DBF attributes via fflate.
 * - GeoTIFF (.tif/.tiff): elevation DEM 3D terrain mesh OR georeferenced RGB/RGBA orthomosaic plane.
 *
 * Zero external GIS SDKs; uses `fflate` (already bundled) for ZIP and TIFF Deflate decompression.
 */

import * as THREE from "three";
import { unzipSync, unzlibSync } from "fflate";

const EARTH_RADIUS_M = 6_378_137;

function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}

/** Local tangent-plane projection from WGS84 (lon, lat, alt) to metres (East, Up, -North). */
function wgs84ToLocalMetres(
  lon: number,
  lat: number,
  alt: number,
  originLon: number,
  originLat: number,
  originAlt: number,
): [number, number, number] {
  const cosLat = Math.cos(degToRad(originLat));
  const east = degToRad(lon - originLon) * EARTH_RADIUS_M * cosLat;
  const north = degToRad(lat - originLat) * EARTH_RADIUS_M;
  const up = alt - originAlt;
  return [east, up, -north];
}

function buildPolygonMesh(
  outerRing: Array<[number, number, number]>,
  holes: Array<Array<[number, number, number]>>,
  colorHex: number,
  name: string,
  category: string,
): THREE.Object3D | null {
  if (outerRing.length < 3) return null;
  const contour = outerRing.map((p) => new THREE.Vector2(p[0], -p[2]));
  const holeVecs = holes
    .filter((h) => h.length >= 3)
    .map((h) => h.map((p) => new THREE.Vector2(p[0], -p[2])));

  const tris = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  if (!tris.length) return null;

  const allPts: Array<[number, number, number]> = [...outerRing];
  for (const h of holes) {
    if (h.length >= 3) allPts.push(...h);
  }

  const positions = new Float32Array(allPts.length * 3);
  for (let i = 0; i < allPts.length; i++) {
    positions[i * 3] = allPts[i]![0];
    positions[i * 3 + 1] = allPts[i]![1];
    positions[i * 3 + 2] = allPts[i]![2];
  }
  const indices: number[] = [];
  for (const [a, b, c] of tris) {
    indices.push(a, b, c);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    geom,
    new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  mesh.name = name;
  mesh.userData = { category };
  group.add(mesh);

  // Add crisp perimeter outline
  const lineVerts: number[] = [];
  for (let i = 0; i < outerRing.length; i++) {
    const a = outerRing[i]!;
    const b = outerRing[(i + 1) % outerRing.length]!;
    lineVerts.push(a[0], a[1] + 0.02, a[2], b[0], b[1] + 0.02, b[2]);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
  group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1b4f56 })));
  return group;
}

function parseKmlCoordinateTuples(coordText: string): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (const token of coordText.trim().split(/\s+/)) {
    if (!token) continue;
    const parts = token.split(",");
    if (parts.length < 2) continue;
    const lon = Number(parts[0]);
    const lat = Number(parts[1]);
    const alt = parts.length >= 3 ? Number(parts[2]) || 0 : 0;
    if (Number.isFinite(lon) && Number.isFinite(lat)) out.push([lon, lat, alt]);
  }
  return out;
}

/**
 * Parses a KML (.kml) XML file into a metric Three.js Group centered on the parcel/site centroid.
 */
export function parseKmlToThreeGroup(kmlText: string, fileName: string): {
  group: THREE.Group;
  featureCount: number;
  warnings: string[];
} {
  interface RawFeature {
    name: string;
    kind: "polygon" | "linestring" | "point";
    outer: Array<[number, number, number]>;
    holes: Array<Array<[number, number, number]>>;
  }

  const features: RawFeature[] = [];
  const allCoords: Array<[number, number, number]> = [];

  const placemarks = [...kmlText.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)];
  const blocks = placemarks.length > 0 ? placemarks.map((m) => m[1]!) : [kmlText];

  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx]!;
    const nameMatch = block.match(/<name\b[^>]*>([\s\S]*?)<\/name>/i);
    const name = nameMatch ? nameMatch[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : `KML Feature ${idx + 1}`;

    for (const polyMatch of block.matchAll(/<Polygon\b[^>]*>([\s\S]*?)<\/Polygon>/gi)) {
      const pXml = polyMatch[1]!;
      const outerMatch = pXml.match(/<outerBoundaryIs\b[^>]*>[\s\S]*?<coordinates\b[^>]*>([\s\S]*?)<\/coordinates>[\s\S]*?<\/outerBoundaryIs>/i);
      if (!outerMatch) continue;
      const outer = parseKmlCoordinateTuples(outerMatch[1]!);
      if (outer.length < 3) continue;
      const holes: Array<Array<[number, number, number]>> = [];
      for (const hMatch of pXml.matchAll(/<innerBoundaryIs\b[^>]*>[\s\S]*?<coordinates\b[^>]*>([\s\S]*?)<\/coordinates>[\s\S]*?<\/innerBoundaryIs>/gi)) {
        const hole = parseKmlCoordinateTuples(hMatch[1]!);
        if (hole.length >= 3) holes.push(hole);
      }
      allCoords.push(...outer);
      features.push({ name, kind: "polygon", outer, holes });
    }

    for (const lineMatch of block.matchAll(/<LineString\b[^>]*>[\s\S]*?<coordinates\b[^>]*>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/gi)) {
      const pts = parseKmlCoordinateTuples(lineMatch[1]!);
      if (pts.length >= 2) {
        allCoords.push(...pts);
        features.push({ name, kind: "linestring", outer: pts, holes: [] });
      }
    }

    for (const ptMatch of block.matchAll(/<Point\b[^>]*>[\s\S]*?<coordinates\b[^>]*>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Point>/gi)) {
      const pts = parseKmlCoordinateTuples(ptMatch[1]!);
      if (pts.length >= 1) {
        allCoords.push(...pts);
        features.push({ name, kind: "point", outer: pts, holes: [] });
      }
    }
  }

  if (!features.length || !allCoords.length) {
    throw new Error(`No Polygon, LineString, or Point geometry was found in KML file "${fileName}".`);
  }

  let sumLon = 0, sumLat = 0, minAlt = Infinity;
  for (const [lon, lat, alt] of allCoords) {
    sumLon += lon;
    sumLat += lat;
    if (alt < minAlt) minAlt = alt;
  }
  const oLon = sumLon / allCoords.length;
  const oLat = sumLat / allCoords.length;
  const oAlt = Number.isFinite(minAlt) ? minAlt : 0;

  const group = new THREE.Group();
  group.name = fileName;
  const ptCoords: number[] = [];

  for (const f of features) {
    const outerM = f.outer.map(([lon, lat, alt]) => wgs84ToLocalMetres(lon, lat, alt, oLon, oLat, oAlt));
    if (f.kind === "polygon") {
      const holesM = f.holes.map((h) => h.map(([lon, lat, alt]) => wgs84ToLocalMetres(lon, lat, alt, oLon, oLat, oAlt)));
      const meshObj = buildPolygonMesh(outerM, holesM, 0xc9d7c5, f.name, "KML Parcel / Polygon");
      if (meshObj) group.add(meshObj);
    } else if (f.kind === "linestring") {
      const verts: number[] = [];
      for (let i = 0; i < outerM.length - 1; i++) {
        const a = outerM[i]!;
        const b = outerM[i + 1]!;
        verts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      const segs = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xb94a2c }));
      segs.name = f.name;
      group.add(segs);
    } else {
      for (const p of outerM) ptCoords.push(p[0], p[1] + 0.1, p[2]);
    }
  }

  if (ptCoords.length >= 3) {
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.Float32BufferAttribute(ptCoords, 3));
    group.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.45, color: 0xd04a2b })));
  }

  const warnings = [
    `Projected ${features.length} KML feature(s) from WGS84 around (${oLat.toFixed(5)}, ${oLon.toFixed(5)}) into local metres.`,
  ];
  return { group, featureCount: features.length, warnings };
}

/** Minimal dBASE III (.dbf) attribute reader to label ESRI Shapefile features. */
function parseDbfNames(dbfBytes: Uint8Array): string[] {
  if (dbfBytes.byteLength < 32) return [];
  const view = new DataView(dbfBytes.buffer, dbfBytes.byteOffset, dbfBytes.byteLength);
  const numRecords = view.getUint32(4, true);
  const headerLen = view.getUint16(8, true);
  const recordLen = view.getUint16(10, true);
  if (recordLen <= 1 || headerLen >= dbfBytes.byteLength) return [];

  const fields: Array<{ name: string; offset: number; length: number }> = [];
  let fieldOffset = 1; // byte 0 is deletion flag
  for (let pos = 32; pos + 32 <= headerLen && dbfBytes[pos] !== 0x0d; pos += 32) {
    let fname = "";
    for (let j = 0; j < 11 && dbfBytes[pos + j] !== 0; j++) {
      fname += String.fromCharCode(dbfBytes[pos + j]!);
    }
    const flen = dbfBytes[pos + 16]!;
    fields.push({ name: fname.trim().toUpperCase(), offset: fieldOffset, length: flen });
    fieldOffset += flen;
  }

  const preferred =
    fields.find((f) => /^(NAME|LOT|LOTPLAN|PARCEL|LABEL|ZONE|TITLE|ID)$/.test(f.name)) ?? fields[0];
  if (!preferred) return [];

  const decoder = new TextDecoder("latin1");
  const names: string[] = [];
  for (let r = 0; r < numRecords; r++) {
    const base = headerLen + r * recordLen;
    if (base + recordLen > dbfBytes.byteLength) break;
    const raw = decoder.decode(dbfBytes.subarray(base + preferred.offset, base + preferred.offset + preferred.length)).trim();
    names.push(raw);
  }
  return names;
}

/**
 * Parses an ESRI Shapefile (.shp) OR zipped Shapefile (.zip containing .shp + optional .dbf/.prj)
 * into a metric Three.js Group.
 */
export function parseShapefileToThreeGroup(bytes: Uint8Array, fileName: string): {
  group: THREE.Group;
  featureCount: number;
  warnings: string[];
} {
  let shpBytes = bytes;
  let dbfBytes: Uint8Array | null = null;
  let prjText: string | null = null;

  // Detect ZIP magic PK\x03\x04
  if (bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    const entries = unzipSync(bytes);
    const shpKey = Object.keys(entries).find((k) => /\.shp$/i.test(k) && !k.startsWith("__MACOSX"));
    if (!shpKey) {
      throw new Error(`ZIP archive "${fileName}" does not contain a .shp ESRI Shapefile.`);
    }
    shpBytes = entries[shpKey]!;
    const baseStem = shpKey.replace(/\.shp$/i, "").toLowerCase();
    const dbfKey = Object.keys(entries).find((k) => k.toLowerCase() === `${baseStem}.dbf` || /\.dbf$/i.test(k));
    const prjKey = Object.keys(entries).find((k) => k.toLowerCase() === `${baseStem}.prj` || /\.prj$/i.test(k));
    if (dbfKey) dbfBytes = entries[dbfKey]!;
    if (prjKey) prjText = new TextDecoder("utf-8", { fatal: false }).decode(entries[prjKey]!);
  }

  if (shpBytes.byteLength < 100) {
    throw new Error(`Shapefile "${fileName}" header is truncated.`);
  }
  const view = new DataView(shpBytes.buffer, shpBytes.byteOffset, shpBytes.byteLength);
  const fileCode = view.getInt32(0, false); // big-endian 9994
  if (fileCode !== 9994) {
    throw new Error(`"${fileName}" is not a valid ESRI Shapefile (expected file code 9994, got ${fileCode}).`);
  }

  const bboxMinX = view.getFloat64(36, true);
  const bboxMinY = view.getFloat64(44, true);
  const bboxMaxX = view.getFloat64(52, true);
  const bboxMaxY = view.getFloat64(60, true);
  const isGeographicDegrees =
    Math.abs(bboxMinX) <= 180 &&
    Math.abs(bboxMaxX) <= 180 &&
    Math.abs(bboxMinY) <= 90 &&
    Math.abs(bboxMaxY) <= 90 &&
    (!prjText || !/PROJCS\[/i.test(prjText));

  const originX = (bboxMinX + bboxMaxX) * 0.5;
  const originY = (bboxMinY + bboxMaxY) * 0.5;

  const toLocal = (x: number, y: number, z = 0): [number, number, number] =>
    isGeographicDegrees
      ? wgs84ToLocalMetres(x, y, z, originX, originY, 0)
      : [x - originX, z, -(y - originY)];

  const dbfNames = dbfBytes ? parseDbfNames(dbfBytes) : [];
  const group = new THREE.Group();
  group.name = fileName;
  const pointCoords: number[] = [];
  let featureCount = 0;

  let cursor = 100;
  let recIdx = 0;
  while (cursor + 8 <= shpBytes.byteLength) {
    const contentLenWords = view.getInt32(cursor + 4, false);
    const contentBytes = contentLenWords * 2;
    cursor += 8;
    if (contentBytes < 4 || cursor + contentBytes > shpBytes.byteLength) break;

    const shapeType = view.getInt32(cursor, true);
    const label = dbfNames[recIdx] || `Shapefile Feature ${recIdx + 1}`;
    recIdx++;

    if (shapeType === 1 || shapeType === 11 || shapeType === 21) {
      // Point / PointZ / PointM
      const x = view.getFloat64(cursor + 4, true);
      const y = view.getFloat64(cursor + 12, true);
      const z = shapeType === 11 && contentBytes >= 28 ? view.getFloat64(cursor + 20, true) : 0;
      const p = toLocal(x, y, z);
      pointCoords.push(p[0], p[1] + 0.1, p[2]);
      featureCount++;
    } else if (shapeType === 3 || shapeType === 5 || shapeType === 13 || shapeType === 15) {
      // PolyLine / Polygon / PolyLineZ / PolygonZ
      const isPolygon = shapeType === 5 || shapeType === 15;
      const hasZ = shapeType === 13 || shapeType === 15;
      const numParts = view.getInt32(cursor + 36, true);
      const numPoints = view.getInt32(cursor + 40, true);
      const partsOff = cursor + 44;
      const ptsOff = partsOff + numParts * 4;
      const zArrOff = ptsOff + numPoints * 16 + 16; // Zmin + Zmax (16 bytes) then Z values

      const partStarts: number[] = [];
      for (let p = 0; p < numParts; p++) partStarts.push(view.getInt32(partsOff + p * 4, true));

      const rings: Array<Array<[number, number, number]>> = [];
      for (let p = 0; p < numParts; p++) {
        const start = partStarts[p]!;
        const end = p + 1 < numParts ? partStarts[p + 1]! : numPoints;
        const ring: Array<[number, number, number]> = [];
        for (let i = start; i < end; i++) {
          const x = view.getFloat64(ptsOff + i * 16, true);
          const y = view.getFloat64(ptsOff + i * 16 + 8, true);
          const z = hasZ && zArrOff + i * 8 + 8 <= cursor + contentBytes ? view.getFloat64(zArrOff + i * 8, true) : 0;
          ring.push(toLocal(x, y, z));
        }
        if (ring.length >= 2) rings.push(ring);
      }

      if (isPolygon && rings.length > 0) {
        const meshObj = buildPolygonMesh(rings[0]!, rings.slice(1), 0xc7d3c1, label, "Shapefile Polygon");
        if (meshObj) {
          group.add(meshObj);
          featureCount++;
        }
      } else if (rings.length > 0) {
        const verts: number[] = [];
        for (const ring of rings) {
          for (let i = 0; i < ring.length - 1; i++) {
            const a = ring[i]!;
            const b = ring[i + 1]!;
            verts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          }
        }
        if (verts.length >= 6) {
          const lg = new THREE.BufferGeometry();
          lg.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
          const segs = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1e5c6b }));
          segs.name = label;
          group.add(segs);
          featureCount++;
        }
      }
    }

    cursor += contentBytes;
  }

  if (pointCoords.length >= 3) {
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.Float32BufferAttribute(pointCoords, 3));
    group.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.45, color: 0xd04a2b })));
  }

  if (featureCount === 0) {
    throw new Error(`No supported Point, PolyLine, or Polygon records were found in Shapefile "${fileName}".`);
  }

  const warnings = [
    isGeographicDegrees
      ? `Projected ${featureCount} Shapefile feature(s) from geographic degrees around (${originY.toFixed(5)}, ${originX.toFixed(5)}) into local metres.`
      : `Loaded ${featureCount} projected Shapefile feature(s) centred near (${originX.toFixed(1)}, ${originY.toFixed(1)}).`,
  ];
  return { group, featureCount, warnings };
}

function decodePackBits(src: Uint8Array, expectedLen: number): Uint8Array {
  const out = new Uint8Array(expectedLen);
  let si = 0;
  let di = 0;
  while (si < src.byteLength && di < expectedLen) {
    const n = (src[si++]! << 24) >> 24; // signed int8
    if (n >= 0) {
      const count = Math.min(n + 1, src.byteLength - si, expectedLen - di);
      out.set(src.subarray(si, si + count), di);
      si += count;
      di += count;
    } else if (n !== -128) {
      const count = Math.min(1 - n, expectedLen - di);
      const val = src[si++] ?? 0;
      out.fill(val, di, di + count);
      di += count;
    }
  }
  return out;
}

/**
 * Pure-TypeScript TIFF / GeoTIFF (.tif / .tiff) parser.
 * - Single-band float32 / int16 / uint16 elevation raster -> displaced 3D DEM terrain mesh.
 * - RGB / RGBA / Grayscale uint8 raster -> georeferenced 3D orthomosaic ground plane.
 */
export function parseGeoTiffToThreeGroup(bytes: Uint8Array, fileName: string): {
  group: THREE.Group;
  mode: "dem-terrain" | "orthomosaic";
  widthPx: number;
  heightPx: number;
  spanMetres: { width: number; depth: number; minElev: number; maxElev: number };
  warnings: string[];
} {
  if (bytes.byteLength < 16) throw new Error(`TIFF file "${fileName}" is truncated.`);
  const le = bytes[0] === 0x49 && bytes[1] === 0x49; // "II"
  const be = bytes[0] === 0x4d && bytes[1] === 0x4d; // "MM"
  if (!le && !be) throw new Error(`"${fileName}" is not a valid TIFF/GeoTIFF file (missing II/MM byte-order marker).`);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint16(2, le);
  if (magic !== 42) throw new Error(`Unsupported TIFF variant (magic ${magic}; standard ClassicTIFF 42 expected).`);

  const ifdOffset = view.getUint32(4, le);
  if (ifdOffset + 2 > bytes.byteLength) throw new Error("TIFF IFD offset is out of range.");
  const entryCount = view.getUint16(ifdOffset, le);

  const readValues = (type: number, count: number, valueOffsetPos: number): number[] => {
    const typeSize: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 8: 2, 9: 4, 11: 4, 12: 8 };
    const sz = typeSize[type] ?? 1;
    const total = sz * count;
    const dataPos = total <= 4 ? valueOffsetPos : view.getUint32(valueOffsetPos, le);
    if (dataPos + total > bytes.byteLength) return [];
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = dataPos + i * sz;
      if (type === 1) out.push(view.getUint8(p));
      else if (type === 3) out.push(view.getUint16(p, le));
      else if (type === 4) out.push(view.getUint32(p, le));
      else if (type === 5) out.push(view.getUint32(p, le) / (view.getUint32(p + 4, le) || 1));
      else if (type === 8) out.push(view.getInt16(p, le));
      else if (type === 9) out.push(view.getInt32(p, le));
      else if (type === 11) out.push(view.getFloat32(p, le));
      else if (type === 12) out.push(view.getFloat64(p, le));
    }
    return out;
  };

  const tags = new Map<number, number[]>();
  for (let i = 0; i < entryCount; i++) {
    const base = ifdOffset + 2 + i * 12;
    if (base + 12 > bytes.byteLength) break;
    const tag = view.getUint16(base, le);
    const type = view.getUint16(base + 2, le);
    const count = view.getUint32(base + 4, le);
    tags.set(tag, readValues(type, count, base + 8));
  }

  const width = tags.get(256)?.[0] ?? 0;
  const height = tags.get(257)?.[0] ?? 0;
  const bitsPerSample = tags.get(258) ?? [8];
  const compression = tags.get(259)?.[0] ?? 1;
  const stripOffsets = tags.get(273) ?? [];
  const samplesPerPixel = tags.get(277)?.[0] ?? bitsPerSample.length;
  const rowsPerStrip = tags.get(278)?.[0] ?? height;
  const stripByteCounts = tags.get(279) ?? [];
  const sampleFormat = tags.get(339)?.[0] ?? 1; // 1=uint, 2=int, 3=ieee float
  const pixelScale = tags.get(33550); // ModelPixelScaleTag [scaleX, scaleY, scaleZ]

  if (width <= 0 || height <= 0 || !stripOffsets.length) {
    throw new Error(`GeoTIFF "${fileName}" is missing strip raster data (tiled-only TIFFs should be converted to stripped GeoTIFF).`);
  }

  const bps = bitsPerSample[0] ?? 8;
  const bytesPerPixel = Math.max(1, Math.floor((bps * samplesPerPixel) / 8));
  const rawImage = new Uint8Array(width * height * bytesPerPixel);
  let rowCursor = 0;

  for (let s = 0; s < stripOffsets.length && rowCursor < height; s++) {
    const off = stripOffsets[s]!;
    const cnt = stripByteCounts[s] ?? (bytes.byteLength - off);
    const rowsInStrip = Math.min(rowsPerStrip, height - rowCursor);
    const expectedStripBytes = rowsInStrip * width * bytesPerPixel;
    const slice = bytes.subarray(off, Math.min(off + cnt, bytes.byteLength));

    let decoded: Uint8Array;
    if (compression === 1) {
      decoded = slice;
    } else if (compression === 8 || compression === 32946) {
      decoded = unzlibSync(slice);
    } else if (compression === 32773) {
      decoded = decodePackBits(slice, expectedStripBytes);
    } else {
      throw new Error(`GeoTIFF compression scheme ${compression} is not supported (supported: Uncompressed, Deflate, PackBits).`);
    }

    const writeLen = Math.min(decoded.byteLength, expectedStripBytes, rawImage.byteLength - rowCursor * width * bytesPerPixel);
    rawImage.set(decoded.subarray(0, writeLen), rowCursor * width * bytesPerPixel);
    rowCursor += rowsInStrip;
  }

  // Compute physical ground dimensions in metres from GeoTIFF ModelPixelScaleTag
  let pxScaleX = pixelScale?.[0] && pixelScale[0] > 0 ? pixelScale[0] : 0.5;
  let pxScaleY = pixelScale?.[1] && pixelScale[1] > 0 ? pixelScale[1] : pxScaleX;
  const warnings: string[] = [];

  if (pixelScale && pxScaleX < 0.01) {
    // Geographic degrees per pixel -> convert roughly to metres (~111,320 m/deg)
    pxScaleX *= 111_320;
    pxScaleY *= 111_320;
    warnings.push("Converted geographic GeoTIFF pixel scale from degrees to approximate metres.");
  } else if (!pixelScale) {
    warnings.push("No GeoTIFF ModelPixelScaleTag (33550) found; displaying raster at 0.5 m/pixel reference scale.");
  }

  const worldW = Math.max(1, width * pxScaleX);
  const worldD = Math.max(1, height * pxScaleY);
  const group = new THREE.Group();
  group.name = fileName;

  const isDem = samplesPerPixel === 1 && (sampleFormat === 3 || bps === 16 || bps === 32);

  if (isDem) {
    const imgView = new DataView(rawImage.buffer, rawImage.byteOffset, rawImage.byteLength);
    const maxGrid = 180;
    const stepX = Math.max(1, Math.ceil(width / maxGrid));
    const stepY = Math.max(1, Math.ceil(height / maxGrid));
    const cols = Math.max(2, Math.floor((width - 1) / stepX) + 1);
    const rows = Math.max(2, Math.floor((height - 1) / stepY) + 1);

    const elevs = new Float32Array(cols * rows);
    let minE = Infinity, maxE = -Infinity;

    for (let r = 0; r < rows; r++) {
      const py = Math.min(height - 1, r * stepY);
      for (let c = 0; c < cols; c++) {
        const px = Math.min(width - 1, c * stepX);
        const idx = (py * width + px) * bytesPerPixel;
        let val = 0;
        if (sampleFormat === 3 && bps === 32) val = imgView.getFloat32(idx, le);
        else if (sampleFormat === 2 && bps === 16) val = imgView.getInt16(idx, le);
        else if (bps === 16) val = imgView.getUint16(idx, le);
        else val = imgView.getUint8(idx);
        if (!Number.isFinite(val) || Math.abs(val) > 1e5) val = 0;
        elevs[r * cols + c] = val;
        if (val < minE) minE = val;
        if (val > maxE) maxE = val;
      }
    }
    if (!Number.isFinite(minE)) { minE = 0; maxE = 0; }
    const eSpan = Math.max(0.01, maxE - minE);

    const positions = new Float32Array(cols * rows * 3);
    const colors = new Float32Array(cols * rows * 3);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = (c / (cols - 1) - 0.5) * worldW;
        const z = (r / (rows - 1) - 0.5) * worldD;
        const y = elevs[i]! - minE;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        const t = (elevs[i]! - minE) / eSpan;
        colors[i * 3] = 0.22 + 0.58 * t;
        colors[i * 3 + 1] = 0.48 + 0.25 * (1 - Math.abs(t - 0.5) * 2);
        colors[i * 3 + 2] = 0.32 - 0.15 * t;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const terrain = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide }),
    );
    terrain.name = fileName;
    terrain.userData = { category: "GeoTIFF DEM Terrain" };
    group.add(terrain);

    warnings.push(`Built 3D DEM terrain mesh (${cols}×${rows} grid, elevation ${minE.toFixed(2)} m to ${maxE.toFixed(2)} m).`);
    return {
      group,
      mode: "dem-terrain",
      widthPx: width,
      heightPx: height,
      spanMetres: { width: worldW, depth: worldD, minElev: minE, maxElev: maxE },
      warnings,
    };
  }

  // RGB / RGBA / Grayscale orthomosaic -> georeferenced 3D ground plane
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (samplesPerPixel >= 4) {
      rgba[i * 4] = rawImage[i * samplesPerPixel]!;
      rgba[i * 4 + 1] = rawImage[i * samplesPerPixel + 1]!;
      rgba[i * 4 + 2] = rawImage[i * samplesPerPixel + 2]!;
      rgba[i * 4 + 3] = rawImage[i * samplesPerPixel + 3]!;
    } else if (samplesPerPixel === 3) {
      rgba[i * 4] = rawImage[i * 3]!;
      rgba[i * 4 + 1] = rawImage[i * 3 + 1]!;
      rgba[i * 4 + 2] = rawImage[i * 3 + 2]!;
      rgba[i * 4 + 3] = 255;
    } else {
      const g = rawImage[i]!;
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.needsUpdate = true;

  const planeGeom = new THREE.PlaneGeometry(worldW, worldD);
  planeGeom.rotateX(-Math.PI / 2);
  const planeMesh = new THREE.Mesh(
    planeGeom,
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
  );
  planeMesh.name = fileName;
  planeMesh.userData = { category: "GeoTIFF Orthomosaic" };
  group.add(planeMesh);

  return {
    group,
    mode: "orthomosaic",
    widthPx: width,
    heightPx: height,
    spanMetres: { width: worldW, depth: worldD, minElev: 0, maxElev: 0 },
    warnings,
  };
}
