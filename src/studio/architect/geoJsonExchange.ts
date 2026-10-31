import { uuid, validateProject, type ArchitectProject, type Point } from "./model.ts";

export type GeoJsonAnchor = { longitude: number; latitude: number };
export type GeoJsonImportResult = {
  project: ArchitectProject;
  importedLines: number;
  warnings: string[];
};

const PROFILE = "xray.reference-lines/v1";
const COORDINATE_MODEL = "WGS84 local tangent-plane offsets in millimetres from xrayAnchor; +X east, +Y north";
const MAX_FEATURES = 3000;
const MAX_TEXT_LENGTH = 5 * 1024 * 1024;
const WGS84_A = 6_378_137;
const WGS84_F = 1 / 298.257223563;
const DEG = Math.PI / 180;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkedAnchor(value: unknown): GeoJsonAnchor {
  if (!isRecord(value)) throw Error("GeoJSON needs an explicit X-Ray WGS84 anchor.");
  const longitude = value.longitude, latitude = value.latitude;
  if (typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)
    throw Error("Anchor longitude must be between -180 and 180 degrees.");
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -89.9 || latitude > 89.9)
    throw Error("Anchor latitude is too near a pole for the local tangent transform.");
  return { longitude, latitude };
}

function metresPerRadian(anchor: GeoJsonAnchor) {
  const latitude = anchor.latitude * DEG;
  const sin = Math.sin(latitude);
  const e2 = WGS84_F * (2 - WGS84_F);
  const w = 1 - e2 * sin * sin;
  const primeVertical = WGS84_A / Math.sqrt(w);
  const meridional = WGS84_A * (1 - e2) / Math.pow(w, 1.5);
  return { east: primeVertical * Math.cos(latitude), north: meridional };
}

function roundDegrees(value: number) {
  return Number(value.toFixed(12));
}

function localToWgs84(point: Point, anchor: GeoJsonAnchor): [number, number] {
  const scales = metresPerRadian(anchor);
  const longitude = anchor.longitude + (point[0] / 1000 / scales.east) / DEG;
  const latitude = anchor.latitude + (point[1] / 1000 / scales.north) / DEG;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)
    throw Error("A reference line falls outside the WGS84 coordinate range at this anchor.");
  return [roundDegrees(longitude), roundDegrees(latitude)];
}

function wgs84ToLocal(point: unknown, anchor: GeoJsonAnchor): Point {
  if (!Array.isArray(point) || point.length !== 2 || point.some(v => typeof v !== "number" || !Number.isFinite(v)))
    throw Error("GeoJSON coordinates must be finite WGS84 longitude/latitude pairs.");
  const longitude = point[0] as number, latitude = point[1] as number;
  if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90)
    throw Error("GeoJSON coordinates must be inside WGS84 longitude/latitude ranges.");
  const scales = metresPerRadian(anchor);
  const x = (longitude - anchor.longitude) * DEG * scales.east * 1000;
  const y = (latitude - anchor.latitude) * DEG * scales.north * 1000;
  const rounded: Point = [Number(x.toFixed(6)), Number(y.toFixed(6))];
  if (rounded.some(v => Math.abs(v) > 1e6))
    throw Error("GeoJSON reference line is outside the supported local range of plus or minus 1,000,000 mm.");
  return rounded;
}

export function exportReferenceGeoJson(projectValue: ArchitectProject, anchorValue: GeoJsonAnchor): string {
  const anchor = checkedAnchor(anchorValue);
  const project = validateProject(projectValue);
  if (!project.lines.length) throw Error("No reference lines to export as GeoJSON.");
  if (project.lines.length > MAX_FEATURES) throw Error("GeoJSON export is limited to 3000 reference lines.");
  const features = project.lines.map(line => {
    const level = project.levels.find(item => item.id === line.levelId);
    const coordinates = [localToWgs84(line.a, anchor), localToWgs84(line.b, anchor)];
    return {
      type: "Feature",
      id: line.id,
      properties: {
        xrayType: "reference-line",
        xrayId: line.id,
        xrayRevision: line.revision,
        xrayLevelId: line.levelId,
        xrayLevelName: level?.name ?? "Ground",
        xrayUnits: "mm",
      },
      geometry: { type: "LineString", coordinates },
    };
  });
  const positions = features.flatMap(feature => feature.geometry.coordinates);
  const longitudes = positions.map(point => point[0]), latitudes = positions.map(point => point[1]);
  const bbox = [Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)];
  return JSON.stringify({
    type: "FeatureCollection",
    bbox,
    xrayFormat: PROFILE,
    xrayUnits: "mm",
    xrayAnchor: anchor,
    xrayCoordinateModel: COORDINATE_MODEL,
    features,
  }, null, 2) + "\n";
}

