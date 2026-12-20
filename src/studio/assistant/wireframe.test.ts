import { test } from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { emptyProject, revise, area } from "../architect/model.ts";
import { createAppTools, type AppToolPort } from "./appTools.ts";
import { prepareArchitectEdits, prepareArchitectElements } from "./architectBridge.ts";
import { polygonArea, slabPolygonsWithVoids, stairSteps, wallAtHeight } from "../architect/geometry.ts";
import { assistantToolAllowed } from "./skills.ts";
import { WORKBENCH_STRUCTURE, loadCatalogScene, sourceBuildingQuerySchema, summariseSourceBuilding } from "./workbenchStructure.ts";

const rect = (w: number, d: number): [number, number][] => [[0, 0], [w, 0], [w, d], [0, d]];
const draw = (project: ReturnType<typeof emptyProject>, operations: unknown[]) =>
  prepareArchitectElements(project, { expectedJobId: project.id, expectedRevision: project.revision, operations });

test("level, footprint, slab and roof operations produce validated storey geometry with resolvable refs", () => {
  const p = emptyProject("wire"), before = JSON.stringify(p);
  const result = draw(p, [
    { kind: "level", ref: "first", name: "First floor", elevationMm: 3000, heightMm: 2700 },
    { kind: "footprint", levelId: "first", points: rect(20000, 12000), name: "First floor wall" },
    { kind: "slab", ref: "deck", levelId: "first", points: rect(20000, 12000), thicknessMm: 200 },
    { kind: "roof", ref: "top", levelId: "first", points: rect(20000, 12000), pitchDeg: 25, gableEdges: [1, 3] },
    { kind: "room", levelId: "first", point: [10000, 6000], name: "OPEN PLAN" },
  ]);
  assert.equal(JSON.stringify(p), before);
  assert.equal(result.draft.levels.length, 2);
  const level = result.draft.levels[1];
  assert.equal(level.name, "First floor"); assert.equal(level.elevation, 3000);
  assert.equal(result.draft.walls.length, 4);
  assert.ok(result.draft.walls.every(wall => wall.levelId === level.id && wall.height === 2700));
  assert.deepEqual(result.draft.walls.map(wall => wall.name), ["First floor wall 1", "First floor wall 2", "First floor wall 3", "First floor wall 4"]);
  assert.equal(result.draft.slabs[0].levelId, level.id); assert.equal(result.draft.slabs[0].thickness, 200); assert.equal(area(result.draft.slabs[0].points), 240e6);
  const roof = result.draft.roofs[0];
  assert.equal(roof.offset, 2700); assert.equal(roof.eaves, 450);
  assert.deepEqual(roof.edges.map(edge => edge.gable), [false, true, false, true]);
  assert.ok(roof.edges.every(edge => edge.pitch === 25));
  assert.equal(result.draft.roomTags[0].levelId, level.id);
  assert.deepEqual(result.created.map(row => row.kind), ["level", "wall", "wall", "wall", "wall", "slab", "roof", "room"]);
  assert.equal(result.created.find(row => row.ref === "top")!.id, roof.id);
  assert.equal(result.notices.length, 4);
  assert.equal(revise(p, result.draft).revision, p.revision + 1);
});

test("a straight stair connects an existing floor to a new level, and removal heals its void without rewriting the slab", () => {
  const p = emptyProject("wire-stair"), lower = p.levels[0].id;
  const original = revise(p, draw(p, [{ kind: "slab", levelId: lower, points: rect(8000, 7000), thicknessMm: 200 }]).draft);
  const before = JSON.stringify(original);
  const result = draw(original, [
    { kind: "level", ref: "upper", name: "First", elevationMm: 3000, heightMm: 2700 },
    { kind: "slab", levelId: "upper", points: rect(8000, 7000), thicknessMm: 200 },
    { kind: "stair", ref: "flight", levelId: lower, toLevelId: "upper", origin: [3000, 1000], lengthMm: 4000, widthMm: 1000, angleDeg: 90 },
  ]);
  const next = revise(original, result.draft), flight = next.stairs![0], upper = next.slabs[1];
  assert.equal(JSON.stringify(original), before);
  assert.deepEqual(next.slabs[0], original.slabs[0]);
  assert.deepEqual(result.created.at(-1), { kind: "stair", ref: "flight", id: flight.id });
  assert.equal(flight.toLevelId, next.levels[1].id);
  assert.equal(flight.layout, "straight");
  assert.equal(flight.goingMm, 250);
  const steps = stairSteps(flight, 0);
  assert.equal(steps.length, 17);
  assert.equal(steps.at(-1)!.top, 3000);
  assert.deepEqual(steps.at(-1)!.ring[1], [3000, 5000]);
  assert.equal(polygonArea(slabPolygonsWithVoids(upper, next)), 52e6);
  const removed = prepareArchitectEdits(next, { expectedJobId: next.id, expectedRevision: next.revision, operations: [{ kind: "remove", id: flight.id }] });
  assert.deepEqual(removed.removed, [{ kind: "stair", id: flight.id }]);
  assert.deepEqual(removed.draft.slabs, next.slabs);
  assert.equal(polygonArea(slabPolygonsWithVoids(upper, removed.draft)), 56e6);
  assert.equal(next.stairs!.length, 1);
});

