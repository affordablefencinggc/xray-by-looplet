import { validateProject, type ArchitectProject } from "./model.ts";

export const LANDXML_NAMESPACE = "http://www.landxml.org/schema/LandXML-1.2";
const SCHEMA_LOCATION = `${LANDXML_NAMESPACE} ${LANDXML_NAMESPACE}/LandXML-1.2.xsd`;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const UNIT_TO_MM: Readonly<Record<string, number>> = {
  millimeter: 1,
  centimeter: 10,
  meter: 1000,
  kilometer: 1_000_000,
  inch: 25.4,
  foot: 304.8,
  USSurveyFoot: (1200 / 3937) * 1000,
  yard: 914.4,
  mile: 1_609_344,
};

type LandXmlPoint2 = [number, number];
type LandXmlPoint3 = [number, number, number];
type DocumentParser = (xml: string) => Document;

export type LandXmlImportResult = {
  project: ArchitectProject;
  alignmentsImported: number;
  surfacesImported: number;
  warnings: string[];
};

type Units = { linearToMm: number; angularUnit: string | null };
const ALIGNMENT_JOIN_TOLERANCE_MM = 1e-6;
const REPORTED_LENGTH_TOLERANCE_MM = 0.01;

function directChildren(parent: Element, name?: string): Element[] {
  return Array.from(parent.children).filter((element) => !name || element.localName === name);
}

function child(parent: Element, name: string): Element | null {
  return directChildren(parent, name)[0] ?? null;
}

function requiredAttribute(element: Element, name: string, label: string): string {
  const value = element.getAttribute(name)?.trim();
  if (!value) throw Error(`LandXML ${label} is missing ${name}.`);
  return value;
}

function numberValue(value: string, label: string): number {
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) throw Error(`LandXML ${label} must be a finite number.`);
  return parsed;
}

function unitSettings(root: Element): Units {
  const units = child(root, "Units");
  if (!units) throw Error("LandXML units are required; no coordinate scale was guessed.");
  const declarations = [...directChildren(units, "Metric"), ...directChildren(units, "Imperial")];
  if (declarations.length !== 1) throw Error("LandXML must declare exactly one Metric or Imperial unit system.");
  const unitElement = declarations[0];
  const linearUnit = requiredAttribute(unitElement, "linearUnit", "units");
  const linearToMm = UNIT_TO_MM[linearUnit];
  if (!linearToMm) throw Error(`LandXML linear unit '${linearUnit}' is not supported.`);
  return { linearToMm, angularUnit: unitElement.getAttribute("angularUnit")?.trim() || null };
}

function parseCoordinate(text: string | null, factor: number, dimensions: 2 | 3, label: string): LandXmlPoint2 | LandXmlPoint3 {
  const values = (text ?? "").trim().split(/\s+/).filter(Boolean);
  if (values.length !== dimensions)
    throw Error(`LandXML ${label} must contain ${dimensions} Northing/Easting${dimensions === 3 ? "/elevation" : ""} values.`);
  const raw = values.map((value, index) => numberValue(value, `${label} coordinate ${index + 1}`));
  const mm = raw.map((value) => value * factor);
  if (mm.some((value) => !Number.isFinite(value) || Math.abs(value) > 1e12))
    throw Error(`LandXML ${label} is outside the supported coordinate range.`);
  return mm as LandXmlPoint2 | LandXmlPoint3;
}

function pointElement(element: Element, units: Units, label: string): LandXmlPoint2 {
  const parsed = parseCoordinate(element.textContent, units.linearToMm, 2, label) as LandXmlPoint2;
  // LandXML stores Northing, Easting; X-Ray stores X=Easting, Y=Northing.
  return [parsed[1], parsed[0]];
}

function horizontalLength(a: LandXmlPoint2, b: LandXmlPoint2): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function compareReportedLength(element: Element, measuredMm: number, units: Units, label: string) {
  const value = element.getAttribute("length");
  if (value === null) return;
  const reportedMm = numberValue(value, `${label} length`) * units.linearToMm;
  if (Math.abs(reportedMm - measuredMm) > REPORTED_LENGTH_TOLERANCE_MM)
    throw Error(`LandXML ${label} length does not match its coordinates.`);
}

