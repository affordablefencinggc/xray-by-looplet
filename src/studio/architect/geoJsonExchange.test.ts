import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { emptyProject } from "./model.ts";
import { exportReferenceGeoJson, importReferenceGeoJson } from "./geoJsonExchange.ts";

test("imported reference ids avoid existing polyline and spline ids without changing either curve", (t) => {
  const target = emptyProject("curve-id-target"), levelId = target.levels[0]!.id;
  const ids = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as ReturnType<typeof crypto.randomUUID>);
  target.polylines = [{ id: "geojson-" + ids[0], revision: 1, levelId, points: [[0, 0], [1000, 0]], closed: false }];
  target.splines = [{ id: "geojson-" + ids[1], revision: 1, levelId, controlPoints: [[0, 1000], [1000, 2000], [2000, 2000], [3000, 1000]], tolerance: 0.25 }];
  const before = structuredClone(target);
  const text = exportReferenceGeoJson(sourceProject(), { longitude: 151.2, latitude: -33.86 });
  let calls = 0;
  t.mock.method(crypto, "randomUUID", () => { assert.ok(calls < ids.length, "id allocation terminates after skipping occupied curve ids"); return ids[calls++]!; });
  const imported = importReferenceGeoJson(text, target);
  assert.equal(imported.importedLines, 2);
  assert.deepEqual(imported.project.lines.map((line) => line.id), ids.slice(2).map((id) => "geojson-" + id));
  assert.deepEqual(imported.project.polylines, before.polylines);
  assert.deepEqual(imported.project.splines, before.splines);
  assert.deepEqual(target, before, "the target is not mutated by import");
});

test("the GeoJSON reference-line profile omits polylines and splines from its exported features", () => {
  const p = sourceProject(), levelId = p.levels[0]!.id;
  p.polylines = [{ id: "export-poly", revision: 1, levelId, points: [[0, 0], [1000, 0]], closed: false }];
  p.splines = [{ id: "export-spline", revision: 1, levelId, controlPoints: [[0, 1000], [1000, 2000], [2000, 2000], [3000, 1000]], tolerance: 0.25 }];
  const collection = JSON.parse(exportReferenceGeoJson(p, { longitude: 151.2, latitude: -33.86 }));
  assert.equal(collection.features.length, p.lines.length);
  assert.deepEqual(collection.features.map((feature: { id: string }) => feature.id), p.lines.map((line) => line.id));
});

function sourceProject() {
  const project = emptyProject("geojson-source");
  const levelId = project.levels[0].id;
  project.lines.push(
    { id: "reference-east-north", revision: 3, levelId, a: [0, 0], b: [1000, 2000] },
    { id: "reference-west", revision: 1, levelId, a: [1000, 2000], b: [-500, 250] },
  );
  return project;
}

test("exports RFC 7946 WGS84 LineString features and declares the millimetre anchor in foreign metadata", () => {
  const project = sourceProject();
  const text = exportReferenceGeoJson(project, { longitude: 151.2, latitude: -33.86 });
  const collection = JSON.parse(text);
  assert.equal(collection.type, "FeatureCollection");
  assert.equal(collection.xrayFormat, "xray.reference-lines/v1");
  assert.equal(collection.xrayUnits, "mm");
  assert.deepEqual(collection.xrayAnchor, { longitude: 151.2, latitude: -33.86 });
  assert.equal(collection.xrayCoordinateModel, "WGS84 local tangent-plane offsets in millimetres from xrayAnchor; +X east, +Y north");
  assert.equal(collection.features.length, 2);
  assert.equal(collection.features[0].type, "Feature");
  assert.equal(collection.features[0].geometry.type, "LineString");
  assert.equal(collection.features[0].properties.xrayType, "reference-line");
  assert.equal(collection.features[0].properties.xrayLevelName, "Ground");
  const [origin, endpoint] = collection.features[0].geometry.coordinates;
  assert.deepEqual(origin, [151.2, -33.86]);
  assert.ok(endpoint[0] > origin[0], "east is increasing longitude");
  assert.ok(endpoint[1] > origin[1], "north is increasing latitude");
  assert.ok(endpoint[0] < 151.201 && endpoint[1] < -33.85, "one- and two-metre offsets remain local to the supplied anchor");
});

test("imports its anchored features as additive reference lines and reverses the WGS84 local transform", () => {
  const source = sourceProject();
  const text = exportReferenceGeoJson(source, { longitude: 151.2, latitude: -33.86 });
  const target = emptyProject("geojson-target");
  target.name = "Keep this project";
  target.notes = "Existing content stays";
  target.lines.push({ id: "existing-line", revision: 4, levelId: target.levels[0].id, a: [-20, 10], b: [30, 40] });
  const before = structuredClone(target);
  const imported = importReferenceGeoJson(text, target);
  assert.equal(imported.importedLines, 2);
  assert.deepEqual(imported.project.lines[0], before.lines[0]);
  assert.equal(imported.project.name, before.name);
  assert.equal(imported.project.notes, before.notes);
  for (const [index, line] of source.lines.entries()) {
    const roundTripped = imported.project.lines[index + 1];
    for (const axis of [0, 1] as const) {
      assert.ok(Math.abs(roundTripped.a[axis] - line.a[axis]) < 0.1, "round trip is within 0.1 mm at endpoint A");
      assert.ok(Math.abs(roundTripped.b[axis] - line.b[axis]) < 0.1, "round trip is within 0.1 mm at endpoint B");
    }
  }
  assert.ok(imported.project.lines.slice(1).every(line => line.levelId === target.levels[0].id));
  assert.equal(new Set(imported.project.lines.map(line => line.id)).size, 3, "imported ids do not collide with existing references");
});