test("stair drawing refuses stale, reversed, unbound, malformed or oversized batches atomically", () => {
  const p = emptyProject("stair-guards");
  p.levels.push({ id: "upper", name: "Upper", elevation: 3000, height: 2700 });
  const before = JSON.stringify(p), ground = p.levels[0].id;
  const stair = { kind: "stair", levelId: ground, toLevelId: "upper", origin: [0, 0], lengthMm: 4000, widthMm: 1000 };
  const bound = { expectedJobId: p.id, expectedRevision: p.revision };
  for (const bad of [{ toLevelId: ground }, { levelId: "upper", toLevelId: ground }, { toLevelId: "missing" },
    { widthMm: 0 }, { lengthMm: -1 }, { angleDeg: NaN }, { layout: "spiral" }, { riseMm: 1234 }]) {
    assert.throws(() => draw(p, [stair, { ...stair, ...bad }]));
  }
  assert.throws(() => draw(p, Array(201).fill(stair)));
  assert.throws(() => prepareArchitectElements(p, { ...bound, expectedJobId: "elsewhere", operations: [stair] }), /project changed/);
  assert.throws(() => prepareArchitectElements(p, { ...bound, expectedRevision: p.revision + 1, operations: [stair] }), /revision changed/);
  const result = draw(p, [{ ...stair, cutUpperSlab: false }]);
  assert.equal(result.draft.stairs![0].cutUpperSlab, false);
  assert.equal(result.draft.stairs![0].angleDeg, 0);
  for (const id of [ground, "upper"]) assert.throws(() => prepareArchitectEdits(result.draft, { ...bound, operations: [{ kind: "remove", id }] }), /still hosts/);
  assert.equal(JSON.stringify(p), before);
});

test("extrude draws a three-storey 20 m by 12 m wireframe: new levels, walls per storey, slabs and one top roof", () => {
  const p = emptyProject("wire"), ground = p.levels[0];
  const result = draw(p, [{ kind: "extrude", points: rect(20000, 12000), storeys: 3, storeyHeightMm: 3200, baseLevelId: ground.id, slabs: true, roof: { pitchDeg: 20, eavesMm: 600 } }]);
  assert.equal(result.draft.levels.length, 3);
  assert.deepEqual(result.draft.levels.map(level => level.elevation), [0, 3200, 6400]);
  assert.deepEqual(result.draft.levels.slice(1).map(level => level.name), ["Level 2", "Level 3"]);
  assert.equal(result.draft.walls.length, 12);
  for (const level of result.draft.levels) assert.equal(result.draft.walls.filter(wall => wall.levelId === level.id).length, 4);
  assert.ok(result.draft.walls.filter(wall => wall.levelId !== ground.id).every(wall => wall.height === 3200));
  assert.equal(result.draft.slabs.length, 3);
  assert.equal(result.draft.roofs.length, 1);
  assert.equal(result.draft.roofs[0].levelId, result.draft.levels[2].id); assert.equal(result.draft.roofs[0].offset, 3200); assert.equal(result.draft.roofs[0].eaves, 600);
  assert.equal(result.created.filter(row => row.kind === "level").length, 2);
  assert.equal(result.created.filter(row => row.kind === "wall").length, 12);
  assert.match(result.notices.at(-1)!, /Extruded 3 storey/);
  const stacked = draw(p, [{ kind: "extrude", points: rect(8000, 8000), storeys: 2, roof: false }]);
  assert.deepEqual(stacked.draft.levels.slice(1).map(level => level.elevation), [2700, 5700]);
  assert.equal(stacked.draft.roofs.length, 0); assert.equal(stacked.draft.slabs.length, 0); assert.equal(stacked.draft.walls.length, 8);
});

