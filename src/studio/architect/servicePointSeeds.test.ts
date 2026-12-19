import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyProject, newWall } from "./model.ts";
import { buildHouseServicesKit, type ServicePoint } from "./servicePoints.ts";
import { routingSpecSchema, serviceRoutingBody } from "./serviceRouting.ts";
import { seedFromDesignServices, seedMultiStoreyBatch, seedMultiTradeStarter, servicePointsToRoutingSpec } from "./servicePointSeeds.ts";

const ID_RE = /^(?!XR-)[a-zA-Z][a-zA-Z0-9_-]{0,19}$/;

function houseProject() {
  const project = emptyProject("house-seed-test");
  const levelId = project.levels[0].id;
  project.walls.push(
    newWall(project, levelId, [0, 0], [12000, 0]),
    newWall(project, levelId, [12000, 0], [12000, 9000]),
    newWall(project, levelId, [12000, 9000], [0, 9000]),
    newWall(project, levelId, [0, 9000], [0, 0]),
  );
  project.slabs.push({
    id: "slab-1",
    revision: 1,
    levelId,
    name: "Ground slab",
    points: [[0, 0], [12000, 0], [12000, 9000], [0, 9000]],
    thickness: 120,
    offset: 0,
    material: "Concrete",
  });
  project.roofs.push({
    id: "roof-1",
    revision: 1,
    levelId,
    name: "Main roof",
    points: [[0, 0], [12000, 0], [12000, 9000], [0, 9000]],
    offset: 2700,
    eaves: 450,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: [
      { pitch: 22.5, gable: false },
      { pitch: 22.5, gable: true },
      { pitch: 22.5, gable: false },
      { pitch: 22.5, gable: true },
    ],
  });
  return project;
}

test("handles a project with zero service points via a valid fallback route", () => {
  const project = emptyProject("seed-empty");
  const result = seedFromDesignServices(project);
  assert.equal(result.servicePointCount, 0);
  assert.equal(result.usedFallback, true);
  assert.equal(result.seededRouteCount, 1);
  assert.equal(result.spec.schema, "xray.services/v1");
  assert.equal(result.spec.units, "mm");
  assert.ok(routingSpecSchema.parse(result.spec));
  const body = serviceRoutingBody(result.spec, project);
  assert.ok("design" in body.request);
  assert.equal(body.request.design.id, project.id);
});

test("pairs single service points of each major discipline inside building bounds", () => {
  const types: ServicePoint["type"][] = [
    "downpipe",
    "stormwater-outlet",
    "hot-water-unit",
    "garden-tap",
    "gas-meter",
    "meter-box",
    "ac-condenser",
  ];
  for (const type of types) {
    const project = houseProject();
    project.servicePoints = [{
      id: `sp-${type}`,
      revision: 1,
      levelId: project.levels[0].id,
      type,
      tag: type.slice(0, 6).toUpperCase(),
      name: `Single ${type}`,
      hostKind: "wall",
      hostId: project.walls[0].id,
      offsetMm: 3500,
      heightMm: 600,
      side: "outside",
    }];
    const res = seedFromDesignServices(project);
    assert.equal(res.usedFallback, false);
    assert.equal(res.servicePointCount, 1);
    assert.equal(res.seededRouteCount, 1);
    const route = res.spec.services[0];
    assert.match(route.id, ID_RE);
    assert.notDeepEqual(route.start, route.end);
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(route.start[axis] >= res.spec.bounds[0][axis] && route.start[axis] <= res.spec.bounds[1][axis]);
      assert.ok(route.end[axis] >= res.spec.bounds[0][axis] && route.end[axis] <= res.spec.bounds[1][axis]);
    }
    assert.ok(serviceRoutingBody(res.spec, project));
  }
});

test("builds deterministic paired multi-discipline routes from house services kit", () => {
  const project = houseProject();
  let seq = 1;
  project.servicePoints = buildHouseServicesKit(project, { makeId: () => `sp-${seq++}` });
  const a = seedFromDesignServices(project);
  const b = seedFromDesignServices(project);
  assert.deepEqual(a, b);
  assert.equal(a.usedFallback, false);
  assert.ok(a.seededRouteCount >= 8);
  assert.ok(a.spec.services.some((s) => s.trade === "plumbing"));
  assert.ok(a.spec.services.some((s) => s.trade === "electrical"));
  assert.ok(a.spec.services.some((s) => s.trade === "hvac"));
  assert.ok(serviceRoutingBody(a.spec, project));
  // Terminals must not collide across routes
  const seenCoords = new Set<string>();
  for (const s of a.spec.services) {
    assert.match(s.id, ID_RE);
    assert.notDeepEqual(s.start, s.end);
    for (const pt of [s.start, s.end]) {
      const key = pt.join(",");
      assert.equal(seenCoords.has(key), false, `Duplicate terminal coordinate ${key}`);
      seenCoords.add(key);
    }
  }
});

