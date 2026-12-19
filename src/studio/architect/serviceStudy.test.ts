import { test } from "node:test";
import assert from "node:assert/strict";
import { newWall } from "./model.ts";
import { parseServiceRoutingResult } from "./serviceRouting.ts";
import { createBatchServiceStudy, createServiceStudy, parseServiceStudy, serviceStudyCurrent, serviceGeometryFingerprint } from "./serviceStudy.ts";
import { buildDesignedScene } from "./designedScene.ts";
import { serviceFixture as fixture } from "./serviceStudy.fixture.ts";

test("a bound report survives readback without files, project snapshot or annotations", () => {
  const { project, spec, report } = fixture();
  const result = parseServiceRoutingResult({ report, files: { "sheet.svg": "YQ==", "schedule.csv": "Yg==", "report.json": "e30=" } });
  const study = createServiceStudy(project, spec, result.report);
  assert.deepEqual(parseServiceStudy(JSON.parse(JSON.stringify(study))), study);
  assert.equal(study.routes[0].lengthMm, 1200);
  assert.equal(study.routes[0].bends, 1);
  assert.equal(study.sourceRevision, project.revision);
  assert.doesNotMatch(JSON.stringify(study), /levels|files|scope|notes/);
  spec.services[0].via![0][0] = 400;
  assert.equal(study.spec.services[0].via![0][0], 300);
  assert.throws(() => createServiceStudy(project, spec, report));
});

test("only a complete current calculation with matching design and input digest can be saved", () => {
  const { project, spec, report } = fixture();
  for (const change of [{ blocked: ["H1"] }, { status: "incomplete" }, { design: null },
    { design: { id: project.id, revision: 2 } }, { hashBasis: "file-bytes" }, { inputSha256: "0".repeat(64) },
    { routedLengthMm: 0 }, { clearance: 0 }, { services: [...report.services, ...report.services] }])
    assert.throws(() => createServiceStudy(project, spec, { ...report, ...change }));
  assert.throws(() => createServiceStudy({ ...project, revision: 2 }, spec, report));
  assert.throws(() => createServiceStudy(project, { ...spec, bendCost: 20 }, report));
});

test("Python's sorted ASCII design hash includes fractional, scientific and escaped Unicode values", () => {
  const { project, spec, report } = fixture();
  project.levels[0].id = "L1";
  project.levels[0].elevation = 0.000003929;
  project.name = "wall-\u{1F44B}\u007f\u2028";
  project.section = { a: [-1e-8, 542.734923742354], b: [0.0001, 0] };
  // Calculated independently by Python json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=True).
  report.designSha256 = "3e457d51ebb83aeaf1d2c8a8df6eb47eb8e504ab8fa22ab864d40284689d1151";
  assert.ok(createServiceStudy(project, spec, report));
  project.levels[0].elevation = 0;
  assert.throws(() => createServiceStudy(project, spec, report));
});

test("a waypoint route cannot double back into a non-adjacent run or pass through a reported obstacle", () => {
  const { project, spec, report, row } = fixture();
  const points = [...row.points.slice(0, -1), [700, 250, 300], [500, 250, 300], [500, 800, 300], row.end];
  assert.throws(() => createServiceStudy(project, spec, { ...report, routedLengthMm: 1600,
    services: [{ ...row, points, bends: 4, lengthMm: 1600 }] }));
  assert.throws(() => createServiceStudy(project, spec, { ...report,
    obstacles: [{ id: "XR-1", box: [[250, 100, 150], [300, 300, 400]] }] }));
});

test("independently rechecks every turn, terminal, waypoint, size, length and ordered service identity", () => {
  const { project, spec, report, row } = fixture();
  const [a, b, c, d, e] = row.points;
  for (const bad of [{ id: "h1" }, { trade: "fire" }, { size: [80, 100, 100] }, { status: "blocked" }, { start: b }, { end: b },
    { points: [b, c, d, e] }, { points: [a, b, c, d] }, { points: [a, c, b, d, e] }, { points: [a, b, d, e] },
    { points: [a, b, c, e] }, { points: [a, b, c, d, d, e] }, { points: [a, b, c, [510.5, 200, 300], d, e] },
    { lengthMm: 1199 }, { bends: 3 }])
    assert.throws(() => createServiceStudy(project, spec, { ...report, services: [{ ...row, ...bad }] }));
});