test("wireframe operations reject bad geometry and unknown levels without touching the project", () => {
  const p = emptyProject("wire"), before = JSON.stringify(p), levelId = p.levels[0].id;
  assert.throws(() => draw(p, [{ kind: "footprint", levelId: "missing", points: rect(5000, 5000) }]), /existing design level/);
  assert.throws(() => draw(p, [{ kind: "slab", levelId, points: [[0, 0], [8000, 0], [8000, 5000], [2000, -1000], [0, 5000]], thicknessMm: 150 }]), /crosses itself/);
  assert.throws(() => draw(p, [{ kind: "roof", levelId, points: [[0, 0], [8000, 0], [8000, 6000], [4000, 2000], [0, 6000]] }]), /convex/);
  assert.throws(() => draw(p, [{ kind: "roof", levelId, points: rect(5000, 5000), gableEdges: [0, 1, 2, 3] }]), /pitched or flat edge/);
  assert.throws(() => draw(p, [{ kind: "roof", levelId, points: rect(5000, 5000), gableEdges: [7] }]), /exceeds the roof outline/);
  assert.throws(() => draw(p, [{ kind: "extrude", points: rect(5000, 5000), storeys: 0 }]));
  assert.throws(() => draw(p, [{ kind: "level", ref: "a", name: "A", elevationMm: 0, heightMm: 3000 }, { kind: "level", ref: "a", name: "B", elevationMm: 3000, heightMm: 3000 }]), /unique/);
  assert.throws(() => draw(p, [{ kind: "wall", levelId, a: [0, 0], b: [0, 0] }]), /1 mm/);
  assert.equal(JSON.stringify(p), before);
});

function fixture() {
  const job = createDefaultJob();
  const state = { job, pane: "model" as Pane, sheet: 0, hydrationStatus: "ready", persistenceHydrated: true, persistenceRecoveryBlocked: false, persistenceError: null as string | null, lastSavedJobRevision: job.revision as number | null,
    setPane(pane: Pane) { state.pane = pane; }, saveCurrentProject() { return { ok: true, error: null as string | null }; } };
  const queries: unknown[] = [];
  const port: AppToolPort = {
    getState: () => state, architect: async () => ({}), architectAvailable: () => false, capture: async () => ({ content: [] }),
    sourceBuilding: async query => { queries.push(query); return { building: query.building, parts: [] }; },
  };
  const tools = createAppTools(port);
  return { state, port, queries, tools, execute: (name: string, args: unknown) => tools.find(tool => tool.name === name)!.execute(args) };
}
const message = (result: { content: Array<{ type: string; text?: string }> }) => result.content.filter(row => row.type === "text").map(row => row.text).join("\n");

