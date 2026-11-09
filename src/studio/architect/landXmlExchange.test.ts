import assert from "node:assert/strict";
import test from "node:test";
import { emptyProject, validateProject } from "./model.ts";
import { exportLandXml, importLandXml, importLandXmlDocument } from "./landXmlExchange.ts";

const ns = "http://www.landxml.org/schema/LandXML-1.2";
function element(name: string, attributes: Record<string, string> = {}, text = "", children: Element[] = []): Element {
  return {
    localName: name,
    namespaceURI: ns,
    children,
    textContent: text,
    getAttribute: (key: string) => attributes[key] ?? null,
  } as unknown as Element;
}
function document(children: Element[]): Document {
  return { documentElement: element("LandXML", { version: "1.2" }, "", children) } as unknown as Document;
}
function meterFixture(surfaceFace = "1 2 3", includeCurve = false, options: {
  start?: string;
  end?: string;
  direction?: string;
  lineLength?: string;
  alignmentLength?: string;
  extraLineStart?: string;
  extraLineEnd?: string;
  extraFaces?: string[];
  profiles?: boolean;
  surfacePoints?: [string, string, string];
  unitKind?: "Metric" | "Imperial";
  linearUnit?: string;
} = {}) {
  const line = element("Line", { dir: options.direction ?? "90", length: options.lineLength ?? "1.5" }, "", [
    element("Start", {}, options.start ?? "100 200"),
    element("End", {}, options.end ?? "100 201.5"),
  ]);
  const extraLine = options.extraLineStart && options.extraLineEnd
    ? [element("Line", { dir: "90", length: "1" }, "", [
      element("Start", {}, options.extraLineStart),
      element("End", {}, options.extraLineEnd),
    ])]
    : [];
  const geometry = element("CoordGeom", {}, "", [line, ...extraLine, ...(includeCurve ? [element("Curve", { rot: "cw" }, "")] : [])]);
  const alignment = element("Alignment", {
    name: "Centerline",
    staStart: "100",
    length: options.alignmentLength ?? "1.5",
  }, "", [geometry, ...(options.profiles ? [element("Profiles")] : [])]);
  const points = element("Pnts", {}, "", [
    element("P", { id: "1" }, options.surfacePoints?.[0] ?? "100 200 3"),
    element("P", { id: "2" }, options.surfacePoints?.[1] ?? "100 210 4"),
    element("P", { id: "3" }, options.surfacePoints?.[2] ?? "110 200 5"),
  ]);
  const faces = [
    element("Faces", {}, "", [element("F", {}, surfaceFace)]),
    ...(options.extraFaces ?? []).map((face) => element("Faces", {}, "", [element("F", {}, face)])),
  ];
  const surface = element("Surface", { name: "Existing ground" }, "", [
    element("Definition", { surfType: "TIN" }, "", [points, ...faces]),
  ]);
  const unit = element(options.unitKind ?? "Metric", {
    linearUnit: options.linearUnit ?? "meter",
    angularUnit: "decimal degrees",
  });
  return document([
    element("Units", {}, "", [unit]),
    element("Alignments", {}, "", [alignment]),
    element("Surfaces", {}, "", [surface]),
  ]);
}

test("exports straight alignments and TIN surfaces in metres with LandXML northing/easting order", () => {
  const project = Object.assign(emptyProject("job-landxml-export"), {
    landXml: {
      alignments: [{
        id: "alignment-1",
        name: "Main & Stage",
        stationStartMm: 0,
        points: [[0, 0], [1500, 0], [1500, 2000]],
      }],
      surfaces: [{
        id: "surface-1",
        name: "Existing ground",
        points: [[0, 0, 0], [1500, 0, 100], [0, 2000, 200]],
        faces: [[0, 1, 2]],
      }],
    },
  });

  const xml = exportLandXml(project);
  assert.match(xml, /<LandXML[^>]+version="1\.2"/);
  assert.match(xml, /<Metric[^>]+linearUnit="meter"/);
  assert.match(xml, /<Alignment[^>]+name="Main &amp; Stage"/);
  assert.match(xml, /<Start>0 0<\/Start>\s*<End>0 1\.5<\/End>/);
  assert.match(xml, /<P id="2">0 1\.5 0\.1<\/P>/);
  assert.match(xml, /<F>1 2 3<\/F>/);
});