test("stored study refuses damaged geometry, changed request, alien keys and unreadable data", () => {
  const { project, spec, report } = fixture();
  const study = createServiceStudy(project, spec, report);
  for (const changed of [null, {}, { ...study, files: {} }, { ...study, sourceRevision: 2 }, { ...study, routes: [] },
    { ...study, spec: { ...study.spec, clearance: 100 } }, { ...study, routes: [{ ...study.routes[0], lengthMm: 3 }] }])
    assert.throws(() => parseServiceStudy(changed));
});

test("geometry staleness follows physical changes and undo, ignoring labels, annotation and revision", () => {
  const { project, spec, report } = fixture();
  const study = createServiceStudy(project, spec, report);
  const original = structuredClone(project);
  project.revision++;
  project.name = "New label";
  project.notes = "New note";
  project.levels[0].name = "Ground floor";
  project.grids.push({ id: "g", revision: 1, axis: "x", position: 1, label: "1" });
  assert.ok(serviceStudyCurrent(study, project));
  assert.equal(serviceStudyCurrent(study, { ...project, id: "different" }), false);
  const wall = newWall(project, project.levels[0].id, [0, 0], [500, 0]);
  project.walls.push(wall);
  assert.equal(serviceStudyCurrent(study, project), false);
  const fp = serviceGeometryFingerprint(project);
  wall.revision++;
  wall.name = "New wall name";
  wall.layers[0].rateM2 = 123;
  assert.equal(serviceGeometryFingerprint(project), fp);
  wall.layers[0].thickness += 1;
  assert.notEqual(serviceGeometryFingerprint(project), fp);
  assert.ok(serviceStudyCurrent(study, original));
  original.stairs = [{ id: "s", revision: 1, name: "Main", levelId: original.levels[0].id, layout: "straight",
    origin: [0, 0], width: 1000, length: 3000, riseMm: 2600 }];
  assert.equal(serviceStudyCurrent(study, original), false);
});

test("multi-storey batch MEP study validates, round-trips, renders 3D trade meshes, and invalidates on elevator edits", () => {
  const { project, spec } = fixture();
  project.walls.push(newWall(project, project.levels[0]!.id, [0, 0], [4000, 0]));
  const batchSpec = {
    schema: "xray.service-batch/v1" as const,
    id: "tower-batch",
    revision: 1,
    units: "mm" as const,
    zones: [{ id: "L01", request: spec }],
  };
  const batchReport = {
    schema: "xray.service-batch-report/v1" as const,
    id: "tower-batch",
    revision: 1,
    units: "mm" as const,
    bounds: spec.bounds,
    status: "routed" as const,
    blocked: [],
    failed: [],
    routedCount: 1,
    routedLengthMm: 1200,
    scope: "Batch test",
    obstacles: [],
    zones: [{ id: "L01", status: "routed" as const, routedLengthMm: 1200 }],
    services: [{
      id: "H1",
      zone: "L01",
      label: "L01/H1",
      trade: "hvac" as const,
      status: "routed" as const,
      size: [100, 100, 100],
      points: [[100, 200, 300], [500, 200, 300], [500, 1000, 300]],
      lengthMm: 1200,
      bends: 1,
    }],
  };
  const batchStudy = createBatchServiceStudy(project, batchSpec, batchReport);
  assert.equal(batchStudy.schema, "xray.service-batch-study/v1");
  assert.deepEqual(parseServiceStudy(JSON.parse(JSON.stringify(batchStudy))), batchStudy);
  assert.equal(serviceStudyCurrent(batchStudy, project), true);

  const scene = buildDesignedScene(project, { serviceStudy: batchStudy });
  assert.ok(scene.objects.some((o) => o.id === "mep-mep-hvac"), "persisted MEP batch renders 3D HVAC mesh");

  const withLift = structuredClone(project);
  withLift.elevators = [{
    id: "el-1", revision: 1, levelId: project.levels[0]!.id, tag: "L1", name: "Lift 1",
    kind: "passenger", center: [2000, 2000], shaftWidthMm: 2100, shaftDepthMm: 2300,
  }];
  assert.equal(serviceStudyCurrent(batchStudy, withLift), false, "adding an elevator invalidates previous MEP study");
});