test("structure tool is a static, permission-free reference that lists wireframe operations and what is not available", async () => {
  const f = fixture();
  const value = JSON.parse(message(await f.execute("read_workbench_structure", {})));
  assert.equal(value.units.architecturalDesign, "mm"); assert.equal(value.units.sourceBuilding, "m");
  assert.ok(value.architecturalDesign.wireframeOperations.draw_architect_elements.some((op: string) => op.startsWith("extrude")));
  assert.ok(value.notAvailableThroughTools.some((item: string) => /restoring or deleting backups/.test(item))); assert.ok(value.workbenchTools.editWithPermission.some((item: string) => /^edit_architect_elements/.test(item)));
  assert.deepEqual(value.evidence.states, ["traced", "dimensioned", "inferred"]);
  assert.ok(value.sourceBuilding.catalog.find((item: { id: string }) => item.id === "ruffles").sample);
  assert.equal((await f.execute("read_workbench_structure", { extra: 1 })).isError, true);
  assert.equal(assistantToolAllowed("read_workbench_structure", false), true);
  assert.equal(assistantToolAllowed("read_source_building", false), true);
  assert.equal(assistantToolAllowed("draw_architect_elements", false), false);
  const draw = f.tools.find(tool => tool.name === "draw_architect_elements")!;
  const kinds = (draw.inputSchema.properties as { operations: { items: { oneOf: Array<{ properties: { kind: { const: string } } }> } } }).operations.items.oneOf.map(item => item.properties.kind.const);
  assert.deepEqual(kinds, [
    "wall", "door", "window", "line", "room", "level", "slab", "stair",
    "fire-stair-core", "elevator", "column", "beam", "balustrade", "skylight", "footing", "truss", "service-point",
    "roof", "footprint", "extrude",
  ]);
  assert.match(draw.description, /extrude \(footprint repeated over N storeys/);
});

test("draw_architect_elements forwards a validated straight stair to the design controller", async () => {
  const f = fixture(), p = emptyProject(f.state.job.id), calls: string[] = [];
  f.port.architect = async (kind, args) => {
    calls.push(kind);
    return { created: prepareArchitectElements(p, args).created };
  };
  const stair = { kind: "stair", layout: "straight", levelId: p.levels[0].id, toLevelId: "next", origin: [500, 1000], lengthMm: 4200, widthMm: 1100 };
  const args = { expectedJobId: p.id, expectedRevision: p.revision, operations: [
    { kind: "level", ref: "next", name: "Upper", elevationMm: 3000, heightMm: 2700 }, stair,
  ] };
  const result = await f.execute("draw_architect_elements", args);
  assert.equal(result.isError, undefined);
  assert.equal(JSON.parse(message(result)).created.at(-1).kind, "stair");
  assert.equal((await f.execute("draw_architect_elements", { ...args, operations: [{ ...stair, layout: "spiral" }] })).isError, true);
  assert.deepEqual(calls, ["draw"]);
});

test("source building tool validates its query, binds to the project and forwards to the reader", async () => {
  const f = fixture(), id = f.state.job.id;
  assert.equal((await f.execute("read_source_building", { expectedJobId: id, building: "not-in-catalog" })).isError, true);
  assert.equal((await f.execute("read_source_building", { expectedJobId: "other", building: "ruffles" })).isError, true);
  assert.equal(f.queries.length, 0);
  const result = await f.execute("read_source_building", { expectedJobId: id, building: "ruffles", floor: "ground", category: "wall", limit: 5 });
  assert.equal(result.isError, undefined); assert.deepEqual(f.queries[0], { expectedJobId: id, building: "ruffles", floor: "ground", category: "wall", limit: 5 });
  f.port.sourceBuilding = async () => { f.state.job = createDefaultJob(); return { leaked: true }; };
  assert.equal((await f.execute("read_source_building", { expectedJobId: id, building: "ruffles" })).isError, true);
  delete f.port.sourceBuilding;
  assert.match(message(await f.execute("read_source_building", { expectedJobId: f.state.job.id, building: "ruffles" })), /unavailable/);
});

const scene = {
  schema: "xray.source-building/v1", source: { name: "fixture.pdf", sha256: "a".repeat(64), pageCount: 2 }, units: "m", coordinateSystem: "x east, y up, z south",
  bounds: { min: [0, 0, 0], max: [10, 7, 8] }, floorElevations: { ground: 0, upper: 3 },
  materials: { brick: { color: "#aa5533" } },
  objects: [
    { level: "ground", id: "w1", category: "wall", label: "North wall", positions: [0, 0, 0, 10, 0, 0, 10, 3, 0], indices: [0, 1, 2], material: "brick", sourceRefs: [{ page: 1, region: [0, 0, 10, 10], evidenceState: "traced", note: "" }], evidenceState: "traced" },
    { level: "upper", id: "w2", category: "wall", label: "Upper wall", positions: [0, 3, 0, 10, 3, 0, 10, 6, 0], indices: [0, 1, 2], material: "brick", sourceRefs: [{ page: 2, region: [0, 0, 10, 10], evidenceState: "inferred", note: "" }], evidenceState: "inferred" },
    { level: "roof", id: "r1", category: "roof", label: "Roof", positions: [0, 6, 0, 10, 6, 0, 5, 7, 4], indices: [0, 1, 2], material: "brick", sourceRefs: [{ page: 1, region: [0, 0, 10, 10], evidenceState: "dimensioned", note: "" }], evidenceState: "dimensioned" },
  ],
  assumptions: ["Fixture only"],
  sourceSheets: [{ page: 1, title: "Plan", image: "/models/fixture/source-page-1.png", width: 100, height: 100, role: "plan" }, { page: 2, title: "Upper", image: "/models/fixture/source-page-2.png", width: 100, height: 100, role: "plan" }],
  summary: { wallRuns: 2, openings: 0, roofFaces: 1, objects: 3, visibleNamedRooms: 0, method: "fixture", status: "sample" },
};

test("source building summary filters by storey and category, omits meshes and keeps evidence states per part", async () => {
  let fetched = 0;
  const fetcher = (async () => { fetched++; return new Response(JSON.stringify(scene), { status: 200 }); }) as unknown as typeof fetch;
  const loaded = await loadCatalogScene("ruffles", fetcher);
  assert.equal(await loadCatalogScene("ruffles", fetcher), loaded); assert.equal(fetched, 1);
  const all = summariseSourceBuilding(loaded, { building: "ruffles" });
  assert.equal(all.sample, true); assert.equal(all.units, "m"); assert.equal(all.matched, 3); assert.deepEqual(all.evidence, { traced: 1, dimensioned: 1, inferred: 1 });
  assert.deepEqual(all.parts.map(part => part.id), ["w1", "w2", "r1"]);
  assert.ok(all.parts.every(part => !("positions" in part) && !("indices" in part)));
  assert.deepEqual(all.parts[0].boundsM, { min: [0, 0, 0], max: [10, 3, 0] }); assert.deepEqual(all.parts[1].sourcePages, [2]);
  const ground = summariseSourceBuilding(loaded, { building: "ruffles", floor: "ground", category: "wall" });
  assert.deepEqual(ground.parts.map(part => part.id), ["w1"]); assert.equal(ground.matched, 1);
  const limited = summariseSourceBuilding(loaded, { building: "ruffles", limit: 1 });
  assert.equal(limited.returned, 1); assert.equal(limited.matched, 3);
  assert.throws(() => summariseSourceBuilding(loaded, { building: "ruffles", floor: "penthouse" }), /Unknown storey/);
  assert.throws(() => sourceBuildingQuerySchema.parse({ expectedJobId: "j", building: "ruffles", limit: 0 }));
  assert.equal(WORKBENCH_STRUCTURE.sourceBuilding.catalog.length, 3);
});

test("Audit fix: door/window centered, centerOffsetMm, offsetMm & startEdgeOffsetMm match manual centre geometry to 0 mm in all wall directions", () => {
  const base = emptyProject("job-centre-audit");
  const lvl = base.levels[0]!.id;
  // Reproduces the exact re-audit wall length (6,090 mm -> midpoint 3,045 mm) in both forward and reversed wall directions.
  const drawn = prepareArchitectElements(base, {
    expectedJobId: "job-centre-audit",
    expectedRevision: 1,
    operations: [
      { kind: "wall", ref: "w-south", levelId: lvl, a: [0, 0], b: [6090, 0] },
      { kind: "wall", ref: "w-north", levelId: lvl, a: [6090, 4000], b: [0, 4000] },
      { kind: "wall", ref: "w-east", levelId: lvl, a: [6090, 0], b: [6090, 4000] },
      { kind: "door", ref: "d1", wallRef: "w-south", centered: true, widthMm: 900, heightMm: 2100, tag: "D01", hinge: "left", swing: "in" },
      { kind: "window", ref: "win1", wallRef: "w-north", centered: true, widthMm: 1200, heightMm: 1200, sillMm: 900, tag: "W01", hinge: "left", swing: "in" },
      { kind: "door", ref: "d2", wallRef: "w-east", centerOffsetMm: 1400, widthMm: 820, heightMm: 2100, tag: "D02", hinge: "left", swing: "in" },
    ],
  });
  const d1 = drawn.created.find((c) => c.ref === "d1")!;
  const win1 = drawn.created.find((c) => c.ref === "win1")!;
  const d2 = drawn.created.find((c) => c.ref === "d2")!;
  const d1Entity = drawn.draft.openings.find((o) => o.id === d1.id)!;
  const win1Entity = drawn.draft.openings.find((o) => o.id === win1.id)!;
  const d2Entity = drawn.draft.openings.find((o) => o.id === d2.id)!;

  // Model stores opening.offset as CENTRE along wall (same as manual placement & geometry.ts wallAtHeight).
  assert.equal(d1Entity.offset, 3045);
  assert.equal(d1.placement?.startEdgeMm, 2595);
  assert.equal(d1.placement?.centerMm, 3045);
  assert.equal(d1.placement?.endEdgeMm, 3495);
  assert.equal(d1.placement?.isCentered, true);
  assert.equal(d1.placement?.offCenterByMm, 0);

  assert.equal(win1Entity.offset, 3045);
  assert.equal(win1.placement?.startEdgeMm, 2445);
  assert.equal(win1.placement?.centerMm, 3045);
  assert.equal(win1.placement?.endEdgeMm, 3645);
  assert.equal(win1.placement?.isCentered, true);
  assert.equal(win1.placement?.offCenterByMm, 0);

  // Deliberate off-centre placement via centerOffsetMm sits at EXACTLY 1,400 mm (never shifted by -width/2!).
  assert.equal(d2Entity.offset, 1400);
  assert.equal(d2.placement?.centerMm, 1400);
  assert.equal(d2.placement?.startEdgeMm, 990);
  assert.equal(d2.placement?.endEdgeMm, 1810);
  assert.equal(d2.placement?.isCentered, false);
  assert.equal(d2.placement?.offCenterByMm, -600);

  // Verify the ACTUAL rendered wall cut geometry in geometry.ts (not just metadata!) matches 0 mm error!
  const southWall = drawn.draft.walls.find((w) => w.id === d1Entity.wallId)!;
  const northWall = drawn.draft.walls.find((w) => w.id === win1Entity.wallId)!;
  const southCut = wallAtHeight(southWall, drawn.draft, 1000);
  const northCut = wallAtHeight(northWall, drawn.draft, 1200);
  // Each wall splits into 2 solid segments separated by the opening cut.
  assert.equal(southCut.length, 2);
  const southXs = southCut.map((poly) => {
    const xs = poly[0]!.map((pt) => pt[0]);
    return [Math.min(...xs), Math.max(...xs)] as const;
  }).sort((a, b) => a[0] - b[0]);
  assert.equal(Math.round(southXs[0]![1]), 2595, "door left jamb must cut at 2,595 mm");
  assert.equal(Math.round(southXs[1]![0]), 3495, "door right jamb must cut at 3,495 mm");
  assert.equal(Math.round((southXs[0]![1] + southXs[1]![0]) / 2), 3045, "door rendered centre must be 3,045 mm (0 mm error)");

  assert.equal(northCut.length, 2);
  const northXs = northCut.map((poly) => {
    const xs = poly[0]!.map((pt) => pt[0]);
    return [Math.min(...xs), Math.max(...xs)] as const;
  }).sort((a, b) => a[0] - b[0]);
  assert.equal(Math.round(northXs[0]![1]), 2445, "window left jamb on reversed wall must cut at 2,445 mm");
  assert.equal(Math.round(northXs[1]![0]), 3645, "window right jamb on reversed wall must cut at 3,645 mm");
  assert.equal(Math.round((northXs[0]![1] + northXs[1]![0]) / 2), 3045, "window rendered centre on reversed wall must be 3,045 mm (0 mm error)");

  // If a caller mistakenly subtracts width/2 and passes offsetMm = 2595 ((6090-900)/2), report -450 mm off-centre and warn!
  const offCentre = prepareArchitectEdits(drawn.draft, {
    expectedJobId: "job-centre-audit",
    expectedRevision: drawn.draft.revision,
    operations: [{ kind: "set-opening", id: d1.id, offsetMm: 2595 }],
  });
  assert.equal(offCentre.draft.openings.find((o) => o.id === d1.id)!.offset, 2595);
  assert.equal(offCentre.changed[0]?.placement?.centerMm, 2595);
  assert.equal(offCentre.changed[0]?.placement?.isCentered, false);
  assert.equal(offCentre.changed[0]?.placement?.offCenterByMm, -450);
  assert.ok(offCentre.notices.some((n) => /-450 mm off/.test(n)));

  // Re-centring via set-opening { centered: true } puts it back to exact 3,045 mm centre (2,595..3,495).
  const fixed = prepareArchitectEdits(offCentre.draft, {
    expectedJobId: "job-centre-audit",
    expectedRevision: offCentre.draft.revision,
    operations: [{ kind: "set-opening", id: d1.id, centered: true }],
  });
  assert.equal(fixed.draft.openings.find((o) => o.id === d1.id)!.offset, 3045);
  assert.equal(fixed.changed[0]?.placement?.startEdgeMm, 2595);
  assert.equal(fixed.changed[0]?.placement?.centerMm, 3045);
  assert.equal(fixed.changed[0]?.placement?.endEdgeMm, 3495);
  assert.equal(fixed.changed[0]?.placement?.isCentered, true);

  // Explicit startEdgeOffsetMm converts start edge -> centre cleanly (startEdge 2595 + 450 = 3045).
  const viaStartEdge = prepareArchitectEdits(offCentre.draft, {
    expectedJobId: "job-centre-audit",
    expectedRevision: offCentre.draft.revision,
    operations: [{ kind: "set-opening", id: d1.id, startEdgeOffsetMm: 2595 }],
  });
  assert.equal(viaStartEdge.draft.openings.find((o) => o.id === d1.id)!.offset, 3045);
  assert.equal(viaStartEdge.changed[0]?.placement?.isCentered, true);
});