test("imports metre alignments and TINs as millimetres, mapping northing/easting to project y/x and keeping existing civil data", () => {
  const project = Object.assign(emptyProject("job-landxml-import"), {
    landXml: {
      alignments: [{ id: "kept", name: "Kept route", stationStartMm: 0, points: [[0, 0], [1000, 0]] }],
      surfaces: [],
    },
  });

  const result = importLandXmlDocument(meterFixture(), project);
  assert.equal(result.alignmentsImported, 1);
  assert.equal(result.surfacesImported, 1);
  assert.equal(result.project.landXml?.alignments.length, 2);
  assert.equal(result.project.landXml?.alignments[0]?.name, "Kept route");
  assert.deepEqual(result.project.landXml?.alignments[1]?.points, [[200000, 100000], [201500, 100000]]);
  assert.deepEqual(result.project.landXml?.surfaces[0]?.points, [[200000, 100000, 3000], [210000, 100000, 4000], [200000, 110000, 5000]]);
  assert.deepEqual(result.project.landXml?.surfaces[0]?.faces, [[0, 1, 2]]);
});

test("rejects a TIN face that references a missing point instead of silently dropping it", () => {
  assert.throws(() => importLandXmlDocument(meterFixture("1 2 9"), emptyProject("job-landxml-invalid-face")), /face.*point|point.*face/i);
});

test("refuses unsupported alignment curves rather than flattening or omitting them", () => {
  assert.throws(() => importLandXmlDocument(meterFixture("1 2 3", true), emptyProject("job-landxml-curve")), /Curve.*not supported|unsupported.*Curve/i);
});

test("keeps the supported horizontal alignment when a vertical profile is present and reports the omission", () => {
  const result = importLandXmlDocument(meterFixture("1 2 3", false, { profiles: true }), emptyProject("job-landxml-profile"));
  assert.equal(result.alignmentsImported, 1);
  assert.deepEqual(result.project.landXml?.alignments[0]?.points, [[200000, 100000], [201500, 100000]]);
  assert.match(result.warnings.join(" "), /vertical profiles are not imported/i);
});

test("imports every Faces collection in a TIN definition, including opposite face order", () => {
  const result = importLandXmlDocument(meterFixture("1 2 3", false, { extraFaces: ["1 3 2"] }), emptyProject("job-landxml-face-sets"));
  assert.deepEqual(result.project.landXml?.surfaces[0]?.faces, [[0, 1, 2], [0, 2, 1]]);
});

test("accepts a non-degenerate vertical 3D TIN face and does not require one winding direction", () => {
  const project = Object.assign(emptyProject("job-landxml-vertical-face"), {
    landXml: {
      alignments: [],
      surfaces: [{
        id: "vertical-surface",
        name: "Vertical face",
        points: [[0, 0, 0], [0, 1000, 0], [0, 0, 1000]],
        faces: [[0, 1, 2]],
      }],
    },
  });
  assert.equal(validateProject(project).landXml?.surfaces[0]?.faces.length, 1);
});

test("rejects an alignment with a 0.5 mm gap instead of silently snapping the next line", () => {
  const fixture = meterFixture("1 2 3", false, {
    extraLineStart: "100 201.5005",
    extraLineEnd: "100 202.5005",
    alignmentLength: "2.5005",
  });
  assert.throws(() => importLandXmlDocument(fixture, emptyProject("job-landxml-gap")), /disconnected line segments/i);
});

test("preserves positive sub-millimetre alignment segments", () => {
  const fixture = meterFixture("1 2 3", false, {
    start: "100 200",
    end: "100 200.0005",
    lineLength: "0.0005",
    alignmentLength: "0.0005",
  });
  const result = importLandXmlDocument(fixture, emptyProject("job-landxml-submillimetre"));
  assert.deepEqual(result.project.landXml?.alignments[0]?.points, [[200000, 100000], [200000.5, 100000]]);
});

