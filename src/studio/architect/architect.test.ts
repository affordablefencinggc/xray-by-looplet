import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyProject,
  demonstration,
  newWall,
  validateProject,
  revise,
  removeEntity,
  distance,
  area,
  type ArchitectProject,
} from "./model.ts";
import { describeDesignError } from "./designProblems.ts";
import {
  wallSolids,
  rooms,
  roofFaces,
  designQuantities,
  polygonArea,
  wallAtHeight,
  union,
  wallOutline,
} from "./geometry.ts";
import {
  snapPoint,
  constrainPoint,
  fillet,
  trimSegment,
  extendSegment,
  mirrorPoint,
  offsetSegment,
} from "./precision.ts";
import { loadArchitect, saveArchitect, architectKey } from "./persistence.ts";
import { connectedPrecisionFixture } from "./precisionSession.fixture.ts";
import { exportDxf, importDxf, csv } from "./exchange.ts";
import { exportIfc } from "./ifc.ts";
import { primitives } from "./drawing.ts";
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`),
  single = () => {
    const p = emptyProject("job");
    p.walls = [
      newWall(
        p,
        p.levels[0].id,
        [0, 0],
        [4000, 0],
        [
          {
            id: "solid",
            name: "Concrete",
            thickness: 200,
            kind: "solid",
            hatch: "concrete",
            densityKgM3: 2400,
            rateM2: 100,
            supplierReference: "Supplier quote 42",
            rateRevision: "A",
            wastePercent: 10,
          },
        ],
      ),
    ];
    return p;
  };
const storage = () => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
};
test("hosted opening removes exact material volume; deletion heals wall; unrelated IDs survive", () => {
  const p = single(),
    w = p.walls[0],
    base = wallSolids(p).reduce((s, v) => s + v.volumeM3, 0);
  close(base, 2.16);
  p.openings.push({
    id: "door",
    revision: 1,
    wallId: w.id,
    tag: "D01",
    kind: "door",
    offset: 2000,
    width: 1000,
    height: 2100,
    sill: 0,
    hinge: "left",
    swing: "in",
  });
  validateProject(p);
  close(
    wallSolids(p).reduce((s, v) => s + v.volumeM3, 0),
    1.74,
  );
  const healed = removeEntity(p, "door");
  close(
    wallSolids(healed).reduce((s, v) => s + v.volumeM3, 0),
    base,
  );
  assert.equal(healed.walls[0].id, w.id);
});
test("invalid or overlapping hosted openings and duplicate physical identity rejected", () => {
  const p = demonstration("j");
  p.openings.push({ ...p.openings[0], id: "new", tag: "NEW" });
  assert.throws(() => validateProject(p), /overlap/);
  p.openings.pop();
  p.openings[0].width = 99999;
  assert.throws(() => validateProject(p), /fit/);
  const q = single();
  q.walls.push({ ...q.walls[0] });
  assert.throws(() => validateProject(q), /Duplicate/);
});
test("layer and geometry changes increment entity revision; no-op keeps revision", () => {
  const p = single(),
    q = structuredClone(p);
  q.walls[0].layers[0].thickness = 250;
  const r = revise(p, q);
  assert.equal(r.walls[0].revision, 2);
  assert.equal(revise(r, r).walls[0].revision, 2);
  assert.equal(r.walls[0].id, p.walls[0].id);
});
test("joined rectangular room has exact internal net area and no double-counted corner volume", () => {
  const p = emptyProject("j"),
    pts: [[number, number], [number, number], [number, number], [number, number]] = [
      [0, 0],
      [4000, 0],
      [4000, 3000],
      [0, 3000],
    ],
    layer = single().walls[0].layers;
  for (let i = 0; i < 4; i++)
    p.walls.push(newWall(p, p.levels[0].id, pts[i], pts[(i + 1) % 4], layer));
  const rs = rooms(p, p.levels[0].id);
  assert.equal(rs.length, 1);
  close(rs[0].areaM2, 3.8 * 2.8);
  close(
    wallSolids(p).reduce((a, s) => a + s.volumeM3, 0),
    (4.2 * 3.2 - 3.8 * 2.8) * 2.7,
  );
  p.walls.pop();
  assert.equal(rooms(p, p.levels[0].id).length, 0);
});
test("T intersection volume is union, not sum", () => {
  const p = single();
  p.walls.push(newWall(p, p.levels[0].id, [2000, 0], [2000, 2000], p.walls[0].layers));
  close(
    wallSolids(p).reduce((a, s) => a + s.volumeM3, 0),
    (4 * 0.2 + 2 * 0.2 - 0.2 * 0.1) * 2.7,
  );
});
test("roof planes cover footprint exactly and bear at the wall elevation", () => {
  const p = demonstration("j"),
    r = p.roofs[0];
  r.eaves = 0;
  const faces = roofFaces(r);
  close(
    faces.reduce((s, f) => s + area(f.points), 0),
    54e6,
  );
  close(Math.max(...faces.flatMap((f) => f.heights)), 3000 * Math.tan((22.5 * Math.PI) / 180));
  r.edges = r.edges.map((e) => ({ ...e, pitch: 0 }));
  assert.equal(roofFaces(r).length, 1);
  close(roofFaces(r)[0].heights[0], 0);
});
test("quantity and cost use net geometry, explicit density, rate revision and waste", () => {
  const p = single(),
    q = designQuantities(p);
  close(q.knownVolumeM3, 2.16);
  close(q.knownWeightKg, 5184);
  close(q.knownCost, 1188);
  p.walls[0].layers[0].kind = "assembly";
  assert.equal(designQuantities(p).rows[0].materialVolumeM3, null);
  p.walls[0].layers[0].rateRevision = "";
  assert.throws(() => validateProject(p), /revision/);
});
test("future schema restore cannot be bypassed by ordinary edits; explicit recovery preserves original", () => {
  const s = storage(),
    raw = '{"schema":"xray.architect/v99"}';
  s.map.set(architectKey("j"), raw);
  const session = loadArchitect("j", s);
  assert.equal(session.blocked, true);
  const rejected = saveArchitect(session, demonstration("j"), s);
  assert.equal(rejected.blocked, true);
  assert.equal(s.getItem(architectKey("j")), raw);
  const recovered = saveArchitect(session, demonstration("j"), s, true);
  assert.equal(recovered.error, null);
  assert.ok([...s.map.entries()].some(([k, v]) => k.includes(":recovery:") && v === raw));
});
test("failed writes preserve prior design and concurrent updates block stale overwrites", () => {
  const s = storage(),
    a = loadArchitect("j", s),
    b = saveArchitect(a, demonstration("j"), s),
    raw = b.raw;
  const fail = saveArchitect(b, b.value, {
    getItem: s.getItem,
    setItem: () => {
      throw Error("quota");
    },
  });
  assert.equal(fail.raw, raw);
  assert.equal(s.getItem(architectKey("j")), raw);
  s.map.set(architectKey("j"), "changed");
  assert.equal(saveArchitect(b, b.value, s).blocked, true);
  assert.equal(s.getItem(architectKey("j")), "changed");
});
test("precision exact length, mirror, offset, trim, extend and tangential fillet", () => {
  close(distance([0, 0], constrainPoint([0, 0], [3, 2], "polar", 30, 4500)), 4500);
  assert.deepEqual(mirrorPoint([3, 4], [0, 0], [0, 1]), [-3, 4]);
  assert.deepEqual(offsetSegment([0, 0], [10, 0], 2), { a: [0, 2], b: [10, 2] });
  assert.deepEqual(trimSegment([0, 0], [10, 0], [6, -1], [6, 1], [0, 0]).b, [6, 0]);
  assert.deepEqual(extendSegment([0, 0], [10, 0], [12, -1], [12, 1]).b, [12, 0]);
  const f = fillet([0, 0], [1000, 0], [0, 0], [0, 1000], 100);
  close(distance(f.center, f.b), 100);
  close(distance(f.center, f.c), 100);
  close(f.center[0], 100);
  close(f.center[1], 100);
});
test("precision refusals state their reason and leave the saved design unchanged", () => {
  const p = emptyProject("c09-refusal");
  const level = p.levels[0].id;
  const line = (id: string, a: [number, number], b: [number, number]) => ({
    id,
    revision: 1,
    levelId: level,
    a,
    b,
  });
  p.lines.push(
    line("horizontal", [-4000, 0], [0, 0]),
    line("vertical", [0, 0], [0, 3000]),
    line("parallel", [0, 300], [1000, 300]),
  );
  const store = storage();
  const saved = saveArchitect(loadArchitect(p.id, store), p, store);
  assert.equal(saved.error, null);
  const raw = store.getItem(architectKey(p.id));
  const attempt = (operation: (draft: ArchitectProject) => void) => {
    const draft = structuredClone(p);
    try {
      operation(draft);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  const radius = attempt((draft) => {
    const f = fillet(
      draft.lines[0].a,
      draft.lines[0].b,
      draft.lines[1].a,
      draft.lines[1].b,
      5000,
    );
    Object.assign(draft.lines[0], { a: f.a, b: f.b });
  });
  assert.match(radius ?? "", /Radius is too large for these segments\./);
  const parallel = attempt((draft) => {
    Object.assign(
      draft.lines[2],
      extendSegment(draft.lines[2].a, draft.lines[2].b, draft.lines[0].a, draft.lines[0].b),
    );
  });
  assert.match(parallel ?? "", /Parallel segments cannot meet\./);
  const inside = attempt((draft) => {
    Object.assign(
      draft.lines[0],
      extendSegment(draft.lines[0].a, draft.lines[0].b, [-2000, -500], [-2000, 500]),
    );
  });
  assert.match(inside ?? "", /The intersection is already inside the selected segment\./);
  assert.deepEqual(p, loadArchitect(p.id, store).value);
  assert.equal(store.getItem(architectKey(p.id)), raw);
});

function arcPoint(arc: ArchitectProject["arcs"][number], angle: number): [number, number] {
  return [
    arc.center[0] + arc.radius * Math.cos(angle),
    arc.center[1] + arc.radius * Math.sin(angle),
  ];
}

test("connected precision geometry survives a multi-operation drawing session and reload", () => {
  const p = connectedPrecisionFixture("c09-session");
  const byId = (id: string) => {
    const entry = p.lines.find((candidate) => candidate.id === id);
    if (!entry) throw Error("Missing fixture line " + id);
    return entry;
  };
  const arc = p.arcs.find((entry) => entry.id === "corner-arc");
  assert.ok(arc, "fixture has the fillet arc");
  const connected = (a: [number, number], b: [number, number]) => distance(a, b) < 1e-6;
  assert.ok(connected(byId("stem").b, byId("base-left").a), "stem meets base-left");
  assert.ok(connected(byId("base-left").b, byId("corner-h").a), "base-left meets corner-h");
  assert.ok(connected(byId("corner-h").b, arcPoint(arc, arc.startAngle)), "corner-h meets the arc");
  assert.ok(connected(arcPoint(arc, arc.endAngle), byId("corner-v").a), "the arc meets corner-v");
  assert.ok(connected(byId("corner-v").b, byId("top").a), "corner-v meets top");
  assert.ok(connected(byId("top").b, byId("return").a), "top meets return");
  assert.ok(connected(byId("return").b, byId("mirror-return").b), "return meets the mirror");
  assert.ok(connected(byId("offset-base").a, [-8000, 500]), "offset keeps its parallel start");
  assert.ok(connected(byId("offset-base").b, [-4000, 500]), "offset keeps its parallel end");
  assert.ok(connected(byId("mirror-return").a, [7000, 3000]), "mirror keeps its far end");
  assert.equal(arc.radius, 800);
  assert.ok(
    p.lines.every((entry) =>
      [entry.a[0], entry.a[1], entry.b[0], entry.b[1]].every(Number.isFinite),
    ),
  );

  const store = storage();
  const saved = saveArchitect(loadArchitect(p.id, store), p, store);
  assert.equal(saved.error, null);
  assert.equal(saved.blocked, false);
  const loaded = loadArchitect(p.id, store);
  assert.equal(loaded.error, null);
  assert.equal(loaded.blocked, false);
  assert.deepEqual(loaded.value, saved.value);
  assert.equal(loaded.raw, saved.raw);

  const reloadedById = (id: string) => {
    const entry = loaded.value.lines.find((candidate) => candidate.id === id);
    if (!entry) throw Error("Missing reloaded line " + id);
    return entry;
  };
  const reloadedArc = loaded.value.arcs.find((entry) => entry.id === "corner-arc");
  assert.ok(reloadedArc, "the fillet arc survives the reload");
  assert.ok(connected(reloadedById("stem").b, reloadedById("base-left").a));
  assert.ok(connected(reloadedById("base-left").b, reloadedById("corner-h").a));
  assert.ok(connected(reloadedById("corner-h").b, arcPoint(reloadedArc, reloadedArc.startAngle)));
  assert.ok(connected(arcPoint(reloadedArc, reloadedArc.endAngle), reloadedById("corner-v").a));
  assert.ok(connected(reloadedById("corner-v").b, reloadedById("top").a));
  assert.ok(connected(reloadedById("top").b, reloadedById("return").a));
  assert.ok(connected(reloadedById("return").b, reloadedById("mirror-return").b));
});
test("snap candidates resolve endpoint, midpoint, intersection, perpendicular, extension, centre and tangent", () => {
  const p = single(),
    l = p.levels[0].id;
  p.lines.push({ id: "line", revision: 1, levelId: l, a: [2000, -2000], b: [2000, 2000] });
  p.circles.push({ id: "circle", revision: 1, levelId: l, center: [0, 3000], radius: 1000 });
  for (const [pt, kind, anchor] of [
    [[1, 0], "endpoint", null],
    [[2001, 0], "midpoint", null],
    [[2000, 1], "intersection", null],
    [[1000, 1], "perpendicular", [1000, 1000]],
    [[4500, 1], "extension", null],
    [[1, 3000], "center", null],
    [[500, 3866.0254], "tangent", [2000, 3000]],
  ] as const)
    assert.equal(snapPoint([...pt], p, l, 5, [kind], anchor ? [...anchor] : null).kind, kind);
});
test("plan, elevations, sections and associative dimensions regenerate after editing", () => {
  const p = single(),
    l = p.levels[0].id;
  p.dimensions.push({ id: "dim", revision: 1, wallId: p.walls[0].id, offset: 600 });
  assert.ok(primitives(p, l).some((i) => i.text === "4000"));
  p.walls[0].b = [5000, 0];
  assert.ok(primitives(p, l).some((i) => i.text === "5000"));
  assert.ok(primitives(p, l, "south").some((i) => i.kind === "path"));
  p.section = { a: [2500, -1000], b: [2500, 1000] };
  assert.ok(primitives(p, l, "section").some((i) => i.kind === "path"));
});
test("DXF parametric round trip preserves stable IDs and manual properties", async () => {
  const p = demonstration("j"),
    dxf = await exportDxf(p),
    result = await importDxf(dxf, "j");
  assert.equal(result.parametric, true);
  assert.deepEqual(result.project, p);
});
test("edited DXF never restores stale embedded design and undeclared units rejected", async () => {
  const p = single(),
    dxf = await exportDxf(p),
    edited = dxf.replace(
      "2\nENTITIES\n",
      "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n",
    ),
    result = await importDxf(edited, "j");
  assert.equal(result.parametric, false);
  assert.equal(result.project.walls.length, 0);
  assert.ok(result.project.lines.length > 0);
  await assert.rejects(
    () => importDxf(edited.replace("9\n$INSUNITS\n70\n4", "9\n$INSUNITS\n70\n0"), "j"),
    /declare/,
  );
});
test("IFC exports semantic void/fill and spatial containment; CSV prevents formula execution", () => {
  const p = demonstration("j"),
    ifc = exportIfc(p);
  assert.equal((ifc.match(/=IFCRELVOIDSELEMENT\(/g) ?? []).length, 3);
  assert.equal((ifc.match(/=IFCRELFILLSELEMENT\(/g) ?? []).length, 3);
  assert.ok(ifc.includes("IFCMATERIALLAYERSETUSAGE"));
  assert.ok(csv([['=HYPERLINK("bad")']]).startsWith("\"'"));
});
import { layoutRequestSchema, validateLayoutProposal } from "./layoutAi.ts";
import { createProjectMaterials } from "../construction/projectMaterials.ts";
import { syncDesignMaterials, designSyncSummary } from "./materialBridge.ts";
test("design material sync is idempotent, preserves physical rows, invalidates changed review and retires deletions", () => {
  const p = single(),
    source = {
      sha256: "a".repeat(64),
      name: "Authored design.pdf",
      pageCount: 2,
      discipline: "Architectural" as const,
    };
  let r = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  assert.equal(r.materials.length, 1);
  assert.equal(r.materials[0].stock.quantity, 10.8);
  const originalId = r.materials[0].stock.id;
  r.materials[0].review = "reviewed";
  r.materials[0].reviewNote = "Checked";
  assert.deepEqual(designSyncSummary(p, r), { add: 0, update: 0, retire: 0 });
  r = syncDesignMaterials(p, r, source);
  assert.equal(r.materials[0].review, "reviewed");
  const q = structuredClone(p);
  q.walls[0].height = 3000;
  const changed = revise(p, q);
  r = syncDesignMaterials(changed, r, source);
  assert.equal(r.materials[0].stock.id, originalId);
  assert.equal(r.materials[0].review, "pending");
  close(r.materials[0].stock.quantity!, 12);
  r = syncDesignMaterials(removeEntity(changed, changed.walls[0].id), r, source);
  assert.equal(r.materials[0].stock.quantity, 0);
});
const aiFixture = () => {
  const p = emptyProject("j"),
    request = {
      schema: "xray.architect-ai-request/v1" as const,
      requestId: crypto.randomUUID(),
      projectId: "j",
      designRevision: 1,
      levelId: p.levels[0].id,
      width: 6000,
      depth: 4000,
      height: 2700,
      brief: "A single studio with an entrance.",
    },
    result = {
      name: "Studio proposal",
      assumptions: ["Review egress"],
      walls: [
        { a: [0, 0], b: [6000, 0] },
        { a: [6000, 0], b: [6000, 4000] },
        { a: [6000, 4000], b: [0, 4000] },
        { a: [0, 4000], b: [0, 0] },
      ],
      openings: [{ wallIndex: 0, kind: "door", offset: 3000, width: 900, height: 2100, sill: 0 }],
      rooms: [{ name: "Studio", point: [3000, 2000] }],
    };
  return { p, request, result };
};
test("AI proposal requires review-time revision binding and validates bounds, room closure and hosted doors", () => {
  const { p, request, result } = aiFixture(),
    valid = validateLayoutProposal(p, request, result);
  assert.equal(valid.project.walls.length, 4);
  assert.equal(p.walls.length, 0);
  assert.throws(() => validateLayoutProposal({ ...p, revision: 2 }, request, result), /changed/);
  const bad = structuredClone(result);
  bad.walls[0].a = [-100, 0];
  assert.throws(() => validateLayoutProposal(p, request, bad), /footprint/);
  bad.walls = result.walls.slice(0, 3);
  assert.throws(() => validateLayoutProposal(p, request, bad));
  const opening = structuredClone(result);
  opening.openings[0].width = 10000;
  assert.throws(() => validateLayoutProposal(p, request, opening), /fit/);
});
import { roofTrims } from "./geometry.ts";
test("fascia and gutter profiles share real mitered geometry with finite volume; disabled gutters disappear", () => {
  const p = demonstration("j"),
    roof = p.roofs[0],
    trims = roofTrims(roof);
  assert.equal(trims.filter((t) => t.kind === "fascia").length, 4);
  assert.equal(trims.filter((t) => t.kind === "gutter").length, 12);
  const fascia = trims.filter((t) => t.kind === "fascia").reduce((s, t) => s + t.volumeM3, 0);
  close(fascia, 2 * (9.9 + 6.9) * 0.14 * 0.02);
  assert.ok(trims.every((t) => t.volumeM3 > 0 && t.faces.flat(2).every(Number.isFinite)));
  roof.gutterEnabled = false;
  assert.equal(roofTrims(roof).filter((t) => t.kind === "gutter").length, 0);
  assert.ok(!designQuantities(p).rows.some((r) => r.layerId === "gutter"));
});
test("design sync preserves user stock names and supplied unit weights when no design density is specified", () => {
  const p = single();
  p.walls[0].layers[0].kind = "assembly";
  const source = {
    sha256: "b".repeat(64),
    name: "Design.pdf",
    pageCount: 2,
    discipline: "Architectural" as const,
  };
  let r = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  r.materials[0].stock.description = "My custom stock name";
  r.materials[0].stock.specifiedWeightKg = 12;
  r.materials[0].specification = "Supplier unit weight";
  const q = structuredClone(p);
  q.walls[0].height = 3000;
  r = syncDesignMaterials(revise(p, q), r, source);
  assert.equal(r.materials[0].stock.description, "My custom stock name");
  assert.equal(r.materials[0].stock.specifiedWeightKg, 12);
  assert.equal(r.materials[0].review, "pending");
});

test('overlapping return walls and a short closing segment do not create cyclic clipping rings', () => {
  const p = emptyProject('overlapping-return');
  const points: [number, number][] = [[-20.168,236.349],[9047.201,236.349],[-26.676,236.349],[-26.676,6286.036],[8940.314,6286.036],[9063.77,236.349],[9047.201,236.349]];
  const ids = ['27883449','4cb51d97','075cbeb5','bfff72ba','9d64b742','24baa342'];
  p.walls = ids.map((id, i) => ({ ...newWall(p, p.levels[0].id, points[i], points[i + 1]), id }));
  const before = JSON.stringify(p);
  const solids = wallSolids(p);
  assert.ok(solids.length > 0 && solids.every(s => Number.isFinite(s.volumeM3) && s.volumeM3 > 0));
  const envelope = polygonArea(union(...p.walls.map(w => wallOutline(w, p)))) * 2700 / 1e9;
  const layered = solids.reduce((sum, s) => sum + s.volumeM3, 0);
  assert.ok(Math.abs(layered - envelope) < 0.0001, `layered ${layered}, envelope ${envelope}`);
  assert.equal(rooms(p, p.levels[0].id).length, 1);
  assert.equal(JSON.stringify(p), before, 'clipping must not modify saved wall coordinates');
});

test('near-aligned layered walls remain closed and subtract hosted openings without clipping crashes', () => {
  for (const drift of [0.001, -0.001, 0.002, 0.017]) {
    for (const order of [[0,1,2,3], [1,2,3,0], [2,3,0,1], [3,0,1,2], [1,0,3,2], [3,2,1,0]]) {
      const p = emptyProject('near-aligned'), level = p.levels[0].id;
      const points: [number, number][] = [[0, drift], [4500, drift], [4500, 3000], [0, 3000]];
      p.walls = points.map((a, i) => ({ ...newWall(p, level, a, points[(i + 1) % 4]), id: 'wall-' + order[i] }));
      p.openings = [{ ...demonstration('fixture').openings[0], wallId: p.walls[0].id, offset: 2250, width: 900, height: 2100 }];
      const solids = wallSolids(p), net = solids.reduce((sum, solid) => sum + solid.volumeM3, 0);
      assert.ok(solids.length > 0 && solids.every(s => Number.isFinite(s.volumeM3) && s.volumeM3 > 0));
      const interior = rooms(p, level);
      assert.equal(interior.length, 1);
      assert.ok(Math.abs(interior[0].areaM2 - 4.24 * 2.74) < 0.001);
      p.openings = [];
      const healed = wallSolids(p).reduce((sum, solid) => sum + solid.volumeM3, 0);
      assert.ok(Math.abs(healed - net - .9 * 2.1 * .26) < 1e-6);
    }
  }
});

// U-09: a refused design edit says what was refused, not a JSON dump of the schema issue.
function refusal(edit: (p: ArchitectProject) => void): { message: string; draft: ArchitectProject } {
  const draft = structuredClone(demonstration("u09"));
  edit(draft);
  try { validateProject(draft); } catch (error) { return { message: describeDesignError(error, draft), draft }; }
  assert.fail("the edit was meant to be refused");
}

test('a refused design edit is named in words with the object as the inspector names it, the limit and its unit', () => {
  const wall = demonstration("u09").walls[0], opening = demonstration("u09").openings[0], roof = demonstration("u09").roofs[0], slab = demonstration("u09").slabs[0];
  assert.equal(refusal(p => { p.walls[0].height = -5; }).message, `${wall.name} height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].height = 0; }).message, `${wall.name} height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].height = 99999999; }).message, `${wall.name} height must be 1,000,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.openings[0].width = 0; }).message, `Opening ${opening.tag} width must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.openings[1].sill = -5; }).message, `Opening ${demonstration("u09").openings[1].tag} sill height cannot be below 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.slabs[0].thickness = -5; }).message, `${slab.name} thickness must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.roofs[0].eaves = 99999999; }).message, `${roof.name} eave overhang must be 3,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.levels[0].height = -5; }).message, `Level ${demonstration("u09").levels[0].name} default ceiling height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].a[0] = 99999999; }).message, `${wall.name} start X must be 1,000,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].b[1] = Infinity; }).message, `${wall.name} end Y must be a number. The design was not changed.`);
});