function numericStep(value: string): number {
  const [coefficient, exponentText] = value.trim().toLowerCase().split("e");
  const fractionDigits = coefficient.includes(".") ? coefficient.length - coefficient.indexOf(".") - 1 : 0;
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  if (!Number.isInteger(exponent)) throw Error("LandXML measurement precision is invalid.");
  const step = 10 ** (exponent - fractionDigits);
  if (!Number.isFinite(step)) throw Error("LandXML measurement precision is invalid.");
  return step;
}

function degreesPerUnit(unit: string | null): number {
  if (unit === "decimal degrees") return 1;
  if (unit === "radians") return 180 / Math.PI;
  if (unit === "grads" || unit === "gradians") return 0.9;
  throw Error("LandXML alignment direction has no supported angular unit.");
}

function angleToDegrees(value: number, unit: string | null): number {
  return value * degreesPerUnit(unit);
}

function directionDifference(a: number, b: number): number {
  const difference = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return difference;
}

function compareReportedDirection(element: Element, start: LandXmlPoint2, end: LandXmlPoint2, units: Units, label: string) {
  const value = element.getAttribute("dir");
  if (value === null) return;
  const expected = ((Math.atan2(end[0] - start[0], end[1] - start[1]) * 180) / Math.PI + 360) % 360;
  const reported = ((angleToDegrees(numberValue(value, `${label} direction`), units.angularUnit) % 360) + 360) % 360;
  const roundingTolerance = numericStep(value) * degreesPerUnit(units.angularUnit) / 2 + 1e-9;
  if (directionDifference(expected, reported) > roundingTolerance)
    throw Error(`LandXML ${label} direction does not match its coordinates.`);
}

function parseAlignment(element: Element, units: Units) {
  const name = requiredAttribute(element, "name", "alignment");
  const geometry = child(element, "CoordGeom");
  if (!geometry) throw Error(`LandXML alignment '${name}' has no CoordGeom.`);
  const segments = directChildren(geometry);
  if (!segments.length) throw Error(`LandXML alignment '${name}' has no supported line geometry.`);
  const points: LandXmlPoint2[] = [];
  for (const segment of segments) {
    if (segment.localName !== "Line")
      throw Error(`LandXML alignment '${name}' contains ${segment.localName}, which is not supported; only straight lines are imported.`);
    const startElement = child(segment, "Start");
    const endElement = child(segment, "End");
    if (!startElement || !endElement) throw Error(`LandXML alignment '${name}' has a line without Start or End.`);
    const start = pointElement(startElement, units, `${name} Start`);
    const end = pointElement(endElement, units, `${name} End`);
    if (horizontalLength(start, end) === 0) throw Error(`LandXML alignment '${name}' contains a zero-length line.`);
    compareReportedLength(segment, horizontalLength(start, end), units, `${name} line`);
    compareReportedDirection(segment, start, end, units, `${name} line`);
    if (!points.length) points.push(start);
    else {
      const previous = points[points.length - 1];
      if (horizontalLength(previous, start) > ALIGNMENT_JOIN_TOLERANCE_MM)
        throw Error(`LandXML alignment '${name}' has disconnected line segments.`);
    }
    points.push(end);
  }
  const measuredLength = points.slice(1).reduce((sum, point, index) => sum + horizontalLength(points[index], point), 0);
  compareReportedLength(element, measuredLength, units, `alignment '${name}'`);
  const station = element.getAttribute("staStart");
  const stationStartMm = station === null ? 0 : numberValue(station, `${name} start station`) * units.linearToMm;
  return { id: crypto.randomUUID(), name, stationStartMm, points };
}