test("rejects a reported line length that differs from its endpoints by 9 mm", () => {
  const fixture = meterFixture("1 2 3", false, { lineLength: "1.491", alignmentLength: "1.491" });
  assert.throws(() => importLandXmlDocument(fixture, emptyProject("job-landxml-length-mismatch")), /length does not match/i);
});

test("uses the precision of a reported direction instead of a blanket half-degree allowance", () => {
  const fixture = meterFixture("1 2 3", false, { direction: "90.4" });
  assert.throws(() => importLandXmlDocument(fixture, emptyProject("job-landxml-direction-mismatch")), /direction does not match/i);
});

test("refuses a direction token whose exponent makes its stated precision non-finite", () => {
  const fixture = meterFixture("1 2 3", false, { direction: "0e400" });
  assert.throws(() => importLandXmlDocument(fixture, emptyProject("job-landxml-direction-precision")), /precision is invalid/i);
});

test("converts a US survey foot to 1200/3937 metres without a 0.3048 approximation", () => {
  const fixture = meterFixture("1 2 3", false, {
    start: "0 0",
    end: "0 1",
    lineLength: "1",
    alignmentLength: "1",
    unitKind: "Imperial",
    linearUnit: "USSurveyFoot",
  });
  const result = importLandXmlDocument(fixture, emptyProject("job-landxml-survey-foot"));
  assert.deepEqual(result.project.landXml?.alignments[0]?.points, [[0, 0], [(1200 / 3937) * 1000, 0]]);
});