test("sanitizes reserved XR- tags, duplicate IDs, fractional/out-of-range coordinates, and caps at 32 routes", () => {
  const project = houseProject();
  const levelId = project.levels[0].id;
  const wallId = project.walls[0].id;
  const points: ServicePoint[] = [];
  for (let i = 0; i < 40; i++) {
    points.push({
      id: `dp-${i}`,
      revision: 1,
      levelId,
      type: "downpipe",
      tag: i === 0 ? "XR-BAD" : i === 1 ? "123 invalid!!" : "DP1",
      name: `Downpipe ${i}`,
      hostKind: "free",
      point: [i === 0 ? 50_000_000.75 : 500.4 + i * 350.6, i === 1 ? NaN : -500.25, ].map((v) => v) as [number, number],
      heightMm: i === 2 ? Infinity : 2700.9,
      side: "outside",
    });
  }
  points[1].hostKind = "wall";
  points[1].hostId = wallId;
  points[1].point = undefined;
  points[1].offsetMm = 1234.56;

  project.servicePoints = points;
  const res = seedFromDesignServices(project);
  assert.equal(res.seededRouteCount, 32);
  assert.equal(res.truncatedCount, 8);
  const spec = servicePointsToRoutingSpec(project);
  assert.equal(spec.services.length, 32);

  const ids = new Set<string>();
  for (const s of spec.services) {
    assert.match(s.id, ID_RE);
    assert.equal(ids.has(s.id.toUpperCase()), false);
    ids.add(s.id.toUpperCase());
    for (const pt of [s.start, s.end, s.size, spec.bounds[0], spec.bounds[1]]) {
      for (const n of pt) {
        assert.ok(Number.isInteger(n), `Expected integer mm, got ${n}`);
        assert.ok(n >= -10_000_000 && n <= 10_000_000, `Out of range mm: ${n}`);
      }
    }
  }
  assert.ok(serviceRoutingBody(spec, project));
});

test("seedMultiTradeStarter generates 4 obstacle-clear coordinated trades sized to any real building", () => {
  const project = houseProject();
  const res = seedMultiTradeStarter(project);
  assert.equal(res.seededRouteCount, 4);
  assert.equal(res.usedFallback, false);
  const trades = new Set(res.spec.services.map((s) => s.trade));
  assert.deepEqual([...trades].sort(), ["electrical", "fire", "hvac", "plumbing"]);
  assert.ok(routingSpecSchema.parse(res.spec));
  assert.ok(serviceRoutingBody(res.spec, project));
});

