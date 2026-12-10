import * as THREE from "three";
import { parseIfc, type ParsedIfcModel } from "./ifcImport.ts";
import { inspectRevitFile, type RvtInspectionResult } from "./rvtInspector.ts";
import type { SkpInspectionResult } from "./skpInspector.ts";

export type UniversalFormatGroup = "BIM" | "3D CAD & Mesh" | "Point Cloud / LiDAR" | "GIS & Survey" | "2D Vector CAD";

export interface UniversalFormatSpec {
  ext: string;
  label: string;
  group: UniversalFormatGroup;
  mode: "3d-mesh" | "bim-ifc" | "bim-rvt" | "bim-skp" | "point-cloud" | "gis-survey" | "vector-2d";
  notes: string;
}

export const UNIVERSAL_MODEL_FORMATS: readonly UniversalFormatSpec[] = [
  { ext: ".ifc", label: "IFC2x3 / IFC4", group: "BIM", mode: "bim-ifc", notes: "Native BIM 3D, storeys, quantities & Architect import (up to 500 MB)" },
  { ext: ".ifczip", label: "IFC4 Compressed ZIP", group: "BIM", mode: "bim-ifc", notes: "Compressed IFC archive — auto-extracted in browser (up to 500 MB)" },
  { ext: ".rvt", label: "Autodesk Revit", group: "BIM", mode: "bim-rvt", notes: "OLE2 metadata, links & embedded 3D preview" },
  { ext: ".rfa", label: "Revit Family", group: "BIM", mode: "bim-rvt", notes: "OLE2 family metadata & embedded preview" },
  { ext: ".rte", label: "Revit Template", group: "BIM", mode: "bim-rvt", notes: "OLE2 template metadata & embedded preview" },
  { ext: ".skp", label: "SketchUp Model", group: "BIM", mode: "bim-skp", notes: "Binary version, embedded preview & open-format export guide" },
  { ext: ".step", label: "STEP B-Rep CAD", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "ISO 10303-21:2016 edition B-Rep solid tessellation via OpenCASCADE" },
  { ext: ".stp", label: "STEP B-Rep CAD", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "ISO 10303-21:2016 edition B-Rep solid tessellation via OpenCASCADE" },
  { ext: ".iges", label: "IGES B-Rep CAD", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "IGES solid/surface tessellation via OpenCASCADE" },
  { ext: ".igs", label: "IGES B-Rep CAD", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "IGES solid/surface tessellation via OpenCASCADE" },
  { ext: ".3dm", label: "Rhino 3D", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "OpenNURBS meshes, Brep render meshes, layers & curves" },
  { ext: ".glb", label: "glTF 2.0 Binary", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Full PBR 3D mesh & takeoff" },
  { ext: ".gltf", label: "glTF 2.0 JSON", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Embedded glTF 3D mesh & takeoff" },
  { ext: ".fbx", label: "Autodesk FBX", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Native Revit / 3ds Max / Maya export" },
  { ext: ".obj", label: "Wavefront OBJ", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Universal 3D mesh & takeoff" },
  { ext: ".stl", label: "STL (ASCII/Bin)", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Fabrication / CAD solid mesh & volume" },
  { ext: ".ply", label: "Stanford PLY", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "3D scan mesh or coloured point cloud" },
  { ext: ".dae", label: "COLLADA DAE", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "SketchUp / ArchiCAD / BIM exchange" },
  { ext: ".3ds", label: "Autodesk 3DS", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Legacy 3D studio meshes" },
  { ext: ".3mf", label: "3MF Manufacturing", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "3D manufacturing / additive solid" },
  { ext: ".amf", label: "AMF Mesh", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Additive manufacturing format" },
  { ext: ".usdz", label: "Apple USDZ", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "iOS LiDAR / Polycam / Pixar USD" },
  { ext: ".wrl", label: "VRML 2.0", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "Legacy 3D engineering scene" },
  { ext: ".gcode", label: "CAM G-Code", group: "3D CAD & Mesh", mode: "3d-mesh", notes: "CNC / additive toolpath geometry" },
  { ext: ".e57", label: "ASTM E57 Scan", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "Leica / FARO / Matterport ASTM E2807 laser scan" },
  { ext: ".laz", label: "LiDAR LAZ", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "Compressed ASPRS LAZ point cloud via laz-perf" },
  { ext: ".las", label: "LiDAR LAS", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "ASPRS LAS 1.2–1.4 binary point cloud" },
  { ext: ".pcd", label: "Point Cloud PCD", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "PCL point cloud data" },
  { ext: ".xyz", label: "Survey XYZ", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "Survey ASCII XYZ points" },
  { ext: ".pts", label: "Leica PTS", group: "Point Cloud / LiDAR", mode: "point-cloud", notes: "Laser scan ASCII PTS points" },
  { ext: ".kml", label: "Google Earth KML", group: "GIS & Survey", mode: "gis-survey", notes: "WGS84 site boundaries, polygons & survey markers" },
  { ext: ".kmz", label: "Google Earth KMZ", group: "GIS & Survey", mode: "gis-survey", notes: "Geolocated 3D site & building massing" },
  { ext: ".shp", label: "ESRI Shapefile", group: "GIS & Survey", mode: "gis-survey", notes: "Cadastre parcels, boundaries & survey lines" },
  { ext: ".zip", label: "ZIP Archive (IFC / 3D / SHP)", group: "GIS & Survey", mode: "gis-survey", notes: "Auto-unwraps zipped .ifc, 3D CAD/LiDAR models, or ESRI Shapefiles (.shp)" },
  { ext: ".tif", label: "GeoTIFF DEM/Ortho", group: "GIS & Survey", mode: "gis-survey", notes: "3D elevation DEM terrain or drone orthomosaic" },
  { ext: ".tiff", label: "GeoTIFF DEM/Ortho", group: "GIS & Survey", mode: "gis-survey", notes: "3D elevation DEM terrain or drone orthomosaic" },
  { ext: ".svg", label: "Vector SVG", group: "2D Vector CAD", mode: "vector-2d", notes: "Extrudable 2D vector drawing" },
  { ext: ".dxf", label: "AutoCAD DXF", group: "2D Vector CAD", mode: "vector-2d", notes: "CAD linework preview (full edit in Design)" },
  { ext: ".dwg", label: "AutoCAD DWG", group: "2D Vector CAD", mode: "vector-2d", notes: "Converted via local ACadSharp on Windows" },
];

export const UNIVERSAL_ACCEPT_STRING = UNIVERSAL_MODEL_FORMATS.map((f) => f.ext).join(",");

export interface MeshCategoryTakeoffRow {
  ifcClass?: string;
  category: string;
  count: number;
  triangles: number;
  lengthM?: number;
  areaM2?: number;
  surfaceAreaM2: number;
  volumeM3: number;
}

export interface UniversalModelStats {
  fileName: string;
  extension: string;
  formatLabel: string;
  sizeBytes: number;
  meshCount: number;
  triangleCount: number;
  vertexCount: number;
  pointCount: number;
  surfaceAreaM2: number;
  volumeM3: number;
  dimensionsM: { width: number; depth: number; height: number };
  /** Full site/terrain extent when site or entourage geometry extends beyond the building envelope. */
  siteDimensionsM?: { width: number; depth: number; height: number };
  categories: MeshCategoryTakeoffRow[];
  warnings: string[];
}

export interface UniversalLoadedModel {
  kind: "three-scene" | "rvt-inspection" | "skp-inspection" | "vector-2d-redirect";
  stats: UniversalModelStats;
  root?: THREE.Group;
  ifc?: ParsedIfcModel;
  rvt?: RvtInspectionResult;
  skp?: SkpInspectionResult;
  vector2d?: {
    fileName: string;
    extension: string;
    reason: string;
    drawingFile?: File;
  };
}

/** Native binary ASPRS LAS 1.2–1.4 point cloud parser (samples up to 250k points for smooth WebGL). */
export function parseLasPointCloud(bytes: Uint8Array): { positions: Float32Array; colors: Float32Array; totalPoints: number } {
  if (bytes.byteLength < 227) throw new Error("LAS file header is truncated.");
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== "LASF") throw new Error("Not a valid ASPRS LAS binary file (missing LASF header).");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offsetToPointData = view.getUint32(96, true);
  const pointDataFormat = view.getUint8(104) & 0x3f;
  const recordLength = view.getUint16(105, true);
  let totalPoints = view.getUint32(107, true);
  if (totalPoints === 0 && bytes.byteLength >= 255) {
    // LAS 1.4 64-bit extended point count at byte 247
    const lo = view.getUint32(247, true);
    const hi = view.getUint32(251, true);
    totalPoints = hi * 0x100000000 + lo;
  }
  const scaleX = view.getFloat64(131, true) || 0.001;
  const scaleY = view.getFloat64(139, true) || 0.001;
  const scaleZ = view.getFloat64(147, true) || 0.001;
  const offX = view.getFloat64(155, true);
  const offY = view.getFloat64(163, true);
  const offZ = view.getFloat64(171, true);

  if (recordLength < 12 || offsetToPointData >= bytes.byteLength) {
    throw new Error("LAS point data record header is invalid.");
  }

  const maxRecordsInFile = Math.floor((bytes.byteLength - offsetToPointData) / recordLength);
  const actualCount = Math.min(totalPoints || maxRecordsInFile, maxRecordsInFile);
  const MAX_RENDER_POINTS = 500_000;
  const stride = Math.max(1, Math.ceil(actualCount / MAX_RENDER_POINTS));
  const outCount = Math.ceil(actualCount / stride);

  const positions = new Float32Array(outCount * 3);
  const colors = new Float32Array(outCount * 3);

  // RGB offset for LAS formats 2, 3, 5, 7, 8, 10
  const rgbOffset =
    pointDataFormat === 2 ? 20 : pointDataFormat === 3 || pointDataFormat === 5 ? 28 : pointDataFormat === 7 || pointDataFormat === 8 ? 30 : -1;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxZ = -Infinity;
  const rawPts = new Float64Array(outCount * 3);
  let k = 0;

  for (let i = 0; i < actualCount && k < outCount; i += stride) {
    const base = offsetToPointData + i * recordLength;
    const x = view.getInt32(base, true) * scaleX + offX;
    const y = view.getInt32(base + 4, true) * scaleY + offY;
    const z = view.getInt32(base + 8, true) * scaleZ + offZ;
    rawPts[k * 3] = x;
    rawPts[k * 3 + 1] = y;
    rawPts[k * 3 + 2] = z;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;

    if (rgbOffset >= 0 && base + rgbOffset + 6 <= bytes.byteLength) {
      colors[k * 3] = view.getUint16(base + rgbOffset, true) / 65535;
      colors[k * 3 + 1] = view.getUint16(base + rgbOffset + 2, true) / 65535;
      colors[k * 3 + 2] = view.getUint16(base + rgbOffset + 4, true) / 65535;
    } else {
      colors[k * 3] = -1; // mark for height-ramp colouring
    }
    k++;
  }

  const zSpan = Math.max(0.01, maxZ - minZ);
  for (let i = 0; i < k; i++) {
    // Re-center near origin for WebGL float32 precision; map survey (X, Y, Z_up) -> Three (x, z_up, -y)
    positions[i * 3] = rawPts[i * 3]! - minX;
    positions[i * 3 + 1] = rawPts[i * 3 + 2]! - minZ;
    positions[i * 3 + 2] = -(rawPts[i * 3 + 1]! - minY);
    if (colors[i * 3]! < 0) {
      const t = (rawPts[i * 3 + 2]! - minZ) / zSpan;
      colors[i * 3] = 0.16 + 0.65 * t;
      colors[i * 3 + 1] = 0.44 + 0.36 * (1 - Math.abs(t - 0.5) * 2);
      colors[i * 3 + 2] = 0.56 - 0.34 * t;
    }
  }

  return { positions: positions.subarray(0, k * 3), colors: colors.subarray(0, k * 3), totalPoints: actualCount };
}

/** Native Leica ASCII PTS / Survey XYZ point cloud parser (#186): counts all points, preserves true dimensions, height-ramps uncoloured scans. */
export function parseAsciiPointCloud(
  text: string,
  formatLabel: "PTS" | "XYZ",
): {
  positions: Float32Array;
  colors: Float32Array;
  totalPoints: number;
  dimensionsM: { width: number; depth: number; height: number };
} {
  const lines = text.split(/\r?\n/);
  // First pass: count valid points and compute exact true bounding box (even for 300k+ point scans)
  let totalPoints = 0;
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  const parseLineCoords = (raw: string, idx: number): [number, number, number, string[]] | null => {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) return null;
    if (idx === 0 && /^\d+$/.test(line)) return null;
    const parts = line.split(/[\s,;]+/);
    if (parts.length < 3) return null;
    const x = Number(parts[0]), y = Number(parts[1]), z = Number(parts[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    return [x, y, z, parts];
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const parsed = parseLineCoords(lines[idx]!, idx);
    if (!parsed) continue;
    const [x, y, z] = parsed;
    totalPoints++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  if (totalPoints === 0) {
    throw new Error(`No valid XYZ points were found in this ${formatLabel} point cloud file.`);
  }

  const MAX_RENDER_POINTS = 500_000;
  const stride = Math.max(1, Math.ceil(totalPoints / MAX_RENDER_POINTS));
  const outCount = Math.ceil(totalPoints / stride);
  const positions = new Float32Array(outCount * 3);
  const colors = new Float32Array(outCount * 3);
  const zSpan = Math.max(0.01, maxZ - minZ);

  let seen = 0;
  let k = 0;
  for (let idx = 0; idx < lines.length && k < outCount; idx++) {
    const parsed = parseLineCoords(lines[idx]!, idx);
    if (!parsed) continue;
    if (seen % stride !== 0) {
      seen++;
      continue;
    }
    seen++;
    const [x, y, z, parts] = parsed;
    // Recenter near origin for float32 GPU stability while preserving exact true dimensions
    positions[k * 3] = x - minX;
    positions[k * 3 + 1] = z - minZ;
    positions[k * 3 + 2] = -(y - minY);

    let r = -1, g = -1, b = -1;
    if (parts.length >= 7) {
      const c1 = Number(parts[4]), c2 = Number(parts[5]), c3 = Number(parts[6]);
      if (Number.isFinite(c1) && Number.isFinite(c2) && Number.isFinite(c3)) {
        const scale = c1 > 1 || c2 > 1 || c3 > 1 ? 255 : 1;
        r = Math.max(0, Math.min(1, c1 / scale));
        g = Math.max(0, Math.min(1, c2 / scale));
        b = Math.max(0, Math.min(1, c3 / scale));
      }
    } else if (parts.length >= 6) {
      const c1 = Number(parts[3]), c2 = Number(parts[4]), c3 = Number(parts[5]);
      if (Number.isFinite(c1) && Number.isFinite(c2) && Number.isFinite(c3)) {
        const scale = c1 > 1 || c2 > 1 || c3 > 1 ? 255 : 1;
        r = Math.max(0, Math.min(1, c1 / scale));
        g = Math.max(0, Math.min(1, c2 / scale));
        b = Math.max(0, Math.min(1, c3 / scale));
      }
    }
    if (r < 0) {
      const t = (z - minZ) / zSpan;
      r = 0.14 + 0.68 * t;
      g = 0.42 + 0.36 * (1 - Math.abs(t - 0.5) * 2);
      b = 0.58 - 0.36 * t;
    }
    colors[k * 3] = r;
    colors[k * 3 + 1] = g;
    colors[k * 3 + 2] = b;
    k++;
  }

  return {
    positions: positions.subarray(0, k * 3),
    colors: colors.subarray(0, k * 3),
    totalPoints,
    dimensionsM: {
      width: Math.round((maxX - minX) * 100) / 100,
      depth: Math.round((maxY - minY) * 100) / 100,
      height: Math.round((maxZ - minZ) * 100) / 100,
    },
  };
}

/** Native Leica ASCII PTS point cloud parser. */
export function parsePtsPointCloud(text: string): {
  positions: Float32Array;
  colors: Float32Array;
  totalPoints: number;
  dimensionsM: { width: number; depth: number; height: number };
} {
  return parseAsciiPointCloud(text, "PTS");
}

/** Native Survey ASCII XYZ point cloud parser. */
export function parseXyzPointCloud(text: string): {
  positions: Float32Array;
  colors: Float32Array;
  totalPoints: number;
  dimensionsM: { width: number; depth: number; height: number };
} {
  return parseAsciiPointCloud(text, "XYZ");
}

function computeGroupTakeoff(root: THREE.Group): {
  meshCount: number;
  lineCount: number;
  triangleCount: number;
  vertexCount: number;
  pointCount: number;
  surfaceAreaM2: number;
  volumeM3: number;
  dimensionsM: { width: number; depth: number; height: number };
  siteDimensionsM?: { width: number; depth: number; height: number };
  categories: MeshCategoryTakeoffRow[];
} {
  root.updateMatrixWorld(true);
  let meshCount = 0;
  let lineCount = 0;
  let triangleCount = 0;
  let vertexCount = 0;
  let pointCount = 0;
  let totalArea = 0;
  let totalVol = 0;
  const catMap = new Map<string, MeshCategoryTakeoffRow>();

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  root.traverse((obj) => {
    if (obj instanceof THREE.Points) {
      obj.geometry.computeBoundingBox();
      const pos = obj.geometry.getAttribute("position");
      const totalPts = typeof obj.userData?.totalPointCount === "number" ? obj.userData.totalPointCount : (pos?.count ?? 0);
      pointCount += totalPts;
      if (pos) vertexCount += pos.count;
      return;
    }
    if (obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      obj.geometry.computeBoundingBox();
      const pos = obj.geometry.getAttribute("position");
      if (pos && pos.count > 0) {
        lineCount++;
        vertexCount += pos.count;
      }
      return;
    }
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;
    const pos = geom.getAttribute("position");
    if (!pos) return;
    meshCount++;
    vertexCount += pos.count;

    const index = geom.getIndex();
    const tris = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    triangleCount += tris;

    let meshArea = 0;
    let signedVol6 = 0;
    const world = obj.matrixWorld;
    for (let t = 0; t < tris; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(world);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(world);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(world);
      ab.subVectors(vB, vA);
      ac.subVectors(vC, vA);
      cross.crossVectors(ab, ac);
      meshArea += cross.length() * 0.5;
      signedVol6 += vA.dot(vB.clone().cross(vC));
    }

    const meshVol = Math.abs(signedVol6) / 6;
    totalArea += meshArea;
    totalVol += meshVol;

    const cat = (obj.userData?.category as string) || obj.name || "Imported Mesh";
    const row = catMap.get(cat) ?? { category: cat, count: 0, triangles: 0, surfaceAreaM2: 0, volumeM3: 0 };
    row.count++;
    row.triangles += tris;
    row.surfaceAreaM2 += meshArea;
    row.volumeM3 += meshVol;
    catMap.set(cat, row);
  });

  const buildingBox = new THREE.Box3();
  root.traverse((obj) => {
    const role = obj.userData?.role as string | undefined;
    if (role === "terrain" || role === "entourage") return;
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      obj.geometry.computeBoundingBox();
      const gb = obj.geometry.boundingBox;
      if (gb && !gb.isEmpty()) {
        buildingBox.union(gb.clone().applyMatrix4(obj.matrixWorld));
      }
    }
  });
  const fullBox = new THREE.Box3().setFromObject(root);
  const primaryBox = buildingBox.isEmpty() ? fullBox : buildingBox;
  const size = primaryBox.isEmpty() ? new THREE.Vector3(0, 0, 0) : primaryBox.getSize(new THREE.Vector3());
  const fullSize = fullBox.isEmpty() ? new THREE.Vector3(0, 0, 0) : fullBox.getSize(new THREE.Vector3());
  const siteDimensionsM =
    !buildingBox.isEmpty() &&
    !fullBox.isEmpty() &&
    (fullSize.x - size.x > 0.05 || fullSize.z - size.z > 0.05 || fullSize.y - size.y > 0.05)
      ? {
          width: Math.round(fullSize.x * 100) / 100,
          depth: Math.round(fullSize.z * 100) / 100,
          height: Math.round(fullSize.y * 100) / 100,
        }
      : undefined;
  let trueDims: { width: number; depth: number; height: number } | null = null;
  root.traverse((obj) => {
    const td = obj.userData?.trueDimensionsM as { width: number; depth: number; height: number } | undefined;
    if (td && (!trueDims || td.width * td.depth * td.height > trueDims.width * trueDims.depth * trueDims.height)) {
      trueDims = td;
    }
  });

  const categories = [...catMap.values()]
    .map((r) => ({
      ...r,
      surfaceAreaM2: Math.round(r.surfaceAreaM2 * 100) / 100,
      volumeM3: Math.round(r.volumeM3 * 100) / 100,
    }))
    .sort((a, b) => b.surfaceAreaM2 - a.surfaceAreaM2)
    .slice(0, 40);

  if (categories.length === 0 && pointCount > 0) {
    categories.push({
      category: "Point Cloud Scan",
      count: pointCount,
      triangles: 0,
      surfaceAreaM2: 0,
      volumeM3: 0,
    });
  }

  return {
    meshCount,
    lineCount,
    triangleCount,
    vertexCount,
    pointCount,
    surfaceAreaM2: Math.round(totalArea * 100) / 100,
    volumeM3: Math.round(totalVol * 100) / 100,
    dimensionsM: trueDims ?? {
      width: Math.round(size.x * 100) / 100,
      depth: Math.round(size.z * 100) / 100,
      height: Math.round(size.y * 100) / 100,
    },
    ...(siteDimensionsM ? { siteDimensionsM } : {}),
    categories,
  };
}

function applyDefaultMaterialIfMissing(root: THREE.Object3D) {
  const defaultMat = new THREE.MeshStandardMaterial({
    color: 0xc8bfb0,
    roughness: 0.72,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!obj.geometry.getAttribute("normal")) obj.geometry.computeVertexNormals();
      if (!obj.material) obj.material = defaultMat.clone();
      else if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => { m.side = THREE.DoubleSide; });
      } else {
        obj.material.side = THREE.DoubleSide;
      }
    }
  });
}

const DRAWING_REDIRECT_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp"]);

function makeDrawingRedirectResult(
  drawingFile: File,
  extension: string,
  reason: string,
  warnings: string[] = [],
): UniversalLoadedModel {
  const formatLabel = extension === ".pdf" ? "PDF Drawing" : `${extension.slice(1).toUpperCase()} Drawing`;
  return {
    kind: "vector-2d-redirect",
    vector2d: {
      fileName: drawingFile.name,
      extension,
      reason,
      drawingFile,
    },
    stats: {
      fileName: drawingFile.name,
      extension,
      formatLabel,
      sizeBytes: drawingFile.size,
      meshCount: 0,
      triangleCount: 0,
      vertexCount: 0,
      pointCount: 0,
      surfaceAreaM2: 0,
      volumeM3: 0,
      dimensionsM: { width: 0, depth: 0, height: 0 },
      categories: [],
      warnings,
    },
  };
}

/** Load ANY supported 3D, BIM, CAD, or Point-Cloud file directly into X-Ray. */
export async function loadUniversalModelFile(file: File): Promise<UniversalLoadedModel> {
  const extMatch = file.name.toLowerCase().match(/(\.[a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1]! : "";
  const spec = UNIVERSAL_MODEL_FORMATS.find((f) => f.ext === ext);
  const warnings: string[] = [];

  if (DRAWING_REDIRECT_EXTENSIONS.has(ext)) {
    if (file.size === 0) throw new Error(`${file.name} is empty.`);
    return makeDrawingRedirectResult(
      file,
      ext,
      "This is a drawing, not a 3D model. Open it in Drawings to view sheets, lock scale, and run Takeoff.",
    );
  }

  if (!spec) {
    throw new Error(
      `Unsupported file type "${ext || "unknown"}". Supported formats: ${UNIVERSAL_MODEL_FORMATS.map((f) => f.ext).join(", ")}.`,
    );
  }

  const MAX_UNIVERSAL_BYTES = 500 * 1024 * 1024;
  if (file.size === 0) throw new Error(`${file.name} is empty.`);
  if (file.size > MAX_UNIVERSAL_BYTES) {
    throw new Error(`${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 500 MB upload limit. Compress to .ifczip / .zip and try again.`);
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // 0. Auto-unwrap .ifczip and .zip archives containing .ifc or any supported 3D / CAD / LiDAR model
  //    (zipped ESRI Shapefiles with .shp continue straight into the Shapefile parser below;
  //    zipped 2D drawings like .pdf redirect cleanly to Drawings with a one-click button).
  if (ext === ".ifczip" || ext === ".zip") {
    const { unzipSync } = await import("fflate");
    const entries = unzipSync(bytes);
    const usable = Object.entries(entries).filter(
      ([entryName, data]) =>
        data.byteLength > 0 &&
        !entryName.startsWith("__MACOSX/") &&
        !entryName.endsWith("/") &&
        !entryName.split("/").pop()?.startsWith("._"),
    );
    const ifcEntry = usable.find(([entryName]) => /\.ifc$/i.test(entryName));
    if (ifcEntry) {
      const [innerName, innerBytes] = ifcEntry;
      const baseName = innerName.split("/").pop() || `${file.name.replace(/\.(ifczip|zip)$/i, "")}.ifc`;
      const extracted = new File([innerBytes], baseName, { type: "application/x-step" });
      const loaded = await loadUniversalModelFile(extracted);
      loaded.stats.warnings.unshift(`Extracted ${baseName} (${(innerBytes.byteLength / (1024 * 1024)).toFixed(2)} MB) from ${file.name}.`);
      return loaded;
    }
    const hasShp = usable.some(([entryName]) => /\.shp$/i.test(entryName));
    if (!hasShp) {
      const supportedExts = new Set(UNIVERSAL_MODEL_FORMATS.map((f) => f.ext).filter((e) => e !== ".zip" && e !== ".ifczip"));
      const modelEntries = usable
        .filter(([entryName]) => {
          const m = entryName.toLowerCase().match(/(\.[a-z0-9]+)$/);
          return Boolean(m && supportedExts.has(m[1]!));
        })
        .sort((a, b) => b[1].byteLength - a[1].byteLength);
      if (modelEntries.length > 0) {
        const [innerName, innerBytes] = modelEntries[0]!;
        const baseName = innerName.split("/").pop() || innerName;
        const extracted = new File([innerBytes], baseName);
        const loaded = await loadUniversalModelFile(extracted);
        loaded.stats.warnings.unshift(`Extracted ${baseName} (${(innerBytes.byteLength / (1024 * 1024)).toFixed(2)} MB) from ${file.name}.`);
        return loaded;
      }
      // #201: Detect zipped 2D drawings (PDF / raster plan scans) instead of falling through to ESRI Shapefile error
      const drawingEntries = usable
        .filter(([entryName]) => {
          const m = entryName.toLowerCase().match(/(\.[a-z0-9]+)$/);
          return Boolean(m && DRAWING_REDIRECT_EXTENSIONS.has(m[1]!));
        })
        .sort((a, b) => b[1].byteLength - a[1].byteLength);
      if (drawingEntries.length > 0) {
        const [innerName, innerBytes] = drawingEntries[0]!;
        const baseName = innerName.split("/").pop() || innerName;
        const innerExt = baseName.toLowerCase().match(/(\.[a-z0-9]+)$/)?.[1] ?? ".pdf";
        const mime = innerExt === ".pdf" ? "application/pdf" : "application/octet-stream";
        const extractedDrawing = new File([innerBytes], baseName, { type: mime });
        return makeDrawingRedirectResult(
          extractedDrawing,
          innerExt,
          `This is a drawing (${baseName} inside ${file.name}), not a 3D model. Open it in Drawings to view sheets, lock scale, and run Takeoff.`,
          [`Extracted drawing ${baseName} from ${file.name}.`],
        );
      }
      if (ext === ".ifczip") {
        throw new Error(`No .ifc model was found inside ${file.name}.`);
      }
      throw new Error(
        `ZIP archive "${file.name}" does not contain a supported 3D/BIM model (.ifc, .glb, .obj, .fbx, .stl, .step), drawing (.pdf, .dxf, .svg), or ESRI Shapefile (.shp).`,
      );
    }
  }

  // 1. Autodesk Revit (.rvt / .rfa / .rte) — OLE2 metadata & thumbnail inspector
  if (spec.mode === "bim-rvt") {
    const rvt = await inspectRevitFile(bytes, file.name);
    return {
      kind: "rvt-inspection",
      rvt,
      stats: {
        fileName: file.name,
        extension: ext,
        formatLabel: spec.label,
        sizeBytes: bytes.byteLength,
        meshCount: 0,
        triangleCount: 0,
        vertexCount: 0,
        pointCount: 0,
        surfaceAreaM2: 0,
        volumeM3: 0,
        dimensionsM: { width: 0, depth: 0, height: 0 },
        categories: [],
        warnings: [rvt.geometryNote],
      },
    };
  }

  // 1b. SketchUp (.skp) — native binary header, version & embedded thumbnail inspector
  if (spec.mode === "bim-skp") {
    const { inspectSketchUpFile } = await import("./skpInspector.ts");
    const skp = await inspectSketchUpFile(bytes, file.name);
    return {
      kind: "skp-inspection",
      skp,
      stats: {
        fileName: file.name,
        extension: ext,
        formatLabel: skp.sketchUpYear ? `${spec.label} (${skp.sketchUpYear})` : spec.label,
        sizeBytes: bytes.byteLength,
        meshCount: 0,
        triangleCount: 0,
        vertexCount: 0,
        pointCount: 0,
        surfaceAreaM2: 0,
        volumeM3: 0,
        dimensionsM: { width: 0, depth: 0, height: 0 },
        categories: [],
        warnings: [skp.geometryNote],
      },
    };
  }

  const root = new THREE.Group();
  root.name = file.name;

  // 2. Native IFC2x3 / IFC4 BIM Parser (#187: reject corrupt/empty IFCs instead of reporting green success!)
  if (spec.mode === "bim-ifc") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (!/ISO-10303-21|DATA\s*;/i.test(text) || !/#\d+\s*=\s*IFC[A-Z0-9_]+\s*\(/i.test(text)) {
      throw new Error(
        `Could not read this IFC (${file.name}): file does not contain valid STEP IFC2x3/IFC4 entity data.`,
      );
    }
    const ifc = parseIfc(text);
    if (ifc.parts.length === 0 && ifc.terrainParts.length === 0 && ifc.entourageParts.length === 0) {
      throw new Error(
        `Could not read this IFC (${file.name}): no 3D building geometry or IFC elements were found. Check that the file is not truncated or empty.`,
      );
    }
    warnings.push(...ifc.warnings);

    const materialForIfcPart = (part: ParsedIfcModel["parts"][number], role: "building" | "terrain" | "entourage") => {
      if (role === "terrain") {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color("#7f8f69"),
          roughness: 0.94,
          metalness: 0.0,
          side: THREE.DoubleSide,
        });
      }
      if (role === "entourage") {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color("#9aa3ad"),
          roughness: 0.8,
          metalness: 0.05,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
      }
      const isGlass = part.category === "Windows" || part.category === "Curtain Walls";
      if (isGlass) {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color("#5eaed9"),
          roughness: 0.14,
          metalness: 0.22,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
        });
      }
      const tn = (part.typeName || part.name || "").toLowerCase();
      let hex = part.color;
      let roughness = 0.76;
      let metalness = 0.06;
      if (part.ifcType === "IFCROOF") {
        hex = "#3c434a"; // Colorbond charcoal / Nightsky roof
        roughness = 0.48;
        metalness = 0.34;
      } else if (/deck/i.test(tn)) {
        hex = "#9a6b42"; // Warm Australian hardwood decking
        roughness = 0.72;
      } else if (/timber|wood/i.test(tn) && part.ifcType.startsWith("IFCSLAB")) {
        hex = "#c69e6e"; // Warm timber floor
        roughness = 0.65;
      } else if (/scyon|axon|clad|ext/i.test(tn)) {
        hex = "#e5dfd3"; // Architectural external cladding
        roughness = 0.78;
      } else if (/internal wall/i.test(tn)) {
        hex = "#f2eee6"; // Interior plasterboard
        roughness = 0.86;
      } else if (part.ifcType === "IFCCOLUMN" || part.ifcType === "IFCRAILING" || part.ifcType === "IFCPIPESEGMENT") {
        hex = "#32383f"; // Powder-coated steel posts, wire balustrade, gutter
        roughness = 0.42;
        metalness = 0.52;
      } else if (part.ifcClass === "IfcFooting" || /generic|concrete|pier/i.test(tn)) {
        hex = "#a6a39c"; // Structural concrete
        roughness = 0.88;
      } else if (/tile/i.test(tn)) {
        hex = "#cfc9be";
        roughness = 0.42;
      }
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness,
        side: THREE.DoubleSide,
      });
    };

    const addIfcPartMesh = (part: ParsedIfcModel["parts"][number], role: "building" | "terrain" | "entourage") => {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
      geom.setIndex(part.indices);
      geom.computeVertexNormals();
      const mesh = new THREE.Mesh(geom, materialForIfcPart(part, role));
      mesh.name = part.name;
      mesh.castShadow = role === "building";
      mesh.receiveShadow = true;
      mesh.visible = role !== "entourage"; // Entourage hidden by default (#167)
      mesh.userData = {
        ifcId: part.id,
        globalId: part.globalId,
        ifcType: part.ifcType,
        typeName: part.typeName,
        category: part.category,
        storey: part.storey,
        role,
      };
      root.add(mesh);
    };

    for (const part of ifc.parts) addIfcPartMesh(part, "building");
    for (const terrain of ifc.terrainParts) addIfcPartMesh(terrain, "terrain");
    for (const ent of ifc.entourageParts) addIfcPartMesh(ent, "entourage");

    const metrics = computeGroupTakeoff(root);
    const ifcBuildingDimensionsM =
      ifc.parts.length > 0
        ? {
            width: Math.round((ifc.bounds.max[0] - ifc.bounds.min[0]) * 100) / 100,
            depth: Math.round((ifc.bounds.max[2] - ifc.bounds.min[2]) * 100) / 100,
            height: Math.round((ifc.bounds.max[1] - ifc.bounds.min[1]) * 100) / 100,
          }
        : metrics.dimensionsM;
    return {
      kind: "three-scene",
      root,
      ifc,
      stats: {
        fileName: file.name,
        extension: ext,
        formatLabel: `${spec.label} (${ifc.schema})`,
        sizeBytes: bytes.byteLength,
        ...metrics,
        dimensionsM: ifcBuildingDimensionsM,
        surfaceAreaM2: ifc.totalTakeoffAreaM2 > 0 ? ifc.totalTakeoffAreaM2 : metrics.surfaceAreaM2,
        volumeM3: ifc.totalVolumeM3 > 0 ? ifc.totalVolumeM3 : metrics.volumeM3,
        categories: ifc.classQuantities.map((c) => ({
          ifcClass: c.ifcClass,
          category: c.category,
          count: c.count,
          triangles: ifc.parts.filter((p) => p.category === c.category).reduce((s, p) => s + p.indices.length / 3, 0),
          lengthM: c.lengthM,
          areaM2: c.areaM2,
          surfaceAreaM2: c.areaM2 > 0 ? c.areaM2 : c.surfaceAreaM2,
          volumeM3: c.volumeM3,
        })),
        warnings,
      },
    };
  }

  // 3. Three.js 3D CAD / Mesh / Point Cloud / GIS / Vector Loaders
  if (ext === ".step" || ext === ".stp" || ext === ".iges" || ext === ".igs") {
    const { parseStepOrIgesToThreeGroup } = await import("./cadBrepImport.ts");
    const res = await parseStepOrIgesToThreeGroup(bytes, ext, file.name);
    root.add(res.group);
    warnings.push(...res.warnings);
  } else if (ext === ".3dm") {
    const { parseRhino3dmToThreeGroup } = await import("./cadBrepImport.ts");
    const res = await parseRhino3dmToThreeGroup(bytes, file.name);
    root.add(res.group);
    warnings.push(...res.warnings);
  } else if (ext === ".e57") {
    const { parseE57PointCloud } = await import("./e57Parser.ts");
    const cloud = parseE57PointCloud(bytes);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
    geom.computeBoundingBox();
    const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true }));
    pts.userData = { totalPointCount: cloud.totalPoints ?? cloud.positions.length / 3 };
    root.add(pts);
    warnings.push(...cloud.warnings);
  } else if (ext === ".laz") {
    const { parseLazPointCloud } = await import("./lazParser.ts");
    const cloud = await parseLazPointCloud(bytes);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
    geom.computeBoundingBox();
    const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true }));
    pts.userData = { totalPointCount: cloud.totalPoints };
    root.add(pts);
    if (cloud.totalPoints > cloud.positions.length / 3) {
      warnings.push(
        `Decompressed and downsampled ${cloud.totalPoints.toLocaleString()} LAZ points to ${(cloud.positions.length / 3).toLocaleString()} for smooth 3D navigation.`,
      );
    }
  } else if (ext === ".kml") {
    const { parseKmlToThreeGroup } = await import("./gisFormats.ts");
    const res = parseKmlToThreeGroup(new TextDecoder("utf-8", { fatal: false }).decode(bytes), file.name);
    root.add(res.group);
    warnings.push(...res.warnings);
  } else if (ext === ".shp" || ext === ".zip") {
    const { parseShapefileToThreeGroup } = await import("./gisFormats.ts");
    const res = parseShapefileToThreeGroup(bytes, file.name);
    root.add(res.group);
    warnings.push(...res.warnings);
  } else if (ext === ".tif" || ext === ".tiff") {
    const { parseGeoTiffToThreeGroup } = await import("./gisFormats.ts");
    const res = parseGeoTiffToThreeGroup(bytes, file.name);
    root.add(res.group);
    warnings.push(...res.warnings);
  } else if (ext === ".glb" || ext === ".gltf") {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const gltf = await new GLTFLoader().parseAsync(buffer, "");
    root.add(gltf.scene);
  } else if (ext === ".fbx") {
    const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
    const obj = new FBXLoader().parse(buffer, "");
    root.add(obj);
  } else if (ext === ".obj") {
    const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
    const obj = new OBJLoader().parse(new TextDecoder().decode(bytes));
    root.add(obj);
  } else if (ext === ".stl") {
    const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
    const geom = new STLLoader().parse(buffer);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ color: 0xb8afa0, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }),
    );
    mesh.name = file.name;
    mesh.userData = { category: "STL Solid" };
    root.add(mesh);
  } else if (ext === ".ply") {
    const { PLYLoader } = await import("three/examples/jsm/loaders/PLYLoader.js");
    const geom = new PLYLoader().parse(buffer);
    if (geom.getIndex() || (geom.getAttribute("position")?.count ?? 0) % 3 === 0) {
      geom.computeVertexNormals();
      const hasColor = Boolean(geom.getAttribute("color"));
      const mesh = new THREE.Mesh(
        geom,
        new THREE.MeshStandardMaterial({ color: hasColor ? 0xffffff : 0xb8afa0, vertexColors: hasColor, roughness: 0.65, side: THREE.DoubleSide }),
      );
      mesh.userData = { category: "PLY Mesh" };
      root.add(mesh);
    } else {
      const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 0.05, vertexColors: Boolean(geom.getAttribute("color")), color: 0x2f7b72 }));
      root.add(pts);
    }
  } else if (ext === ".dae") {
    const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
    const res = new ColladaLoader().parse(new TextDecoder().decode(bytes), "");
    if (res?.scene) root.add(res.scene);
  } else if (ext === ".3ds") {
    const { TDSLoader } = await import("three/examples/jsm/loaders/TDSLoader.js");
    root.add(new TDSLoader().parse(buffer, ""));
  } else if (ext === ".3mf") {
    const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
    root.add(new ThreeMFLoader().parse(buffer));
  } else if (ext === ".amf") {
    const { AMFLoader } = await import("three/examples/jsm/loaders/AMFLoader.js");
    root.add(new AMFLoader().parse(buffer));
  } else if (ext === ".usdz" || ext === ".usd") {
    const { USDZLoader } = await import("three/examples/jsm/loaders/USDZLoader.js");
    const grp = new USDZLoader().parse(buffer);
    root.add(grp);
  } else if (ext === ".kmz") {
    const { KMZLoader } = await import("three/examples/jsm/loaders/KMZLoader.js");
    const res = new KMZLoader().parse(buffer);
    root.add(res.scene);
  } else if (ext === ".wrl") {
    const { VRMLLoader } = await import("three/examples/jsm/loaders/VRMLLoader.js");
    root.add(new VRMLLoader().parse(new TextDecoder().decode(bytes), ""));
  } else if (ext === ".gcode") {
    const { GCodeLoader } = await import("three/examples/jsm/loaders/GCodeLoader.js");
    root.add(new GCodeLoader().parse(new TextDecoder().decode(bytes)));
  } else if (ext === ".pcd") {
    const { PCDLoader } = await import("three/examples/jsm/loaders/PCDLoader.js");
    const pts = new PCDLoader().parse(buffer);
    if (pts instanceof THREE.Points) {
      pts.geometry.computeBoundingBox();
      if (pts.material instanceof THREE.PointsMaterial) {
        pts.material.size = 3.0;
        pts.material.sizeAttenuation = false;
      }
    }
    root.add(pts);
  } else if (ext === ".xyz") {
    const cloud = parseXyzPointCloud(new TextDecoder("utf-8", { fatal: false }).decode(bytes));
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
    geom.computeBoundingBox();
    const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true }));
    pts.userData = { totalPointCount: cloud.totalPoints, trueDimensionsM: cloud.dimensionsM };
    root.add(pts);
    if (cloud.totalPoints > cloud.positions.length / 3) {
      warnings.push(`Showing ${(cloud.positions.length / 3).toLocaleString()} of ${cloud.totalPoints.toLocaleString()} XYZ points for smooth real-time 3D navigation.`);
    }
  } else if (ext === ".las") {
    const cloud = parseLasPointCloud(bytes);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
    geom.computeBoundingBox();
    const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true }));
    pts.userData = { totalPointCount: cloud.totalPoints };
    root.add(pts);
    if (cloud.totalPoints > cloud.positions.length / 3) {
      warnings.push(`Downsampled ${cloud.totalPoints.toLocaleString()} LAS points to ${(cloud.positions.length / 3).toLocaleString()} for smooth real-time 3D navigation.`);
    }
  } else if (ext === ".pts") {
    const cloud = parsePtsPointCloud(new TextDecoder("utf-8", { fatal: false }).decode(bytes));
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
    geom.computeBoundingBox();
    const pts = new THREE.Points(geom, new THREE.PointsMaterial({ size: 3.0, sizeAttenuation: false, vertexColors: true }));
    pts.userData = { totalPointCount: cloud.totalPoints, trueDimensionsM: cloud.dimensionsM };
    root.add(pts);
    if (cloud.totalPoints > cloud.positions.length / 3) {
      warnings.push(`Showing ${(cloud.positions.length / 3).toLocaleString()} of ${cloud.totalPoints.toLocaleString()} PTS points for smooth real-time 3D navigation.`);
    }
  } else if (ext === ".svg") {
    const { SVGLoader } = await import("three/examples/jsm/loaders/SVGLoader.js");
    const svgData = new SVGLoader().parse(new TextDecoder().decode(bytes));
    const svgGroup = new THREE.Group();
    svgGroup.rotation.x = -Math.PI / 2;
    svgGroup.scale.setScalar(0.01);
    for (const path of svgData.paths) {
      const mat = new THREE.MeshStandardMaterial({ color: path.color, side: THREE.DoubleSide });
      for (const shape of SVGLoader.createShapes(path)) {
        const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
        mesh.userData = { category: "SVG Vector Path" };
        svgGroup.add(mesh);
      }
    }
    root.add(svgGroup);
  } else if (ext === ".dxf" || ext === ".dwg") {
    let dxfText = "";
    if (ext === ".dwg") {
      const base64 = (() => {
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(bin);
      })();
      const res = await fetch("/api/cad-dwg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "to-dxf", bytesBase64: base64 }),
      });
      const json = (await res.json()) as { ok: boolean; bytesBase64?: string; error?: string };
      if (!json.ok || !json.bytesBase64) throw new Error(json.error || "DWG conversion failed on this host.");
      dxfText = atob(json.bytesBase64);
    } else {
      dxfText = new TextDecoder().decode(bytes);
    }
    const { default: DxfParser } = await import("dxf-parser");
    const parsed = new DxfParser().parseSync(dxfText);
    const lineVerts: number[] = [];
    for (const entity of ((parsed?.entities ?? []) as unknown as Array<Record<string, unknown>>)) {
      const verts = entity.vertices as Array<{ x: number; y: number; z?: number }> | undefined;
      if (verts && verts.length >= 2) {
        for (let i = 0; i < verts.length - 1; i++) {
          const a = verts[i]!, b = verts[i + 1]!;
          lineVerts.push(a.x / 1000, (a.z ?? 0) / 1000, -a.y / 1000, b.x / 1000, (b.z ?? 0) / 1000, -b.y / 1000);
        }
        if (entity.shape && verts.length >= 3) {
          const a = verts[verts.length - 1]!, b = verts[0]!;
          lineVerts.push(a.x / 1000, (a.z ?? 0) / 1000, -a.y / 1000, b.x / 1000, (b.z ?? 0) / 1000, -b.y / 1000);
        }
      } else if ((entity.type === "CIRCLE" || entity.type === "ARC") && entity.center && typeof entity.radius === "number") {
        const c = entity.center as { x: number; y: number; z?: number };
        const r = entity.radius as number;
        const startA = entity.type === "ARC" ? Number(entity.startAngle ?? 0) : 0;
        let endA = entity.type === "ARC" ? Number(entity.endAngle ?? Math.PI * 2) : Math.PI * 2;
        if (endA <= startA) endA += Math.PI * 2;
        const segs = 24;
        for (let i = 0; i < segs; i++) {
          const a0 = startA + ((endA - startA) * i) / segs;
          const a1 = startA + ((endA - startA) * (i + 1)) / segs;
          const x0 = c.x + Math.cos(a0) * r, y0 = c.y + Math.sin(a0) * r;
          const x1 = c.x + Math.cos(a1) * r, y1 = c.y + Math.sin(a1) * r;
          lineVerts.push(x0 / 1000, (c.z ?? 0) / 1000, -y0 / 1000, x1 / 1000, (c.z ?? 0) / 1000, -y1 / 1000);
        }
      }
    }
    if (!lineVerts.length) {
      // #188: Offer a direct "Open in Drawings" handoff instead of an empty 3D view!
      return {
        kind: "vector-2d-redirect",
        vector2d: {
          fileName: file.name,
          extension: ext,
          reason: `${file.name} is a 2D CAD drawing with no 3D mesh geometry. Open it in Drawings for calibrated 2D viewing, scale locking, and Takeoff.`,
        },
        stats: {
          fileName: file.name,
          extension: ext,
          formatLabel: spec.label,
          sizeBytes: bytes.byteLength,
          meshCount: 0,
          triangleCount: 0,
          vertexCount: 0,
          pointCount: 0,
          surfaceAreaM2: 0,
          volumeM3: 0,
          dimensionsM: { width: 0, depth: 0, height: 0 },
          categories: [],
          warnings: ["2D CAD files work best in Drawings (calibrated sheet viewer & Takeoff) or Design -> CAD Exchange."],
        },
      };
    }
    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
    lineGeom.computeBoundingBox();
    root.add(new THREE.LineSegments(lineGeom, new THREE.LineBasicMaterial({ color: 0x1b4f56 })));
    warnings.push("2D CAD linework shown in 3D preview. Click 'Open in Drawings' above for calibrated 2D sheet measuring & Takeoff.");
  }

  applyDefaultMaterialIfMissing(root);
  const metrics = computeGroupTakeoff(root);
  // #186 / #187: Never report green "Loaded" on an empty file with zero meshes, points, and lines!
  if (metrics.meshCount === 0 && metrics.pointCount === 0 && metrics.lineCount === 0) {
    throw new Error(`Could not read ${file.name}: no 3D meshes, points, or CAD linework were found in this file.`);
  }
  return {
    kind: "three-scene",
    root,
    stats: {
      fileName: file.name,
      extension: ext,
      formatLabel: spec.label,
      sizeBytes: bytes.byteLength,
      meshCount: metrics.meshCount,
      triangleCount: metrics.triangleCount,
      vertexCount: metrics.vertexCount,
      pointCount: metrics.pointCount,
      surfaceAreaM2: metrics.surfaceAreaM2,
      volumeM3: metrics.volumeM3,
      dimensionsM: metrics.dimensionsM,
      categories: metrics.categories,
      warnings,
    },
  };
}