test("maps the file anchor to the chosen target project origin", () => {
  const source = sourceProject();
  const text = exportReferenceGeoJson(source, { longitude: 151.2, latitude: -33.86 });
  const imported = importReferenceGeoJson(text, emptyProject("geojson-target"), [500, -250]);
  assert.deepEqual(imported.project.lines[0].a, [500, -250]);
  assert.ok(Math.abs(imported.project.lines[0].b[0] - 1500) < 0.1);
  assert.ok(Math.abs(imported.project.lines[0].b[1] - 1750) < 0.1);
});

test("rejects an unanchored or differently profiled GeoJSON collection instead of guessing its local transform", () => {
  const unanchored = JSON.stringify({ type: "FeatureCollection", features: [] });
  assert.throws(() => importReferenceGeoJson(unanchored, emptyProject("geojson-target")), /X-Ray WGS84 anchor/i);
  const wrongProfile = JSON.stringify({ type: "FeatureCollection", xrayFormat: "other", xrayUnits: "mm", xrayAnchor: { longitude: 0, latitude: 0 }, xrayCoordinateModel: "WGS84 local tangent-plane offsets in millimetres from xrayAnchor; +X east, +Y north", features: [] });
  assert.throws(() => importReferenceGeoJson(wrongProfile, emptyProject("geojson-target")), /reference-line profile/i);
  const wrongTransform = JSON.parse(exportReferenceGeoJson(sourceProject(), { longitude: 0, latitude: 0 }));
  wrongTransform.xrayCoordinateModel = "unknown transform";
  assert.throws(() => importReferenceGeoJson(JSON.stringify(wrongTransform), emptyProject("geojson-target")), /reference-line profile/i);
  const anchored = exportReferenceGeoJson(sourceProject(), { longitude: 0, latitude: 0 });
  assert.equal(importReferenceGeoJson("\uFEFF" + anchored, emptyProject("geojson-target")).importedLines, 2);
});

test("refuses invalid anchors, malformed coordinates, and local coordinates outside the model limit", () => {
  const project = sourceProject();
  assert.throws(() => exportReferenceGeoJson(project, { longitude: 181, latitude: 0 }), /longitude/i);
  assert.throws(() => exportReferenceGeoJson(project, { longitude: 0, latitude: 90 }), /near a pole/i);
  const valid = JSON.parse(exportReferenceGeoJson(project, { longitude: 0, latitude: 0 }));
  valid.features[0].geometry.coordinates[1] = [Infinity, 0];
  assert.throws(() => importReferenceGeoJson(JSON.stringify(valid), emptyProject("geojson-target")), /finite WGS84/i);
  const tooFar = JSON.parse(exportReferenceGeoJson(project, { longitude: 0, latitude: 0 }));
  tooFar.features[0].geometry.coordinates[1] = [0.02, 0];
  assert.throws(() => importReferenceGeoJson(JSON.stringify(tooFar), emptyProject("geojson-target")), /outside the supported local range/i);
  assert.throws(() => importReferenceGeoJson(exportReferenceGeoJson(project, { longitude: 0, latitude: 0 }), emptyProject("geojson-target"), [1e6, 0]), /target project.*coordinate range/i);
});

test("rejects an over-limit GeoJSON text before parsing it", () => {
  assert.throws(() => importReferenceGeoJson(" ".repeat(5 * 1024 * 1024 + 1), emptyProject("geojson-target")), /5 MB limit/i);
});

test("the browser exchange checks the GeoJSON file byte limit before reading file text", () => {
  const component = readFileSync(new URL("./ArchitectCadExchange.tsx", import.meta.url), "utf8");
  const start = component.indexOf("function importGeoJsonFile");
  const sizeCheck = component.indexOf("file.size > 5 * 1024 * 1024", start);
  const readText = component.indexOf("await file.text()", start);
  assert.ok(start >= 0 && sizeCheck > start && readText > sizeCheck, "the 5 MB check must precede file.text()");
});

test("rejects export when no authored reference line exists and caps features at the project limit", () => {
  const empty = emptyProject("geojson-empty");
  assert.throws(() => exportReferenceGeoJson(empty, { longitude: 0, latitude: 0 }), /No reference lines/i);
  const many = emptyProject("geojson-many");
  const levelId = many.levels[0].id;
  many.lines = Array.from({ length: 3001 }, (_, index) => ({
    id: "line-" + index,
    revision: 1,
    levelId,
    a: [index, 0] as [number, number],
    b: [index + 1, 1] as [number, number],
  }));
  assert.throws(() => exportReferenceGeoJson(many, { longitude: 0, latitude: 0 }), /3000/i);
});