test("JEV-MEP-01: exports footings, roof trusses, and equipment as routing obstacles and catches footing-service clashes", async () => {
  const { checkServicePoints } = await import("./servicePoints.ts");
  const project = houseProject();
  const levelId = project.levels[0].id;
  project.footings = [
    {
      id: "ftg-1",
      revision: 1,
      levelId,
      tag: "BP1",
      name: "Bored pier 450 dia",
      kind: "pier-footing",
      center: [3000, 3000],
      shape: "round",
      widthMm: 450,
      depthMm: 450,
      heightMm: 2200,
    },
    {
      id: "ftg-eb-1",
      revision: 1,
      levelId,
      tag: "EB1",
      name: "Perimeter edge beam",
      kind: "edge-beam",
      a: [0, 0],
      b: [12000, 0],
      widthMm: 350,
      depthMm: 350,
      heightMm: 500,
    },
    {
      id: "ftg-eb-2",
      revision: 1,
      levelId,
      tag: "EB2",
      name: "Perimeter edge beam east",
      kind: "edge-beam",
      a: [12000, 0],
      b: [12000, 9000],
      widthMm: 350,
      depthMm: 350,
      heightMm: 500,
    },
  ];
  project.trusses = [
    {
      id: "trs-1",
      revision: 1,
      levelId,
      tag: "T1",
      name: "Fink truss @ 600",
      kind: "fink",
      a: [0, 4500],
      b: [12000, 4500],
      pitchDeg: 22.5,
      overhangMm: 450,
      spacingMm: 600,
      elevationMm: 2700,
    },
  ];
  let seq = 1;
  project.servicePoints = buildHouseServicesKit(project, { includeGas: false, makeId: () => `sp-${seq++}` });
  assert.equal(project.servicePoints.some((s) => s.type === "gas-meter"), false, "all-electric kit omits gas-meter");

  // Exterior wall/eave-mounted fixtures (DP, HWU, AC) must NOT false-clash with perimeter edge beams
  const cleanClashes = checkServicePoints(project).filter((c) => c.kind === "footing-clash");
  assert.equal(cleanClashes.length, 0, "exterior surface-mounted kit has zero false edge-beam clashes");

  project.servicePoints.push({
    id: "sp-clash-sw",
    revision: 1,
    levelId,
    type: "stormwater-outlet",
    tag: "SW9",
    name: "Stormwater pit over pier",
    hostKind: "free",
    point: [3050, 3000],
    heightMm: 0,
  });
  const clashes = checkServicePoints(project);
  assert.ok(clashes.some((c) => c.kind === "footing-clash" && c.otherElementId === "ftg-1"), "detects service-footing clash");

  const seeded = seedFromDesignServices(project);
  assert.ok(seeded.spec.obstacles.some((o) => o.id.startsWith("FTG-")), "footing exported as named routing obstacle");
  assert.ok(seeded.spec.obstacles.some((o) => o.id.startsWith("TRS-")), "roof truss exported as named routing obstacle");
  assert.ok(serviceRoutingBody(seeded.spec, project), "spec with structural obstacles passes full schema & uniqueness check");

  const starter = seedMultiTradeStarter(project);
  assert.ok(starter.spec.obstacles.some((o) => o.id.startsWith("FTG-")), "starter exports footing obstacles");
  assert.ok(starter.spec.obstacles.some((o) => o.id.startsWith("TRS-")), "starter exports roof truss obstacles");
  assert.ok(starter.spec.obstacles.some((o) => o.id.startsWith("EQ-")), "starter exports equipment service-point obstacles");
});

test("seedMultiStoreyBatch auto-zones a 20-storey stepped skyscraper into 20 Z-isolated floor zones (80 routes)", async () => {
  const { prepareArchitectElements } = await import("../assistant/architectBridge.ts");
  const base = emptyProject("sky-20");
  const gId = base.levels[0]!.id;
  const tower = prepareArchitectElements(base, {
    expectedJobId: base.id,
    expectedRevision: base.revision,
    operations: [
      { kind: "extrude", baseLevelId: gId, points: [[0, 0], [28000, 0], [28000, 22000], [0, 22000]], storeys: 3, storeyHeightMm: 4000, levelNamePrefix: "Podium", slabs: true, roof: false },
      { kind: "extrude", points: [[4000, 3000], [24000, 3000], [24000, 19000], [4000, 19000]], storeys: 12, storeyHeightMm: 3400, levelNamePrefix: "Tower", slabs: true, roof: false },
      { kind: "extrude", points: [[7000, 5500], [21000, 5500], [21000, 16500], [7000, 16500]], storeys: 5, storeyHeightMm: 3600, levelNamePrefix: "Crown", slabs: true, roof: { pitchDeg: 3, eavesMm: 600 } },
    ],
  }).draft;

  assert.equal(tower.levels.length, 20);
  const res = seedMultiStoreyBatch(tower);
  assert.equal(res.zoneCount, 20);
  assert.equal(res.totalServiceCount, 80);
  assert.equal(res.truncatedLevels, 0);
  for (let i = 1; i < res.batch.zones.length; i++) {
    const prevHiZ = res.batch.zones[i - 1]!.request.bounds[1][2];
    const currLoZ = res.batch.zones[i]!.request.bounds[0][2];
    assert.ok(currLoZ > prevHiZ, `Zone ${i} Z low (${currLoZ}) must sit cleanly above zone ${i - 1} Z high (${prevHiZ})`);
  }
  const single = seedMultiTradeStarter(tower);
  assert.ok(single.spec.bounds[1][2] <= 4200, `Multi-storey starter Z high (${single.spec.bounds[1][2]}) must stay scoped to target level`);
});