test('a roof pitch is named by its edge and given in degrees', () => {
  const roof = demonstration("u09").roofs[0];
  assert.equal(refusal(p => { p.roofs[0].edges[2].pitch = 99999999; }).message, `${roof.name} edge 3 pitch must be 89.9 degrees or less. The design was not changed.`);
  assert.equal(refusal(p => { p.roofs[0].edges[0].pitch = -5; }).message, `${roof.name} edge 1 pitch cannot be below 0 degrees. The design was not changed.`);
});

test('a refused design edit never shows the schema dump, and says when there are more problems', () => {
  for (const edit of [(p: ArchitectProject) => { p.walls[0].height = -5; }, (p: ArchitectProject) => { p.openings[0].width = 0; }, (p: ArchitectProject) => { p.roofs[0].edges[1].pitch = -1; }]) {
    const { message } = refusal(edit);
    assert.doesNotMatch(message, /origin|too_small|too_big|"code"|\[ \{|Too small|Too big|expected number/);
  }
  const two = refusal(p => { p.walls[0].height = -5; p.openings[0].width = 0; }).message;
  assert.match(two, /\(1 more problem after this\)\./);
});

test('an error that is not a schema refusal keeps its own message', () => {
  assert.equal(describeDesignError(new Error("A wall must be at least 1 mm long.")), "A wall must be at least 1 mm long.");
  assert.equal(describeDesignError("plain"), "plain");
});