function parseSurface(element: Element, units: Units) {
  const name = requiredAttribute(element, "name", "surface");
  const definition = child(element, "Definition");
  if (!definition || definition.getAttribute("surfType") !== "TIN")
    throw Error(`LandXML surface '${name}' is not a supported TIN.`);
  const pointsElement = child(definition, "Pnts");
  const facesElements = directChildren(definition, "Faces");
  if (!pointsElement || !facesElements.length) throw Error(`LandXML TIN '${name}' must include Pnts and Faces.`);
  const pointIds = new Map<string, number>();
  const points: LandXmlPoint3[] = [];
  for (const point of directChildren(pointsElement, "P")) {
    const id = requiredAttribute(point, "id", `${name} surface point`);
    if (pointIds.has(id)) throw Error(`LandXML TIN '${name}' has duplicate point id '${id}'.`);
    const coordinates = parseCoordinate(point.textContent, units.linearToMm, 3, `${name} point ${id}`) as LandXmlPoint3;
    const [northing, easting, elevation] = coordinates;
    pointIds.set(id, points.length);
    points.push([easting, northing, elevation]);
  }
  const faces = facesElements.flatMap((facesElement) => directChildren(facesElement, "F")).map((face, index) => {
    const ids = (face.textContent ?? "").trim().split(/\s+/).filter(Boolean);
    if (ids.length !== 3) throw Error(`LandXML TIN '${name}' face ${index + 1} must reference three points.`);
    return ids.map((id) => {
      const pointIndex = pointIds.get(id);
      if (pointIndex === undefined) throw Error(`LandXML TIN '${name}' face ${index + 1} references missing point '${id}'.`);
      return pointIndex;
    }) as [number, number, number];
  });
  return { id: crypto.randomUUID(), name, points, faces };
}

export function importLandXmlDocument(document: Document, project: ArchitectProject): LandXmlImportResult {
  const root = document.documentElement;
  if (!root || root.localName === "parsererror") throw Error("LandXML could not be parsed as XML.");
  if (root.localName !== "LandXML" || root.namespaceURI !== LANDXML_NAMESPACE)
    throw Error("File must use the LandXML 1.2 namespace.");
  if (root.getAttribute("version") !== "1.2") throw Error("Only LandXML version 1.2 is supported.");
  const units = unitSettings(root);
  const alignmentsNode = child(root, "Alignments");
  const surfacesNode = child(root, "Surfaces");
  const alignments = alignmentsNode ? directChildren(alignmentsNode, "Alignment").map((alignment) => parseAlignment(alignment, units)) : [];
  const surfaces = surfacesNode ? directChildren(surfacesNode, "Surface").map((surface) => parseSurface(surface, units)) : [];
  if (!alignments.length && !surfaces.length) throw Error("LandXML contains no supported alignments or TIN surfaces.");

  const warnings: string[] = [];
  if (child(root, "CoordinateSystem"))
    warnings.push("Coordinate-system metadata is not transformed; coordinates are kept as numeric X/Y in the project's local coordinate space.");
  if (surfacesNode && directChildren(surfacesNode, "Surface").some((surface) => child(surface, "SourceData")))
    warnings.push("Surface SourceData breaklines and contours are not imported; the TIN points and faces are retained.");
  const handled = new Set(["Units", "Application", "Author", "CoordinateSystem", "Alignments", "Surfaces"]);
  const omitted = directChildren(root).map((element) => element.localName).filter((name) => !handled.has(name));
  if (omitted.length) warnings.push(`Not imported: ${[...new Set(omitted)].join(", ")}.`);
  if (alignmentsNode && directChildren(alignmentsNode, "Alignment").some((alignment) => child(alignment, "Profiles")))
    warnings.push("Vertical profiles are not imported.");

  const current = project.landXml ?? { alignments: [], surfaces: [] };
  const nextProject = validateProject({
    ...project,
    revision: project.revision + 1,
    landXml: {
      alignments: [...current.alignments, ...alignments],
      surfaces: [...current.surfaces, ...surfaces],
    },
  });
  return { project: nextProject, alignmentsImported: alignments.length, surfacesImported: surfaces.length, warnings };
}