export function importReferenceGeoJson(
  text: string,
  targetValue: ArchitectProject,
  targetOrigin: Point = [0, 0],
): GeoJsonImportResult {
  if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH)
    throw Error("GeoJSON file exceeds the 5 MB limit.");
  if (!Array.isArray(targetOrigin) || targetOrigin.length !== 2 || targetOrigin.some(value => !Number.isFinite(value)))
    throw Error("The target project origin must contain finite X and Y millimetre values.");
  if (targetOrigin.some(value => Math.abs(value) > 1e6))
    throw Error("The target project origin must stay within plus or minus 1,000,000 mm.");
  let input: unknown;
  try { input = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw Error("This file is not valid GeoJSON JSON."); }
  if (!isRecord(input) || input.type !== "FeatureCollection" || !Array.isArray(input.features))
    throw Error("GeoJSON must be a FeatureCollection.");
  const anchor = checkedAnchor(input.xrayAnchor);
  if (input.xrayFormat !== PROFILE || input.xrayUnits !== "mm" || input.xrayCoordinateModel !== COORDINATE_MODEL)
    throw Error("Only the X-Ray reference-line profile with millimetre units can be imported.");
  if (input.features.length > MAX_FEATURES) throw Error("GeoJSON import is limited to 3000 features.");
  const target = validateProject(targetValue);
  const warnings = new Set<string>();
  const lines: ArchitectProject["lines"] = [];
  const usedIds = new Set<string>();
  for (const collection of [target.levels, target.walls, target.openings, target.slabs, target.roofs, target.lines, target.circles, target.arcs, target.polylines ?? [], target.splines ?? [], target.grids, target.roomTags, target.dimensions, target.freeDimensions ?? []])
    for (const item of collection) usedIds.add(item.id);
  for (const featureValue of input.features) {
    if (!isRecord(featureValue) || featureValue.type !== "Feature" || !isRecord(featureValue.properties)) {
      warnings.add("A feature without GeoJSON Feature properties was skipped.");
      continue;
    }
    if (featureValue.properties.xrayType !== "reference-line") {
      warnings.add("Features other than X-Ray reference lines were skipped.");
      continue;
    }
    if (!isRecord(featureValue.geometry) || featureValue.geometry.type !== "LineString")
      throw Error("X-Ray reference-line features must use GeoJSON LineString geometry.");
    const coordinates = featureValue.geometry.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length !== 2)
      throw Error("Each X-Ray reference line must have exactly two WGS84 positions.");
    const sourceA = wgs84ToLocal(coordinates[0], anchor), sourceB = wgs84ToLocal(coordinates[1], anchor);
    const a: Point = [sourceA[0] + targetOrigin[0], sourceA[1] + targetOrigin[1]];
    const b: Point = [sourceB[0] + targetOrigin[0], sourceB[1] + targetOrigin[1]];
    if ([...a, ...b].some(value => Math.abs(value) > 1e6))
      throw Error("The imported reference line would fall outside the target project's plus or minus 1,000,000 mm coordinate range.");
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) {
      warnings.add("Reference lines shorter than 1 mm were skipped.");
      continue;
    }
    const requestedLevel = featureValue.properties.xrayLevelName;
    let level = typeof requestedLevel === "string"
      ? target.levels.find(item => item.name.toLocaleLowerCase() === requestedLevel.toLocaleLowerCase())
      : undefined;
    if (!level) {
      level = target.levels[0];
      warnings.add("A reference line's source level was not present; it was assigned to " + level.name + ".");
    }
    let id = "geojson-" + uuid();
    while (usedIds.has(id)) id = "geojson-" + uuid();
    usedIds.add(id);
    lines.push({ id, revision: 1, levelId: level.id, a, b });
  }
  if (!lines.length) throw Error("No supported X-Ray reference lines were found in this GeoJSON file.");
  if (target.lines.length + lines.length > MAX_FEATURES)
    throw Error("The project would exceed its 3000 reference-line limit.");
  const project = structuredClone(target);
  project.lines.push(...lines);
  return { project: validateProject(project), importedLines: lines.length, warnings: [...warnings] };
}