test("rejects DTD and entity declarations before invoking the XML parser", () => {
  let parsed = false;
  assert.throws(
    () => importLandXml("<!DOCTYPE LandXML [<!ENTITY x SYSTEM 'file:///secret'>]><LandXML/>", emptyProject("job-landxml-dtd"), () => {
      parsed = true;
      return meterFixture();
    }),
    /DTD|entity/i,
  );
  assert.equal(parsed, false);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// I-05 fix (chief GO 2026-11-10): the export writes each line's dir from the coordinates it writes. The export carries metres to six decimals
// (a micrometre) but computed dir from the unrounded stored millimetres, so an alignment imported from inches, feet, US survey feet or yards
// was refused by the importer's own direction check when the app's export was offered back. Nine units, three decimals in the unit as a survey
// writes them, two oblique lines; the four that failed on the tip and the five that never did (a coordinate already on the micrometre grid does not move).

/** A minimal reader for the exporter's own regular output (one element per line), producing the same fake elements the other tests use. */
function parseExported(xml: string): Document {
  const root: Element[] = [], stack: Array<{ attributes: Record<string, string>; children: Element[]; text: string }> = [];
  for (const token of xml.replace(/<\?xml[^>]*\?>/, "").matchAll(/<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z:]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)) {
    const [, closing, name, attributeText, selfClosing, text] = token;
    if (text !== undefined) { if (stack.length) stack.at(-1)!.text += text; continue; }
    if (closing) { stack.pop(); continue; }
    const attributes = Object.fromEntries([...(attributeText ?? "").matchAll(/([A-Za-z:]+)="([^"]*)"/g)].map((m) => [m[1], m[2].replaceAll("&amp;", "&")]));
    const open = { attributes, children: [] as Element[], text: "" };
    const node = { localName: name, namespaceURI: ns, children: open.children, get textContent() { return open.text.trim(); }, getAttribute: (key: string) => attributes[key] ?? null } as unknown as Element;
    (stack.length ? stack.at(-1)!.children : root).push(node);
    if (!selfClosing) stack.push(open);
  }
  return { documentElement: root[0] } as unknown as Document;
}

const SURVEY_UNITS: Array<[string, "Metric" | "Imperial", number]> = [
  // unit, system, metres per unit
  ["millimeter", "Metric", 0.001], ["centimeter", "Metric", 0.01], ["meter", "Metric", 1], ["kilometer", "Metric", 1000], ["mile", "Imperial", 1609.344],
  ["inch", "Imperial", 0.0254], ["foot", "Imperial", 0.3048], ["USSurveyFoot", "Imperial", 1200 / 3937], ["yard", "Imperial", 0.9144],
];
const FAILED_BEFORE = new Set(["inch", "foot", "USSurveyFoot", "yard"]);
for (const [unit, system, metresPerUnit] of SURVEY_UNITS) {
  test(`the app's own LandXML export of an alignment surveyed in ${unit} (three decimals, two oblique lines) is accepted by the importer's own direction check${FAILED_BEFORE.has(unit) ? ", which it was not before" : ""}`, () => {
    const value = (metres: number) => Math.round((metres / metresPerUnit) * 1000) / 1000, three = (n: number) => n.toFixed(3);
    const points = [[500123.456, 6951234.567], [500223.789, 6951334.012], [500310.25, 6951290.5]].map(([e, n]) => [value(e), value(n)]); // [easting, northing] in the unit
    const azimuth = (a: number[], b: number[]) => ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
    const lines = [0, 1].map((i) => element("Line", { dir: azimuth(points[i], points[i + 1]).toFixed(12), length: Math.hypot(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]).toFixed(9) }, "", [
      element("Start", {}, `${three(points[i][1])} ${three(points[i][0])}`), element("End", {}, `${three(points[i + 1][1])} ${three(points[i + 1][0])}`),
    ]));
    const total = [0, 1].reduce((sum, i) => sum + Math.hypot(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]), 0);
    const fixture = document([
      element("Units", {}, "", [element(system, { linearUnit: unit, angularUnit: "decimal degrees" })]),
      element("Alignments", {}, "", [element("Alignment", { name: "Survey centreline", length: total.toFixed(9), staStart: "1000" }, "", [element("CoordGeom", {}, "", lines)])]),
    ]);
    const imported = importLandXmlDocument(fixture, emptyProject(`job-landxml-${unit}`));
    const stored = imported.project.landXml!.alignments[0].points;
    assert.equal(stored.length, 3);
    assert.ok(stored.every((p, i) => Math.abs(p[0] - points[i][0] * metresPerUnit * 1000) < 1e-5 && Math.abs(p[1] - points[i][1] * metresPerUnit * 1000) < 1e-5), "the surveyed coordinates are stored in millimetres");
    const xml = exportLandXml(imported.project);
    // the importer's own allowance for a dir written to nine decimals is half a unit in the last place plus 1e-9 degrees, 1.5e-9: it is not loosened here
    const written = [...xml.matchAll(/<Line dir="([0-9.]+)"[^>]*>\s*<Start>([-0-9.]+) ([-0-9.]+)<\/Start>\s*<End>([-0-9.]+) ([-0-9.]+)<\/End>/g)];
    assert.equal(written.length, 2);
    for (const [, dir, startN, startE, endN, endE] of written) {
      const fromWritten = ((Math.atan2(Number(endE) - Number(startE), Number(endN) - Number(startN)) * 180) / Math.PI + 360) % 360;
      assert.ok(Math.abs(fromWritten - Number(dir)) <= 1.5e-9, `the exported dir ${dir} is within 1.5e-9 degrees of the azimuth of the coordinates written beside it (${fromWritten})`);
    }
    const again = importLandXmlDocument(parseExported(xml), emptyProject(`job-landxml-${unit}-again`));
    assert.equal(again.alignmentsImported, 1, "the export is accepted when offered back");
    // what comes back is the micrometre-rounded coordinate, within half a micrometre of what was stored
    const back = again.project.landXml!.alignments[0].points;
    assert.ok(back.every((p, i) => Math.abs(p[0] - stored[i][0]) <= 5.1e-4 && Math.abs(p[1] - stored[i][1]) <= 5.1e-4), "the coordinates differ by at most half a micrometre");
  });
}