export function importLandXml(xml: string, project: ArchitectProject, parseDocument?: DocumentParser): LandXmlImportResult {
  if (!xml.trim() || new TextEncoder().encode(xml).byteLength > MAX_FILE_BYTES)
    throw Error("LandXML file is empty or exceeds 5 MB.");
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xml)) throw Error("LandXML DTD and entity declarations are not supported.");
  const parser = parseDocument ?? ((source) => new DOMParser().parseFromString(source, "application/xml"));
  const document = parser(xml);
  const parseError = Array.from(document.getElementsByTagName("parsererror"))[0];
  if (parseError) throw Error("LandXML is not well-formed XML.");
  return importLandXmlDocument(document, project);
}

function xmlEscape(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function meters(mm: number): string {
  const rounded = (mm / 1000).toFixed(6);
  return rounded.replace(/(?:\.0+|(?<=\.[0-9]*?)0+)$/, "").replace(/\.$/, "");
}

function azimuthDegrees(start: LandXmlPoint2, end: LandXmlPoint2): number {
  return ((Math.atan2(end[0] - start[0], end[1] - start[1]) * 180) / Math.PI + 360) % 360;
}

export function exportLandXml(project: ArchitectProject): string {
  const validated = validateProject(project);
  const landXml = validated.landXml ?? { alignments: [], surfaces: [] };
  if (!landXml.alignments.length && !landXml.surfaces.length)
    throw Error("There are no LandXML alignments or TIN surfaces to export.");
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<LandXML xmlns="${LANDXML_NAMESPACE}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${SCHEMA_LOCATION}" version="1.2">`,
    '  <Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter" angularUnit="decimal degrees" /></Units>',
  ];
  if (landXml.alignments.length) {
    lines.push("  <Alignments>");
    for (const alignment of landXml.alignments) {
      const lengthMm = alignment.points.slice(1).reduce((sum, point, index) => sum + horizontalLength(alignment.points[index], point), 0);
      lines.push(`    <Alignment name="${xmlEscape(alignment.name)}" length="${meters(lengthMm)}" staStart="${meters(alignment.stationStartMm)}">`);
      lines.push("      <CoordGeom>");
      for (let index = 1; index < alignment.points.length; index++) {
        const start = alignment.points[index - 1];
        const end = alignment.points[index];
        const lengthMm = horizontalLength(start, end);
        // The file carries metres to six decimals (a micrometre). dir is computed from those written coordinates, not from the unrounded stored millimetres,
        // so a reader that checks it against the coordinates (as this importer does, to about 1.5e-9 degrees) finds them consistent.
        const writtenMm = (point: LandXmlPoint2): LandXmlPoint2 => [Number(meters(point[0])) * 1000, Number(meters(point[1])) * 1000];
        lines.push(`        <Line dir="${azimuthDegrees(writtenMm(start), writtenMm(end)).toFixed(9)}" length="${meters(lengthMm)}">`);
        lines.push(`          <Start>${meters(start[1])} ${meters(start[0])}</Start>`);
        lines.push(`          <End>${meters(end[1])} ${meters(end[0])}</End>`);
        lines.push("        </Line>");
      }
      lines.push("      </CoordGeom>", "    </Alignment>");
    }
    lines.push("  </Alignments>");
  }
  if (landXml.surfaces.length) {
    lines.push("  <Surfaces>");
    for (const surface of landXml.surfaces) {
      lines.push(`    <Surface name="${xmlEscape(surface.name)}">`, '      <Definition surfType="TIN">', "        <Pnts>");
      surface.points.forEach((point, index) =>
        lines.push(`          <P id="${index + 1}">${meters(point[1])} ${meters(point[0])} ${meters(point[2])}</P>`),
      );
      lines.push("        </Pnts>", "        <Faces>");
      surface.faces.forEach((face) => lines.push(`          <F>${face[0] + 1} ${face[1] + 1} ${face[2] + 1}</F>`));
      lines.push("        </Faces>", "      </Definition>", "    </Surface>");
    }
    lines.push("  </Surfaces>");
  }
  lines.push("</LandXML>");
  return lines.join("\n");
}
